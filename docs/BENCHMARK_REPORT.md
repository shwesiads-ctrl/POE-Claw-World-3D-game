# Benchmark & Load Report — POE Claw World 3D (`v1.0.0-rc.1`)

## 1. WebGL2 Client Rendering Metrics (`tests/e2e/full-gameplay.py`)
Measured in headless Chrome (`--use-gl=angle --use-angle=swiftshader`) at `1280×720` inside the full multi-cabinet arcade venue (`arcade-environment.glb` with 4 companion machines):

| Quality Preset | Draw Calls | Visible Triangles | CPU Render (`cpuRenderMs`) | Physics (`physicsMs`) | GPU Query (`gpuMs`) | SwiftShader FPS |
|---|---|---|---|---|---|---|
| `low` | **108** | **75,760** | `2.6 ms` | `0.5 ms` | `null` | `2` (CPU software WebGL) |
| `medium` | **208** | **147,544** | `3.9 ms` | `0.0–0.4 ms` | `null` | `1` (CPU software WebGL) |
| `high` | **208** | **147,544** | `3.8 ms` | `0.4 ms` | `null` | `1` (CPU software WebGL) |

- Earlier `v0.6.1` Stage 1 measurement on the compact `ultra_low` preset before flanking arcade cabinets was `91` draw calls (`81` Top View) / `60,792` triangles / `2.8 ms` CPU / `0.3 ms` physics / `7` SwiftShader FPS.
- **CPU + Physics Budget**: JavaScript scene submission + Rapier3D fixed-timestep physics takes **3.1–4.3 ms/frame** total.
- **Physical Intel HD/UHD GPU Hardware FPS**: **NOT TESTED** in headless container (ANGLE SwiftShader runs on CPU).

## 2. Backend & WebSocket Controlled Load Test (`tests/performance/load-test.mjs`)
Executed locally against `@poe/server` with in-memory SQLite (`RSS = 118.4 MB` at end of run):
- **HTTP Concurrent Bursts (`/api/health` & `/api/leaderboard`)**:
  - `10` concurrent requests: `39.2 ms` total, `p50 = 30.7 ms`, `p95 = 35.7 ms`, `0` errors.
  - `50` concurrent requests: `57.2 ms` total, `p50 = 51.3 ms`, `p95 = 52.1 ms`, `0` errors.
  - `100` concurrent requests: `100.8 ms` total, `p50 = 78.8 ms`, `p95 = 86.0 ms`, `0` errors.
- **Socket.IO WebSocket Bursts (`connect` + `lobby:list` -> `lobby:rooms`)**:
  - `10` concurrent sockets: `10/10` connected, `39.9 ms`, `0` errors.
  - `50` concurrent sockets: `50/50` connected, `80.2 ms`, `0` errors.
- **Multi-node horizontal scaling / production soak**: **NOT TESTED** locally (`tests/performance/load-test.mjs` covers single-process bursts up to 100 HTTP / 50 WS).
