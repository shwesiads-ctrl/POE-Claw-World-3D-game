"""
Real Chrome WebGL2 End-to-End Functional & Benchmark Verification for POE Claw World 3D v0.6.0.
"""

import os
import json
import time
import threading
import functools
import http.server
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIST_DIR = os.path.join(ROOT, "apps", "game", "dist")
SHOT_DIR = os.path.join(ROOT, "docs", "screenshots")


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
    httpd.request_queue_size = 128
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base_url = f"http://127.0.0.1:{port}"

    results = {}
    errors = []
    benchmarks = []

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
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()
            page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
            page.on("console", lambda msg: errors.append(f"CONSOLE_ERR: {msg.text}") if msg.type == "error" else None)

            # Seed legacy v0.5.0 localStorage before first boot to test migration!
            page.goto(base_url, wait_until="networkidle")
            page.evaluate("""() => {
                localStorage.clear();
                localStorage.setItem('mma-claw', JSON.stringify({ coins: 777, level: 4, xp: 350, wins: 9 }));
            }""")
            page.reload(wait_until="networkidle")

            # Verify Splash -> Main Menu -> Worlds/Levels/Collection
            page.get_by_role("button", name="Main Menu").click()
            page.wait_for_timeout(200)
            results["legacy_save_migration"] = "777" in page.inner_text("body") and "Lv.4" in page.inner_text("body")

            page.get_by_role("button", name="Toy Collection").click()
            results["collection_100_toys"] = page.locator(".arcade-card").count() == 100
            page.get_by_role("button", name="← Main Menu").click()

            page.get_by_role("button", name="100-Level Campaign").click()
            results["worlds_5"] = "World 5 — Galaxy Arcade" in page.inner_text("body")
            page.get_by_role("button", name="Open World").first.click()
            results["levels_world1"] = "Lv.10" in page.inner_text("body")

            # Enter Level 1 Gameplay
            page.locator("button.level-cell").first.click()
            page.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=30000)
            page.wait_for_timeout(1200)
            results["game_startup_and_assets"] = True

            # Capture updated unobstructed front view screenshot
            page.evaluate("window.__POE_DEBUG__.setCamera('front')")
            page.wait_for_timeout(700)
            page.screenshot(path=os.path.join(SHOT_DIR, "01_front_view.png"))

            # Coin deduction + timer + claw movement + grab sequence
            page.get_by_role("button", name="INSERT COIN · 10").click()
            page.wait_for_function(
                "() => window.__POE_DEBUG__.physics.getTelemetry().state === 'POSITIONING'",
                timeout=15000,
            )
            results["coin_deduction"] = "767" in page.inner_text("body")

            t1 = page.evaluate("window.__POE_DEBUG__.physics.getTelemetry()")
            page.keyboard.down("d")
            page.keyboard.down("w")
            page.wait_for_timeout(900)
            page.keyboard.up("d")
            page.keyboard.up("w")
            t2 = page.evaluate("window.__POE_DEBUG__.physics.getTelemetry()")
            results["claw_movement"] = (t2["carriageX"] > t1["carriageX"]) and (t2["carriageZ"] < t1["carriageZ"])
            results["timer_countdown"] = t2["timeRemaining"] < t1["timeRemaining"]

            # Trigger grab and verify state transitions back to IDLE
            page.keyboard.press("Space")
            seen_states = set()
            for _ in range(45):
                st = page.evaluate("window.__POE_DEBUG__.physics.getTelemetry().state")
                seen_states.add(st)
                if st == "IDLE" and "RELEASING" in seen_states:
                    break
                page.wait_for_timeout(450)
            results["grab_sequence"] = "DESCENDING" in seen_states and "RETURNING" in seen_states

            # Camera switching
            for cam in ["three_quarter", "top", "closeup_claw", "front"]:
                page.evaluate(f"window.__POE_DEBUG__.setCamera('{cam}')")
                page.wait_for_timeout(200)
            results["camera_switching"] = True

            # Graphics quality presets & benchmark measurements (SwiftShader software GL)
            for q in ["low", "medium", "high"]:
                page.evaluate(f"window.__POE_DEBUG__.engine.setQuality('{q}')")
                page.wait_for_timeout(1300)
                m = page.evaluate("window.__POE_DEBUG__.getMetrics()")
                benchmarks.append({"resolution": "1280x720", "quality": q, **m})
            results["graphics_settings"] = len(benchmarks) == 3

            # Reload recovery
            page.reload(wait_until="networkidle")
            page.get_by_role("button", name="Main Menu").click()
            results["reload_recovery"] = "767" in page.inner_text("body")

            # Mobile viewport check
            m_page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
            m_page.on("pageerror", lambda err: errors.append(f"MOBILE_PAGEERR: {err}"))
            m_page.goto(base_url, wait_until="networkidle")
            m_page.get_by_role("button", name="Play Arcade").click()
            m_page.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=30000)
            results["mobile_controls"] = m_page.locator(".virtual-joystick").is_visible()

            browser.close()
    finally:
        httpd.shutdown()

    results["zero_console_errors"] = len(errors) == 0
    report = {"results": results, "errors": errors, "benchmarks": benchmarks}
    print(json.dumps(report, indent=2))
    if errors or not all(results.values()):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
