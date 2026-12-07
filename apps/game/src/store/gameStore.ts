import { create } from 'zustand';
import {
  ACHIEVEMENTS,
  LEVELS,
  MACHINE_SKINS,
  MACHINE_UPGRADES,
  MISSIONS,
  TOY_BY_ID,
  TOY_CATALOG,
  type CameraPreset,
  type GameMode,
  type GraphicsQuality,
  type MachineSkinId,
  type MachineState,
  type MachineUpgrade,
  type MachineVariantId,
  type PlayerSave,
} from '@poe/shared';
import type { RoomState } from '@poe/multiplayer';

export type ScreenRoute =
  | 'splash'
  | 'menu'
  | 'play'
  | 'machines'
  | 'worlds'
  | 'levels'
  | 'arena'
  | 'lobby'
  | 'friends'
  | 'leaderboard'
  | 'collection'
  | 'inventory'
  | 'shop'
  | 'achievements'
  | 'profile'
  | 'settings';

const LEGACY_KEY = 'mma-claw';
const SAVE_KEY = 'poe_claw_save_v060';
const IDB_NAME = 'poe_claw_world_db';
const IDB_STORE = 'saves';
const accountSaveKey = () => {
  const id = localStorage.getItem('poe_active_account');
  return id ? `${SAVE_KEY}:${id}` : SAVE_KEY;
};

function defaultSave(loadStored = true): PlayerSave {
  const base: PlayerSave = {
    version: '0.6.0',
    username: 'GuestPlayer',
    avatarId: 'teddy_bear',
    coins: 500,
    xp: 0,
    level: 1,
    wins: 0,
    attempts: 0,
    selectedSkin: 'pink',
    selectedMachineType: 'classic_three_finger',
    unlockedSkins: ['pink', 'yellow'],
    upgrades: {
      grip_servo: 0,
      gantry_speed: 0,
      cable_stabilizer: 0,
      timer_capacitor: 0,
    },
    collection: {},
    levelStars: {},
    highestUnlockedLevel: 1,
    achievementsClaimed: [],
    dailyLastClaimDate: null,
    dailyStreak: 0,
    missionProgress: {},
    missionsClaimed: [],
    history: [],
    settings: {
      graphicsQuality: 'auto',
      masterVolume: 0.75,
      musicVolume: 0.45,
      sfxVolume: 0.85,
      showVirtualControls: true,
      showPerfOverlay: true,
      language: 'en',
      highContrastHud: false,
      reducedMotion: false,
      cameraAutoFollow: true,
      joystickSensitivity: 1.0,
    },
    rankPoints: 750,
    mpWins: 0,
    mpLosses: 0,
  };

  // Preserve v0.5.0 localStorage player progress (coins, level, xp, wins)
  try {
    if (!loadStored) return base;
    const rawNew = localStorage.getItem(accountSaveKey());
    if (rawNew) {
      const parsed = JSON.parse(rawNew);
      const upgrades = base.upgrades;
      Object.assign(base, parsed);
      base.settings = { ...defaultSettings(), ...(parsed.settings || {}) };
      base.upgrades = { ...upgrades, ...(parsed.upgrades || {}) };
    }
    const rawLegacy = localStorage.getItem(LEGACY_KEY);
    if (rawLegacy && !localStorage.getItem('poe_active_account')) {
      const legacy = JSON.parse(rawLegacy);
      if (!rawNew) {
        if (typeof legacy.coins === 'number') base.coins = legacy.coins;
        if (typeof legacy.level === 'number') base.level = legacy.level;
        if (typeof legacy.xp === 'number') base.xp = legacy.xp;
        if (typeof legacy.wins === 'number') base.wins = legacy.wins;
      }
    }
  } catch {
    // ignore storage parse failure
  }
  return base;
}

function defaultSettings(): PlayerSave['settings'] {
  return {
    graphicsQuality: 'auto',
    masterVolume: 0.75,
    musicVolume: 0.45,
    sfxVolume: 0.85,
    showVirtualControls: true,
    showPerfOverlay: true,
    language: 'en',
    highContrastHud: false,
    reducedMotion: false,
    cameraAutoFollow: true,
    joystickSensitivity: 1.0,
  };
}

function persistSave(save: PlayerSave): void {
  try {
    localStorage.setItem(accountSaveKey(), JSON.stringify(save));
    if (!localStorage.getItem('poe_active_account')) localStorage.setItem(
      LEGACY_KEY,
      JSON.stringify({
        coins: save.coins,
        level: save.level,
        xp: save.xp,
        wins: save.wins,
      })
    );
    if (typeof indexedDB !== 'undefined') {
      const storageKey = accountSaveKey();
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const tx = req.result.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(save, storageKey);
          tx.oncomplete = () => req.result.close();
          tx.onabort = () => req.result.close();
        } catch {
          // ignore
        }
      };
    }
  } catch {
    // ignore
  }
}

export interface GameStoreState {
  screen: ScreenRoute;
  selectedWorldId: 1 | 2 | 3 | 4 | 5;
  activeMode: GameMode;
  activeLevelId: number;
  gameplaySession: number;
  machineState: MachineState;
  timeRemaining: number;
  attemptsRemaining: number;
  roundCatches: string[];
  statusBanner: string;
  cameraPreset: CameraPreset;
  paused: boolean;
  roundOutcome: {
    open: boolean;
    won: boolean;
    caughtToyIds: string[];
    coinsEarned: number;
    xpEarned: number;
    stars: number;
    mode: GameMode;
  } | null;
  authToken: string | null;
  authUser: {
    id: string;
    username: string;
    email: string;
    role: 'owner' | 'admin' | 'moderator' | 'support' | 'player';
  } | null;
  mpRoom: RoomState | null;
  save: PlayerSave;

  setScreen: (screen: ScreenRoute) => void;
  setWorldId: (id: 1 | 2 | 3 | 4 | 5) => void;
  startGameplay: (mode: GameMode, levelId?: number) => void;
  setMachineState: (st: MachineState) => void;
  setTimeRemaining: (t: number) => void;
  setStatusBanner: (msg: string) => void;
  setCameraPreset: (p: CameraPreset) => void;
  setPaused: (p: boolean) => void;
  closeOutcome: () => void;

  spendCoinToPlay: (cost: number) => boolean;
  recordAttemptResult: (caughtToyIds: string[]) => void;

  selectSkin: (skinId: MachineSkinId) => void;
  selectMachineType: (variantId: MachineVariantId) => void;
  buySkin: (skinId: MachineSkinId) => boolean;
  buyUpgrade: (upgradeId: MachineUpgrade['id']) => boolean;
  claimDailyReward: () => { ok: boolean; coins: number };
  claimMission: (missionId: string) => boolean;
  claimAchievement: (achId: string) => boolean;
  updateSettings: (partial: Partial<PlayerSave['settings']>) => void;
  setAuth: (token: string | null, user: GameStoreState['authUser']) => void;
  setMpRoom: (room: RoomState | null) => void;
  replaceSaveFromCloud: (cloudSave: Partial<PlayerSave>) => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: 'splash',
  selectedWorldId: 1,
  activeMode: 'classic',
  activeLevelId: 1,
  gameplaySession: 0,
  machineState: 'IDLE',
  timeRemaining: 0,
  attemptsRemaining: 3,
  roundCatches: [],
  statusBanner: 'Insert a virtual coin to play!',
  cameraPreset: 'front',
  paused: false,
  roundOutcome: null,
  authToken: localStorage.getItem('poe_auth_token'),
  authUser: (() => { try { return JSON.parse(localStorage.getItem('poe_auth_user') || 'null'); } catch { return null; } })(),
  mpRoom: null,
  save: defaultSave(),

  setScreen: (screen) => set({ screen, paused: false }),
  setWorldId: (selectedWorldId) => set({ selectedWorldId }),

  startGameplay: (mode, levelId = 1) => {
    const lvl = LEVELS[Math.max(0, Math.min(99, levelId - 1))];
    set({
      screen: 'play',
      activeMode: mode,
      activeLevelId: lvl.id,
      gameplaySession: get().gameplaySession + 1,
      attemptsRemaining: mode === 'level' ? lvl.maxAttempts : mode === 'survival' ? 1 : 3,
      roundCatches: [],
      roundOutcome: null,
      paused: false,
      statusBanner:
        mode === 'practice'
          ? 'Practice Mode (Free Plays) — Insert Coin to start!'
          : mode === 'level'
          ? `Level ${lvl.id}: Catch ${lvl.requiredCatches} plushie(s)!`
          : 'Insert a virtual coin to play!',
    });
  },

  setMachineState: (machineState) => set({ machineState }),
  setTimeRemaining: (timeRemaining) => set({ timeRemaining }),
  setStatusBanner: (statusBanner) => set({ statusBanner }),
  setCameraPreset: (cameraPreset) => set({ cameraPreset }),
  setPaused: (paused) => set({ paused }),
  closeOutcome: () => set({ roundOutcome: null }),

  spendCoinToPlay: (cost) => {
    const { save, activeMode } = get();
    const effectiveCost = activeMode === 'practice' ? 0 : cost;
    if (save.coins < effectiveCost) {
      set({ statusBanner: 'Not enough virtual coins! Claim daily reward or play Practice Mode.' });
      return false;
    }
    const nextSave: PlayerSave = {
      ...save,
      coins: save.coins - effectiveCost,
      attempts: save.attempts + 1,
      missionProgress: {
        ...save.missionProgress,
        plays: (save.missionProgress.plays ?? 0) + 1,
      },
    };
    persistSave(nextSave);
    set({ save: nextSave, roundOutcome: null });
    return true;
  },

  recordAttemptResult: (caughtToyIds) => {
    const { save, activeMode, activeLevelId, attemptsRemaining, roundCatches } = get();
    const won = caughtToyIds.length > 0;
    let coinsEarned = 0;
    let xpEarned = 0;
    const newCollection = { ...save.collection };
    let rareCaught = 0;

    for (const tid of caughtToyIds) {
      newCollection[tid] = (newCollection[tid] ?? 0) + 1;
      const spec = TOY_BY_ID[tid];
      if (spec) {
        coinsEarned += activeMode === 'practice' ? 2 : spec.coinValue;
        xpEarned += activeMode === 'practice' ? 5 : spec.xpValue;
        if (spec.rarity === 'rare' || spec.rarity === 'epic' || spec.rarity === 'legendary') {
          rareCaught++;
        }
      }
    }

    const updatedCatches = [...roundCatches, ...caughtToyIds];
    const nextAttempts = Math.max(0, attemptsRemaining - 1);
    const lvl = LEVELS[Math.max(0, Math.min(99, activeLevelId - 1))];
    let stars = 0;
    let highestUnlockedLevel = save.highestUnlockedLevel;
    const nextLevelStars = { ...save.levelStars };
    let clearedLevelInc = 0;

    if (activeMode === 'level') {
      const targetMet = updatedCatches.filter((id) => lvl.targetToyIds.includes(id)).length >= lvl.requiredCatches;
      if (targetMet) {
        stars = nextAttempts >= 2 ? 3 : nextAttempts >= 1 ? 2 : 1;
        coinsEarned += lvl.rewardCoins;
        xpEarned += lvl.rewardXp;
        if ((nextLevelStars[lvl.id] ?? 0) < stars) {
          nextLevelStars[lvl.id] = stars;
        }
        if (lvl.id >= highestUnlockedLevel && lvl.id < 100) {
          highestUnlockedLevel = lvl.id + 1;
        }
        clearedLevelInc = 1;
      }
    } else if (won) {
      stars = 3;
    }

    const totalXp = save.xp + xpEarned;
    const newLevel = Math.min(100, Math.max(save.level, 1 + Math.floor(totalXp / 100)));

    const nextSave: PlayerSave = {
      ...save,
      coins: save.coins + coinsEarned,
      xp: totalXp,
      level: newLevel,
      wins: save.wins + (won ? 1 : 0),
      collection: newCollection,
      levelStars: nextLevelStars,
      highestUnlockedLevel,
      missionProgress: {
        ...save.missionProgress,
        catches: (save.missionProgress.catches ?? 0) + caughtToyIds.length,
        wins_rare: (save.missionProgress.wins_rare ?? 0) + rareCaught,
        levels: (save.missionProgress.levels ?? 0) + clearedLevelInc,
      },
      history: [
        {
          timestamp: Date.now(),
          mode: activeMode,
          levelId: activeMode === 'level' ? activeLevelId : undefined,
          won,
          toyId: caughtToyIds[0],
          coinsDelta: coinsEarned,
          xpDelta: xpEarned,
        },
        ...save.history,
      ].slice(0, 60),
    };
    persistSave(nextSave);

    const showResultModal =
      activeMode !== 'level' || updatedCatches.filter((id) => lvl.targetToyIds.includes(id)).length >= lvl.requiredCatches || nextAttempts === 0;

    set({
      save: nextSave,
      roundCatches: updatedCatches,
      attemptsRemaining: showResultModal ? lvl.maxAttempts : nextAttempts,
      roundOutcome: showResultModal
        ? {
            open: true,
            won: activeMode === 'level' ? updatedCatches.filter((id) => lvl.targetToyIds.includes(id)).length >= lvl.requiredCatches : won,
            caughtToyIds,
            coinsEarned,
            xpEarned,
            stars,
            mode: activeMode,
          }
        : null,
      statusBanner: won
        ? `Caught ${caughtToyIds.map((id) => TOY_BY_ID[id]?.name ?? id).join(', ')}! +${coinsEarned} coins`
        : 'Missed! Adjust angle and try again.',
    });
  },

  selectSkin: (skinId) => {
    const { save } = get();
    if (!save.unlockedSkins.includes(skinId)) return;
    const nextSave = { ...save, selectedSkin: skinId };
    persistSave(nextSave);
    set({ save: nextSave });
  },

  selectMachineType: (variantId) => {
    const { save } = get();
    const nextSave = { ...save, selectedMachineType: variantId };
    persistSave(nextSave);
    set({ save: nextSave });
  },

  buySkin: (skinId) => {
    const { save } = get();
    const cfg = MACHINE_SKINS[skinId];
    if (!cfg || save.unlockedSkins.includes(skinId) || save.coins < cfg.unlockCost) return false;
    const nextSave: PlayerSave = {
      ...save,
      coins: save.coins - cfg.unlockCost,
      unlockedSkins: [...save.unlockedSkins, skinId],
      selectedSkin: skinId,
    };
    persistSave(nextSave);
    set({ save: nextSave });
    return true;
  },

  buyUpgrade: (upgradeId) => {
    const { save } = get();
    const upg = MACHINE_UPGRADES.find((u) => u.id === upgradeId);
    if (!upg) return false;
    const curLvl = save.upgrades[upgradeId] ?? 0;
    const cost = upg.baseCost * (curLvl + 1);
    if (curLvl >= upg.maxLevel || save.coins < cost) return false;
    const nextSave: PlayerSave = {
      ...save,
      coins: save.coins - cost,
      upgrades: { ...save.upgrades, [upgradeId]: curLvl + 1 },
    };
    persistSave(nextSave);
    set({ save: nextSave });
    return true;
  },

  claimDailyReward: () => {
    const { save } = get();
    const today = new Date().toISOString().slice(0, 10);
    if (save.dailyLastClaimDate === today) return { ok: false, coins: 0 };
    const streak = save.dailyStreak + 1;
    const reward = 60 + Math.min(streak, 7) * 15;
    const nextSave: PlayerSave = {
      ...save,
      coins: save.coins + reward,
      dailyLastClaimDate: today,
      dailyStreak: streak,
    };
    persistSave(nextSave);
    set({ save: nextSave });
    return { ok: true, coins: reward };
  },

  claimMission: (missionId) => {
    const { save } = get();
    const m = MISSIONS.find((x) => x.id === missionId);
    if (!m || save.missionsClaimed.includes(missionId)) return false;
    const prog = save.missionProgress[m.metric] ?? 0;
    if (prog < m.target) return false;
    const nextXp = save.xp + m.rewardXp;
    const nextSave: PlayerSave = {
      ...save,
      coins: save.coins + m.rewardCoins,
      xp: nextXp,
      level: Math.min(100, Math.max(save.level, 1 + Math.floor(nextXp / 100))),
      missionsClaimed: [...save.missionsClaimed, missionId],
    };
    persistSave(nextSave);
    set({ save: nextSave });
    return true;
  },

  claimAchievement: (achId) => {
    const { save } = get();
    const a = ACHIEVEMENTS.find((x) => x.id === achId);
    if (!a || save.achievementsClaimed.includes(achId)) return false;
    const metricVal =
      a.metric === 'total_catches'
        ? Object.values(save.collection).reduce((acc, n) => acc + n, 0)
        : a.metric === 'unique_toys'
        ? Object.keys(save.collection).length
        : a.metric === 'level_reached'
        ? save.highestUnlockedLevel
        : a.metric === 'mp_wins'
        ? save.mpWins
        : save.wins;
    if (metricVal < a.target) return false;
    const nextXp = save.xp + a.rewardXp;
    const nextSave: PlayerSave = {
      ...save,
      coins: save.coins + a.rewardCoins,
      xp: nextXp,
      level: Math.min(100, Math.max(save.level, 1 + Math.floor(nextXp / 100))),
      achievementsClaimed: [...save.achievementsClaimed, achId],
    };
    persistSave(nextSave);
    set({ save: nextSave });
    return true;
  },

  updateSettings: (partial) => {
    const { save } = get();
    const nextSave: PlayerSave = {
      ...save,
      settings: { ...save.settings, ...partial },
    };
    persistSave(nextSave);
    set({ save: nextSave });
  },

  setAuth: (token, authUser) => {
    const previousId = localStorage.getItem('poe_active_account');
    const nextId = authUser?.id ?? null;
    persistSave(get().save);
    if (token) localStorage.setItem('poe_auth_token', token);
    else localStorage.removeItem('poe_auth_token');
    if (authUser) {
      localStorage.setItem('poe_auth_user', JSON.stringify(authUser));
      localStorage.setItem('poe_active_account', authUser.id);
    } else {
      localStorage.removeItem('poe_auth_user');
      localStorage.removeItem('poe_active_account');
    }
    if (previousId !== nextId || !token) window.dispatchEvent(new Event('poe-auth-changed'));
    set({
      authToken: token,
      authUser,
      mpRoom: previousId === nextId && token ? get().mpRoom : null,
      save: { ...(previousId === nextId ? get().save : defaultSave()), ...(authUser ? { username: authUser.username } : {}) },
    });
  },

  setMpRoom: (mpRoom) => set({ mpRoom }),

  replaceSaveFromCloud: (cloudSave) => {
    const merged: PlayerSave = {
      ...defaultSave(false),
      ...cloudSave,
      username: get().authUser?.username ?? cloudSave.username ?? 'GuestPlayer',
      settings: { ...defaultSettings(), ...cloudSave.settings },
      upgrades: { ...defaultSave(false).upgrades, ...cloudSave.upgrades },
    };
    persistSave(merged);
    set({ save: merged });
  },
}));

export function getToyCollectionPct(collection: Record<string, number>): number {
  return Math.round((Object.keys(collection).length / TOY_CATALOG.length) * 100);
}
