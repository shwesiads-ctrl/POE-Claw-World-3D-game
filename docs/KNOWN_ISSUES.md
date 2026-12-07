# Known Issues & Scope Notes — `v1.0.0-rc.1`

1. **Physical Intel HD/UHD GPU FPS (`NOT TESTED`)**: Automated headless verification runs under ANGLE SwiftShader (CPU WebGL2 rasterizer, ~1–2 FPS on Medium/High, ~2–7 FPS on Low/Ultra Low) despite low CPU+physics time (`2.6–4.3 ms/frame`). Real integrated GPU hardware benchmarks must be recorded before removing the Release Candidate qualifier.
2. **Cross-Browser / Mobile Physical Hardware (`NOT TESTED`)**: Automated suites verified desktop Chrome & Microsoft Edge across 5 desktop/tablet/mobile viewports; Mozilla Firefox, macOS Safari, and real iOS/Android physical devices remain `NOT TESTED` here.
3. **Mobile Landscape Overlay Tightness (`844x390`)**: Fixed in follow-up: the performance badge is hidden on viewports at most 500px tall to avoid camera/control overlap.
4. **Dependency advisory fixed**: `ws` is overridden to `8.23.1`; the fresh production npm audit reports zero vulnerabilities.
5. **`gpuMs` Metric Null Under SwiftShader**: WebGL2 `EXT_disjoint_timer_query_webgl2` returns `null` under CPU SwiftShader; displays `cpuRenderMs` + `physicsMs` instead.

## Follow-up hardening (2026-12-07)

- Dockerfiles and single-origin API/WebSocket/Admin routing were repaired. Container execution remains NOT TESTED: Docker daemon is unavailable on this host.
- Offline campaign saves are unverified backups, separate from server online balances and ranks. Guest migration remains a bounded, one-time registration import; offline play is not competitive proof.
- SMTP/email delivery is not configured. Production self-service recovery returns an explicit 503 instead of claiming an email was sent. Development reset tokens expire after 30 minutes and reset revokes sessions.
- Game code loads on demand: initial JS is approximately 343 KB instead of 5.36 MB. The deferred WebGL/embedded Rapier WASM chunk is still approximately 5 MB and emits a size warning.
- Multi-instance matchmaking, Redis and MySQL are not implemented; use one Node server with SQLite.

## Gameplay feedback follow-up

Auto quality now reduces resolution under sustained low FPS and hides the decorative venue in Ultra Low. Claw/timer simulation advances independently of slow rendering, capped at one second of catch-up per rendered frame to bound stalls. Software rendering can still look choppy; physical GPU FPS remains unverified. Prize release and delayed audio loop regressions are covered by tests.
