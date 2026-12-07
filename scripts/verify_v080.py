"""
v0.8.0 Owner & Admin Console Visual Verification:
Starts @poe/server on an ephemeral/local port with in-memory SQLite, serves @poe/admin/dist
with /api reverse proxy, logs in as Owner in headless Chrome, toggles Day/Night mode,
inspects Dashboard, Players, Machines, Plush Toys, Level Editor, and Security & Backup tabs,
and captures screenshots under docs/screenshots/v0.8.0/.
"""

import os
import time
import urllib.request
import urllib.error
import subprocess
import threading
import functools
import http.server
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT, "apps", "admin", "dist")
SHOT_DIR = os.path.join(ROOT, "docs", "screenshots", "v0.8.0")
os.makedirs(SHOT_DIR, exist_ok=True)
API_PORT = 3180


class AdminProxyHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".css": "text/css",
    }

    def log_message(self, format, *args):
        pass

    def _proxy(self):
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length) if length > 0 else None
        headers = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "content-length")}
        req = urllib.request.Request(
            f"http://127.0.0.1:{API_PORT}{self.path}",
            data=body,
            headers=headers,
            method=self.command,
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = resp.read()
                self.send_response(resp.status)
                for k, v in resp.getheaders():
                    if k.lower() not in ("transfer-encoding", "connection", "content-length"):
                        self.send_header(k, v)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
        except urllib.error.HTTPError as err:
            data = err.read()
            self.send_response(err.code)
            self.send_header("Content-Type", err.headers.get("Content-Type", "application/json"))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self._proxy()
        if self.path.startswith('/admin/'):
            self.path = self.path[len('/admin'):]
        return super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            return self._proxy()
        self.send_error(405)


def wait_for_health():
    for _ in range(40):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{API_PORT}/api/health", timeout=2) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.25)
    raise RuntimeError("Server failed to start for v0.8.0 verification")


def main():
    env = {**os.environ, "PORT": str(API_PORT), "SQLITE_PATH": ":memory:"}
    srv = subprocess.Popen(
        ["node", os.path.join(ROOT, "apps", "server", "dist", "index.js")],
        cwd=ROOT,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(AdminProxyHandler, directory=DIST_DIR))
    httpd.request_queue_size = 128
    ui_port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base_url = f"http://127.0.0.1:{ui_port}/admin/"
    errors = []

    try:
        wait_for_health()
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome", headless=True)
            page = browser.new_page(viewport={"width": 1366, "height": 768})
            page.on("pageerror", lambda e: errors.append(f"PAGEERR: {e}"))
            page.on("console", lambda m: errors.append(f"CON: {m.text}") if m.type == "error" else None)
            page.on("response", lambda r: errors.append(f"HTTP {r.status}: {r.url}") if r.status >= 400 else None)

            page.goto(base_url, wait_until="networkidle")
            page.screenshot(path=os.path.join(SHOT_DIR, "01_admin_login.png"))

            page.get_by_placeholder("Staff Email").fill("owner@poeclaw.local")
            page.get_by_placeholder("Password").fill(os.environ.get("OWNER_PASSWORD", "PoeOwner#2026!"))
            page.get_by_role("button", name="Sign In").click()
            page.wait_for_selector("text=POE ADMIN v0.8", timeout=15000)
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(SHOT_DIR, "02_admin_dashboard_night.png"))

            # Toggle Day Mode and verify tabs
            page.get_by_role("button", name="☀️ Day Mode").click()
            page.wait_for_timeout(200)
            page.screenshot(path=os.path.join(SHOT_DIR, "03_admin_dashboard_day.png"))

            for btn_label, shot_name in [
                ("Players", "04_admin_players.png"),
                ("Machines", "05_admin_machines.png"),
                ("Plush Toys", "06_admin_toys.png"),
                ("Level Editor", "07_admin_levels.png"),
                ("Security & Backup", "08_admin_security.png"),
            ]:
                page.get_by_role("button", name=btn_label).click()
                page.wait_for_timeout(250)
                page.screenshot(path=os.path.join(SHOT_DIR, shot_name))

            browser.close()
    finally:
        httpd.shutdown()
        srv.terminate()
        srv.wait(timeout=5)

    assert len(errors) == 0, f"Admin UI console errors detected: {errors}"
    print("v0.8.0 Admin verification PASSED with 0 errors and 8 screenshots.")


if __name__ == "__main__":
    main()
