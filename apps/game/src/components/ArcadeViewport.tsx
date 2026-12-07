import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Coins,
  Maximize2,
  Minimize2,
  Pause,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  LEVELS,
  COMPETITIVE_CONFIG,
  MACHINE_VARIANTS,
  MISSIONS,
  TOY_BY_ID,
  TOY_CATALOG,
  t,
  type CameraPreset,
  type ToySpec,
} from '@poe/shared';
import { ClawPhysicsEngine } from '@poe/physics';
import { ClawGameEngine, type EngineMetrics } from '@poe/game-engine';
import type { PlayerInputStep } from '@poe/multiplayer';
import { mpClient } from '../lib/mpClient';
import { useGameStore } from '../store/gameStore';

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'front', label: 'Front' },
  { id: 'three_quarter', label: '3/4' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top', label: 'Top' },
  { id: 'first_person', label: '1st' },
  { id: 'closeup_claw', label: 'Claw' },
  { id: 'closeup_toy', label: 'Toy' },
];

const PerfOverlay = memo<{ engineRef: React.RefObject<ClawGameEngine | null>; visible: boolean }>(
  ({ engineRef, visible }) => {
    const [metrics, setMetrics] = useState<EngineMetrics | null>(null);
    useEffect(() => {
      if (!visible) return;
      const id = window.setInterval(() => {
        if (engineRef.current) setMetrics(engineRef.current.getMetrics());
      }, 650);
      return () => window.clearInterval(id);
    }, [engineRef, visible]);

    if (!visible || !metrics) return null;
    return (
      <div className="perf-badge" title={metrics.gpuRenderer}>
        {metrics.fps} FPS · {metrics.qualityTier.toUpperCase()} · {metrics.drawCalls} DC ·{' '}
        {Math.round(metrics.triangles / 1000)}k tris
        {metrics.isSoftwareRenderer ? ' · SW' : ''}
      </div>
    );
  }
);

export const ArcadeViewport: React.FC = () => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ClawGameEngine | null>(null);
  const physicsRef = useRef<ClawPhysicsEngine | null>(null);
  const keysRef = useRef(new Set<string>());
  const stickInputRef = useRef({ x: 0, z: 0 });
  const lastSecondRef = useRef(0);
  const mpInputsRef = useRef<PlayerInputStep[]>([]);
  const mpAttemptSeqRef = useRef(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stickKnob, setStickKnob] = useState({ x: 0, y: 0 });

  const {
    activeMode,
    activeLevelId,
    gameplaySession,
    machineState,
    timeRemaining,
    attemptsRemaining,
    roundCatches,
    statusBanner,
    cameraPreset,
    paused,
    roundOutcome,
    mpRoom,
    authUser,
    save,
    setMachineState,
    setTimeRemaining,
    setStatusBanner,
    setCameraPreset,
    setPaused,
    setScreen,
    closeOutcome,
    spendCoinToPlay,
    recordAttemptResult,
  } = useGameStore();

  const lang = save.settings.language || 'en';
  const levelCfg = LEVELS[Math.max(0, Math.min(99, activeLevelId - 1))];
  const machineVar = MACHINE_VARIANTS[save.selectedMachineType || 'classic_three_finger'] ?? MACHINE_VARIANTS.classic_three_finger;
  const isCompetitive =
    activeMode === 'ranked' ||
    activeMode === 'multiplayer_quick' ||
    activeMode === 'friend_challenge' ||
    activeMode === 'tournament';

  const xpIntoLevel = save.xp % 100;
  const activeMission = MISSIONS[0];
  const missionVal = save.missionProgress[activeMission.metric] ?? 0;

  const handleInsertCoin = () => {
    const phys = physicsRef.current;
    const eng = engineRef.current;
    if (!phys || !eng || useGameStore.getState().paused) return;
    if (phys.getTelemetry().state !== 'IDLE') return;
    const room = useGameStore.getState().mpRoom;
    const player = room?.players.find((p) => p.userId === useGameStore.getState().authUser?.id);
    if (isCompetitive && (!room || room.status !== 'playing' || !player || player.isSpectator || mpAttemptSeqRef.current >= room.maxRounds)) return;
    const cost = activeMode === 'level' ? levelCfg.coinCost : isCompetitive ? 10 : machineVar.coinCost;
    if (!spendCoinToPlay(cost)) return;
    if (isCompetitive && room?.toyIds) {
      phys.resetCompetitiveAttempt(room.toyIds.map((id) => TOY_BY_ID[id]), room.seed + mpAttemptSeqRef.current);
      void eng.syncToysList(phys.getToys());
    }
    if (phys.insertCoin()) {
      mpInputsRef.current = [];
      eng.audio.play('coin_insert');
      eng.audio.play('machine_startup', 0.3);
      eng.audio.setLoopActive('arcade_ambience', true, true, 0.05);
      setStatusBanner('Position the claw with WASD / Joystick and press GRAB!');
    }
  };

  const handleGrab = () => {
    const phys = physicsRef.current;
    const eng = engineRef.current;
    if (!phys || !eng || useGameStore.getState().paused) return;
    if (phys.triggerGrab()) {
      eng.audio.play('claw_open');
      setStatusBanner('Claw descending...');
    }
  };

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    mpAttemptSeqRef.current = mpRoom?.players.find((p) => p.userId === authUser?.id)?.attemptsUsed ?? 0;
    const engine = new ClawGameEngine(container, {
      onPhysicalGrabClick: () => handleGrab(),
      onPhysicalCoinClick: () => handleInsertCoin(),
      onPhysicalJoystickClick: (dx, dz) => {
        stickInputRef.current = { x: dx, z: dz };
        setTimeout(() => {
          stickInputRef.current = { x: 0, z: 0 };
        }, 240);
      },
      onLoadError: (e) => setLoadError(e.message),
    });
    engineRef.current = engine;

    const physics = new ClawPhysicsEngine({
      onStateChange: (next) => {
        setMachineState(next);
        if (next === 'GRIPPING') engine.audio.play('claw_close', 0.9);
        if (next === 'RELEASING') engine.audio.play('claw_open', 0.8);
        engine.audio.setLoopActive('motor_move', next === 'POSITIONING' || next === 'RETURNING', false, 0.045);
        engine.audio.setLoopActive('cable_move', next === 'DESCENDING' || next === 'LIFTING', false, 0.045);
        if (next === 'IDLE') engine.audio.setLoopActive('arcade_ambience', false);
      },
      onToyCollision: (intensity) => {
        engine.audio.play('toy_collision', intensity);
      },
      onPrizeCollected: () => {
        engine.audio.play('prize_drop', 1.0);
      },
      onRoundComplete: (won, collected) => {
        engine.audio.play(won ? 'victory' : 'fail', 0.5);
        recordAttemptResult(collected.map((c) => c.spec.id));
        const activeRoom = useGameStore.getState().mpRoom;
        if (activeRoom && isCompetitive) {
          mpAttemptSeqRef.current += 1;
          mpClient.submitAttemptInputs(
            activeRoom.code,
            mpAttemptSeqRef.current,
            mpInputsRef.current,
            mpInputsRef.current.reduce((a, b) => a + b.dt, 0)
          );
          mpInputsRef.current = [];
        }
        if (!isCompetitive && physics.getToys().filter((t) => !t.collected).length < 8) {
          const refill: ToySpec[] = Array.from({ length: 16 }, (_, i) => TOY_CATALOG[(i * 3 + Date.now()) % TOY_CATALOG.length]);
          physics.spawnToys(refill, Date.now() & 0xffff);
          engine.syncToysList(physics.getToys());
        }
      },
    });
    physicsRef.current = physics;

    (async () => {
      try {
        await Promise.all([engine.loadMachineAssets(), physics.init()]);
        if (cancelled) { physics.dispose(); engine.dispose(); return; }

        const count = activeMode === 'level' ? levelCfg.toyCount : isCompetitive && mpRoom ? 16 : 18;
        const seed = activeMode === 'level' ? levelCfg.seed : isCompetitive && mpRoom ? mpRoom.seed : 2026;
        const list: ToySpec[] = [];
        if (isCompetitive && mpRoom?.toyIds?.length) {
          for (const tid of mpRoom.toyIds) {
            list.push(TOY_BY_ID[tid] ?? TOY_CATALOG[0]);
          }
        } else if (activeMode === 'level') {
          for (const tid of levelCfg.targetToyIds) {
            if (TOY_BY_ID[tid]) list.push(TOY_BY_ID[tid], TOY_BY_ID[tid]);
          }
        }
        while (list.length < count) {
          list.push(TOY_CATALOG[(list.length * 5 + seed) % TOY_CATALOG.length]);
        }

        physics.spawnToys(list, seed);
        await engine.syncToysList(physics.getToys());
        if (cancelled) { engine.dispose(); return; }

        engine.applySkin(save.selectedSkin);
        engine.setMachineVariant(isCompetitive ? 'classic_three_finger' : machineVar.id);
        engine.setWorldTheme(activeMode === 'level' ? levelCfg.worldId : 1);
        engine.setQuality(save.settings.graphicsQuality);
        engine.audio.setVolumes({
          master: save.settings.masterVolume,
          music: save.settings.musicVolume,
          sfx: save.settings.sfxVolume,
        });

        (window as unknown as Record<string, unknown>).__POE_DEBUG__ = {
          engine,
          physics,
          setCamera: (p: CameraPreset) => {
            engine.setCameraPreset(p);
            setCameraPreset(p);
          },
          getMetrics: () => engine.getMetrics(),
        };

        setLoading(false);

        engine.startLoop(
          (dt) => {
            let dx = stickInputRef.current.x;
            let dz = stickInputRef.current.z;
            const k = keysRef.current;
            if (k.has('left')) dx -= 1;
            if (k.has('right')) dx += 1;
            if (k.has('up')) dz -= 1;
            if (k.has('down')) dz += 1;
            const mag = Math.hypot(dx, dz);
            if (mag > 1) {
              dx /= mag;
              dz /= mag;
            }
            physics.setInput(dx, dz);
            if (isCompetitive && ['COIN_INSERTED', 'POSITIONING'].includes(physics.getTelemetry().state) && mpInputsRef.current.length < 10000) {
              mpInputsRef.current.push({ dt: Math.min(0.1, Math.max(0.001, dt)), dx, dz });
            }
            physics.step(dt);
            engine.reportPhysicsMs(physics.getLastStepMs());

            const tel = physics.getTelemetry();
            engine.updateFromPhysics(physics.getToys(), tel);

            if (tel.state === 'POSITIONING') {
              const ceilSec = Math.ceil(tel.timeRemaining);
              if (ceilSec !== lastSecondRef.current) {
                lastSecondRef.current = ceilSec;
                setTimeRemaining(ceilSec);
                if (ceilSec <= 5 && ceilSec > 0) {
                  engine.audio.play('countdown', 0.7);
                }
              }
            }
          },
          () => physics.areToysSleeping()
        );
      } catch (err) {
        if (!cancelled) {
          setLoading(false);
          setLoadError(err instanceof Error ? err.message : 'Failed to initialize 3D engine');
        }
      }
    })();

    return () => {
      cancelled = true;
      physics.dispose();
      engine.dispose();
      delete (window as unknown as Record<string, unknown>).__POE_DEBUG__;
    };
  }, [activeMode, activeLevelId, gameplaySession, mpRoom?.seed]);

  useEffect(() => {
    engineRef.current?.applySkin(save.selectedSkin);
  }, [save.selectedSkin]);

  useEffect(() => {
    engineRef.current?.setQuality(save.settings.graphicsQuality);
  }, [save.settings.graphicsQuality]);

  useEffect(() => {
    engineRef.current?.audio.setVolumes({
      master: muted ? 0 : save.settings.masterVolume,
      music: save.settings.musicVolume,
      sfx: save.settings.sfxVolume,
    });
  }, [muted, save.settings.masterVolume, save.settings.musicVolume, save.settings.sfxVolume]);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    if (!physicsRef.current) return;
    const gripBonus = isCompetitive ? 0 : save.upgrades.grip_servo * 0.06;
    const speedBonus = isCompetitive ? 0 : save.upgrades.gantry_speed * 0.05;
    const dampBonus = isCompetitive ? 0 : save.upgrades.cable_stabilizer * 0.45;
    const timeBonus = isCompetitive ? 0 : save.upgrades.timer_capacitor * 2;
    const baseTime = activeMode === 'level' ? levelCfg.timeLimitSec : activeMode === 'time_attack' ? 18 : 30;
    const baseGrip = activeMode === 'level' ? levelCfg.clawGripForce : 1.0;

    physicsRef.current.setConfig({
      gripForce: baseGrip + gripBonus,
      gantrySpeed: (activeMode === 'level' ? levelCfg.clawSpeed : 0.44) + speedBonus,
      cableDamping: 2.2 + dampBonus,
      timeLimitSec: baseTime + timeBonus,
      ...(isCompetitive ? { ...COMPETITIVE_CONFIG, timeLimitSec: mpRoom?.timeLimitSec ?? COMPETITIVE_CONFIG.timeLimitSec } : {}),
    });
  }, [save.upgrades, activeMode, activeLevelId, isCompetitive, mpRoom?.timeLimitSec]);

  useEffect(() => {
    const map: Record<string, string> = {
      ArrowLeft: 'left',
      a: 'left',
      A: 'left',
      ArrowRight: 'right',
      d: 'right',
      D: 'right',
      ArrowUp: 'up',
      w: 'up',
      W: 'up',
      ArrowDown: 'down',
      s: 'down',
      S: 'down',
    };
    const onDown = (e: KeyboardEvent) => {
      if (map[e.key]) {
        e.preventDefault();
        keysRef.current.add(map[e.key]);
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleGrab();
      } else if (e.key === 'Escape') {
        setPaused(!useGameStore.getState().paused);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (map[e.key]) keysRef.current.delete(map[e.key]);
    };
    const onBlur = () => keysRef.current.clear();

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const sens = save.settings.joystickSensitivity ?? 1.0;
    const nx = dist > 2 ? Math.max(-1, Math.min(1, (dx / dist) * (clamped / maxR) * sens)) : 0;
    const nz = dist > 2 ? Math.max(-1, Math.min(1, (dy / dist) * (clamped / maxR) * sens)) : 0;
    stickInputRef.current = { x: nx, z: nz };
    setStickKnob({ x: (dist > 2 ? (dx / dist) * clamped : 0), y: (dist > 2 ? (dy / dist) * clamped : 0) });
  };

  const resetStick = () => {
    stickInputRef.current = { x: 0, z: 0 };
    setStickKnob({ x: 0, y: 0 });
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const canSafeReset = !isCompetitive && machineState === 'IDLE';

  return (
    <div className={`play-shell ${save.settings.highContrastHud ? 'high-contrast' : ''}`}>
      <div className="viewport-canvas" ref={stageRef} />

      {loading && (
        <div className="loading-overlay">
          <div className="spinner" />
          <p>Loading PBR Arcade Cabinet & Plush Assets...</p>
        </div>
      )}

      {loadError && (
        <div className="loading-overlay error">
          <p>WebGL / Asset Error: {loadError}</p>
        </div>
      )}

      {/* Top Slim Arcade HUD */}
      <header className="play-hud-top">
        <div className="hud-cluster">
          <button className="hud-pill" onClick={() => setPaused(true)} title="Pause (Esc)">
            <Pause size={16} />
            <span>{t(lang, 'pause')}</span>
          </button>
          <div className="hud-badge xp-pill">
            <Sparkles size={14} />
            <span>Lv.{save.level}</span>
            <div className="xp-bar-track">
              <div className="xp-bar-fill" style={{ width: `${xpIntoLevel}%` }} />
            </div>
          </div>
          <div className="hud-badge coin">
            <Coins size={14} />
            <span>{save.coins}</span>
          </div>
        </div>

        <div className="hud-mission-pill">
          <strong>
            {activeMode === 'level'
              ? `W${levelCfg.worldId} · Lv.${levelCfg.id}`
              : activeMode.replace('_', ' ').toUpperCase()}
          </strong>
          <span>{statusBanner}</span>
        </div>

        <div className="hud-cluster">
          <div className={`hud-badge timer ${machineState === 'POSITIONING' && timeRemaining <= 5 ? 'urgent' : ''}`}>
            <Timer size={15} />
            <span>{machineState === 'POSITIONING' ? `${timeRemaining}s` : machineState}</span>
          </div>
          <div className="hud-badge">
            <span>{t(lang, 'tries')}: {attemptsRemaining}</span>
          </div>
          <button className="hud-icon-btn" onClick={() => setMuted(!muted)} title="Mute/Unmute">
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button className="hud-icon-btn" onClick={toggleFullscreen} title="Fullscreen">
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </header>

      {/* Camera Preset Strip */}
      <div className="camera-rail">
        <Camera size={14} className="cam-icon" />
        {CAMERA_OPTIONS.map((c) => (
          <button
            key={c.id}
            className={`cam-btn ${cameraPreset === c.id ? 'active' : ''}`}
            onClick={() => {
              engineRef.current?.setCameraPreset(c.id);
              setCameraPreset(c.id);
            }}
          >
            {c.label}
          </button>
        ))}
        <button
          className="cam-btn"
          onClick={() => {
            engineRef.current?.setCameraPreset('front');
            setCameraPreset('front');
          }}
          title="Reset Camera"
        >
          <RotateCcw size={13} />
        </button>
      </div>

      {/* Left HUD Stack: Target Plush & Daily Mission Progress */}
      <div className="left-hud-stack">
        {activeMode === 'level' && (
          <div className="target-toy-card">
            <small>
              TARGET ({roundCatches.filter((id) => levelCfg.targetToyIds.includes(id)).length}/{levelCfg.requiredCatches})
            </small>
            <div className="target-names">
              {levelCfg.targetToyIds.map((id) => {
                const spec = TOY_BY_ID[id];
                return (
                  <span key={id} className="target-chip">
                    <i style={{ background: spec?.primaryHex || '#fff' }} />
                    {spec?.name ?? id}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="target-toy-card mission-mini">
          <small>MISSION</small>
          <span>
            {activeMission.title} ({Math.min(missionVal, activeMission.target)}/{activeMission.target})
          </span>
        </div>

        {isCompetitive && mpRoom && (
          <div className="target-toy-card">
            <small>1v1 {mpRoom.status === 'finished' ? 'FINISHED' : 'LIVE'} · ROOM {mpRoom.code}</small>
            {mpRoom.status === 'finished' && <button className="secondary-btn" onClick={() => setScreen('lobby')}>Match Results / Rematch</button>}
            {mpRoom.players.map((pl) => (
              <div key={pl.userId} style={{ fontSize: 12 }}>
                <strong>{pl.username}{pl.userId === authUser?.id ? ' (You)' : ''}</strong>: {pl.score} pts ({pl.attemptsUsed}/{mpRoom.maxRounds})
              </div>
            ))}
          </div>
        )}
      </div>

      <PerfOverlay engineRef={engineRef} visible={save.settings.showPerfOverlay} />

      {/* Bottom Controls Overlay */}
      <footer className="play-controls-bar">
        {save.settings.showVirtualControls && (
          <div
            className="virtual-joystick"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleStickMove(e);
            }}
            onPointerMove={handleStickMove}
            onPointerUp={resetStick}
            onPointerCancel={resetStick}
          >
            <div
              className="joystick-knob"
              style={{ transform: `translate(${stickKnob.x}px, ${stickKnob.y}px)` }}
            />
          </div>
        )}

        <div className="action-buttons-center">
          <button
            className="arcade-btn coin-btn"
            disabled={machineState !== 'IDLE'}
            onClick={handleInsertCoin}
          >
            <Coins size={18} />
            <span>{activeMode === 'practice' ? t(lang, 'startFree') : t(lang, 'insertCoin')}</span>
          </button>

          <button
            className="arcade-btn grab-btn"
            disabled={machineState !== 'POSITIONING'}
            onClick={handleGrab}
          >
            {t(lang, 'grab')}
          </button>
        </div>

        <div className="controls-hint">
          WASD / Arrows · Space to Grab · Drag to Orbit
        </div>
      </footer>

      {paused && (
        <div className="modal-backdrop">
          <div className="arcade-modal">
            <h2>GAME PAUSED</h2>
            <div className="modal-actions">
              <button className="primary-btn" onClick={() => setPaused(false)}>
                Resume Game
              </button>
              <button
                className="secondary-btn"
                disabled={!canSafeReset}
                title={canSafeReset ? 'Reset claw to home corner' : 'Disabled during active grab or competitive match'}
                onClick={() => {
                  if (!canSafeReset) return;
                  physicsRef.current?.forceReset();
                  setPaused(false);
                }}
              >
                {canSafeReset ? 'Reset Claw Position' : 'Reset Locked (Round Active)'}
              </button>
              <button className="secondary-btn" onClick={() => setScreen('settings')}>
                Settings
              </button>
              <button className="danger-btn" onClick={() => setScreen('menu')}>
                Exit to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {roundOutcome?.open && (
        <div className="modal-backdrop">
          <div className={`arcade-modal ${roundOutcome.won ? 'victory' : 'failed'}`}>
            <h2>{roundOutcome.won ? 'PRIZE COLLECTED!' : 'ALMOST HAD IT!'}</h2>
            {roundOutcome.won ? (
              <>
                <div className="stars-row">
                  {[1, 2, 3].map((s) => (
                    <span key={s} className={s <= roundOutcome.stars ? 'star on' : 'star'}>
                      ★
                    </span>
                  ))}
                </div>
                <p>
                  {roundOutcome.caughtToyIds.map((id) => TOY_BY_ID[id]?.name ?? id).join(' & ')} dropped
                  into the chute!
                </p>
                <div className="reward-pills">
                  <span>+{roundOutcome.coinsEarned} Virtual Coins</span>
                  <span>+{roundOutcome.xpEarned} XP</span>
                </div>
              </>
            ) : (
              <p>The claw slipped or missed the chute. Try adjusting your camera angle!</p>
            )}
            <div className="modal-actions">
              <button
                className="primary-btn"
                onClick={() => {
                  closeOutcome();
                  if (isCompetitive && useGameStore.getState().mpRoom?.status === 'finished') {
                    setScreen('lobby');
                    return;
                  }
                  if (roundOutcome.won && activeMode === 'level' && activeLevelId < 100) {
                    useGameStore.getState().startGameplay('level', activeLevelId + 1);
                  } else if (activeMode === 'level') {
                    useGameStore.getState().startGameplay('level', activeLevelId);
                  }
                }}
              >
                {roundOutcome.won && activeMode === 'level' && activeLevelId < 100
                  ? 'Next Level'
                  : 'Play Again'}
              </button>
              <button className="secondary-btn" onClick={() => setScreen('menu')}>
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
