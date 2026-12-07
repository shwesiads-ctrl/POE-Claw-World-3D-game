import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  MACHINE_SKINS,
  MACHINE_VARIANTS,
  TOY_BY_ID,
  TOY_CATALOG,
  WORLD_THEMES,
  type CameraPreset,
  type GraphicsQuality,
  type MachineSkinId,
  type MachineVariantId,
  type ToySpec,
} from '@poe/shared';
import type { ClawTelemetry, ToyPhysicsBody } from '@poe/physics';
import { ArcadeAudioEngine } from './audio.js';
import { ArcadeCameraController } from './camera.js';
import { detectGpuRenderer, resolveQualityProfile, type QualityProfile } from './quality.js';
import { advanceGameTime } from './timing.js';

export interface EngineMetrics {
  fps: number;
  frameTimeMs: number;
  cpuRenderMs: number;
  physicsMs: number;
  gpuMs: number | null;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  qualityTier: 'ultra_low' | 'low' | 'medium' | 'high';
  gpuRenderer: string;
  isSoftwareRenderer: boolean;
  hardwareAccelerated: boolean;
}

export interface EngineCallbacks {
  onPhysicalJoystickClick?: (dx: number, dz: number) => void;
  onPhysicalGrabClick?: () => void;
  onPhysicalCoinClick?: () => void;
  onAssetsLoaded?: () => void;
  onLoadError?: (err: Error) => void;
}

export class ClawGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  public readonly cameraCtrl: ArcadeCameraController;
  public readonly audio = new ArcadeAudioEngine();
  private loader: GLTFLoader;
  private quality: QualityProfile;
  private requestedQuality: GraphicsQuality = 'auto';
  private callbacks: EngineCallbacks;

  private rootGroup = new THREE.Group();
  private toyTemplateCache = new Map<string, Promise<THREE.Group>>();
  private activeToyMeshes = new Map<string, THREE.Object3D>();
  private showcaseGroup = new THREE.Group();
  private venueGroup: THREE.Group | null = null;
  private roofCutawayNodes: THREE.Object3D[] = [];
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private onVisChangeHandler: (() => void) | null = null;
  private lastPhysicsMs = 0;
  private lastCpuRenderMs = 0;
  private lastIdleRenderAt = 0;
  private shouldIdleThrottleFn: (() => boolean) | null = null;

  // Named moving machine nodes
  private xBridgeRail: THREE.Object3D | null = null;
  private motorCarriage: THREE.Object3D | null = null;
  private clawCable: THREE.Object3D | null = null;
  private clawHead: THREE.Object3D | null = null;
  private clawFingers: THREE.Object3D[] = [];
  private joystickPivot: THREE.Object3D | null = null;
  private grabButtonCap: THREE.Object3D | null = null;
  private prizeFlapPivot: THREE.Object3D | null = null;

  // Interactive raycast targets
  private joystickHitTarget: THREE.Object3D | null = null;
  private grabHitTarget: THREE.Object3D | null = null;
  private coinHitTarget: THREE.Object3D | null = null;

  // Skin-customizable materials & lights
  private skinShellMats: THREE.MeshStandardMaterial[] = [];
  private skinNeonMats: THREE.MeshStandardMaterial[] = [];
  private whiteFasciaMats: THREE.MeshStandardMaterial[] = [];
  private metalMats: THREE.MeshStandardMaterial[] = [];
  private joystickCrystalMat: THREE.MeshStandardMaterial | null = null;
  private grabDomeMat: THREE.MeshStandardMaterial | null = null;
  private floorGlowMesh: THREE.Mesh | null = null;
  private interiorLight: THREE.PointLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;

  // Pointer orbit & raycasting
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();
  private isDragging = false;
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;

  // Frame loop & metrics
  private rafId: number | null = null;
  private paused = false;
  private disposed = false;
  private lastNow = performance.now();
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private currentFrameMs = 16.6;
  private autoResolutionScale = 1;
  private slowFrameSamples = 0;
  private onFrameCallback: ((dt: number) => void) | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    const gl = this.renderer.getContext();
    const gpuInfo = detectGpuRenderer(gl);
    this.quality = resolveQualityProfile('auto', gpuInfo);

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.applyQualityToRenderer();

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2a2832');
    this.scene.fog = new THREE.Fog('#2a2832', 6.5, 16.0);

    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.cameraCtrl = new ArcadeCameraController(w / h);

    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);

    this.setupEnvironmentAndLighting();
    this.scene.add(this.rootGroup);
    this.rootGroup.add(this.showcaseGroup);
    this.bindInputListeners();
    this.handleResize();
  }

  private setupEnvironmentAndLighting(): void {
    // Procedural studio/arcade PMREM environment map for metallic/glass reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x3a3742);

    const panelGeo = new THREE.PlaneGeometry(4, 2);
    const warmMat = new THREE.MeshBasicMaterial({ color: 0xfff3e6, side: THREE.DoubleSide });
    const coolMat = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, side: THREE.DoubleSide });
    const pinkMat = new THREE.MeshBasicMaterial({ color: 0xffa8d4, side: THREE.DoubleSide });

    const topPanel = new THREE.Mesh(panelGeo, warmMat);
    topPanel.position.set(0, 4, 0);
    topPanel.rotation.x = Math.PI / 2;
    envScene.add(topPanel);

    const leftPanel = new THREE.Mesh(panelGeo, coolMat);
    leftPanel.position.set(-4, 1.5, 1);
    leftPanel.rotation.y = Math.PI / 2;
    envScene.add(leftPanel);

    const rightPanel = new THREE.Mesh(panelGeo, pinkMat);
    rightPanel.position.set(4, 1.5, 1);
    rightPanel.rotation.y = -Math.PI / 2;
    envScene.add(rightPanel);

    const frontPanel = new THREE.Mesh(new THREE.PlaneGeometry(5, 3), warmMat);
    frontPanel.position.set(0, 2, 4.5);
    frontPanel.rotation.y = Math.PI;
    envScene.add(frontPanel);

    const envRT = pmrem.fromScene(envScene, 0.04);
    this.envRenderTarget = envRT;
    this.scene.environment = this.quality.enableEnvMap ? envRT.texture : null;
    this.scene.environmentIntensity = this.quality.envIntensity;
    pmrem.dispose();

    // Hemisphere + key directional + cool rim + interior LED fill
    const hemi = new THREE.HemisphereLight(0xfffaf5, 0x5c5560, 0.85);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff8f0, 2.2);
    this.keyLight.position.set(2.2, 4.2, 3.1);
    this.keyLight.castShadow = this.quality.enableShadows;
    this.keyLight.shadow.mapSize.set(this.quality.shadowMapSize, this.quality.shadowMapSize);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 10;
    this.keyLight.shadow.camera.left = -1.6;
    this.keyLight.shadow.camera.right = 1.6;
    this.keyLight.shadow.camera.top = 2.8;
    this.keyLight.shadow.camera.bottom = -0.2;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0xcbe8ff, 0.75);
    rimLight.position.set(-2.5, 2.6, -2.0);
    this.scene.add(rimLight);

    // Interior cabinet white LED light illuminating the plush pile
    this.interiorLight = new THREE.PointLight(0xfffbf4, 2.4, 2.8, 1.5);
    this.interiorLight.position.set(0, 1.92, 0.08);
    this.scene.add(this.interiorLight);

    // Baked contact shadow under casters & base
    const shadowTex = this.createRadialCanvasTexture('rgba(0,0,0,0.68)', 'rgba(0,0,0,0)');
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 1.5),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.003, 0.02);
    this.scene.add(shadowPlane);

    // Baked neon floor glow under front & skirt
    const glowTex = this.createRadialCanvasTexture('rgba(255, 86, 168, 0.36)', 'rgba(255, 86, 168, 0)');
    this.floorGlowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.0),
      new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false })
    );
    this.floorGlowMesh.rotation.x = -Math.PI / 2;
    this.floorGlowMesh.position.set(0, 0.005, 0.14);
    this.scene.add(this.floorGlowMesh);
  }

  private createRadialCanvasTexture(innerRgba: string, outerRgba: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(1, outerRgba);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public async loadMachineAssets(): Promise<void> {
    try {
      const urls = [
        '/environment/arcade-environment.glb',
        '/models/machines/machine-body.glb',
        '/models/machines/prize-door.glb',
        '/models/controllers/joystick.glb',
        '/models/controllers/grab-button.glb',
        '/models/controllers/coin-acceptor.glb',
        '/models/claws/rail-system.glb',
        '/models/claws/motor-carriage.glb',
        '/models/claws/claw-assembly.glb',
        '/models/machines/glass-cabinet.glb',
      ];

      const gltfs = await Promise.all(urls.map((u) => this.loader.loadAsync(u)));

      gltfs.forEach((gltf, idx) => {
        const scene = gltf.scene;
        if (idx === 0) {
          this.venueGroup = scene;
          scene.visible = this.quality.tier !== 'ultra_low';
        }
        const isGlass = urls[idx].includes('glass-cabinet');
        scene.traverse((obj) => {
          if (obj.name.startsWith('roof_batch_')) {
            this.roofCutawayNodes.push(obj);
          }
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = !isGlass;
            obj.receiveShadow = true;
            obj.frustumCulled = true;
            this.categorizeMaterial(obj);
          }
        });
        this.rootGroup.add(scene);
      });

      // Bind named moving & interactive nodes
      this.xBridgeRail = this.rootGroup.getObjectByName('x_bridge_rail') ?? null;
      this.motorCarriage = this.rootGroup.getObjectByName('motor_carriage_root') ?? null;
      this.clawCable = this.rootGroup.getObjectByName('claw_cable') ?? null;
      this.clawHead = this.rootGroup.getObjectByName('claw_head') ?? null;
      this.clawFingers = [0, 1, 2]
        .map((i) => this.rootGroup.getObjectByName(`claw_finger_${i}`))
        .filter((x): x is THREE.Object3D => Boolean(x));
      this.joystickPivot = this.rootGroup.getObjectByName('joystick_pivot') ?? null;
      this.grabButtonCap = this.rootGroup.getObjectByName('button_cap') ?? null;
      this.prizeFlapPivot = this.rootGroup.getObjectByName('prize_flap_pivot') ?? null;

      this.joystickHitTarget = this.rootGroup.getObjectByName('joystick_root') ?? null;
      this.grabHitTarget = this.rootGroup.getObjectByName('grab_button_root') ?? null;
      this.coinHitTarget = this.rootGroup.getObjectByName('coin_plate') ?? null;

      // Enhance glass transparency & reflections
      const glassObj = this.rootGroup.getObjectByName('front_glass');
      if (glassObj) {
        for (const name of ['front_glass', 'left_glass', 'right_glass']) {
          const pane = this.rootGroup.getObjectByName(name) as THREE.Mesh | undefined;
          if (pane && pane.material instanceof THREE.MeshStandardMaterial) {
            const phys = new THREE.MeshPhysicalMaterial({
              color: 0xdff2ff,
              transparent: true,
              opacity: 0.14,
              roughness: 0.05,
              metalness: 0.05,
              reflectivity: 0.9,
              clearcoat: 1.0,
              clearcoatRoughness: 0.05,
              depthWrite: false,
            });
            pane.material = phys;
            pane.renderOrder = 4;
          }
        }
      }

      // Populate upper rear showcase display racks (2 rows x 4 plushies like reference photos)
      await this.populateDisplayRacks();

      this.callbacks.onAssetsLoaded?.();
    } catch (err) {
      this.callbacks.onLoadError?.(err instanceof Error ? err : new Error(String(err)));
      throw err;
    }
  }

  private categorizeMaterial(mesh: THREE.Mesh): void {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      if (m.name === 'skin_primary') this.skinShellMats.push(m);
      else if (m.name === 'skin_accent_neon') this.skinNeonMats.push(m);
      else if (m.name === 'white_fascia') this.whiteFasciaMats.push(m);
      else if (m.name === 'brushed_chrome') this.metalMats.push(m);
      else if (m.name === 'joystick_crystal') this.joystickCrystalMat = m;
      else if (m.name === 'grab_button_dome') this.grabDomeMat = m;
    }
  }

  private async populateDisplayRacks(): Promise<void> {
    this.showcaseGroup.clear();
    const rackToys = TOY_CATALOG.slice(0, 8);
    const xs = [-0.30, -0.10, 0.10, 0.30];
    const ys = [1.755, 1.545];
    for (let i = 0; i < rackToys.length; i++) {
      const spec = rackToys[i];
      const clone = await this.cloneToyMesh(spec);
      const row = Math.floor(i / 4);
      const col = i % 4;
      clone.position.set(xs[col], ys[row], -0.34);
      clone.scale.setScalar(0.86);
      this.showcaseGroup.add(clone);
    }
  }

  private loadToyTemplate(spec: ToySpec): Promise<THREE.Group> {
    if (this.toyTemplateCache.has(spec.id)) {
      return this.toyTemplateCache.get(spec.id)!;
    }
    const p = this.loader.loadAsync(spec.modelUrl).then((gltf) => {
      gltf.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      return gltf.scene;
    });
    this.toyTemplateCache.set(spec.id, p);
    return p;
  }

  private async cloneToyMesh(spec: ToySpec): Promise<THREE.Object3D> {
    const tpl = await this.loadToyTemplate(spec);
    return tpl.clone(true);
  }

  public async syncToysList(physicsToys: ToyPhysicsBody[]): Promise<void> {
    // Remove stale toy meshes
    const activeIds = new Set(physicsToys.map((t) => t.instanceId));
    for (const [id, obj] of this.activeToyMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.rootGroup.remove(obj);
        this.activeToyMeshes.delete(id);
      }
    }

    // Load & attach missing toy meshes
    await Promise.all(
      physicsToys.map(async (pt) => {
        if (this.activeToyMeshes.has(pt.instanceId)) return;
        const mesh = await this.cloneToyMesh(pt.spec);
        // Apply per-variant scale and tintHex for 100-variant catalog over shared 22 GLBs
        const varScale = pt.spec.scale ?? 1.0;
        if (varScale !== 1.0) mesh.scale.setScalar(varScale);
        if (pt.spec.tintHex) {
          const tint = new THREE.Color(pt.spec.tintHex);
          mesh.traverse((child) => {
            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
              child.material = child.material.clone();
              child.material.color.lerp(tint, 0.55);
            }
          });
        }
        const holder = new THREE.Group();
        mesh.position.y = -0.088 * varScale;
        holder.add(mesh);
        this.rootGroup.add(holder);
        this.activeToyMeshes.set(pt.instanceId, holder);
      })
    );
  }

  public updateFromPhysics(physicsToys: ToyPhysicsBody[], telemetry: ClawTelemetry): void {
    // Sync dynamic plush toys
    for (const pt of physicsToys) {
      const obj = this.activeToyMeshes.get(pt.instanceId);
      if (!obj) continue;
      if (pt.collected && pt.body.translation().y < 0.35) {
        obj.visible = false;
        continue;
      }
      const pos = pt.body.translation();
      const rot = pt.body.rotation();
      obj.visible = true;
      obj.position.set(pos.x, pos.y, pos.z);
      obj.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    }

    // Sync gantry, motor carriage, cable, claw, and articulated fingers
    if (this.xBridgeRail) {
      this.xBridgeRail.position.z = telemetry.carriageZ;
    }
    if (this.motorCarriage) {
      this.motorCarriage.position.set(telemetry.carriageX, 1.86, telemetry.carriageZ);
    }
    const cableLen = Math.max(0.05, 1.84 - telemetry.clawY);
    if (this.clawCable) {
      this.clawCable.position.set(telemetry.carriageX, telemetry.clawY, telemetry.carriageZ);
      this.clawCable.scale.set(1, cableLen, 1);
      this.clawCable.rotation.set(telemetry.swingZ * 0.4, 0, -telemetry.swingX * 0.4);
    }
    if (this.clawHead) {
      this.clawHead.position.set(
        telemetry.carriageX + Math.sin(telemetry.swingX) * cableLen * 0.28,
        telemetry.clawY,
        telemetry.carriageZ + Math.sin(telemetry.swingZ) * cableLen * 0.28
      );
      this.clawHead.rotation.set(telemetry.swingZ * 0.75, 0, -telemetry.swingX * 0.75);
    }
    for (const finger of this.clawFingers) {
      finger.rotation.z = telemetry.fingerAngle;
    }
    if (this.joystickPivot) {
      this.joystickPivot.rotation.set(telemetry.joystickTiltZ, 0, -telemetry.joystickTiltX);
    }
    if (this.grabButtonCap) {
      this.grabButtonCap.position.y = -telemetry.grabButtonPress * 0.008;
    }
    if (this.prizeFlapPivot) {
      this.prizeFlapPivot.rotation.x = -telemetry.flapAngle;
    }

    this.cameraCtrl.setClawFocus(telemetry.carriageX, telemetry.clawY, telemetry.carriageZ);
  }

  public applySkin(skinId: MachineSkinId): void {
    const skin = MACHINE_SKINS[skinId] ?? MACHINE_SKINS.pink;
    const shellCol = new THREE.Color(skin.shellHex);
    const neonCol = new THREE.Color(skin.neonHex);
    const whiteCol = new THREE.Color(skin.whiteFasciaHex);
    const metalCol = new THREE.Color(skin.metalHex);

    for (const m of this.skinShellMats) m.color.copy(shellCol);
    for (const m of this.skinNeonMats) {
      m.color.copy(neonCol);
      m.emissive.copy(neonCol);
    }
    for (const m of this.whiteFasciaMats) m.color.copy(whiteCol);
    for (const m of this.metalMats) m.color.copy(metalCol);

    if (this.joystickCrystalMat) {
      this.joystickCrystalMat.color.copy(neonCol);
      this.joystickCrystalMat.emissive.copy(neonCol);
    }
    if (this.grabDomeMat) {
      this.grabDomeMat.emissive.copy(neonCol);
    }
    if (this.floorGlowMesh && this.floorGlowMesh.material instanceof THREE.MeshBasicMaterial) {
      this.floorGlowMesh.material.map?.dispose();
      this.floorGlowMesh.material.map = this.createRadialCanvasTexture(skin.glowRgba, 'rgba(0,0,0,0)');
      this.floorGlowMesh.material.needsUpdate = true;
    }
  }

  public setMachineVariant(variantId: MachineVariantId): void {
    const cfg = MACHINE_VARIANTS[variantId] ?? MACHINE_VARIANTS.classic_three_finger;
    if (this.clawHead) {
      this.clawHead.scale.setScalar(cfg.clawScale);
    }
  }

  public setWorldTheme(worldId: 1 | 2 | 3 | 4 | 5): void {
    const theme = WORLD_THEMES[worldId] ?? WORLD_THEMES[1];
    this.scene.background = new THREE.Color(theme.bgHex);
    this.scene.fog = new THREE.Fog(theme.fogHex, 6.5, 16.0);
    if (this.interiorLight) {
      this.interiorLight.color.set(theme.ambientHex);
    }
  }

  public setQuality(quality: GraphicsQuality): void {
    this.requestedQuality = quality;
    this.autoResolutionScale = 1;
    this.slowFrameSamples = 0;
    const gl = this.renderer.getContext();
    this.quality = resolveQualityProfile(quality, detectGpuRenderer(gl));
    this.applyQualityToRenderer();
    this.handleResize();
  }

  private applyQualityToRenderer(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio);
    this.renderer.setPixelRatio(dpr * this.quality.renderScale * this.autoResolutionScale);
    this.renderer.shadowMap.enabled = this.quality.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (this.keyLight) {
      this.keyLight.castShadow = this.quality.enableShadows;
    }
    if (this.interiorLight) {
      this.interiorLight.visible = this.quality.enableInteriorPointLight;
    }
    if (this.showcaseGroup) {
      this.showcaseGroup.visible = this.quality.showShowcaseToys;
    }
    if (this.venueGroup) this.venueGroup.visible = this.quality.tier !== 'ultra_low';
    if (this.scene) {
      this.scene.environment = this.quality.enableEnvMap ? (this.envRenderTarget?.texture ?? null) : null;
      this.scene.environmentIntensity = this.quality.envIntensity;
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraCtrl.setPreset(preset);
    const hideRoof = preset === 'top';
    for (const n of this.roofCutawayNodes) {
      n.visible = !hideRoof;
    }
  }

  public setTimingHints(physicsMs: number, canIdleThrottle: () => boolean): void {
    this.lastPhysicsMs = physicsMs;
    this.shouldIdleThrottleFn = canIdleThrottle;
  }

  public reportPhysicsMs(ms: number): void {
    this.lastPhysicsMs = ms;
  }

  public startLoop(onFrame: (dt: number) => void, canIdleThrottle?: () => boolean): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onFrameCallback = onFrame;
    if (canIdleThrottle) this.shouldIdleThrottleFn = canIdleThrottle;
    this.lastNow = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (this.paused || document.hidden) {
        this.lastNow = now;
        return;
      }
      if (
        this.quality.idleThrottleMs > 0 &&
        !this.isDragging &&
        this.shouldIdleThrottleFn?.() &&
        now - this.lastIdleRenderAt < this.quality.idleThrottleMs
      ) {
        return;
      }
      this.lastIdleRenderAt = now;

      const rawDt = Math.max(0.001, (now - this.lastNow) / 1000);
      const dt = Math.min(0.10, rawDt);
      this.lastNow = now;

      const c0 = performance.now();
      if (this.onFrameCallback) advanceGameTime(rawDt, this.onFrameCallback);
      this.cameraCtrl.update(dt);
      this.renderer.render(this.scene, this.cameraCtrl.camera);
      this.lastCpuRenderMs = Number((performance.now() - c0).toFixed(2));

      // Update FPS telemetry
      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.currentFrameMs = Number(((this.fpsAccum / this.fpsFrames) * 1000).toFixed(1));
        if (this.requestedQuality === 'auto' && !this.shouldIdleThrottleFn?.()) {
          this.slowFrameSamples = this.currentFps < 28 ? this.slowFrameSamples + 1 : 0;
          if (this.slowFrameSamples >= 3 && this.autoResolutionScale > 0.4) {
            this.autoResolutionScale = Math.max(0.4, this.autoResolutionScale * 0.8);
            // Disable expensive shadows/showcase objects before shrinking further.
            if (this.quality.tier === 'high' || this.quality.tier === 'medium') {
              this.quality = resolveQualityProfile('low', detectGpuRenderer(this.renderer.getContext()));
            }
            this.applyQualityToRenderer();
            this.handleResize();
            this.slowFrameSamples = 0;
          }
        }
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public getMetrics(): EngineMetrics {
    return {
      fps: this.currentFps,
      frameTimeMs: this.currentFrameMs,
      cpuRenderMs: this.lastCpuRenderMs,
      physicsMs: Number(this.lastPhysicsMs.toFixed(2)),
      gpuMs: null,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      qualityTier: this.quality.tier,
      gpuRenderer: this.quality.gpuRenderer,
      isSoftwareRenderer: this.quality.isSoftwareRenderer,
      hardwareAccelerated: this.quality.hardwareAccelerated,
    };
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.cameraCtrl.setAspect(w / h);
  };

  private bindInputListeners(): void {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.audio.unlock();
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pointerDownPos.set(e.clientX, e.clientY);
      this.isDragging = true;
      dom.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = this.activePointers.get(e.pointerId);
      if (prev) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (this.lastPinchDist > 0) {
            this.cameraCtrl.zoomDelta((this.lastPinchDist - dist) * 2.5);
          }
          this.lastPinchDist = dist;
        } else if (this.isDragging) {
          this.cameraCtrl.orbitDelta(dx, dy);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.lastPinchDist = 0;
      if (this.activePointers.size === 0) this.isDragging = false;

      // Short tap/click -> Raycast 3D physical machine controls!
      const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (moved < 6) {
        this.performRaycastClick(e);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.cameraCtrl.zoomDelta(e.deltaY);
    };

    const onVisChange = () => {
      if (!document.hidden) this.lastNow = performance.now();
      this.audio.setPaused(this.paused || document.hidden);
    };
    this.onVisChangeHandler = onVisChange;

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', onVisChange);
  }

  private performRaycastClick(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.cameraCtrl.camera);

    const targets: THREE.Object3D[] = [];
    if (this.grabHitTarget) targets.push(this.grabHitTarget);
    if (this.joystickHitTarget) targets.push(this.joystickHitTarget);
    if (this.coinHitTarget) targets.push(this.coinHitTarget);
    if (targets.length === 0) return;

    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return;

    const hit = hits[0];
    let cur: THREE.Object3D | null = hit.object;
    while (cur) {
      if (cur === this.grabHitTarget) {
        this.callbacks.onPhysicalGrabClick?.();
        return;
      }
      if (cur === this.coinHitTarget) {
        this.callbacks.onPhysicalCoinClick?.();
        return;
      }
      if (cur === this.joystickHitTarget) {
        const local = this.joystickHitTarget.worldToLocal(hit.point.clone());
        const dx = Math.abs(local.x) > 0.008 ? Math.sign(local.x) : 0;
        const dz = Math.abs(local.z) > 0.008 ? Math.sign(local.z) : 0;
        this.callbacks.onPhysicalJoystickClick?.(dx, dz);
        return;
      }
      cur = cur.parent;
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    this.audio.setPaused(p);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    if (this.onVisChangeHandler) {
      document.removeEventListener('visibilitychange', this.onVisChangeHandler);
    }
    this.envRenderTarget?.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m?.dispose?.());
      }
    });
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
