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
        for width, configured in [(1440, False), (390, False), (320, False), (390, True)]:
            page = browser.new_page(viewport={"width": width, "height": 900})
            fail = [False]
            imagery_requests = []
            def route(r):
                if configured and r.request.url == BASE+"/js/district-mapping-imagery-config.js":
                    r.fulfill(content_type="text/javascript", body='export const embedKey="fixture-only-not-a-real-key";')
                elif r.request.url.startswith(BASE): r.continue_()
                elif r.request.url.startswith("https://www.google.com/maps/embed/v1/"):
                    imagery_requests.append(r.request.url)
                    r.fulfill(content_type="text/html", body="<h1>Offline imagery fixture</h1>")
                elif r.request.url.startswith("https://overpass-api.de/api/interpreter"):
                    r.fulfill(status=503 if fail[0] else 200, content_type="application/json", body=json.dumps(fixture), headers={"Access-Control-Allow-Origin": "*"})
                else: r.abort()
            page.route("**/*", route)
            page.add_init_script("localStorage.setItem('fos-stage-prompt-seen-v1','1')")
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(BASE + "/district-mapping-academy.html")
            setup_sat = parse_qs(urlparse(page.locator("#setup-satellite").get_attribute("href")).query)
            assert setup_sat["basemap"] == ["satellite"] and setup_sat["center"] == ["39.391380,-104.752750"]
            page.locator("#lat").fill("39.4")
            assert parse_qs(urlparse(page.locator("#setup-street").get_attribute("href")).query)["viewpoint"] == ["39.400000,-104.752750"]
            page.locator("#preset").click()
            page.locator("#km").fill("6")
            page.locator("#load").click()
            expect(page.locator("#district")).to_contain_text("Franktown")
            expect(page.locator("#street-list button")).to_have_count(5)
            page.locator("#search").fill("Elm")
            expect(page.locator("#street-list button")).to_have_count(1)
            page.locator("#street-list button").click()
            page.locator("#zoom-in").click()
            assert page.locator("#map").evaluate("(c)=>c.width>0&&c.height>0")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            assert not imagery_requests
            if configured:
                expect(page.locator("#satellite-view")).to_be_visible()
                page.locator("#satellite-view").click()
                expect(page.locator("#imagery-frame-container")).to_be_visible()
                expect(page.frame_locator("#imagery-frame").locator("h1")).to_have_text("Offline imagery fixture")
                assert parse_qs(urlparse(imagery_requests[-1]).query)["maptype"] == ["satellite"]
                page.locator("#street-view").click()
                expect(page.locator("#imagery-frame")).to_have_attribute("title","Street View — Test Elm")
                expect(page.frame_locator("#imagery-frame").locator("h1")).to_have_text("Offline imagery fixture")
                assert "/streetview" in page.locator("#imagery-frame").get_attribute("src")
                page.locator("#road-view").click()
                expect(page.locator("#imagery-frame-container")).to_be_hidden()
                assert page.locator("#imagery-frame").get_attribute("src") is None
                page.locator("#satellite-view").click()
                expect(page.locator("#imagery-frame-container")).to_be_visible()
            else:
                expect(page.locator("#satellite-link")).to_be_visible()
                sat = parse_qs(urlparse(page.locator("#satellite-link").get_attribute("href")).query)
                street = parse_qs(urlparse(page.locator("#street-link").get_attribute("href")).query)
                assert sat["basemap"] == ["satellite"] and street["map_action"] == ["pano"]
                assert sat["center"] == street["viewpoint"]
                assert sat["center"][0].startswith("39.380000,")
                assert page.locator("#satellite-link").get_attribute("target") == "_blank"
                assert page.locator("#imagery-frame").get_attribute("src") is None
            page.locator("#practice").click()
            expect(page.locator("#imagery-tools")).to_be_hidden()
            assert page.locator("#imagery-frame").get_attribute("src") is None
            page.locator("#start").click()
            expect(page.locator("#road-map")).to_be_visible()
            for _ in range(5):
                expect(page.locator("#answers button")).to_have_count(4)
                page.locator("#answers button").first.click()
                expect(page.locator("#feedback")).to_contain_text("highlighted street")
                expect(page.locator("#answers [data-correct=true]")).to_have_count(1)
                page.locator("#next").click()
            expect(page.locator("#results")).to_be_visible()
            expect(page.locator("#review .dm-review")).to_have_count(5)
            page.locator("#test").click()
            page.clock.install()
            page.locator("#start").click()
            expect(page.locator("#timer")).to_be_visible()
            page.locator("#answers button").first.click()
            expect(page.locator("#feedback")).to_have_text("Answer recorded.")
            expect(page.locator("#answers [data-correct=true]")).to_have_count(0)
            page.clock.fast_forward(301000)
            expect(page.locator("#score-detail")).to_contain_text("Time expired")
            expect(page.locator("#score-detail")).to_contain_text("1 answered")
            page.locator("#return-learn").click()
            page.reload()
            expect(page.locator("#street-list button")).to_have_count(5)
            fail[0] = True
            page.locator("#setup summary").click()
            page.locator("#load").click()
            expect(page.locator("#status")).to_contain_text("Unable to load map")
            expect(page.locator("#street-list button")).to_have_count(5)
            page.locator("#clear").click()
            expect(page.locator("#work")).to_be_hidden()
            page.locator("#preset").click()
            page.locator("#load").click()
            expect(page.locator("#data-note")).to_contain_text("44 named streets")
            expect(page.locator("#map-attribution")).to_contain_text("U.S. Census Bureau")
            page.locator("#search").fill("State Hwy 83")
            expect(page.locator("#street-list button")).to_have_text("State Hwy 83")
            assert not errors, errors
            page.close()
            print(f"{width}px (embed configured={configured}): imagery, learn, practice, test, timeout, cache, error fallback and layout passed")
        browser.close()
finally:
    server.terminate()
    server.wait()
