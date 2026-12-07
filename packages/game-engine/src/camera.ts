import * as THREE from 'three';
import type { CameraPreset } from '@poe/shared';

interface CameraTargetState {
  azimuth: number;
  polar: number;
  distance: number;
  lookAt: THREE.Vector3;
}

const PRESET_DEFS: Record<Exclude<CameraPreset, 'orbit'>, CameraTargetState> = {
  front: { azimuth: 0.0, polar: 1.44, distance: 4.05, lookAt: new THREE.Vector3(0, 1.26, 0) },
  three_quarter: { azimuth: 0.48, polar: 1.36, distance: 4.15, lookAt: new THREE.Vector3(0, 1.26, 0) },
  left: { azimuth: -1.48, polar: 1.42, distance: 3.90, lookAt: new THREE.Vector3(0, 1.26, 0) },
  right: { azimuth: 1.48, polar: 1.42, distance: 3.90, lookAt: new THREE.Vector3(0, 1.26, 0) },
  top: { azimuth: 0.0, polar: 0.42, distance: 2.95, lookAt: new THREE.Vector3(0, 1.38, 0.05) },
  first_person: { azimuth: 0.0, polar: 1.38, distance: 1.25, lookAt: new THREE.Vector3(0, 1.42, 0.05) },
  closeup_claw: { azimuth: 0.25, polar: 1.36, distance: 1.15, lookAt: new THREE.Vector3(0, 1.62, 0.05) },
  closeup_toy: { azimuth: 0.18, polar: 1.22, distance: 1.18, lookAt: new THREE.Vector3(0.05, 1.15, 0.05) },
};

export class ArcadeCameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private current: CameraTargetState;
  private target: CameraTargetState;
  private preset: CameraPreset = 'front';
  private clawTrack = new THREE.Vector3(0, 1.62, 0);

  constructor(aspect = 1.6) {
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.08, 45);
    const initial = PRESET_DEFS.front;
    this.current = { ...initial, lookAt: initial.lookAt.clone() };
    this.target = { ...initial, lookAt: initial.lookAt.clone() };
    this.applyCameraPosition();
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = Math.max(0.3, aspect);
    // Slightly wider FOV on narrow portrait viewports so full machine fits cleanly
    this.camera.fov = aspect < 0.75 ? 52 : 39;
    this.camera.updateProjectionMatrix();
  }

  public setPreset(preset: CameraPreset): void {
    this.preset = preset;
    if (preset === 'orbit') return;
    const def = PRESET_DEFS[preset];
    this.target.azimuth = def.azimuth;
    this.target.polar = def.polar;
    this.target.distance = def.distance;
    this.target.lookAt.copy(def.lookAt);
  }

  public getPreset(): CameraPreset {
    return this.preset;
  }

  public cyclePreset(): CameraPreset {
    const order: CameraPreset[] = [
      'front',
      'three_quarter',
      'right',
      'top',
      'left',
      'first_person',
      'closeup_claw',
      'closeup_toy',
    ];
    const idx = order.indexOf(this.preset);
    const next = order[(idx + 1) % order.length];
    this.setPreset(next);
    return next;
  }

  public reset(): void {
    this.setPreset('front');
  }

  public orbitDelta(dx: number, dy: number): void {
    this.preset = 'orbit';
    this.target.azimuth -= dx * 0.0065;
    this.target.polar = Math.max(0.28, Math.min(1.62, this.target.polar - dy * 0.005));
  }

  public zoomDelta(delta: number): void {
    this.target.distance = Math.max(0.95, Math.min(5.2, this.target.distance + delta * 0.0025));
  }

  public setClawFocus(x: number, y: number, z: number): void {
    this.clawTrack.set(x, y, z);
    if (this.preset === 'closeup_claw') {
      this.target.lookAt.set(x * 0.5, Math.max(1.25, y - 0.1), z * 0.5);
    }
  }

  public update(dt: number): void {
    const k = Math.min(1, dt * 7.5);
    this.current.azimuth += (this.target.azimuth - this.current.azimuth) * k;
    this.current.polar += (this.target.polar - this.current.polar) * k;
    this.current.distance += (this.target.distance - this.current.distance) * k;
    this.current.lookAt.lerp(this.target.lookAt, k);
    this.applyCameraPosition();
  }

  private applyCameraPosition(): void {
    const { azimuth, polar, distance, lookAt } = this.current;
    const sinP = Math.sin(polar);
    let cx = lookAt.x + distance * sinP * Math.sin(azimuth);
    let cy = lookAt.y + distance * Math.cos(polar);
    let cz = lookAt.z + distance * sinP * Math.cos(azimuth);

    // Prevent camera from clipping below floor or inside the physical cabinet box
    cy = Math.max(0.22, cy);
    const inCabinetX = Math.abs(cx) < 0.58;
    const inCabinetZ = Math.abs(cz) < 0.54;
    const inCabinetY = cy < 2.20;
    if (inCabinetX && inCabinetZ && inCabinetY && this.preset !== 'closeup_claw' && this.preset !== 'closeup_toy' && this.preset !== 'first_person') {
      const pushScale = 0.62 / Math.max(0.15, Math.hypot(cx, cz));
      cx *= pushScale;
      cz *= pushScale;
    }

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(lookAt);
  }
}
