export type SoundName =
  | 'coin_insert'
  | 'machine_startup'
  | 'joystick_move'
  | 'motor_move'
  | 'cable_move'
  | 'claw_open'
  | 'claw_close'
  | 'toy_collision'
  | 'prize_drop'
  | 'victory'
  | 'fail'
  | 'countdown'
  | 'arcade_ambience'
  | 'menu_transition';

export class ArcadeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private buffers = new Map<SoundName, AudioBuffer>();
  private loading = new Map<SoundName, Promise<AudioBuffer | null>>();
  private loops = new Map<SoundName, { src: AudioBufferSourceNode; gain: GainNode }>();
  private loopRequests = new Map<SoundName, object>();
  private disposed = false;
  private paused = false;
  private volumes = { master: 0.75, music: 0.45, sfx: 0.85 };
  private lastCollisionMs = 0;

  public unlock(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVolumes(v: Partial<{ master: number; music: number; sfx: number }>): void {
    this.volumes = { ...this.volumes, ...v };
    this.applyVolumes();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.paused ? 0 : this.volumes.master, t, 0.02);
    this.musicGain.gain.setTargetAtTime(this.volumes.music, t, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, t, 0.02);
  }

  private async loadBuffer(name: SoundName): Promise<AudioBuffer | null> {
    if (this.buffers.has(name)) return this.buffers.get(name)!;
    if (this.loading.has(name)) return this.loading.get(name)!;
    if (!this.ctx) return null;

    const p = fetch(`/audio/${name}.wav`)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((buf) => this.ctx!.decodeAudioData(buf))
      .then((decoded) => {
        this.buffers.set(name, decoded);
        return decoded;
      })
      .catch(() => null);

    this.loading.set(name, p);
    return p;
  }

  public async play(name: SoundName, gainScale = 1.0): Promise<void> {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    if (name === 'toy_collision') {
      const now = performance.now();
      if (now - this.lastCollisionMs < 110) return;
      this.lastCollisionMs = now;
    }
    const buffer = await this.loadBuffer(name);
    if (!buffer || !this.ctx || !this.sfxGain || this.disposed) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = gainScale;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
    src.onended = () => { src.disconnect(); g.disconnect(); };
  }

  public async setLoopActive(name: SoundName, active: boolean, isMusic = false, targetGain = 0.5): Promise<void> {
    const request = {};
    this.loopRequests.set(name, request);
    if (active) {
      this.unlock();
      if (!this.ctx) return;
      if (this.loops.has(name)) {
        const entry = this.loops.get(name)!;
        entry.gain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.05);
        return;
      }
      const buffer = await this.loadBuffer(name);
      if (!buffer || !this.ctx || this.disposed || this.loopRequests.get(name) !== request) return;
      if (this.loops.has(name)) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = targetGain;
      src.connect(g);
      g.connect(isMusic ? this.musicGain! : this.sfxGain!);
      src.start();
      this.loops.set(name, { src, gain: g });
    } else if (this.loops.has(name)) {
      const entry = this.loops.get(name)!;
      try {
        entry.src.stop();
        entry.src.disconnect();
        entry.gain.disconnect();
      } catch {
        // ignore
      }
      this.loops.delete(name);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loopRequests.clear();
    for (const key of Array.from(this.loops.keys())) {
      this.setLoopActive(key, false);
    }
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
