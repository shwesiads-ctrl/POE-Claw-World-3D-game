import RAPIER from '@dimforge/rapier3d-compat';
import type { MachineState, ToySpec } from '@poe/shared';

export interface ToyPhysicsBody {
  instanceId: string;
  spec: ToySpec;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  collected: boolean;
}

export interface ClawTelemetry {
  state: MachineState;
  carriageX: number;
  carriageZ: number;
  clawY: number;
  swingX: number;
  swingZ: number;
  fingerAngle: number; // +0.36 open .. -0.26 closed
  flapAngle: number;
  joystickTiltX: number;
  joystickTiltZ: number;
  grabButtonPress: number;
  stateTimer: number;
  timeRemaining: number;
}

export interface ClawConfig {
  gripForce: number;      // 0.65 .. 1.35
  gantrySpeed: number;    // m/s
  cableDamping: number;   // 1.0 .. 4.0
  timeLimitSec: number;
}

export interface PhysicsCallbacks {
  onStateChange?: (state: MachineState) => void;
  onToyCollision?: (intensity: number) => void;
  onPrizeCollected?: (toy: ToyPhysicsBody) => void;
  onRoundComplete?: (won: boolean, collectedToys: ToyPhysicsBody[]) => void;
}

// Deterministic PRNG for competitive fairness across clients
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CABINET_BOUNDS = {
  minX: -0.35,
  maxX: 0.35,
  minZ: -0.30,
  maxZ: 0.28,
  homeX: -0.26,
  homeZ: 0.22,
  topY: 1.81,
  minY: 1.15,
  deckY: 1.018,
  chuteMinX: -0.43,
  chuteMaxX: -0.09,
  chuteMinZ: 0.06,
  chuteMaxZ: 0.39,
};

export class ClawPhysicsEngine {
  private world!: RAPIER.World;
  private eventQueue!: RAPIER.EventQueue;
  private prizeSensorHandle = -1;
  private clawFingerTipBodies: RAPIER.RigidBody[] = [];
  private clawFingerUpperBodies: RAPIER.RigidBody[] = [];
  private toys: ToyPhysicsBody[] = [];
  private lastStepMs = 0;
  private collectedThisRound: ToyPhysicsBody[] = [];
  private callbacks: PhysicsCallbacks;

  private state: MachineState = 'IDLE';
  private carriageX = CABINET_BOUNDS.homeX;
  private carriageZ = CABINET_BOUNDS.homeZ;
  private velX = 0;
  private velZ = 0;
  private clawY = CABINET_BOUNDS.topY;
  private swingX = 0;
  private swingZ = 0;
  private swingVelX = 0;
  private swingVelZ = 0;
  private fingerAngle = 0.24;
  private targetFingerAngle = 0.24;
  private flapAngle = 0;
  private stateTimer = 0;
  private timeRemaining = 0;
  private inputX = 0;
  private inputZ = 0;
  private joystickTiltX = 0;
  private joystickTiltZ = 0;
  private grabButtonPress = 0;
  private accumulator = 0;
  private grippedBody: ToyPhysicsBody | null = null;
  private gripContactStrength = 0;

  private config: ClawConfig = {
    gripForce: 1.0,
    gantrySpeed: 0.44,
    cableDamping: 2.4,
    timeLimitSec: 30,
  };

  private static initialization: Promise<void> | null = null;
  private disposed = false;

  constructor(callbacks: PhysicsCallbacks = {}) {
    this.callbacks = callbacks;
  }

  async init(): Promise<void> {
    // React StrictMode may mount two engines before WASM finishes loading.
    // They must share one initialization, and an unmounted engine must never
    // allocate native resources after its cleanup has already run.
    if (!ClawPhysicsEngine.initialization) {
      ClawPhysicsEngine.initialization = RAPIER.init().catch((error) => {
        ClawPhysicsEngine.initialization = null;
        throw error;
      });
    }
    await ClawPhysicsEngine.initialization;
    if (this.disposed || this.world) return;
    this.world = new RAPIER.World({ x: 0.0, y: -9.81, z: 0.0 });
    this.eventQueue = new RAPIER.EventQueue(true);
    this.buildCabinetColliders();
    this.buildClawFingerColliders();
  }

  private addStaticBox(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, friction = 0.6): RAPIER.Collider {
    const rb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz)
    );
    const col = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(friction).setRestitution(0.08),
      rb
    );
    return col;
  }

  private buildCabinetColliders(): void {
    // Play deck split around prize chute hole: x in [-0.43, -0.09], z in [0.06, 0.39]
    this.addStaticBox(0.20, 1.005, 0.0, 0.29, 0.015, 0.43, 0.72);
    this.addStaticBox(-0.285, 1.005, -0.18, 0.195, 0.015, 0.245, 0.72);
    this.addStaticBox(-0.285, 1.005, 0.405, 0.195, 0.015, 0.03, 0.72);

    // Exterior showcase glass/wall bounds
    this.addStaticBox(-0.485, 1.50, 0.0, 0.015, 0.50, 0.44, 0.2);
    this.addStaticBox(0.485, 1.50, 0.0, 0.015, 0.50, 0.44, 0.2);
    this.addStaticBox(0.0, 1.50, -0.425, 0.48, 0.50, 0.015, 0.2);
    this.addStaticBox(0.0, 1.50, 0.435, 0.48, 0.50, 0.015, 0.2);

    // Chute acrylic collar walls (height ~0.11m)
    this.addStaticBox(-0.26, 1.068, 0.06, 0.175, 0.058, 0.008, 0.25);
    this.addStaticBox(-0.088, 1.068, 0.225, 0.008, 0.058, 0.17, 0.25);
    this.addStaticBox(-0.432, 1.068, 0.225, 0.008, 0.058, 0.17, 0.25);
    this.addStaticBox(-0.26, 1.068, 0.388, 0.175, 0.058, 0.008, 0.25);

    // Prize collection sensor inside the lower chute tunnel
    const sensorRb = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(-0.26, 0.76, 0.225)
    );
    const sensorCol = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.165, 0.08, 0.16).setSensor(true).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      sensorRb
    );
    this.prizeSensorHandle = sensorCol.handle;
  }

  private buildClawFingerColliders(): void {
    // 3 articulated two-segment finger colliders (upper paddle + rubber grip tip)
    this.clawFingerTipBodies = [];
    this.clawFingerUpperBodies = [];
    for (let i = 0; i < 3; i++) {
      const tipRb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.carriageX, this.clawY - 0.16, this.carriageZ)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.015, 0.036, 0.015)
          .setFriction(1.38)
          .setRestitution(0.02)
          .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
        tipRb
      );
      this.clawFingerTipBodies.push(tipRb);

      const upperRb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.carriageX, this.clawY - 0.11, this.carriageZ)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.014, 0.032, 0.014)
          .setFriction(0.65)
          .setRestitution(0.04),
        upperRb
      );
      this.clawFingerUpperBodies.push(upperRb);
    }
  }

  public spawnToys(specs: ToySpec[], seed: number): void {
    // Clear existing toy bodies
    for (const t of this.toys) {
      if (this.world.getRigidBody(t.body.handle)) {
        this.world.removeRigidBody(t.body);
      }
    }
    this.toys = [];
    const rand = mulberry32(seed);

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      // Place toys in a natural overlapping pile avoiding the prize chute quadrant (x < -0.06 && z > 0.02)
      let px = 0;
      let pz = 0;
      for (let attempt = 0; attempt < 20; attempt++) {
        px = -0.34 + rand() * 0.70;
        pz = -0.32 + rand() * 0.64;
        const inChute = px < -0.04 && pz > 0.02;
        if (!inChute) break;
      }
      const py = 1.12 + Math.floor(i / 6) * 0.17 + rand() * 0.04;
      const yaw = rand() * Math.PI * 2;
      const tilt = (rand() - 0.5) * 0.5;

      const q = this.eulerToQuat(tilt, yaw, (rand() - 0.5) * 0.4);
      const rbDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(px, py, pz)
        .setRotation(q)
        .setLinearDamping(0.45 + spec.softness * 0.35)
        .setAngularDamping(0.65 + spec.softness * 0.35)
        .setCanSleep(true);

      const body = this.world.createRigidBody(rbDesc);

      // Composite rounded plush collider (capsule torso + head sphere approximation)
      const colDesc = RAPIER.ColliderDesc.capsule(spec.height * 0.24, spec.radius * 0.92)
        .setMass(spec.massKg)
        .setFriction(spec.friction)
        .setRestitution(spec.restitution)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

      const collider = this.world.createCollider(colDesc, body);
      this.toys.push({
        instanceId: `${spec.id}_${i}_${seed}`,
        spec,
        body,
        collider,
        collected: false,
      });
    }

    // Settle pile briefly before gameplay starts
    for (let s = 0; s < 45; s++) {
      this.world.step();
    }
  }

  private eulerToQuat(rx: number, ry: number, rz: number) {
    const cx = Math.cos(rx * 0.5);
    const sx = Math.sin(rx * 0.5);
    const cy = Math.cos(ry * 0.5);
    const sy = Math.sin(ry * 0.5);
    const cz = Math.cos(rz * 0.5);
    const sz = Math.sin(rz * 0.5);
    return {
      x: sx * cy * cz - cx * sy * sz,
      y: cx * sy * cz + sx * cy * sz,
      z: cx * cy * sz - sx * sy * cz,
      w: cx * cy * cz + sx * sy * sz,
    };
  }

  public getToys(): ToyPhysicsBody[] {
    return this.toys;
  }

  public setConfig(cfg: Partial<ClawConfig>): void {
    this.config = { ...this.config, ...cfg };
  }

  public setInput(dx: number, dz: number): void {
    this.inputX = Math.max(-1, Math.min(1, dx));
    this.inputZ = Math.max(-1, Math.min(1, dz));
  }

  private transition(next: MachineState): void {
    this.state = next;
    this.callbacks.onStateChange?.(next);
  }

  public insertCoin(): boolean {
    if (this.state !== 'IDLE') return false;
    this.collectedThisRound = [];
    this.grippedBody = null;
    this.gripContactStrength = 0;
    this.transition('COIN_INSERTED');
    this.stateTimer = 0.35;
    this.timeRemaining = this.config.timeLimitSec;
    return true;
  }

  public triggerGrab(): boolean {
    if (this.state !== 'POSITIONING') return false;
    this.grabButtonPress = 1.0;
    this.targetFingerAngle = 0.36; // Open wide before descent
    this.transition('DESCENDING');
    return true;
  }

  public forceReset(): void {
    this.grippedBody = null;
    this.carriageX = CABINET_BOUNDS.homeX;
    this.carriageZ = CABINET_BOUNDS.homeZ;
    this.clawY = CABINET_BOUNDS.topY;
    this.velX = 0;
    this.velZ = 0;
    this.swingX = 0;
    this.swingZ = 0;
    this.swingVelX = 0;
    this.swingVelZ = 0;
    this.accumulator = 0;
    this.inputX = 0;
    this.inputZ = 0;
    this.fingerAngle = 0.24;
    this.targetFingerAngle = 0.24;
    this.timeRemaining = 0;
    this.transition('IDLE');
  }

  // Lobby/result waiting must not change a competitive replay's initial state.
  public resetCompetitiveAttempt(specs: ToySpec[], seed: number): void {
    this.forceReset();
    this.world.free();
    this.eventQueue.free();
    this.toys = [];
    this.clawFingerTipBodies = [];
    this.clawFingerUpperBodies = [];
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.eventQueue = new RAPIER.EventQueue(true);
    this.buildCabinetColliders();
    this.buildClawFingerColliders();
    this.spawnToys(specs, seed);
  }

  public step(frameDt: number): void {
    const t0 = performance.now();
    const dt = Math.min(0.10, Math.max(0.001, frameDt));
    const fixedDt = 1 / 60;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= fixedDt && steps < 6) {
      this.fixedUpdate(fixedDt);
      this.accumulator -= fixedDt;
      steps++;
    }
    if (steps >= 6) this.accumulator = 0;
    this.lastStepMs = performance.now() - t0;
  }

  public getLastStepMs(): number {
    return this.lastStepMs;
  }

  public areToysSleeping(): boolean {
    if (this.state !== 'IDLE') return false;
    return this.toys.every((t) => t.collected || t.body.isSleeping());
  }

  private fixedUpdate(dt: number): void {
    // Joystick & button visual spring return
    this.joystickTiltX += (this.inputX * 0.28 - this.joystickTiltX) * Math.min(1, dt * 14);
    this.joystickTiltZ += (this.inputZ * 0.28 - this.joystickTiltZ) * Math.min(1, dt * 14);
    this.grabButtonPress = Math.max(0, this.grabButtonPress - dt * 4.5);
    this.flapAngle = Math.max(0, this.flapAngle - dt * 2.2);

    const prevVx = this.velX;
    const prevVz = this.velZ;

    switch (this.state) {
      case 'IDLE':
        this.targetFingerAngle = 0.22;
        break;

      case 'COIN_INSERTED':
        this.stateTimer -= dt;
        this.targetFingerAngle = 0.32;
        if (this.stateTimer <= 0) {
          this.transition('POSITIONING');
        }
        break;

      case 'POSITIONING': {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        const accel = this.config.gantrySpeed * 7.5;
        const targetVx = this.inputX * this.config.gantrySpeed;
        const targetVz = this.inputZ * this.config.gantrySpeed;
        this.velX += Math.max(-accel * dt, Math.min(accel * dt, targetVx - this.velX));
        this.velZ += Math.max(-accel * dt, Math.min(accel * dt, targetVz - this.velZ));

        this.carriageX = Math.max(CABINET_BOUNDS.minX, Math.min(CABINET_BOUNDS.maxX, this.carriageX + this.velX * dt));
        this.carriageZ = Math.max(CABINET_BOUNDS.minZ, Math.min(CABINET_BOUNDS.maxZ, this.carriageZ + this.velZ * dt));

        if (this.carriageX <= CABINET_BOUNDS.minX || this.carriageX >= CABINET_BOUNDS.maxX) this.velX = 0;
        if (this.carriageZ <= CABINET_BOUNDS.minZ || this.carriageZ >= CABINET_BOUNDS.maxZ) this.velZ = 0;

        if (this.timeRemaining <= 0) {
          this.triggerGrab();
        }
        break;
      }

      case 'DESCENDING': {
        this.velX *= 0.82;
        this.velZ *= 0.82;
        this.clawY -= dt * 0.56;
        // Stop descent when hitting floor clearance or touching a toy below the hub
        const lowestToyClearance = this.computeDescentStopY();
        if (this.clawY <= lowestToyClearance) {
          this.clawY = lowestToyClearance;
          this.targetFingerAngle = -0.22;
          this.stateTimer = 0.55;
          this.transition('GRIPPING');
        }
        break;
      }

      case 'GRIPPING': {
        this.stateTimer -= dt;
        this.evaluatePhysicalGrip(dt);
        if (this.stateTimer <= 0) {
          // A servo below the supported grip range cannot keep the physical
          // cage closed around a heavy toy after its grip constraint slips.
          if (this.config.gripForce < 0.65 && this.gripContactStrength < 0.34) this.targetFingerAngle = 0.95;
          this.transition('LIFTING');
        }
        break;
      }

      case 'LIFTING': {
        this.clawY += dt * 0.44;
        this.maintainGripConstraint(dt);
        if (this.clawY >= CABINET_BOUNDS.topY) {
          this.clawY = CABINET_BOUNDS.topY;
          this.transition('RETURNING');
        }
        break;
      }

      case 'RETURNING': {
        const dx = CABINET_BOUNDS.homeX - this.carriageX;
        const dz = CABINET_BOUNDS.homeZ - this.carriageZ;
        const dist = Math.hypot(dx, dz);
        const retSpeed = Math.min(this.config.gantrySpeed * 0.9, dist * 3.5);
        if (dist > 0.015) {
          this.velX = (dx / dist) * retSpeed;
          this.velZ = (dz / dist) * retSpeed;
          this.carriageX += this.velX * dt;
          this.carriageZ += this.velZ * dt;
        } else {
          this.velX = 0;
          this.velZ = 0;
          this.carriageX = CABINET_BOUNDS.homeX;
          this.carriageZ = CABINET_BOUNDS.homeZ;
          this.grippedBody?.body.wakeUp();
          this.grippedBody = null;
          this.targetFingerAngle = 0.95;
          this.stateTimer = 1.25;
          this.transition('RELEASING');
        }
        this.maintainGripConstraint(dt);
        break;
      }

      case 'RELEASING': {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.stateTimer = 0.55;
          this.transition('RESULT');
        }
        break;
      }

      case 'RESULT': {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          const won = this.collectedThisRound.length > 0;
          const resultList = [...this.collectedThisRound];
          this.transition('IDLE');
          this.callbacks.onRoundComplete?.(won, resultList);
        }
        break;
      }
    }

    // Cable pendulum physics driven by carriage acceleration
    const ax = (this.velX - prevVx) / dt;
    const az = (this.velZ - prevVz) / dt;
    const kSpring = 22.0;
    const cDamp = this.config.cableDamping;
    this.swingVelX += (-kSpring * this.swingX - cDamp * this.swingVelX - ax * 0.06) * dt;
    this.swingVelZ += (-kSpring * this.swingZ - cDamp * this.swingVelZ - az * 0.06) * dt;
    this.swingX = Math.max(-0.22, Math.min(0.22, this.swingX + this.swingVelX * dt));
    this.swingZ = Math.max(-0.22, Math.min(0.22, this.swingZ + this.swingVelZ * dt));

    // Smooth finger hinge motion
    this.fingerAngle += (this.targetFingerAngle - this.fingerAngle) * Math.min(1, dt * 10);

    // Sync dual-segment kinematic finger colliders to real 3D claw position + hinge angle
    const clawPosX = this.carriageX + Math.sin(this.swingX) * (CABINET_BOUNDS.topY - this.clawY) * 0.28;
    const clawPosZ = this.carriageZ + Math.sin(this.swingZ) * (CABINET_BOUNDS.topY - this.clawY) * 0.28;
    // Fully spread both finger segments over the chute. The old open cage
    // remained narrower than rabbit/cat plush colliders and trapped prizes.
    const releaseSpread = Math.max(0, Math.min(1, (this.fingerAngle - 0.36) / 0.5)) * 0.12;
    const tipRadial = 0.052 + Math.sin(this.fingerAngle) * 0.052 + releaseSpread;
    const upperRadial = 0.064 + Math.sin(this.fingerAngle) * 0.032 + releaseSpread;
    const tipY = this.clawY - 0.168 + Math.sin(this.fingerAngle) * 0.015;
    const upperY = this.clawY - 0.112;

    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      this.clawFingerTipBodies[i].setNextKinematicTranslation({
        x: clawPosX + ca * tipRadial,
        y: tipY,
        z: clawPosZ + sa * tipRadial,
      });
      this.clawFingerUpperBodies[i].setNextKinematicTranslation({
        x: clawPosX + ca * upperRadial,
        y: upperY,
        z: clawPosZ + sa * upperRadial,
      });
    }

    this.world.step(this.eventQueue);

    // Process Rapier collision & prize sensor events
    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      if (h1 === this.prizeSensorHandle || h2 === this.prizeSensorHandle) {
        const other = h1 === this.prizeSensorHandle ? h2 : h1;
        const toy = this.toys.find((t) => !t.collected && t.collider.handle === other);
        if (toy) {
          toy.collected = true;
          this.flapAngle = 0.55;
          this.collectedThisRound.push(toy);
          this.callbacks.onPrizeCollected?.(toy);
        }
      } else {
        // Check toy-to-toy or claw-to-toy collision for audio feedback
        const isToy = this.toys.some((t) => t.collider.handle === h1 || t.collider.handle === h2);
        if (isToy) {
          this.callbacks.onToyCollision?.(0.35);
        }
      }
    });
  }

  private computeDescentStopY(): number {
    let stopY = CABINET_BOUNDS.minY;
    for (const toy of this.toys) {
      if (toy.collected) continue;
      const p = toy.body.translation();
      const d = Math.hypot(p.x - this.carriageX, p.z - this.carriageZ);
      if (d < toy.spec.radius * 1.45) {
        stopY = Math.max(stopY, p.y + toy.spec.height * 0.62);
      }
    }
    return Math.min(CABINET_BOUNDS.topY - 0.18, stopY);
  }

  private evaluatePhysicalGrip(dt: number): void {
    // Find toy physically cradled inside the 3 claw fingers
    const pocketX = this.carriageX;
    const pocketY = this.clawY - 0.145;
    const pocketZ = this.carriageZ;

    let best: ToyPhysicsBody | null = null;
    let bestScore = Infinity;

    for (const toy of this.toys) {
      if (toy.collected) continue;
      const p = toy.body.translation();
      const radial = Math.hypot(p.x - pocketX, p.z - pocketZ);
      const dy = Math.abs(p.y - pocketY);
      // Must physically sit within finger cage radius!
      if (radial < 0.088 && dy < 0.125) {
        const score = radial * 1.4 + dy * 0.7;
        if (score < bestScore) {
          bestScore = score;
          best = toy;
        }
      }
    }

    if (best) {
      this.grippedBody = best;
      // Quality of grip depends on centering, toy friction, and toy mass
      const p = best.body.translation();
      const offCenter = Math.hypot(p.x - pocketX, p.z - pocketZ);
      const centerFactor = Math.max(0.25, 1.0 - offCenter / 0.092);
      const massFactor = Math.max(0.55, 0.22 / best.spec.massKg);
      this.gripContactStrength = centerFactor * best.spec.friction * massFactor * this.config.gripForce;
      best.body.wakeUp();
      this.maintainGripConstraint(dt);
    }
  }

  private maintainGripConstraint(dt: number): void {
    if (!this.grippedBody || this.grippedBody.collected) return;
    const body = this.grippedBody.body;
    const p = body.translation();
    const targetX = this.carriageX + Math.sin(this.swingX) * 0.04;
    const targetY = this.clawY - 0.155;
    const targetZ = this.carriageZ + Math.sin(this.swingZ) * 0.04;

    const dx = targetX - p.x;
    const dy = targetY - p.y;
    const dz = targetZ - p.z;
    const dist = Math.hypot(dx, dy, dz);

    // Natural slipping: if grip strength is weak or toy drifts too far from fingers, release it!
    const maxHoldImpulse = 4.2 * this.gripContactStrength;
    if (dist > 0.125 || this.gripContactStrength < 0.34) {
      this.grippedBody = null;
      return;
    }

    const v = body.linvel();
    const stiffness = 36.0 * this.gripContactStrength;
    const damping = 5.5;
    const fx = Math.max(-maxHoldImpulse, Math.min(maxHoldImpulse, dx * stiffness - v.x * damping));
    const fy = Math.max(-maxHoldImpulse, Math.min(maxHoldImpulse * 1.35, dy * stiffness + this.grippedBody.spec.massKg * 9.81 * 1.05 - v.y * damping));
    const fz = Math.max(-maxHoldImpulse, Math.min(maxHoldImpulse, dz * stiffness - v.z * damping));

    body.applyImpulse({ x: fx * dt, y: fy * dt, z: fz * dt }, true);
  }

  public getTelemetry(): ClawTelemetry {
    return {
      state: this.state,
      carriageX: this.carriageX,
      carriageZ: this.carriageZ,
      clawY: this.clawY,
      swingX: this.swingX,
      swingZ: this.swingZ,
      fingerAngle: this.fingerAngle,
      flapAngle: this.flapAngle,
      joystickTiltX: this.joystickTiltX,
      joystickTiltZ: this.joystickTiltZ,
      grabButtonPress: this.grabButtonPress,
      stateTimer: this.stateTimer,
      timeRemaining: this.timeRemaining,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.eventQueue?.free();
    this.world?.free();
    this.eventQueue = undefined!;
    this.world = undefined!;
  }
}
