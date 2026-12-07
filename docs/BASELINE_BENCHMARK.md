# STAGE 0 — v0.6.0 Baseline Benchmark Record

Recorded on `v0.6.0-baseline` using headless Chrome v158 (`--use-gl=angle --use-angle=swiftshader`) at `1280×720`:

- **Low (`1.0 × 0.85`, shadows off)**: `138` draw calls, `83,860` triangles, `5 FPS` (`194.5 ms/frame`, SwiftShader CPU).
- **Medium (`1.25 × 1.0`, 512px PCFSoft shadows)**: `264` draw calls, `165,016` triangles, `1 FPS` (`708.3 ms/frame`, SwiftShader CPU).
- **High (`1.75 × 1.0`, 1024px PCFSoft shadows)**: `264` draw calls, `165,016` triangles, `1 FPS` (`716.7 ms/frame`, SwiftShader CPU).
- **Physical Intel HD/UHD GPU**: **NOT TESTED** in headless environment.
- **Reference User Screenshot**: ~21 FPS observed on Medium.
