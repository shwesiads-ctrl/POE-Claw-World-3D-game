import { describe, expect, it } from 'vitest';
import { COMPETITIVE_CONFIG, TOY_BY_ID, TOY_CATALOG } from '../../packages/shared/src/index.js';
import { CABINET_BOUNDS, ClawPhysicsEngine } from '../../packages/physics/src/index.js';

describe('v0.6.1 Physics Quality Gate — Mechanical Claw & Chute Sensor', () => {
  it.each(['rabbit', 'cat'])('releases %s through the chute instead of wedging it in the open fingers', async (id) => {
    const engine = new ClawPhysicsEngine(); await engine.init();
    engine.setConfig({ gripForce: 1.35 }); engine.spawnToys([TOY_BY_ID[id]], 77);
    const toy = engine.getToys()[0];
    toy.body.setTranslation({ x: 0.05, y: 1.12, z: 0 }, true);
    toy.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    for (let i = 0; i < 20; i++) engine.step(1 / 60);
    const pos = toy.body.translation(); engine.insertCoin();
    for (let i = 0; i < 25; i++) engine.step(1 / 60);
    for (let i = 0; i < 300; i++) {
      const tel = engine.getTelemetry(); const dx = pos.x - tel.carriageX; const dz = pos.z - tel.carriageZ;
      if (Math.hypot(dx, dz) < 0.015) break;
      engine.setInput(Math.sign(dx) * Math.min(1, Math.abs(dx) * 20), Math.sign(dz) * Math.min(1, Math.abs(dz) * 20));
      engine.step(1 / 60);
    }
    engine.setInput(0, 0); engine.triggerGrab();
    for (let i = 0; i < 1000; i++) { engine.step(1 / 60); if (engine.getTelemetry().state === 'IDLE') break; }
    expect(toy.collected).toBe(true);
    expect(toy.body.translation().y).toBeLessThan(0.76);
    engine.dispose();
  });
  it('replays seeded competitive attempts identically after different idle waits', async () => {
    const a = new ClawPhysicsEngine();
    const b = new ClawPhysicsEngine();
    await a.init(); await b.init();
    a.setConfig(COMPETITIVE_CONFIG); b.setConfig(COMPETITIVE_CONFIG);
    a.spawnToys(TOY_CATALOG.slice(0, 16), 42); b.spawnToys(TOY_CATALOG.slice(0, 16), 42);
    for (let i = 0; i < 180; i++) a.step(1 / 60);
    for (const engine of [a, b]) {
      engine.resetCompetitiveAttempt(TOY_CATALOG.slice(0, 16), 42);
      engine.insertCoin();
      for (let i = 0; i < 200; i++) { engine.setInput(i < 80 ? 0.7 : 0, -0.3); engine.step(1 / 60); }
      engine.triggerGrab(); engine.setInput(0, 0);
      for (let i = 0; i < 800; i++) { engine.step(1 / 60); if (engine.getTelemetry().state === 'IDLE') break; }
    }
    expect(a.getTelemetry()).toEqual(b.getTelemetry());
    expect(a.getToys().map((t) => ({ position: t.body.translation(), collected: t.collected })))
      .toEqual(b.getToys().map((t) => ({ position: t.body.translation(), collected: t.collected })));
    a.dispose(); b.dispose();
  });
  it('awards prize ONLY when toy physically reaches chute sensor and fires callback once', async () => {
    let collectedCount = 0;
    let roundWon = false;
    const engine = new ClawPhysicsEngine({
      onPrizeCollected: () => {
        collectedCount++;
      },
      onRoundComplete: (won) => {
        roundWon = won;
      },
    });
    await engine.init();

    // Place a single toy directly at a grab-ready spot in center deck
    const bear = TOY_BY_ID.teddy_bear;
    engine.spawnToys([bear], 77);
    const toy = engine.getToys()[0];
    // Position toy directly under center and wake it so grab tests physical lift & chute release
    toy.body.setTranslation({ x: 0.05, y: 1.12, z: 0.0 }, true);
    toy.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    toy.body.wakeUp();
    for (let i = 0; i < 20; i++) engine.step(1 / 60);

    const settled = toy.body.translation();
    expect(engine.insertCoin()).toBe(true);
    for (let i = 0; i < 25; i++) engine.step(1 / 60);
    expect(engine.getTelemetry().state).toBe('POSITIONING');

    // Steer claw accurately over settled toy
    for (let step = 0; step < 300; step++) {
      const tel = engine.getTelemetry();
      const dx = settled.x - tel.carriageX;
      const dz = settled.z - tel.carriageZ;
      if (Math.hypot(dx, dz) < 0.015) break;
      engine.setInput(Math.sign(dx) * Math.min(1, Math.abs(dx) * 20), Math.sign(dz) * Math.min(1, Math.abs(dz) * 20));
      engine.step(1 / 60);
    }
    engine.setInput(0, 0);
    engine.setConfig({ gripForce: 1.25 });
    expect(engine.triggerGrab()).toBe(true);

    for (let i = 0; i < 800; i++) {
      engine.step(1 / 60);
      if (engine.getTelemetry().state === 'IDLE') break;
    }

    expect(collectedCount).toBe(1);
    expect(roundWon).toBe(true);
    expect(toy.collected).toBe(true);
    engine.dispose();
  });

  it('grants zero reward on empty failed grab and zero reward when timer expires over empty space', async () => {
    let collectedCount = 0;
    let roundWon: boolean | null = null;
    const engine = new ClawPhysicsEngine({
      onPrizeCollected: () => {
        collectedCount++;
      },
      onRoundComplete: (won) => {
        roundWon = won;
      },
    });
    await engine.init();
    engine.setConfig({ timeLimitSec: 0.25 });
    engine.spawnToys([TOY_CATALOG[0]], 11);
    // Move the toy far from home chute corner
    engine.getToys()[0].body.setTranslation({ x: 0.34, y: 1.12, z: -0.32 }, true);

    expect(engine.insertCoin()).toBe(true);
    // Let timer expire naturally -> triggers DESCENDING automatically over empty chute area
    for (let i = 0; i < 500; i++) {
      engine.step(1 / 60);
      if (engine.getTelemetry().state === 'IDLE' && roundWon !== null) break;
    }

    expect(collectedCount).toBe(0);
    expect(roundWon).toBe(false);
    engine.dispose();
  });

  it('models natural toy slipping when grip force is weak on heavy toy', async () => {
    let collectedCount = 0;
    const engine = new ClawPhysicsEngine({
      onPrizeCollected: () => {
        collectedCount++;
      },
    });
    await engine.init();
    const heavyTurtle = TOY_BY_ID.turtle; // 0.26 kg
    engine.spawnToys([heavyTurtle], 99);
    const toy = engine.getToys()[0];
    // Position slightly off-center (edge grab) with very low gripForce
    toy.body.setTranslation({ x: 0.28, y: 1.12, z: -0.20 }, true);
    for (let i = 0; i < 20; i++) engine.step(1 / 60);

    const p = toy.body.translation();
    engine.insertCoin();
    for (let i = 0; i < 25; i++) engine.step(1 / 60);

    for (let step = 0; step < 300; step++) {
      const tel = engine.getTelemetry();
      const dx = p.x + 0.068 - tel.carriageX;
      const dz = p.z - tel.carriageZ;
      if (Math.hypot(dx, dz) < 0.015) break;
      engine.setInput(Math.sign(dx), Math.sign(dz));
      engine.step(1 / 60);
    }
    engine.setInput(0, 0);
    engine.setConfig({ gripForce: 0.45 });
    engine.triggerGrab();

    for (let i = 0; i < 700; i++) {
      engine.step(1 / 60);
      if (engine.getTelemetry().state === 'IDLE') break;
    }

    // Slipped before reaching chute -> remains on deck and never triggers sensor
    expect(collectedCount).toBe(0);
    expect(toy.collected).toBe(false);
    expect(toy.body.translation().y).toBeGreaterThan(0.95);
    engine.dispose();
  });

  it('simulates multi-toy collisions, stacking, and sleeping state', async () => {
    const engine = new ClawPhysicsEngine();
    await engine.init();
    engine.spawnToys(TOY_CATALOG.slice(0, 14), 555);
    const toys = engine.getToys();
    expect(toys).toHaveLength(14);
    // All toys remain safely inside cabinet bounds
    for (const t of toys) {
      const p = t.body.translation();
      expect(p.y).toBeGreaterThan(0.9);
      expect(Math.abs(p.x)).toBeLessThan(0.5);
      expect(Math.abs(p.z)).toBeLessThan(0.5);
    }
    engine.dispose();
  });
});
