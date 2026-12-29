"""Offline Roadmap training link and interaction regression. No analytics or third-party calls."""
import json
import os
import re
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
drills = []
for name in ('department-drills','department-drills-expansion','research-drills','station-drills'):
    drills += json.loads((ROOT/'data'/f'{name}.json').read_text())['drills']
assert len(drills)==100 and len({d['id'] for d in drills})==100
fields=('title','goal','equipment','minutes','crew','level','objectives','setup','evolution',
        'performance','criticalErrors','injects','remediation','advanced','aar','outcome','sources')
assert all(all(d.get(k) for k in fields) for d in drills)
for name in ('study-entry','study-ops','study-leadership'):
    for track in json.loads((ROOT/'study-data'/f'{name}.json').read_text()).values():
        assert len(track['quiz'])==5
        for prompt, choices, answer, why in track['quiz']:
            assert prompt and why and len(set(choices))==3 and 0<=answer<len(choices)

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)
    def do_GET(self):
        u = urlsplit(self.path)
        path = ROOT / u.path.lstrip('/')
        if not path.exists() and path.with_suffix('.html').is_file():
            self.path = urlunsplit(('', '', u.path + '.html', u.query, ''))
        super().do_GET()
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None, args=['--no-sandbox'])
        for width in (390, 1440, 320):
            page = browser.new_page(viewport={'width':width, 'height':844})
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE+'/') else r.abort())
            page.add_init_script("localStorage.setItem('fos-stage-prompt-seen-v1','1')")
            errors=[]
            page.on('pageerror',lambda e: errors.append(str(e)))
            def visit(path):
                errors.clear()
                response=page.goto(BASE+path,wait_until='load')
                assert response and response.ok,(path, response.status if response else None)
                expect(page.locator('main h1').first).to_be_visible()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (width,path,'horizontal overflow')
                assert not errors,(path,errors)
            visit('/roadmap/')
            expect(page.locator('.hub-hero h1')).to_have_text('Fire Service Training & Learning Center')
            assert page.locator('.hub-photo').evaluate('(image)=>image.complete && image.naturalWidth>0')
            expect(page.locator('.launch-grid .launch-card')).to_have_count(3)
            if width==390:
                assert page.locator('.grid').evaluate('(el)=>el.getBoundingClientRect().bottom <= innerHeight'), 'All six category tiles should fit the first phone viewport.'
            for launch_link in page.locator('.launch-card,.tile,.hub-shortcuts a').all():
                assert launch_link.bounding_box()['height']>=44, 'Tap target must remain at least 44px tall.'
            expect(page.locator('.learning:visible')).to_have_count(0)
            expect(page.locator('.tile[aria-expanded="false"]')).to_have_count(6)
            for tile in page.locator('.tile').all():
                anchor=tile.get_attribute('href')
                tile.click()
                expect(page.locator(anchor)).to_be_visible()
                expect(page.locator('.learning:visible')).to_have_count(1)
                expect(tile).to_have_attribute('aria-expanded','true')
            page.locator('.learning:visible .category-close').click()
            expect(page).to_have_url(BASE+'/roadmap/#categories')
            expect(page.locator('.learning:visible')).to_have_count(0)
            page.go_back()
            expect(page.locator('#tools')).to_be_visible()
            page.go_forward()
            expect(page.locator('.learning:visible')).to_have_count(0)
            page.goto('about:blank')  # A fresh document verifies external category deep links.
            visit('/roadmap/#study')
            expect(page.locator('#study')).to_be_visible()
            expect(page.locator('.learning:visible')).to_have_count(1)
            hrefs=page.locator('main a[href]').evaluate_all('(nodes)=>nodes.map(a=>a.getAttribute("href"))')
            unique={}
            for h in hrefs:
                if not h.startswith('/') or h=='/':continue
                u=urlsplit(h); key=u.path.removesuffix('.html').rstrip('/')
                # Prefer destination with an anchor/query, including the mapping return path.
                if key not in unique or u.fragment or u.query:
                    unique[key]=h
            assert len(unique)==30,len(unique)
            for h in unique.values():
                visit(h)
                if 'district-mapping' in h:
                    expect(page.locator('#roadmap-training-return')).to_be_visible()
                elif '15-minute-radio' in h:
                    expect(page.locator('a[href="/roadmap/"]').first).to_be_visible()
                else:
                    expect(page.locator('.rr-training-return a')).to_be_visible()
                fragment=urlsplit(h).fragment
                if fragment:
                    assert page.locator('[id='+repr(fragment)+']').count()==1, (h,'missing fragment')
            print(f'{width}px: 30 unique Roadmap training destinations load and return without horizontal overflow.')
            if width==320:
                page.close()
                continue
            # Real learner interactions; no actual external apps, GPS, or submissions.
            visit('/drill-library.html')
            expect(page.locator('#cards article').first).to_be_visible(timeout=10000)
            page.locator('#cards details summary').first.click()
            expect(page.locator('#cards details[open]').first).to_contain_text('Performance criteria')
            page.locator('#q').fill('zzzz-no-such-drill')
            expect(page.locator('#cards')).to_contain_text('No drills match')
            page.locator('#q').fill('')
            expect(page.locator('#cards article').first).to_be_visible()
            visit('/instructor-center.html#build-packet')
            expect(page.locator('#drill')).to_be_enabled()
            assert page.locator('#drill option').count() > 10
            page.locator('#drill').select_option(index=1)
            page.locator('#department').fill('Training fixture')
            page.locator('#build').click()
            expect(page.locator('#packet')).to_contain_text('Training fixture')
            expect(page.locator('#print')).to_be_enabled()
            visit('/company-training-calendar.html')
            expect(page.locator('#weeks .week')).to_have_count(52)
            page.locator('#quarter').select_option('1')
            expect(page.locator('#weeks .week')).to_have_count(13)
            visit('/study-center.html')
            expect(page.locator('#tabs button')).to_have_count(8)
            page.locator('#tabs button[data-k="officer"]').click()
            expect(page.locator('#guide')).not_to_be_empty()
            expect(page.locator('#checkIntro')).to_contain_text('5 questions')
            expect(page.locator('#quiz .quizitem')).to_have_count(5)
            page.locator('#quiz button.choice').first.click()
            page.locator('#flip').click()
            expect(page.locator('#flash')).not_to_be_empty()
            visit('/study-guides.html')
            expect(page.locator('#certFilter option').nth(1)).to_be_attached()
            page.locator('#certFilter').select_option(index=1)
            expect(page.locator('#cards')).not_to_be_empty()
            visit('/taskbook-resources.html')
            expect(page.locator('#certSummary')).to_contain_text('Open Study Guides')
            expect(page.locator('#saveContext')).to_be_hidden()
            page.locator('#returnRoadmap').click()
            expect(page).to_have_url(BASE+'/roadmap/#study')
            visit('/focus-drills.html')
            expect(page.locator('#drillGrid [data-pick]').first).to_be_visible()
            page.locator('#drillGrid [data-pick]').first.click()
            expect(page.locator('#runTitle')).not_to_have_text('Select a drill to begin.')
            # Exact URL formats generated by the installed Roadmap app.
            visit('/drill-library.html?q=Hosebed%20inventory')
            expect(page.locator('#count')).to_have_text('Selected drill · full plan open')
            expect(page.locator('#cards .drill').first.locator('details')).to_have_attribute('open','')
            expect(page.locator('#cards .drill').first.locator('a[href^="responderroadmap://app/fireops-import"]')).to_have_attribute('href', re.compile(r'id=station-1-1'))
            visit('/focus-drills.html?source=roadmap&level=firefighter_2&topic=zzzz-fixture&return_url=https%3A%2F%2Fexample.invalid%2F')
            expect(page.locator('#bestText')).to_contain_text('No exact topic match')
            expect(page.locator('#roadmapReturn')).to_contain_text('Quick Add')
            expect(page.locator('#rrFocusMatchText')).to_contain_text('No exact topic match')
            expect(page.locator('#runDrill')).to_be_hidden()
            expect(page.locator('#useBest')).to_be_visible()
            expect(page.locator('#returnToRoadmap')).to_have_attribute('href',re.compile(r'^https://responderroadmap\.com/'))
            visit('/focus-drills.html?source=roadmap&level=firefighter_1&topic=ladder')
            expect(page.locator('#contextBox')).to_be_visible()
            expect(page.locator('#bestText')).to_contain_text('Related to')
            expect(page.locator('#rrFocusMatchText')).to_contain_text('A related drill is open')
            expect(page.locator('#runDrill')).to_be_visible()
            visit('/taskbook-resources.html?source=roadmap&cert=firefighter_1&task=zzzz-fixture')
            expect(page).to_have_url(re.compile(r'/roadmap-support\.html'))
            expect(page.locator('#returnButton')).to_have_attribute('href','https://responderroadmap.com/')
            expect(page.get_by_text('Find another training topic')).to_be_visible()
            visit('/roadmap-support.html?task=zzzz-fixture&return_url=https%3A%2F%2Fexample.invalid%2F')
            expect(page.locator('#returnButton')).to_have_attribute('href','https://responderroadmap.com/')
            visit('/fireground-decision-sim.html')
            page.locator('#caseGrid .case').first.click()
            expect(page.locator('#choices button').first).to_be_visible()
            for i in range(12):
                page.locator('#choices button').first.click()
                expect(page.locator('#feedback')).to_be_visible()
                page.locator('#next').click()
                if page.locator('#debriefPanel').is_visible(): break
            expect(page.locator('#debriefPanel')).to_be_visible()
            visit('/firefighter-trivia.html')
            for i in range(10):
                page.locator('#answers button').first.click()
                expect(page.locator('#feedback')).not_to_be_empty()
                page.locator('#next').click()
            expect(page.locator('#question')).to_contain_text('Round complete')
            visit('/firefighter-word.html')
            page.locator('#guess').fill('alarm')
            page.locator('#form button[type=submit]').click()
            expect(page.locator('#board .fw-cell[aria-label]')).to_have_count(5)
            page.locator('#hintBtn').click()
            expect(page.locator('#hint')).to_be_visible()
            page.locator('#practiceBtn').click()
            expect(page.locator('#modeTitle')).to_have_text('Practice Fire Word')
            visit('/shift-challenge.html')
            page.locator('#showAnswer').click()
            expect(page.locator('#triviaA')).to_be_visible()
            page.locator('#generate').click()
            expect(page.locator('#triviaQ')).not_to_be_empty()
            for path, type_, badfield, badvalue, valid_match in [
                ('/fire-pump-calculator.html','pdp','c','0','156 PSI PDP'),
                ('/relay-pumping-calculator.html','relay','drop','0','segment(s)'),
                ('/standpipe-fdc-calculator.html','standpipe','system','-1','115 PSI'),
                ('/hydrant-flow-calculator.html','hydrant','residual','-1','GPM available'),
                ('/scba-air-management-calculator.html','scba','factor','101','theoretical modeled time')
            ]:
                visit(path)
                box=page.locator('[data-calc='+type_+']')
                output=box.locator('[data-output]')
                expect(output).to_contain_text(valid_match)
                expect(page.locator('figure.rr-lesson-figure svg')).to_be_visible()
                field=box.locator('[data-field='+badfield+']')
                field.fill('')
                expect(output).to_contain_text('Check the entered values')
                expect(box.locator('.copy-result:not(.reset-result)')).to_be_disabled()
                field.fill(badvalue)
                expect(output).to_contain_text('Check the entered values')
                box.locator('.reset-result').click()
                expect(output).to_contain_text(valid_match)
                expect(box.locator('.copy-result:not(.reset-result)')).to_be_enabled()
            visit('/company-officer-tools.html')
            page.locator('[data-field=topic]').fill('<img src=x onerror=alert(1)>')
            page.locator('[data-field=points]').fill('Explain the fictional change')
            expect(page.locator('[data-output]')).to_contain_text('Explain the fictional change')
            expect(page.locator('[data-output] img')).to_have_count(0)
            print(f'{width}px: drill search, packet, calendar, study, focus, tabletop, games and all five calculator interactions passed.')
            page.close()
        browser.close()
finally:
    server.shutdown()
