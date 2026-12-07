import { afterEach, expect, it, vi } from 'vitest';
import { ArcadeAudioEngine } from '../../packages/game-engine/src/audio.js';
import { advanceGameTime } from '../../packages/game-engine/src/timing.js';
import { ClawPhysicsEngine } from '../../packages/physics/src/index.js';

afterEach(() => vi.unstubAllGlobals());

it('keeps the countdown in real time when rendering only twice per second', async () => {
  const engine = new ClawPhysicsEngine(); await engine.init();
  engine.insertCoin();
  for (let i = 0; i < 4; i++) advanceGameTime(0.5, (dt) => engine.step(dt));
  expect(engine.getTelemetry().timeRemaining).toBeCloseTo(28.35, 1);
  engine.dispose();
});

it('does not start a delayed motor loop after it is stopped or disposed', async () => {
  const sources: Array<{ start: ReturnType<typeof vi.fn> }> = [];
  let resolveFetch!: (response: unknown) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { resolveFetch = resolve; })));
  class Context {
    state = 'running'; currentTime = 0; destination = {};
    createGain() { return { gain: { value: 0, setTargetAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }; }
    createBufferSource() {
      const source = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn() };
      sources.push(source); return source;
    }
    async decodeAudioData() { return {}; }
    async close() {}
  }
  vi.stubGlobal('window', { AudioContext: Context });
  const audio = new ArcadeAudioEngine();
  const pending = audio.setLoopActive('motor_move', true);
  await audio.setLoopActive('motor_move', false);
  resolveFetch({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
  await pending;
  expect(sources).toHaveLength(0);
  await audio.setLoopActive('motor_move', true);
  expect(sources).toHaveLength(1);
  audio.dispose();
  await audio.setLoopActive('motor_move', true);
  expect(sources).toHaveLength(1);
});
