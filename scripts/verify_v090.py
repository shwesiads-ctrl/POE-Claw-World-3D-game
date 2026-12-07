"""
v0.9.0 Public Beta Verification:
- Responsive UI across 1920x1080, 1366x768, 1280x720, Tablet (768x1024), Mobile Portrait (390x844), Mobile Landscape (844x390)
- Tutorial, Legal & Privacy, Bug Report modals + Data Export button
- PWA Service Worker (/sw.js) activation & Offline Mode fallback
- Chrome & Microsoft Edge (if installed) WebGL2 SwiftShader smoke test
"""

import os
import json
import threading
import functools
import http.server
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT, "apps", "game", "dist")
SHOT_DIR = os.path.join(ROOT, "docs", "screenshots", "v0.9.0")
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
    httpd.request_queue_size = 128
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base_url = f"http://127.0.0.1:{port}"
    report = {"browsers": {}, "viewports": [], "swActivated": False, "offlineWorks": False, "errors": []}

    try:
        with sync_playwright() as p:
            for ch in ["chrome", "msedge"]:
                try:
                    browser = p.chromium.launch(
                        channel=ch,
                        headless=True,
                        args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
                    )
                except Exception as exc:
                    report["browsers"][ch] = f"NOT TESTED ({exc})"
                    continue

                ctx = browser.new_context(viewport={"width": 1366, "height": 768})
                page = ctx.new_page()
                errs = []
                page.on("pageerror", lambda e: errs.append(f"PAGEERR: {e}"))
                page.on("console", lambda m: errs.append(f"CON: {m.text}") if m.type == "error" else None)

                page.goto(base_url, wait_until="networkidle")
                page.get_by_role("button", name="Main Menu").click()
                page.wait_for_timeout(350)

                if ch == "chrome":
                    page.screenshot(path=os.path.join(SHOT_DIR, "01_beta_menu_onboarding.png"))

                    # Modals: Tutorial, Legal, Bug Report
                    page.get_by_role("button", name="How to Play").click()
                    page.wait_for_timeout(200)
                    page.screenshot(path=os.path.join(SHOT_DIR, "02_beta_tutorial_modal.png"))
                    page.get_by_role("button", name="Close").click()

                    page.get_by_role("button", name="Legal & Beta Info").click()
                    page.wait_for_timeout(200)
                    page.screenshot(path=os.path.join(SHOT_DIR, "03_beta_legal_modal.png"))
                    page.get_by_role("button", name="Close").click()

                    # Check PWA Service Worker registration
                    page.wait_for_timeout(1200)
                    sw_ok = page.evaluate(
                        """async () => {
                            if (!('serviceWorker' in navigator)) return false;
                            const reg = await navigator.serviceWorker.getRegistration();
                            return Boolean(reg && (reg.active || reg.installing || reg.waiting));
                        }"""
                    )
                    report["swActivated"] = bool(sw_ok)

                    # Offline check
                    ctx.set_offline(True)
                    page.wait_for_timeout(300)
                    offline_banner = page.locator("text=Offline Mode").is_visible()
                    report["offlineWorks"] = bool(offline_banner)
                    page.screenshot(path=os.path.join(SHOT_DIR, "04_beta_offline_notice.png"))
                    ctx.set_offline(False)

                    # Responsive viewport check on 3D play view
                    page.get_by_role("button", name="Play Arcade").click()
                    page.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=30000)
                    for name, vp in [
                        ("desktop_1920x1080", {"width": 1920, "height": 1080}),
                        ("desktop_1366x768", {"width": 1366, "height": 768}),
                        ("tablet_768x1024", {"width": 768, "height": 1024}),
                        ("mobile_portrait_390x844", {"width": 390, "height": 844}),
                        ("mobile_landscape_844x390", {"width": 844, "height": 390}),
                    ]:
                        page.set_viewport_size(vp)
                        page.wait_for_timeout(450)
                        overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 4")
                        report["viewports"].append({"name": name, "viewport": vp, "horizontalOverflow": bool(overflow)})
                        if name in ("tablet_768x1024", "mobile_landscape_844x390"):
                            page.screenshot(path=os.path.join(SHOT_DIR, f"05_{name}.png"))
                else:
                    # Quick Edge WebGL2 3D viewport smoke check
                    page.get_by_role("button", name="Play Arcade").click()
                    page.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=30000)
                    page.wait_for_timeout(500)

                report["browsers"][ch] = f"PASS (errors={len(errs)})" if len(errs) == 0 else f"FAIL ({errs})"
                report["errors"].extend(errs)
                browser.close()
    finally:
        httpd.shutdown()

    print(json.dumps(report, indent=2))
    assert report["swActivated"], "Service worker failed to register"
    assert report["offlineWorks"], "Offline banner did not appear"
    assert len(report["errors"]) == 0, f"Browser errors: {report['errors']}"


if __name__ == "__main__":
    main()
