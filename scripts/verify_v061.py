"""
Verify v0.6.1 Performance (Ultra Low / Low / Med / High draw calls & triangles),
Top View Roof Cutaway, Redesigned Settings (EN/MY), and capture screenshots in docs/screenshots/v0.6.1/.
"""

import os
import json
import threading
import functools
import http.server
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT, "apps", "game", "dist")
SHOT_DIR = os.path.join(ROOT, "docs", "screenshots", "v0.6.1")
os.makedirs(SHOT_DIR, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".glb": "model/gltf-binary",
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".css": "text/css",
        ".webmanifest": "application/manifest+json",
    }

    def log_message(self, format, *args):
        pass


def main():
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=DIST_DIR))
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base_url = f"http://127.0.0.1:{port}"

    errors = []
    benchmarks = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
            )
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("pageerror", lambda e: errors.append(f"PAGEERR: {e}"))
            page.on("console", lambda m: errors.append(f"CONSOLE: {m.text}") if m.type == "error" else None)

            page.goto(base_url, wait_until="networkidle")
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(SHOT_DIR, "01_splash_v061.png"))

            page.get_by_role("button", name="Main Menu").click()
            page.wait_for_timeout(350)
            page.screenshot(path=os.path.join(SHOT_DIR, "02_main_menu_v061.png"))

            # Verify Redesigned Settings & Myanmar language switch
            page.get_by_role("button", name="Settings").click()
            page.wait_for_timeout(250)
            page.get_by_role("button", name="Language").click()
            page.get_by_role("button", name="မြန်မာ (Myanmar)").click()
            page.wait_for_timeout(200)
            myanmar_ok = "ဆက်တင်များ" in page.inner_text("body")
            page.get_by_role("button", name="English").click()
            page.get_by_role("button", name="Diagnostics").click()
            page.wait_for_timeout(250)
            page.screenshot(path=os.path.join(SHOT_DIR, "03_settings_v061.png"))
            page.get_by_role("button", name="← Main Menu").click()

            # Enter Play
            page.get_by_role("button", name="Play Arcade").click()
            page.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=30000)
            page.wait_for_timeout(1000)

            # Capture Front & Top View (with roof cutaway!)
            page.evaluate("window.__POE_DEBUG__.setCamera('front')")
            page.wait_for_timeout(700)
            page.screenshot(path=os.path.join(SHOT_DIR, "04_gameplay_front_v061.png"))

            page.evaluate("window.__POE_DEBUG__.setCamera('top')")
            page.wait_for_timeout(800)
            page.screenshot(path=os.path.join(SHOT_DIR, "05_top_view_cutaway_v061.png"))

            page.evaluate("window.__POE_DEBUG__.setCamera('front')")
            for q in ["ultra_low", "low", "medium", "high"]:
                page.evaluate(f"window.__POE_DEBUG__.engine.setQuality('{q}')")
                page.wait_for_timeout(1200)
                m = page.evaluate("window.__POE_DEBUG__.getMetrics()")
                benchmarks.append({"quality": q, **m})

            # Mobile viewport check
            m_page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
            m_page.goto(base_url, wait_until="networkidle")
            m_page.get_by_role("button", name="Play Arcade").click()
            m_page.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=30000)
            m_page.wait_for_timeout(800)
            m_page.screenshot(path=os.path.join(SHOT_DIR, "06_mobile_v061.png"))
            browser.close()
    finally:
        httpd.shutdown()

    print(json.dumps({"myanmar_i18n": myanmar_ok, "errors": errors, "benchmarks": benchmarks}, indent=2))
    if errors or not myanmar_ok:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
