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


def open_preset(page, base, entry, preset):
    page.goto(base + "#" + entry + "?preset=" + preset)
    page.wait_for_function("p=>document.getElementById('preset-select').value===p", arg=preset)
    page.locator("#chart svg").wait_for()


def check_axis_spacing(page):
    metrics = page.locator("#chart svg").evaluate(
        """svg=>{
      const bounds=svg.getBoundingClientRect();
      const boxes=s=>Array.from(svg.querySelectorAll(s),e=>e.getBoundingClientRect());
      const overlap=(a,b)=>a.top<b.bottom && b.top<a.bottom;
      const gaps=boxes('.tick-y').flatMap(t=>boxes('.axis-y').filter(a=>overlap(a,t)).map(a=>t.left-a.right));
      const ticks=boxes('.tick-y, .tick-x, .axis-x, .axis-y');
      return {gap:Math.min(...gaps,999),inside:ticks.every(t=>t.left>=bounds.left-.6 && t.right<=bounds.right+.6 && t.top>=bounds.top-.6 && t.bottom<=bounds.bottom+.6)};
    }"""
    )
    assert metrics["inside"] and metrics["gap"] >= 6, metrics
    return metrics["gap"]


def check_rail_controls(page):
    overflow = page.locator("#directory").evaluate(
        """rail => {
      const box=rail.getBoundingClientRect();
      return [...rail.querySelectorAll('.rail-head,.search,#family-filter,#meeting-jump')].filter(el=>{
        const r=el.getBoundingClientRect();
        return r.width<1 || r.left<box.left-1 || r.right>box.right+1;
      }).map(el=>el.id || el.className);
    }"""
    )
    assert not overflow, overflow


def check(base, chrome=None, captures=None):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome, headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 960}, accept_downloads=True)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on(
            "response",
            lambda resp: (
                errors.append(str(resp.status) + " " + resp.url) if resp.status >= 400 else None
            ),
        )
        page.goto(base)
        page.locator("#chart svg").wait_for()
        page.evaluate("document.fonts.ready")
        assert page.locator("#readings strong").all_text_contents() == ["0.66", "6.82", "92.52"]
        assert page.locator("#experiment-list li").count() == 10
        if captures:
            captures.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=captures / "desktop.png")
        catalog = page.evaluate(
            "BioCatalog.map(e=>({id:e.id,p:e.presets.map(p=>p.id),views:Object.keys(e.views)}))"
        )
        presets = views = 0
        for entry in catalog:
            page.goto(base + "#" + entry["id"])
            page.wait_for_function(
                "id=>location.hash==='#'+id && document.querySelector('#preset-select option')?.value===BioCatalog.find(e=>e.id===id).presets[0].id",
                arg=entry["id"],
            )
            for preset in entry["p"]:
                if len(entry["p"]) > 1:
                    page.select_option("#preset-select", preset)
                else:
                    open_preset(page, base, entry["id"], preset)
                page.locator("#chart svg").wait_for()
                assert page.locator("#readings strong").count() > 0
                presets += 1
            for view in entry["views"]:
                if entry["id"] == "s-curve":
                    page.locator('#curve-tabs [data-view="' + view + '"]').click()
                elif len(entry["views"]) > 1:
                    page.select_option("#view-select", view)
                page.locator("#chart svg").wait_for()
                assert page.locator("#chart path,#chart rect").count() > 0
                views += 1

        page.goto(base + "#s-curve")
        page.locator("#p-tmg").focus()
        page.keyboard.press("ArrowRight")
        page.wait_for_function("location.hash.includes('tmg=10.1')")
        context.grant_permissions(["clipboard-read", "clipboard-write"])
        page.click("#share")
        assert page.evaluate("navigator.clipboard.readText()") == page.url
        page.reload()
        assert page.input_value("#p-tmg") == "10.1"
        page.click("#reset")
        assert page.input_value("#p-tmg") == "10"
        page.click('[data-view="space"]')
        if captures:
            page.screenshot(path=captures / "space.png")
        before = page.locator("#chart svg").inner_html()
        page.click("#rotate-r")
        assert page.locator("#chart svg").inner_html() != before
        box = page.locator("#chart svg").bounding_box()
        page.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.5)
        page.mouse.down()
        page.mouse.move(box["x"] + box["width"] * 0.7, box["y"] + box["height"] * 0.5, steps=4)
        page.mouse.up()
        assert "angle=" in page.url
        page.click("#sweep")
        page.wait_for_function("Number(document.getElementById('p-tmg').value)>10.2")
        page.click("#sweep")
        assert page.locator("#sweep").get_attribute("aria-pressed") == "false"
        page.click("#method-link")
        with page.expect_download() as event:
            page.click("#export")
        with open(event.value.path(), encoding="utf8") as f:
            exported = json.load(f)
        assert exported["view"] == "space" and exported["figure"]["space"]["roots"]
        for link in [
            "experiments/lac_equilibria.py",
            "experiments/lac_equilibria.m",
            "experiments/plotting.py",
            "experiments/reference_runs.py",
            "data/observations.json",
        ]:
            assert page.request.get(base + link).status == 200
        page.fill("#search", "November 13")
        assert page.locator("#experiment-list a").count() == 1
        page.locator("#experiment-list a").click()
        page.wait_for_function("document.getElementById('preset-select').value==='nov13'")
        assert page.input_value("#preset-select") == "nov13"
        assert page.locator("#experiment-list a").evaluate("e=>e===document.activeElement")
        assert page.evaluate("window.scrollY") == 0
        assert page.input_value("#view-select") == "pooled"
        page.fill("#search", "unmatched-query")
        assert page.locator("#empty").is_visible()
        page.click("#clear-filters")
        page.select_option("#family-filter", "Enzyme kinetics")
        assert page.locator("#experiment-list li").count() == 2
        page.locator("#meeting-jump").select_option("#histograms?preset=dec03")
        page.wait_for_function("document.getElementById('preset-select').value==='dec03'")
        assert "12,120" in page.locator("#readings").inner_text()
        page.locator("#meeting-jump").select_option("#feedback?preset=oct23")
        page.wait_for_function("document.getElementById('preset-select').value==='oct23'")
        assert page.locator("#chart .attractor-label").all_text_contents() == [
            "Low attractor",
            "High attractor",
        ]
        assert page.locator("#chart .curve").count() == 0
        assert set(
            page.locator("#chart .map-cells rect").evaluate_all(
                "cells=>cells.map(c=>c.getAttribute('fill'))"
            )
        ) == {"#000000", "#cc1a1a"}
        box = page.locator("#chart .map-cells").bounding_box()
        page.mouse.click(box["x"] + 0.25 * box["width"], box["y"] + 0.5 * box["height"])
        assert page.input_value("#p-trace") == "on" and page.locator("#chart .curve").count() == 1
        page.select_option("#family-filter", "All")
        open_preset(page, base, "variability", "nov06")
        assert "0.276" in page.locator(".scale-bar").text_content()
        assert "0.2757" in page.locator("#cell-readout").inner_text()
        assert page.locator(".map-cells rect").count() == 80
        assert page.locator(".scale-bar stop").first.get_attribute("stop-color") == "#440154"
        assert page.locator(".scale-bar stop").last.get_attribute("stop-color") == "#fde725"
        assert page.locator(".map-cells rect").first.get_attribute("fill") == "rgb(253,231,37)"
        page.locator("#chart").focus()
        page.keyboard.press("ArrowRight")
        assert "E₀ 10" in page.locator("#cell-readout").inner_text()
        if captures:
            page.locator("#chart").blur()
            page.screenshot(path=captures / "heatmap.png")
            page.locator(".plot-panel").screenshot(path=captures / "heatmap-plot.png")
        open_preset(page, base, "feedback", "oct23")
        if captures:
            page.screenshot(path=captures / "basin.png")
            page.locator(".plot-panel").screenshot(path=captures / "basin-plot.png")
        page.select_option("#view-select", "outcomes")
        assert page.locator(".comparison-title").all_text_contents() == ["1 µM", "10 µM", "40 µM"]
        page.fill("#search", "November 20th")
        assert page.locator("#experiment-list a").count() == 1
        page.locator("#experiment-list a").click()
        assert page.input_value("#p-runs") == "50"
        assert page.locator("#preset-row").is_hidden()
        page.locator("#p-seed").press("ArrowRight")
        page.locator("#p-runs").press("ArrowLeft")
        assert page.input_value("#p-seed") == "20" and page.input_value("#p-runs") == "49"
        page.fill("#search", "")
        min_gap = 999
        for width, height in [(320, 760), (390, 844), (768, 900), (1024, 800), (1440, 960)]:
            page.set_viewport_size({"width": width, "height": height})
            page.wait_for_function("document.documentElement.scrollWidth<=innerWidth")
            for t, rho in [(0, 5), (10, 167.1), (40, 250)]:
                page.goto(base + f"#s-curve?preset=nov23-poly&tmg={t}&rho={rho}")
                page.wait_for_function(
                    "t=>document.getElementById('p-tmg')?.value===t && document.getElementById('figure-title').textContent.includes('polynomial')",
                    arg=str(t),
                )
                min_gap = min(min_gap, check_axis_spacing(page))
                if captures and width in (390, 1440) and t == 10:
                    page.locator(".plot-panel").screenshot(path=captures / f"polynomial-{width}.png")
            open_preset(page, base, "s-curve", "nov23-slice")
            for _ in range(4):
                page.wait_for_function("""() => {
                    const boxes = [...document.querySelectorAll('#chart .floor-axis')]
                        .map(e => e.getBoundingClientRect());
                    return boxes.length === 2 && boxes.every(b => b.width > 0)
                        && boxes[0].right < boxes[1].left;
                }""")
                page.locator("#rotate-r").click()
            open_preset(page, base, "feedback", "oct23")
            check_axis_spacing(page)
            open_preset(page, base, "variability", "nov06")
            check_axis_spacing(page)
            if width < 750:
                page.click("#open-index")
                assert page.locator("#index-dialog").is_visible()
                check_rail_controls(page)
                if captures and width == 390:
                    page.screenshot(path=captures / "mobile-index.png")
                page.locator('#experiment-list a[data-experiment="lactose"]').click()
                assert page.locator("#index-dialog").is_hidden()
                assert page.locator("#open-index").evaluate("e=>e===document.activeElement")
                page.click("#open-index")
                page.keyboard.press("Escape")
                assert page.locator("#index-dialog").is_hidden()
            else:
                check_rail_controls(page)
                rail = page.locator("#directory").bounding_box()
                plot = page.locator("#chart").bounding_box()
                assert rail["x"] + rail["width"] <= plot["x"]
                link = page.locator('#experiment-list a[data-experiment="lactose"]')
                link.focus()
                previous = page.locator(".rail-scroll").evaluate("e=>e.scrollTop")
                link.press("Enter")
                assert link.evaluate("e=>e===document.activeElement")
                assert page.locator(".rail-scroll").evaluate("e=>e.scrollTop") == previous
            assert page.evaluate("window.scrollY") == 0
            if captures and width == 390:
                open_preset(page, base, "s-curve", "nov23")
                page.locator("#open-index").blur()
                page.screenshot(path=captures / "mobile.png")
        page.locator('#experiment-list a[data-experiment="histograms"]').click()
        page.locator('#experiment-list a[data-experiment="enzyme"]').click()
        page.go_back()
        page.wait_for_function("document.getElementById('preset-select').value==='nov30'")
        page.go_forward()
        page.wait_for_function("document.getElementById('preset-select').value==='early-sep'")
        assert page.evaluate("window.scrollY") == 0
        page.set_viewport_size({"width": 390, "height": 844})
        open_preset(page, base, "feedback", "oct23")
        page.select_option("#view-select", "outcomes")
        page.select_option("#p-comparison", "40")
        page.wait_for_function("document.querySelector('.comparison-title')?.textContent === '40 µM'")
        assert page.locator(".comparison-title").count() == 1
        for entry in catalog:
            for preset in entry["p"]:
                open_preset(page, base, entry["id"], preset)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), preset
        open_preset(page, base, "s-curve", "nov23")
        page.emulate_media(reduced_motion="reduce")
        page.click("#sweep")
        assert page.locator("#sweep").get_attribute("aria-pressed") == "false"
        assert float(page.input_value("#p-tmg")) == 12
        assert not errors, errors
        print(
            f"{len(catalog)} experiments, {presets} dated presets, {views} graph views, 5 viewport widths; navigation, cell inspection, export, 3D rotation and playback passed. Minimum polynomial axis gap {min_gap:.1f} px."
        )
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", help="Test an existing deployment, including its path prefix.")
    parser.add_argument(
        "--chrome", help="Chromium executable. Defaults to Chrome if found, then Playwright Chromium."
    )
    parser.add_argument("--captures", type=Path)
    args = parser.parse_args()
    chrome = args.chrome or shutil.which("google-chrome") or shutil.which("chromium")
    if not chrome and os.name == "nt":
        found = Path(os.environ.get("PROGRAMFILES", ".")) / "Google/Chrome/Application/chrome.exe"
        chrome = str(found) if found.exists() else None
    if args.base_url:
        check(args.base_url.rstrip("/") + "/", chrome, args.captures)
    else:
        handler = functools.partial(QuietHandler, directory=str(ROOT))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                check(f"http://127.0.0.1:{server.server_port}/", chrome, args.captures)
            finally:
                server.shutdown()
