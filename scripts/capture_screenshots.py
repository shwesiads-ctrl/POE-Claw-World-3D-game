"""
Capture mandatory Phase 1 & gameplay browser screenshots using Playwright + Chrome WebGL2.
Serves apps/game/dist directly via an in-process HTTP server for reliable startup & cleanup.
"""

import os
import threading
import functools
import http.server
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT, "apps", "game", "dist")
SHOT_DIR = os.path.join(ROOT, "docs", "screenshots")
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


def wait_for_engine(page):
    page.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=30000)
    page.wait_for_timeout(1500)


def main():
    handler = functools.partial(QuietHandler, directory=DIST_DIR)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    base_url = f"http://127.0.0.1:{port}"
    print(f"Serving dist at {base_url}")

    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                ],
            )
            page = browser.new_page(viewport={"width": 1280, "height": 760})
            page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
            page.on("console", lambda msg: errors.append(f"CONSOLE_ERR: {msg.text}") if msg.type == "error" else None)

            page.goto(base_url, wait_until="networkidle")
            page.get_by_role("button", name="Enter Arcade").click()
            wait_for_engine(page)

            # 1. Front View (Pink)
            page.evaluate("window.__POE_DEBUG__.setCamera('front')")
            page.wait_for_timeout(1000)
            page.screenshot(path=os.path.join(SHOT_DIR, "01_front_view.png"))

            # 2. Three-quarter View
            page.evaluate("window.__POE_DEBUG__.setCamera('three_quarter')")
            page.wait_for_timeout(1000)
            page.screenshot(path=os.path.join(SHOT_DIR, "02_three_quarter_view.png"))

            # 3. Side View
            page.evaluate("window.__POE_DEBUG__.setCamera('right')")
            page.wait_for_timeout(1000)
            page.screenshot(path=os.path.join(SHOT_DIR, "03_side_view.png"))

            # 4. Top View
            page.evaluate("window.__POE_DEBUG__.setCamera('top')")
            page.wait_for_timeout(1000)
            page.screenshot(path=os.path.join(SHOT_DIR, "04_top_view.png"))

            # 5. Claw Close-Up
            page.evaluate("window.__POE_DEBUG__.setCamera('closeup_claw')")
            page.wait_for_timeout(1000)
            page.screenshot(path=os.path.join(SHOT_DIR, "05_claw_closeup.png"))

            # 6. Toy Close-Up
            page.evaluate("window.__POE_DEBUG__.setCamera('closeup_toy')")
            page.wait_for_timeout(1000)
            page.screenshot(path=os.path.join(SHOT_DIR, "06_toy_closeup.png"))

            # 7. Gameplay View + Yellow Edition Skin + Active Coin Insert & Move
            page.evaluate("window.__POE_DEBUG__.setCamera('three_quarter')")
            page.evaluate("window.__POE_DEBUG__.engine.applySkin('yellow')")
            page.get_by_role("button", name="INSERT COIN · 10").click()
            page.wait_for_timeout(550)
            page.keyboard.down("d")
            page.wait_for_timeout(450)
            page.keyboard.up("d")
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(SHOT_DIR, "07_gameplay_yellow_edition.png"))

            metrics = page.evaluate("window.__POE_DEBUG__.getMetrics()")
            print("Desktop Metrics:", metrics)

            # 8. Mobile Gameplay View (390x844)
            m_page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
            m_page.on("pageerror", lambda err: errors.append(f"MOBILE_PAGEERROR: {err}"))
            m_page.goto(base_url, wait_until="networkidle")
            m_page.get_by_role("button", name="Enter Arcade").click()
            wait_for_engine(m_page)
            m_page.evaluate("window.__POE_DEBUG__.setCamera('front')")
            m_page.wait_for_timeout(950)
            m_page.screenshot(path=os.path.join(SHOT_DIR, "08_mobile_gameplay.png"))

            browser.close()
    finally:
        httpd.shutdown()

    print("Console/Page errors count:", len(errors))
    for e in errors:
        print(" ", e)


if __name__ == "__main__":
    main()
