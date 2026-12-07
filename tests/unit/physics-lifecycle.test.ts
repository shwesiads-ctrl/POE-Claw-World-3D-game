import { expect, it } from 'vitest';
import { ClawPhysicsEngine } from '../../packages/physics/src/index.js';
import { TOY_CATALOG } from '../../packages/shared/src/index.js';

it('shares WASM initialization and safely cancels/double-disposes StrictMode engines', async () => {
  const abandoned = new ClawPhysicsEngine();
  const active = new ClawPhysicsEngine();
  const first = abandoned.init();
  abandoned.dispose();
  const second = active.init();
  await Promise.all([first, second, active.init()]);
  expect(() => abandoned.dispose()).not.toThrow();
  active.spawnToys(TOY_CATALOG.slice(0, 4), 42);
  expect(active.insertCoin()).toBe(true);
  for (let i = 0; i < 30; i++) active.step(1 / 60);
  expect(active.getTelemetry().state).toBe('POSITIONING');
  expect(() => { active.dispose(); active.dispose(); }).not.toThrow();
});
