"""Exercise every dated preset and graph view in a Chromium browser."""
import argparse
import functools
import json
import os
import shutil
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(base, chrome=None, captures=None):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome, headless=True)
        context = browser.new_context(viewport={"width":1440,"height":960}, accept_downloads=True)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("response", lambda resp: errors.append(str(resp.status)+" "+resp.url) if resp.status>=400 else None)
        page.goto(base)
        page.locator("#chart svg").wait_for()
        page.evaluate("document.fonts.ready")
        assert page.locator("#readings strong").all_text_contents() == ["0.66","6.82","92.52"]
        assert page.locator("#experiments-table tr").count() == 10
        if captures:
            captures.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=captures/"desktop.png")
        catalog = page.evaluate("BioCatalog.map(e=>({id:e.id,p:e.presets.map(p=>p.id),views:Object.keys(e.views)}))")
        presets = views = 0
        for entry in catalog:
            page.goto(base+"#"+entry["id"])
            page.wait_for_function("id=>location.hash==='#'+id && document.querySelector('#preset-select option')?.value===BioCatalog.find(e=>e.id===id).presets[0].id",arg=entry["id"])
            for preset in entry["p"]:
                page.select_option("#preset-select",preset)
                page.locator("#chart svg").wait_for()
                assert page.locator("#readings strong").count() > 0
                presets += 1
            for view in entry["views"]:
                if entry["id"]=="s-curve":
                    page.locator('#curve-tabs [data-view="'+view+'"]').click()
                elif len(entry["views"])>1:
                    page.select_option("#view-select",view)
                page.locator("#chart svg").wait_for()
                assert page.locator("#chart path,#chart rect").count() > 0
                views += 1

        page.goto(base+"#s-curve")
        page.locator("#p-tmg").focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("location.hash.includes('tmg=10.1')")
        context.grant_permissions(["clipboard-read","clipboard-write"])
        page.click("#share")
        assert page.evaluate("navigator.clipboard.readText()") == page.url
        page.reload()
        assert page.input_value("#p-tmg") == "10.1"
        page.click("#reset")
        assert page.input_value("#p-tmg") == "10"
        page.click('[data-view="space"]')
        if captures:
            page.screenshot(path=captures/"space.png")
        before = page.locator("#chart svg").inner_html()
        page.click("#rotate-r")
        assert page.locator("#chart svg").inner_html()!=before
        box = page.locator("#chart svg").bounding_box()
        page.mouse.move(box["x"]+box["width"]*.5,box["y"]+box["height"]*.5)
        page.mouse.down()
        page.mouse.move(box["x"]+box["width"]*.7,box["y"]+box["height"]*.5,steps=4)
        page.mouse.up()
        assert "angle=" in page.url
        page.click("#sweep")
        page.wait_for_function("Number(document.getElementById('p-tmg').value)>10.2")
        page.click("#sweep")
        assert page.locator("#sweep").get_attribute("aria-pressed") == "false"
        page.click("#method-link")
        with page.expect_download() as event:
            page.click("#export")
        with open(event.value.path(),encoding="utf8") as f:
            exported=json.load(f)
        assert exported["view"]=="space" and exported["figure"]["space"]["roots"]
        for link in ["experiments/lac_equilibria.py","experiments/lac_equilibria.m","experiments/reference_runs.py","data/observations.json"]:
            assert page.request.get(base+link).status == 200
        page.fill("#search","Nov 13")
        assert page.locator("#experiments-table a").count()==1
        page.locator("#experiments-table a").click()
        page.wait_for_function("document.getElementById('preset-select').value==='nov13'")
        assert page.input_value("#preset-select") == "nov13"
        assert page.locator("h1").evaluate("e=>e===document.activeElement")
        assert page.input_value("#view-select") == "pooled"
        page.fill("#search","unmatched-query")
        assert page.locator("#empty").is_visible()
        page.click("#clear-filters")
        page.locator('#filters button[data-family="Enzyme kinetics"]').click()
        assert page.locator("#experiments-table tr").count()==2
        page.locator("#meeting-jump").select_option("#histograms?preset=dec03")
        page.wait_for_function("document.getElementById('preset-select').value==='dec03'")
        assert "12,120" in page.locator("#readings").inner_text()
        page.locator("#meeting-jump").select_option("#feedback?preset=oct23")
        page.wait_for_function("document.getElementById('preset-select').value==='oct23'")
        plot = page.locator("#chart svg")
        plot.click(position={"x":120,"y":120})
        assert float(page.input_value("#p-x0"))!=1
        page.locator('#filters button[data-family="All"]').click()
        page.goto(base+"#s-curve")
        for width,height in [(320,760),(390,844),(768,1024),(1440,960)]:
            page.set_viewport_size({"width":width,"height":height})
            page.wait_for_function("document.documentElement.scrollWidth<=innerWidth")
            if captures and width==390:
                page.screenshot(path=captures/"mobile.png",full_page=True)
        page.set_viewport_size({"width":390,"height":844})
        for entry in catalog:
            for preset in entry["p"]:
                page.select_option("#meeting-jump","#"+entry["id"]+"?preset="+preset)
                page.wait_for_function("id=>document.getElementById('preset-select').value===id",arg=preset)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),preset
                assert page.locator("#chart svg").is_visible()
        page.goto(base+"#s-curve")
        page.wait_for_function("document.getElementById('preset-select').value==='nov23'")
        page.emulate_media(reduced_motion="reduce")
        page.click("#sweep")
        assert page.locator("#sweep").get_attribute("aria-pressed")=="false"
        assert float(page.input_value("#p-tmg"))==12
        assert not errors, errors
        print(f"{len(catalog)} experiments, {presets} dated presets, {views} graph views, 4 viewport widths; routing, export, keyboard, 3D drag, playback and reduced motion passed.")
        browser.close()


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url",help="Test an existing deployment, including its path prefix.")
    parser.add_argument("--chrome",help="Chromium executable. Defaults to Chrome if found, then Playwright Chromium.")
    parser.add_argument("--captures",type=Path)
    args=parser.parse_args()
    chrome=args.chrome or shutil.which("google-chrome") or shutil.which("chromium")
    if not chrome and os.name=="nt":
        found=Path(os.environ.get("PROGRAMFILES","."))/"Google/Chrome/Application/chrome.exe"
        chrome=str(found) if found.exists() else None
    if args.base_url:
        check(args.base_url.rstrip("/")+"/",chrome,args.captures)
    else:
        handler=functools.partial(QuietHandler,directory=str(ROOT))
        with ThreadingHTTPServer(("127.0.0.1",0),handler) as server:
            threading.Thread(target=server.serve_forever,daemon=True).start()
            try:
                check(f"http://127.0.0.1:{server.server_port}/",chrome,args.captures)
            finally:
                server.shutdown()
