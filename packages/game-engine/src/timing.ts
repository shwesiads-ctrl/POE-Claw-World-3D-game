// Render rate must not slow the claw animation/timer. Small slices retain the
// physics engine's fixed-step budget even when a GPU frame takes 0.5 seconds.
export function advanceGameTime(elapsed: number, step: (dt: number) => void): void {
  let remaining = Math.min(1, Math.max(0, elapsed));
  while (remaining > 1e-8) {
    const dt = Math.min(1 / 30, remaining);
    step(dt);
    remaining -= dt;
  }
}
