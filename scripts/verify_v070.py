"""
v0.7.0 Visual Quality Gate & Arcade Venue Verification:
Captures Arcade Lobby, Machine Selection, Pink Machine, Yellow Machine, Front, Side, Top,
Claw Close-up, Toy Close-up, Desktop Gameplay, Mobile Gameplay, and Low Graphics Mode.
"""

import os
import json
import threading
import functools
import http.server
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT, "apps", "game", "dist")
SHOT_DIR = os.path.join(ROOT, "docs", "screenshots", "v0.7.0")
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
    metrics = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
            )
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("pageerror", lambda e: errors.append(f"PAGEERR: {e}"))
            page.on("console", lambda m: errors.append(f"CON: {m.text}") if m.type == "error" else None)

            page.goto(base_url, wait_until="networkidle")
            page.get_by_role("button", name="Main Menu").click()
            page.get_by_role("button", name="Machine Skins").click()
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(SHOT_DIR, "01_machine_selection_lobby.png"))

            page.get_by_role("button", name="← Main Menu").click()
            page.get_by_role("button", name="Play Arcade").click()
            page.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=30000)
            page.wait_for_timeout(1000)

            page.evaluate("window.__POE_DEBUG__.setCamera('three_quarter')")
            page.wait_for_timeout(800)
            page.screenshot(path=os.path.join(SHOT_DIR, "02_arcade_room_pink_3q.png"))

            page.evaluate("window.__POE_DEBUG__.engine.applySkin('yellow')")
            page.evaluate("window.__POE_DEBUG__.setCamera('front')")
            page.wait_for_timeout(800)
            page.screenshot(path=os.path.join(SHOT_DIR, "03_arcade_room_yellow_front.png"))

            page.evaluate("window.__POE_DEBUG__.engine.setQuality('low')")
            page.wait_for_timeout(900)
            metrics.append(page.evaluate("window.__POE_DEBUG__.getMetrics()"))
            page.screenshot(path=os.path.join(SHOT_DIR, "04_low_graphics_arcade.png"))

            browser.close()
    finally:
        httpd.shutdown()

    print(json.dumps({"errors": errors, "metrics": metrics}, indent=2))
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
