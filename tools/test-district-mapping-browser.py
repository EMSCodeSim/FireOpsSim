"""Offline browser regression. Run with python + playwright; no production requests."""
import json
import os
import subprocess
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlparse, parse_qs

ROOT = Path(__file__).resolve().parent.parent
PORT = 8766
BASE = f"http://127.0.0.1:{PORT}"
fixture = {"elements": [
    {"type": "way", "tags": {"name": name, "highway": "residential"},
     "geometry": [{"lat": 39.374 + i * .006, "lon": -104.773}, {"lat": 39.374 + i * .006, "lon": -104.732}]}
    for i, name in enumerate(["Test Oak", "Test Elm", "Test Main", "Test Pine", "Test River"])
]}
server = subprocess.Popen(["python", "-m", "http.server", str(PORT), "--bind", "127.0.0.1"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    time.sleep(.5)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None, args=["--no-sandbox"])
        for width,height in [(1440,900),(390,844),(320,640)]:
            page = browser.new_page(viewport={"width": width, "height": height})
            fail = [False]
            tiger_available = [False]
            census_fixture=json.loads((ROOT/"tools/fixtures/district-road-snapshot.json").read_text())
            google_map_requests = []
            context_requests = []
            def route(r):
                if r.request.url == BASE+"/district-location":
                    assert r.request.method == "POST"
                    assert r.request.post_data_json == {"kind":"address","query":"123 Fixture St, Test City, CO","state":"08"}
                    r.fulfill(content_type="application/json", body=json.dumps({"entries":[{"name":"123 Fixture St, Test City, CO","lat":39.39,"lon":-104.74}]}))
                elif r.request.url.startswith(BASE): r.continue_()
                elif "google.com/maps" in r.request.url:
                    google_map_requests.append(r.request.url)
                    r.abort()
                elif r.request.url.startswith("https://overpass-api.de/api/interpreter"):
                    # Context requests have twice the training area width; return a road outside the 6km assessment area.
                    import re
                    q=parse_qs(urlparse(r.request.url).query)["data"][0]
                    match=re.search(r'\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)',q)
                    extended=bool(match and float(match[3])-float(match[1])>.08)
                    if extended: context_requests.append(q)
                    raw={"elements":fixture["elements"]+([{"type":"way","tags":{"name":"Outer Context Road","highway":"primary"},"geometry":[{"lat":39.43,"lon":-104.78},{"lat":39.43,"lon":-104.72}]}] if extended else [])}
                    r.fulfill(status=503 if fail[0] else 200, content_type="application/json", body=json.dumps(raw), headers={"Access-Control-Allow-Origin": "*"})
                elif tiger_available[0] and r.request.url.startswith("https://tigerweb.geo.census.gov/"):
                    import re
                    layer=int(re.search(r"MapServer/(\d+)/query",r.request.url)[1])
                    r.fulfill(content_type="application/json",body=json.dumps(census_fixture["layers"][layer]),headers={"Access-Control-Allow-Origin":"*"})
                else: r.abort()
            page.route("**/*", route)
            page.add_init_script("""localStorage.setItem('fos-stage-prompt-seen-v1','1');
                window.mapLabels=[];const proto=CanvasRenderingContext2D.prototype;
                const origTransform=proto.setTransform,origText=proto.fillText;
                proto.setTransform=function(...args){if(this.canvas.id==='map')window.mapLabels=[];return origTransform.apply(this,args)};
                proto.fillText=function(text,...args){if(this.canvas.id==='map')window.mapLabels.push(text);return origText.call(this,text,...args)};
            """)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(BASE + "/roadmap/")
            expect(page.locator(".launch-mapping")).to_contain_text("District Mapping Academy")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            page.locator(".launch-mapping").click()
            expect(page.locator("#roadmap-training-return")).to_be_visible()
            assert urlparse(page.url).query == "source=roadmap"
            expect(page.locator("#use-gps")).to_be_visible()
            page.locator("#roadmap-training-return").click()
            expect(page.locator("#drills a[href*='district-mapping-academy']")).to_be_visible()
            page.locator("#drills a[href*='district-mapping-academy']").click()
            expect(page.locator("#roadmap-training-return")).to_be_visible()
            page.goto(BASE + "/district-mapping-academy.html")
            expect(page.locator("#roadmap-training-return")).to_be_hidden()
            page.evaluate("""fixture=>localStorage.setItem('fos-district-map-v1',JSON.stringify({area:{name:'Franktown, Colorado — training area',lat:39.39138,lon:-104.75275,km:5},raw:fixture,loadedAt:'2026-01-01'}))""",fixture)
            page.reload()
            expect(page.locator("#work")).to_be_hidden()
            assert page.evaluate("localStorage.getItem('fos-district-map-v1')") is None

            assert page.locator("#lat").input_value()=="" and page.locator("#lon").input_value()==""
            expect(page.locator("#load")).to_be_disabled()
            assert not page.locator("#map-options").evaluate("(e)=>e.open")
            assert "Franktown" not in page.locator("#setup").inner_text()
            page.locator("#location-query").fill("123 Fixture St, Test City, CO")
            page.locator("#location-state").select_option("08")
            page.locator("#find-address").click()
            expect(page.locator("#location-results button")).to_have_count(1)
            page.locator("#location-results button").click()
            expect(page.locator("#district")).to_have_text("123 Fixture St, Test City, CO")
            expect(page.locator("#lat")).to_have_value("39.39")
            expect(page.locator("#guided-study")).to_be_visible()
            if width<=600:
                page.wait_for_function("(()=>{const y=document.getElementById('road-map').getBoundingClientRect().top;return y>=0&&y<200})()")
                assert page.evaluate("document.getElementById('road-map').compareDocumentPosition(document.getElementById('guided-study')) & Node.DOCUMENT_POSITION_FOLLOWING")
                assert page.locator("#map").bounding_box()["y"]>=0
            page.locator("#setup > summary").click()
            # One-shot GPS: denied access must preserve the selected center,
            # then browser-provided coordinates auto-load without manual entry.
            page.evaluate("""()=>Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok,fail){fail({code:1})}}})""")
            page.locator("#use-gps").click()
            expect(page.locator("#gps-status")).to_contain_text("permission denied")
            expect(page.locator("#lat")).to_have_value("39.39")
            page.evaluate("()=>delete navigator.geolocation")
            page.context.grant_permissions(["geolocation"],origin=BASE)
            page.context.set_geolocation({"latitude":39.39012,"longitude":-104.75012,"accuracy":15})
            page.locator("#use-gps").click()
            expect(page.locator("#district")).to_have_text("Current location — training area")
            expect(page.locator("#street-list button")).to_have_count(5)
            expect(page.locator("#lat")).to_have_value("39.3901")
            expect(page.locator("#lon")).to_have_value("-104.7501")
            assert page.evaluate("JSON.parse(localStorage.getItem('fos-district-map-v1')).area.lat") == 39.3901
            page.locator("#setup > summary").click()
            if not page.locator("#map-options").evaluate("(e)=>e.open"):
                page.locator("#map-options > summary").click()
            if not page.locator("#advanced-area").evaluate("(e)=>e.open"):
                page.locator("#advanced-area summary").click()
            page.locator("#area-name").fill("Fixture district")
            page.locator("#lat").fill("39.39138")
            page.locator("#lon").fill("-104.75275")
            page.locator("#km").fill("6")
            page.locator("#load").click()
            expect(page.locator("#district")).to_contain_text("Fixture district")
            expect(page.locator("#street-list button")).to_have_count(5)
            if width in (1440,390):
                expect(page.locator("#guide-summary")).to_contain_text("Study the streets")
                page.locator("#guide-start").click()
                expect(page.locator("#guide-tour")).to_be_visible()
                for i in range(5):
                    expect(page.locator("#guide-tour-progress")).to_have_text(f"Street {i+1} of 5")
                    assert page.locator("#guide-tour-title").inner_text() in page.evaluate("window.mapLabels")
                    page.locator("#guide-tour-next").click()
                expect(page.locator("#guide-summary")).to_contain_text("1 of 4 lessons completed")
                page.reload()
                expect(page.locator("#guide-summary")).to_contain_text("1 of 4 lessons completed")
                page.locator("#guide-start").click()
                expect(page.locator("#question-prompt")).to_contain_text("Identify the blue highlighted street")
                # Prove 80% threshold: finish with one answer, then retry the same recommended lesson.
                page.locator("#answers button").first.click()
                page.once("dialog",lambda d:d.accept())
                page.locator("#finish").click()
                expect(page.locator("#guide-result-note")).to_contain_text("repeat this lesson")
                # Freeze random order for a deterministic successful attempt and check that
                # the next drill uses the same five street targets as the completed tour.
                targets=page.evaluate("""async()=>{
                  window.savedRandom=Math.random;Math.random=()=>.4;
                  const c=await import('/js/district-mapping-core.js'),t=await import('/js/district-mapping-training.js');
                  const data=JSON.parse(localStorage.getItem('fos-district-map-v1'));
                  const district={...c.normalize(data.raw,c.boundsFor(data.area)),profile:{polygon:[],landmarks:[]}};
                  const progress=Object.values(JSON.parse(localStorage.getItem('fos-guided-district-v1')))[0];
                  return t.trainingQuestions(district,{...t.DEFAULT_SETTINGS,landmarks:false},Math.random,progress.streetKeys).map(q=>q.target.label);
                }""")
                page.locator("#guide-result-next").click()
                expect(page.locator("#question-prompt")).to_contain_text("Identify the blue highlighted street")
                for target in targets:
                    page.locator("#answers").get_by_role("button",name=target,exact=True).click()
                    expect(page.locator("#feedback")).to_contain_text("Correct!")
                    page.locator("#next").click()
                expect(page.locator("#guide-result-note")).to_contain_text("Lesson complete")
                page.evaluate("Math.random=window.savedRandom")
                page.locator("#return-learn").click()
                expect(page.locator("#guide-summary")).to_contain_text("Up next: Find the street")
            page.locator("#search").fill("Elm")
            expect(page.locator("#street-list button")).to_have_count(1)
            page.locator("#street-list button").click()
            page.locator("#zoom-in").click()
            assert page.locator("#map").evaluate("(c)=>c.width>0&&c.height>0")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            assert "Test Elm" in page.evaluate("window.mapLabels")
            expect(page.locator("#selected-street-status")).to_have_text("Selected: Test Elm")
            for selector in ["#setup-satellite","#setup-street","#imagery-tools","#imagery-frame","#satellite-view","#street-view"]:
                expect(page.locator(selector)).to_have_count(0)
            assert not google_map_requests
            page.locator("#practice").click()
            expect(page.locator("#selected-street-status")).to_be_hidden()
            page.locator("#start").click()
            expect(page.locator("#road-map")).to_be_visible()
            expect(page.locator("#quiz-header")).to_be_visible()
            if width<=600:
                page.wait_for_function("(()=>{const y=document.getElementById('road-map').getBoundingClientRect().top;return y>=0&&y<200})()")
                assert page.locator("#road-map").bounding_box()["y"]>=0
                # Four answer choices should fit on a normal portrait phone without
                # needing to scroll past the map.
                if width==390:
                    box=page.locator("#answers").bounding_box()
                    assert box["y"]+box["height"]<=height,box

            expect(page.locator(".global-site-header")).to_be_hidden()
            expect(page.locator("#map-tools")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            expect(page.locator("#context-note")).to_contain_text("Wider surroundings loaded")
            assert context_requests
            page.locator("#zoom-out").click()
            page.locator("#zoom-out").click()
            page.locator("#zoom-out").click()
            expect(page.locator("#context-note")).to_contain_text("Wider surroundings loaded")
            # The unique gold major road is outside the district: verify the
            # extended geometry is actually painted, without its street label.
            assert page.locator("#map").evaluate("""c=>{
                const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
                for(let i=0;i<d.length;i+=4)if(d[i]===248&&d[i+1]===216&&d[i+2]===147)return true;
                return false;
            }""")
            assert page.evaluate("window.mapLabels") == []
            page.locator("#zoom-in").click()
            page.locator("#reset-map").click()
            labels=page.evaluate("window.mapLabels")
            assert labels == [],labels
            for _ in range(5):
                expect(page.locator("#answers button")).to_have_count(4)
                before=page.evaluate("window.mapLabels")
                assert all("Outer Context Road" not in t for t in page.locator("#answers button").all_text_contents())
                page.locator("#answers button").first.click()
                expect(page.locator("#feedback")).to_contain_text("highlighted street")
                correct=page.locator("#answers [data-correct=true]").inner_text()
                assert before == [],before
                assert page.evaluate("window.mapLabels") == []
                assert correct in page.locator("#feedback").inner_text()
                expect(page.locator("#answers [data-correct=true]")).to_have_count(1)
                page.locator("#next").click()
            expect(page.locator("#results")).to_be_visible()
            expect(page.locator("#review .dm-review")).to_have_count(5)
            if width==1440:
                if page.locator("#practice-missed").is_visible():
                    page.locator("#practice-missed").click()
                    expect(page.locator("#quiz-header")).to_be_visible()
                    page.once("dialog",lambda d:d.accept())
                    page.locator("#finish").click()
                with page.expect_download() as report:
                    page.locator("#download-results").click()
                assert "Training evidence" in report.value.path().read_text()
                page.locator("#return-learn").click()
                page.locator("#practice").click()
                page.locator("#difficulty").select_option("expert")
                page.locator("#start").click()
                expect(page.locator("#typed-answer")).to_be_visible()
                page.locator("#street-answer").fill("Definitely wrong")
                page.locator("#typed-answer button").click()
                expect(page.locator("#feedback")).to_contain_text("Not quite")
                expect(page.locator("#show-location")).to_be_visible()
                assert page.evaluate("window.mapLabels")==[]
                page.locator("#show-location").click()
                assert len(page.evaluate("window.mapLabels"))>0
                page.locator("#show-location").click()
                assert page.evaluate("window.mapLabels")==[]
                page.once("dialog",lambda d:d.accept())
                page.locator("#finish").click()
                expect(page.locator("#practice-missed")).to_be_visible()
                page.locator("#practice-missed").click()
                expect(page.locator("#typed-answer")).to_be_visible()
                page.once("dialog",lambda d:d.accept())
                page.locator("#finish").click()
                page.locator("#return-learn").click()
                page.locator("#practice").click()
                page.locator("#difficulty").select_option("all")
            page.locator("#test").click()
            page.clock.install()
            page.locator("#start").click()
            expect(page.locator("#timer")).to_be_visible()
            expect(page.locator("#map-instructions")).to_contain_text("Street names are hidden")
            assert page.evaluate("window.mapLabels") == []
            page.locator("#zoom-out").click()
            assert page.evaluate("window.mapLabels") == []
            page.locator("#answers button").first.click()
            expect(page.locator("#feedback")).to_have_text("Answer recorded.")
            assert page.evaluate("window.mapLabels") == []
            expect(page.locator("#answers [data-correct=true]")).to_have_count(0)
            page.clock.fast_forward(301000)
            expect(page.locator("#score-detail")).to_contain_text("Time expired")
            expect(page.locator("#score-detail")).to_contain_text("1 answered")
            page.locator("#return-learn").click()
            page.reload()
            expect(page.locator("#street-list button")).to_have_count(5)
            page.locator("#builder-tools > summary").click()
            page.locator("#draw-boundary").click()
            page.locator("#save-edit").click()
            expect(page.locator("#builder-status")).to_contain_text("3–100")
            # A rectangle covers the upper half of the fixture map.
            canvas = page.locator("#map")
            box = canvas.bounding_box()
            size = min(box["width"],box["height"])*.91
            for x,y in [(-.45,-.45),(.45,-.45),(.45,.02),(-.45,.02)]:
                canvas.click(position={"x":box["width"]/2+x*size,"y":box["height"]/2+y*size})
            expect(page.locator("#edit-location")).to_have_text("4 points")
            page.locator("#save-edit").click()
            expect(page.locator("#profile-summary")).to_contain_text("Custom boundary")
            expect(page.locator("#street-list button")).to_have_count(2)
            page.reload()
            expect(page.locator("#profile-summary")).to_contain_text("Custom boundary")
            expect(page.locator("#street-list button")).to_have_count(2)
            if not page.locator("#builder-tools").evaluate("(e)=>e.open"):
                page.locator("#builder-tools > summary").click()
            page.locator("#reset-boundary").click()
            expect(page.locator("#street-list button")).to_have_count(5)
            for i in range(4):
                page.locator("#add-landmark").click()
                page.locator("#landmark-name").fill(f"Fixture station {i+1}")
                if i==0: page.locator("#center-point").click()
                else:
                    box=canvas.bounding_box()
                    canvas.click(position={"x":box["width"]/2+i*15,"y":box["height"]/2+i*10})
                page.locator("#save-edit").click()
                expect(page.locator("#profile-summary")).to_contain_text(f"{i+1} locations")
            page.reload()
            expect(page.locator("#landmark-list .dm-landmark-row")).to_have_count(4)
            page.locator("#practice").click()
            page.locator("#question-type").select_option("landmark")
            page.locator("#start").click()
            expect(page.locator("#question-prompt")).to_contain_text("station or landmark")
            for _ in range(4):
                expect(page.locator("#answers button")).to_have_count(4)
                page.locator("#answers button").first.click()
                expect(page.locator("#feedback")).to_contain_text("correct answer is")
                page.locator("#next").click()
            expect(page.locator("#review .dm-review")).to_have_count(4)
            page.locator("#return-learn").click()
            if not page.locator("#landmark-panel").evaluate("(e)=>e.open"):
                page.locator("#landmark-panel > summary").click()
            page.locator("#landmark-list button[aria-label='Remove Fixture station 1']").click()
            expect(page.locator("#landmark-list .dm-landmark-row")).to_have_count(3)
            if width==1440:
                with page.expect_download() as download_info:
                    page.locator("#export-profile").click()
                data=json.loads(download_info.value.path().read_text())
                assert len(data["profile"]["landmarks"])==3 and data["version"]==2
                fresh=browser.new_page(viewport={"width":390,"height":900})
                fresh.route("**/*",route)
                fresh.add_init_script("localStorage.setItem('fos-stage-prompt-seen-v1','1')")
                fresh.goto(BASE+"/district-mapping-academy.html")
                fresh.once("dialog",lambda d:d.accept())
                fresh.locator("#import-package").set_input_files({"name":"package.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
                expect(fresh.locator("#builder-status")).to_contain_text("original road snapshot")
                expect(fresh.locator("#street-list button")).to_have_count(5)
                expect(fresh.locator("#landmark-list .dm-landmark-row")).to_have_count(3)
                fresh.close()
                page.locator("#import-profile").set_input_files({"name":"bad.json","mimeType":"application/json","buffer":b'{}'})
                expect(page.locator("#builder-status")).to_contain_text("Invalid district setup")
                page.once("dialog",lambda dialog:dialog.accept())
                page.locator("#import-profile").set_input_files({"name":"setup.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
                expect(page.locator("#builder-status")).to_contain_text("District setup imported")
            page.locator("#practice").click()
            assert page.locator("#question-type option[value=landmark]").evaluate("(o)=>o.disabled")
            page.locator("#learn").click()
            fail[0] = True
            page.locator("#setup > summary").click()
            if not page.locator("#map-options").evaluate("(e)=>e.open"):
                page.locator("#map-options > summary").click()
            page.locator("#load").click()
            expect(page.locator("#status")).to_contain_text("Unable to load map")
            expect(page.locator("#street-list button")).to_have_count(5)
            page.locator("#clear").click()
            expect(page.locator("#work")).to_be_hidden()
            tiger_available[0] = True
            if not page.locator("#map-options").evaluate("(e)=>e.open"):
                page.locator("#map-options > summary").click()
            if not page.locator("#advanced-area").evaluate("(e)=>e.open"):
                page.locator("#advanced-area summary").click()
            page.locator("#area-name").fill("Census fixture district")
            page.locator("#lat").fill("39.39138")
            page.locator("#lon").fill("-104.75275")
            page.locator("#km").fill("5")
            page.locator("#load").click()
            expect(page.locator("#data-note")).to_contain_text("44 named streets")
            expect(page.locator("#map-attribution")).to_contain_text("U.S. Census Bureau")
            page.locator("#search").fill("State Hwy 83")
            expect(page.locator("#street-list button")).to_have_text("State Hwy 83")
            page.locator("#response").click()
            expect(page.locator("#response-station option")).to_contain_text("Demo station")
            expect(page.locator("#response-start")).to_be_enabled()
            page.locator("#response-method").select_option("choices")
            page.locator("#response-start").click()
            expect(page.locator("#response-address")).to_contain_text("Intersection:")
            expect(page.locator("#response-origin")).to_contain_text("fictional")
            expect(page.locator("#learn")).to_be_disabled()
            page.locator("#zoom-in").click()
            page.locator("#reset-map").click()
            page.locator("#response-answers button").first.click()
            expect(page.locator("#response-feedback")).to_contain_text("Reference route:")
            expect(page.locator("#response-answers [data-correct=true]")).to_have_count(1)
            page.locator("#response-next").click()
            expect(page.locator("#response-progress")).to_contain_text("Dispatch 2")
            page.once("dialog",lambda d:d.accept())
            page.locator("#response-finish").click()
            expect(page.locator("#response-detail")).to_contain_text("1 answered")
            expect(page.locator("#response-review .dm-review")).to_have_count(10)
            page.locator("#response-learn").click()
            expect(page.locator("#builder")).to_be_visible()
            if width in (1440,390):
                # Saved map and three map-tap flows, including no target reveal in Test.
                page.locator("#save-district").click()
                expect(page.locator("#save-district-status")).to_contain_text("snapshot saved")
                page.locator("#setup > summary").click()
                page.locator("#saved-district-list > summary").click()
                expect(page.locator("#saved-districts .dm-saved-row")).to_have_count(1)
                page.once("dialog",lambda d:d.accept())
                page.locator("#saved-districts .dm-saved-row button").first.click()
                expect(page.locator("#status")).to_contain_text("Saved district restored")
                page.locator("#practice").click()
                page.locator("#exercise").select_option("find")
                page.locator("#difficulty").select_option("all")
                # Choose a repeatable strong road target instead of a random tiny road
                # for the success-path interaction. Dense overlapping roads are tested
                # separately by the ambiguity unit test.
                page.evaluate("""async()=>{
                  const c=await import('/js/district-mapping-core.js'),t=await import('/js/district-mapping-training.js');
                  const d=JSON.parse(localStorage.getItem('fos-district-map-v1')),district={...c.normalize(d.raw,c.boundsFor(d.area)),profile:{polygon:[],landmarks:[]}};
                  const majors=new Set(district.roads.filter(r=>r.kind==='primary').map(r=>r.label));
                  let chosen=null;
                  for(let i=1;i<100;i++){const seed=i/100,q=t.trainingQuestions(district,{exercise:'find',difficulty:'all'},()=>seed)[0];
                    if(q&&q.target.label==='State Hwy 83'){chosen=seed;break;}
                    if(q&&majors.has(q.target.label))chosen=seed;
                  }
                  if(chosen===null)throw Error('No deterministic major-road target');window.originalFindRandom=Math.random;Math.random=()=>chosen;
                }""")
                page.locator("#start").click()
                page.evaluate("Math.random=window.originalFindRandom")
                expect(page.locator("#question-prompt")).to_contain_text("Find ")
                expect(page.locator("#focus-target")).to_be_hidden()
                assert page.evaluate("window.mapLabels")==[]
                # Pick a segment that is unambiguously on the requested street.
                # Dense mobile maps may require zooming before the road can be selected.
                target=page.locator("#question-prompt").inner_text()[5:]
                point=page.evaluate("""async name=>{
                  const c=await import('/js/district-mapping-core.js'),d=JSON.parse(localStorage.getItem('fos-district-map-v1')),b=c.boundsFor(d.area);
                  const roads=c.normalize(d.raw,b).roads, map=document.getElementById('map'),w=map.clientWidth,h=map.clientHeight,size=Math.min(w,h)*.91;
                  const project=p=>({x:w/2+((p.lon-b.west)/(b.east-b.west)-.5)*size,y:h/2+((b.north-p.lat)/(b.north-b.south)-.5)*size});
                  const distance=(p,a,z)=>{const dx=z.x-a.x,dy=z.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t)};
                  const others=roads.filter(r=>r.label!==name&&r.key).flatMap(r=>r.segments.map(([a,b])=>[project(a),project(b)]));
                  let best=null;
                  for(const r of roads.filter(r=>r.label===name))for(const [a,z] of r.segments){
                    for(const t of [.15,.35,.5,.65,.85]){
                      const p=project({lat:a.lat+t*(z.lat-a.lat),lon:a.lon+t*(z.lon-a.lon)});
                      if(p.x<16||p.x>w-16||p.y<16||p.y>h-16)continue;
                      const separation=others.reduce((v,[a,b])=>Math.min(v,distance(p,a,b)),100);
                      if(!best||separation>best.separation)best={...p,separation};
                    }
                  }return best;
                }""",target)
                assert point is not None
                canvas=page.locator("#map")
                if point["separation"]<5:
                    canvas.scroll_into_view_if_needed()
                    box=canvas.bounding_box()
                    page.mouse.move(box["x"]+point["x"],box["y"]+point["y"])
                    page.mouse.down()
                    page.mouse.move(box["x"]+box["width"]/2,box["y"]+box["height"]/2,steps=5)
                    page.mouse.up()
                    for _ in range(5):page.locator("#zoom-in").click()
                    page.locator("#tap-center").click()
                else:
                    canvas.click(position={"x":point["x"],"y":point["y"]})
                expect(page.locator("#tap-submit")).to_be_enabled()
                page.locator("#tap-submit").click()
                expect(page.locator("#feedback")).to_contain_text("Correct!")
                page.once("dialog",lambda d:d.accept())
                page.locator("#finish").click()
                page.locator("#return-learn").click()
                expect(page.locator("#week-rounds")).not_to_have_text("0 rounds")
                page.locator("#test").click()
                page.locator("#exercise").select_option("dispatch")
                page.locator("#question-seconds").select_option("15")
                page.locator("#start").click()
                expect(page.locator("#question-prompt")).to_contain_text("Locate simulated dispatch:")
                expect(page.locator("#focus-target")).to_be_hidden()
                assert page.evaluate("window.mapLabels")==[]
                page.locator("#tap-center").click()
                page.locator("#tap-submit").click()
                expect(page.locator("#feedback")).to_have_text("Answer recorded.")
                assert page.evaluate("window.mapLabels")==[]
                page.locator("#next").click()
                page.clock.fast_forward(16000)
                expect(page.locator("#feedback")).to_have_text("Answer recorded.")
                expect(page.locator("#next")).to_be_enabled()
                page.once("dialog",lambda d:d.accept())
                page.locator("#finish").click()
                expect(page.locator("#review")).to_contain_text("Time expired")
                page.locator("#return-learn").click()
                page.locator("#practice").click()
                page.locator("#exercise").select_option("name")
                page.locator("#question-seconds").select_option("0")
                page.locator("#learn").click()
            if width==1440:
                # Import a training station and destination snapped to real fixture road geometry.
                profile=page.evaluate("""async()=>{
                  const c=await import('/js/district-mapping-core.js'),s=await import('/js/district-mapping-sources.js'),r=await import('/js/district-mapping-response.js');
                  const data=JSON.parse(localStorage.getItem('fos-district-map-v1'));
                  const district={...c.normalize(data.raw,c.boundsFor(data.area)),area:data.area,profile:{polygon:[],landmarks:[]}};
                  const q=r.responseScenarios(r.responseNetwork(district),'demo-origin')[0];
                  return {version:1,area:data.area,profile:{polygon:[],landmarks:[{id:'station',name:'Fixture station',type:'Fire station',...q.station.point},{id:'address',name:'Verified fixture address',type:'Dispatch address',...q.target.point}]}};
                }""")
                page.once("dialog",lambda d:d.accept())
                page.locator("#import-profile").set_input_files({"name":"response.json","mimeType":"application/json","buffer":json.dumps(profile).encode()})
                expect(page.locator("#builder-status")).to_contain_text("District setup imported")
                page.locator("#response").click()
                page.locator("#response-station").select_option("station")
                page.locator("#response-method").select_option("sequence")
                page.locator("#response-start").click()
                expect(page.locator("#response-address")).to_have_text("Training address: Verified fixture address")
                expect(page.locator("#response-origin")).to_have_text("From Fixture station")
                route_names=page.evaluate("""async()=>{
                  const c=await import('/js/district-mapping-core.js'),r=await import('/js/district-mapping-response.js');
                  const data=JSON.parse(localStorage.getItem('fos-district-map-v1'));
                  const profile=JSON.parse(localStorage.getItem('fos-district-profiles-v2'))[Object.keys(JSON.parse(localStorage.getItem('fos-district-profiles-v2'))).find(k=>JSON.parse(localStorage.getItem('fos-district-profiles-v2'))[k].landmarks.some(m=>m.id==='station'))];
                  const net=r.responseNetwork({...c.normalize(data.raw,c.boundsFor(data.area)),area:data.area,profile});
                  return r.responseScenarios(net,'station').find(q=>q.target.address).target.route.sequence;
                }""")
                for name in route_names:
                    page.locator("#route-street").select_option(name)
                    page.locator("#route-add").click()
                expect(page.locator("#route-sequence li")).to_have_count(len(route_names))
                page.locator("#route-submit").click()
                expect(page.locator("#response-feedback")).to_contain_text("Connected route")
                expect(page.locator("#response-feedback")).to_contain_text("Reference route:")
                page.once("dialog",lambda d:d.accept())
                page.locator("#response-finish").click()
                page.locator("#response-retry").click()
                expect(page.locator("#response-setup")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            assert not google_map_requests
            assert not errors, errors
            page.close()
            print(f"{width}×{height}px: map-first UI, learn, practice, test, timeout, cache, error fallback, virtual response, GPS permission / auto-load, Roadmap hub selection and layout passed")
        browser.close()
finally:
    server.terminate()
    server.wait()
