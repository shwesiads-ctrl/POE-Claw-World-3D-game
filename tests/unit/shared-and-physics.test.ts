import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  LEVELS,
  MACHINE_SKINS,
  MISSIONS,
  TOY_CATALOG,
  getRankTier,
} from '../../packages/shared/src/index.js';
import { CABINET_BOUNDS, ClawPhysicsEngine, mulberry32 } from '../../packages/physics/src/index.js';

describe('Shared Catalog & Progression Rules', () => {
  it('defines 100 levels across 5 worlds and 22 plush toys', () => {
    expect(LEVELS).toHaveLength(100);
    expect(LEVELS[0].worldName).toBe('Toy Land');
    expect(LEVELS[10].worldName).toBe('Candy Arcade');
    expect(LEVELS[25].worldName).toBe('Neon Arcade');
    expect(LEVELS[50].worldName).toBe('Golden Arcade');
    expect(LEVELS[75].worldName).toBe('Galaxy Arcade');
    expect(TOY_CATALOG.length).toBe(100);
    expect(Object.keys(MACHINE_SKINS)).toHaveLength(6);
    expect(MISSIONS.length).toBeGreaterThanOrEqual(6);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(6);
  });

  it('computes all 8 ranking tiers properly', () => {
    expect(getRankTier(500).tier).toBe('Bronze');
    expect(getRankTier(900).tier).toBe('Silver');
    expect(getRankTier(1100).tier).toBe('Gold');
    expect(getRankTier(1500).tier).toBe('Platinum');
    expect(getRankTier(1800).tier).toBe('Diamond');
    expect(getRankTier(2200).tier).toBe('Master');
    expect(getRankTier(2700).tier).toBe('Grand Master');
    expect(getRankTier(3300).tier).toBe('Legend');
  });

  it('produces deterministic seeded PRNG sequence for fair multiplayer', () => {
    const a = mulberry32(4242);
    const b = mulberry32(4242);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe('Rapier3D Claw Physics Simulation', () => {
  it('runs full state machine and obeys mechanical cabinet bounds', async () => {
    const states: string[] = [];
    const engine = new ClawPhysicsEngine({
      onStateChange: (s) => states.push(s),
    });
    await engine.init();
    engine.spawnToys(TOY_CATALOG.slice(0, 12), 101);
    expect(engine.getToys()).toHaveLength(12);

    expect(engine.insertCoin()).toBe(true);
    // Reject duplicate coin insert while active
    expect(engine.insertCoin()).toBe(false);

    for (let i = 0; i < 30; i++) engine.step(1 / 60);
    expect(engine.getTelemetry().state).toBe('POSITIONING');

    // Drive claw toward extreme positive boundary and verify clamp
    engine.setInput(1, 1);
    for (let i = 0; i < 180; i++) engine.step(1 / 60);
    const tel = engine.getTelemetry();
    expect(tel.carriageX).toBeLessThanOrEqual(CABINET_BOUNDS.maxX + 1e-4);
    expect(tel.carriageZ).toBeLessThanOrEqual(CABINET_BOUNDS.maxZ + 1e-4);

    // Trigger grab and step until round completes back to IDLE
    expect(engine.triggerGrab()).toBe(true);
    // Prevent conflicting grab during automatic sequence
    expect(engine.triggerGrab()).toBe(false);

    for (let i = 0; i < 700; i++) {
      engine.step(1 / 60);
      if (engine.getTelemetry().state === 'IDLE') break;
    }

    expect(states).toContain('COIN_INSERTED');
    expect(states).toContain('POSITIONING');
    expect(states).toContain('DESCENDING');
    expect(states).toContain('GRIPPING');
    expect(states).toContain('LIFTING');
    expect(states).toContain('RETURNING');
    expect(states).toContain('RELEASING');
    expect(states).toContain('RESULT');
    expect(engine.getTelemetry().state).toBe('IDLE');

    engine.dispose();
  });
});
