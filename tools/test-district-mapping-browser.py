"""Offline browser regression. Run with python + playwright; no production requests."""
import json
import os
import subprocess
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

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
        for width in [1440, 390, 320]:
            page = browser.new_page(viewport={"width": width, "height": 900})
            fail = [False]
            def route(r):
                if r.request.url.startswith(BASE): r.continue_()
                elif r.request.url.startswith("https://overpass-api.de/api/interpreter"):
                    r.fulfill(status=503 if fail[0] else 200, content_type="application/json", body=json.dumps(fixture), headers={"Access-Control-Allow-Origin": "*"})
                else: r.abort()
            page.route("**/*", route)
            page.add_init_script("localStorage.setItem('fos-stage-prompt-seen-v1','1')")
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(BASE + "/district-mapping-academy.html")
            page.locator("#load").click()
            expect(page.locator("#district")).to_contain_text("Franktown")
            expect(page.locator("#street-list button")).to_have_count(5)
            page.locator("#search").fill("Elm")
            expect(page.locator("#street-list button")).to_have_count(1)
            page.locator("#street-list button").click()
            page.locator("#zoom-in").click()
            assert page.locator("#map").evaluate("(c)=>c.width>0&&c.height>0")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            page.locator("#practice").click()
            page.locator("#start").click()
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
            assert not errors, errors
            page.close()
            print(f"{width}px: learn, practice, test, timeout, cache, error fallback and layout passed")
        browser.close()
finally:
    server.terminate()
    server.wait()
