"""
v0.6.2 Multiplayer Quality Gate:
Launches TWO independent Chromium browser contexts (Player 1 & Player 2) against the live
Node.js + Socket.IO server and built game frontend, verifying registration, room creation,
room joining, ready-up, synchronized match start, and live 1v1 gameplay!
"""

import os
import sys
import time
import json
import threading
import functools
import http.server
import urllib.request
import subprocess
import socket
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIST_DIR = os.path.join(ROOT, "apps", "game", "dist")
SHOT_DIR = os.path.join(ROOT, "docs", "screenshots", "v0.6.2")
os.makedirs(SHOT_DIR, exist_ok=True)


class ProxyStaticHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".glb": "model/gltf-binary",
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".css": "text/css",
        ".webmanifest": "application/manifest+json",
    }

    def _proxy(self, method: str):
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else None
        req = urllib.request.Request(
            f"http://127.0.0.1:3001{self.path}",
            data=body,
            method=method,
            headers={k: v for k, v in self.headers.items() if k.lower() != "host"},
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = resp.read()
                self.send_response(resp.status)
                for k, v in resp.headers.items():
                    if k.lower() not in ("transfer-encoding", "content-encoding"):
                        self.send_header(k, v)
                self.end_headers()
                self.wfile.write(data)
        except urllib.error.HTTPError as e:
            data = e.read()
            self.send_response(e.code)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self._proxy("GET")
        return super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            return self._proxy("POST")
        self.send_error(405)

    def log_message(self, format, *args):
        pass


class PooledHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    request_queue_size = 128


def main():
    with socket.socket() as port_probe:
        port_probe.bind(('127.0.0.1', 0))
        backend_port = port_probe.getsockname()[1]
    env = {
        **os.environ,
        "PORT": str(backend_port),
        "NODE_ENV": "development",
        "SQLITE_PATH": ":memory:",
        "NO_LISTEN": "0",
        "CORS_ORIGINS": "*",
        "SERVE_STATIC": "1",
    }
    srv_proc = subprocess.Popen(
        ["node", "apps/server/dist/index.js"],
        cwd=ROOT,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    for _ in range(30):
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{backend_port}/api/health", timeout=1)
            break
        except Exception:
            time.sleep(0.3)

    httpd = PooledHTTPServer(("127.0.0.1", 0), functools.partial(ProxyStaticHandler, directory=DIST_DIR))
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base_url = f"http://127.0.0.1:{backend_port}"

    errors = []
    room_code = ""
    p1_sync = False
    p2_sync = False
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
            )
            ctx1 = browser.new_context(viewport={"width": 1280, "height": 720})
            ctx2 = browser.new_context(viewport={"width": 1280, "height": 720})
            p1 = ctx1.new_page()
            p2 = ctx2.new_page()
            p1.on("pageerror", lambda e: errors.append(f"P1_ERR: {e}"))
            p2.on("pageerror", lambda e: errors.append(f"P2_ERR: {e}"))
            p1.on('console', lambda m: errors.append('P1 console: ' + m.text) if m.type == 'error' else None)

            # Register Player 1
            p1.goto(base_url, wait_until="networkidle")
            p1.get_by_role("button", name="Main Menu").click()
            p1.get_by_role("button", name="Player Profile").click()
            p1.get_by_role("button", name="Register").click()
            p1.get_by_placeholder("Username").fill("E2E_Alpha")
            p1.get_by_placeholder("Email").fill("alpha@e2e.local")
            p1.get_by_placeholder("Password (8+ chars)").fill("AlphaPass123")
            p1.get_by_role("button", name="Create Account & Migrate Guest Save").click()
            p1.wait_for_timeout(500)

            # Register Player 2
            p2.goto(base_url, wait_until="networkidle")
            p2.get_by_role("button", name="Main Menu").click()
            p2.get_by_role("button", name="Player Profile").click()
            p2.get_by_role("button", name="Register").click()
            p2.get_by_placeholder("Username").fill("E2E_Beta")
            p2.get_by_placeholder("Email").fill("beta@e2e.local")
            p2.get_by_placeholder("Password (8+ chars)").fill("BetaPass123")
            p2.get_by_role("button", name="Create Account & Migrate Guest Save").click()
            p2.wait_for_timeout(500)

            # Player 1 creates Private Room
            p1.get_by_role("button", name="← Main Menu").click()
            p1.get_by_role("button", name="Challenge Arena").click()
            p1.get_by_role("button", name="Private Room").click()
            p1.wait_for_timeout(700)
            hdr_text = p1.locator("h2").inner_text()
            room_code = hdr_text.split("Room ")[-1].strip()

            # Player 2 joins Room Code
            p2.get_by_role("button", name="← Main Menu").click()
            p2.get_by_role("button", name="Challenge Arena").click()
            p2.get_by_placeholder("ROOM CODE").fill(room_code)
            p2.get_by_role("button", name="Join", exact=True).click()
            p2.wait_for_timeout(700)
            p1.screenshot(path=os.path.join(SHOT_DIR, "01_mp_lobby_two_players.png"))

            # Both Ready Up -> Synchronized Match Start!
            p1.get_by_role("button", name="Ready Up").click()
            p2.get_by_role("button", name="Ready Up").click()
            try:
                p1.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=15000)
                p2.wait_for_function("() => Boolean(window.__POE_DEBUG__)", timeout=15000)
            except Exception:
                print("P1 BODY AT TIMEOUT:", p1.inner_text("body")[:400])
                print("P2 BODY AT TIMEOUT:", p2.inner_text("body")[:400])
                raise
            p1.wait_for_timeout(900)
            p2.wait_for_timeout(900)

            p1_sync = "1v1 LIVE" in p1.inner_text("body") and "E2E_Beta" in p1.inner_text("body")
            p2_sync = "1v1 LIVE" in p2.inner_text("body") and "E2E_Alpha" in p2.inner_text("body")
            p1.screenshot(path=os.path.join(SHOT_DIR, "02_mp_match_live_p1.png"))
            p2.screenshot(path=os.path.join(SHOT_DIR, "03_mp_match_live_p2.png"))

            # Exercise all three attempts, authoritative finish, and rematch UI.
            for attempt in range(3):
                for page in [p1, p2]:
                    page.get_by_role('button', name='INSERT COIN · 10').click()
                    page.wait_for_function("() => window.__POE_DEBUG__.physics.getTelemetry().state === 'POSITIONING'", timeout=15000)
                    assert page.evaluate('window.__POE_DEBUG__.physics.getTelemetry().timeRemaining') <= 25
                    page.keyboard.press('Space')
                    page.evaluate("""() => {
                        const physics = window.__POE_DEBUG__.physics;
                        for (let i = 0; i < 1000; i++) {
                            physics.step(1 / 60);
                            if (physics.getTelemetry().state === 'IDLE') break;
                        }
                    }""")
                    if attempt < 2 or page == p1:
                        page.get_by_role('button', name='Play Again', exact=True).click()
            p1.wait_for_function("() => document.body.innerText.includes('1v1 FINISHED')", timeout=15000)
            p2.wait_for_function("() => document.body.innerText.includes('1v1 FINISHED')", timeout=15000)
            p2.get_by_role('button', name='Play Again', exact=True).click()
            p1.get_by_role('button', name='Match Results / Rematch').click()
            p1.get_by_role('button', name='Rematch', exact=True).click()
            p1.wait_for_function("() => document.body.innerText.includes('Status: waiting')")
            p2.wait_for_function("() => document.body.innerText.includes('Status: waiting')")
            p1.get_by_role('button', name='Ready Up').click()
            p2.get_by_role('button', name='Ready Up').click()
            p1.wait_for_function('() => Boolean(window.__POE_DEBUG__)', timeout=15000)
            p2.wait_for_function('() => Boolean(window.__POE_DEBUG__)', timeout=15000)

            browser.close()
    finally:
        httpd.shutdown()
        srv_proc.terminate()
        srv_proc.wait(timeout=5)

    out = {"room_code": room_code, "p1_sync": p1_sync, "p2_sync": p2_sync, "errors": errors}
    print(json.dumps(out, indent=2))
    if errors or not p1_sync or not p2_sync:
        sys.exit(1)


if __name__ == "__main__":
    main()
