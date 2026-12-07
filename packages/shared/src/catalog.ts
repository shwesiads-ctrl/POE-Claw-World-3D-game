import type {
  AchievementDef,
  LevelConfig,
  MachineSkinConfig,
  MachineSkinId,
  MachineUpgrade,
  MachineVariantConfig,
  MachineVariantId,
  MissionDef,
  RankTier,
  ToyRarity,
  ToySpec,
} from './types.js';

export const MACHINE_VARIANTS: Record<MachineVariantId, MachineVariantConfig> = {
  classic_three_finger: {
    id: 'classic_three_finger',
    name: 'Classic Three-Finger',
    description: 'Standard GIR-BEAR inspired cabinet with balanced 3-finger steel claw.',
    coinCost: 10,
    clawScale: 1.0,
    gripMultiplier: 1.0,
    speedMultiplier: 1.0,
    timeLimitSec: 30,
    difficulty: 'Normal',
    unlockLevel: 1,
  },
  mini_claw: {
    id: 'mini_claw',
    name: 'Mini Claw Express',
    description: 'Compact rapid-response gantry with nimble small-plush grip.',
    coinCost: 5,
    clawScale: 0.86,
    gripMultiplier: 0.96,
    speedMultiplier: 1.22,
    timeLimitSec: 25,
    difficulty: 'Easy',
    unlockLevel: 1,
  },
  large_plush: {
    id: 'large_plush',
    name: 'Large Plush Master',
    description: 'Wide-spread heavy-duty claw engineered for bulky rare plushies.',
    coinCost: 15,
    clawScale: 1.18,
    gripMultiplier: 1.12,
    speedMultiplier: 0.92,
    timeLimitSec: 32,
    difficulty: 'Normal',
    unlockLevel: 5,
  },
  candy_claw: {
    id: 'candy_claw',
    name: 'Candy Speed Claw',
    description: 'Fast arcade sprint timer with high-speed linear rails.',
    coinCost: 8,
    clawScale: 0.95,
    gripMultiplier: 0.94,
    speedMultiplier: 1.32,
    timeLimitSec: 18,
    difficulty: 'Hard',
    unlockLevel: 11,
  },
  double_claw: {
    id: 'double_claw',
    name: 'Twin-Torque Pro',
    description: 'High-clamping solenoid mechanism for precision competitive grabs.',
    coinCost: 15,
    clawScale: 1.04,
    gripMultiplier: 1.18,
    speedMultiplier: 1.05,
    timeLimitSec: 26,
    difficulty: 'Hard',
    unlockLevel: 26,
  },
  giant_prize: {
    id: 'giant_prize',
    name: 'Giant Prize Vault',
    description: 'Premium Galaxy showcase cabinet stocked with Epic, Legendary & Seasonal plushies.',
    coinCost: 20,
    clawScale: 1.22,
    gripMultiplier: 1.08,
    speedMultiplier: 0.88,
    timeLimitSec: 30,
    difficulty: 'Expert',
    unlockLevel: 51,
  },
};

export const WORLD_THEMES: Record<1 | 2 | 3 | 4 | 5, { name: string; bgHex: string; fogHex: string; ambientHex: string; neonHex: string }> = {
  1: { name: 'Toy Land', bgHex: '#2b2733', fogHex: '#2b2733', ambientHex: '#fff8f2', neonHex: '#ff74bc' },
  2: { name: 'Candy Arcade', bgHex: '#332436', fogHex: '#332436', ambientHex: '#fff0f7', neonHex: '#ffd447' },
  3: { name: 'Neon Arcade', bgHex: '#181e30', fogHex: '#181e30', ambientHex: '#d6f4ff', neonHex: '#48d7ff' },
  4: { name: 'Golden Arcade', bgHex: '#2b2217', fogHex: '#2b2217', ambientHex: '#fff3d6', neonHex: '#f7c948' },
  5: { name: 'Galaxy Arcade', bgHex: '#161129', fogHex: '#161129', ambientHex: '#e8d8ff', neonHex: '#c084fc' },
};

export const MACHINE_SKINS: Record<MachineSkinId, MachineSkinConfig> = {
  pink: {
    id: 'pink',
    name: 'Pink Edition',
    shellHex: '#e85c98',
    neonHex: '#ff74bc',
    ledHex: '#ff9dd1',
    whiteFasciaHex: '#f4f1ee',
    metalHex: '#dfe4ea',
    glowRgba: 'rgba(255, 86, 168, 0.36)',
    unlockCost: 0,
  },
  yellow: {
    id: 'yellow',
    name: 'Yellow Edition',
    shellHex: '#f2bd24',
    neonHex: '#ffe054',
    ledHex: '#fff08a',
    whiteFasciaHex: '#f6f4ef',
    metalHex: '#e2e6eb',
    glowRgba: 'rgba(255, 208, 42, 0.36)',
    unlockCost: 0,
  },
  blue: {
    id: 'blue',
    name: 'Blue Edition',
    shellHex: '#2f8fe8',
    neonHex: '#46d2ff',
    ledHex: '#84e6ff',
    whiteFasciaHex: '#f2f5f9',
    metalHex: '#dfe6ee',
    glowRgba: 'rgba(54, 198, 255, 0.36)',
    unlockCost: 250,
  },
  purple: {
    id: 'purple',
    name: 'Purple Edition',
    shellHex: '#8e54e9',
    neonHex: '#c678ff',
    ledHex: '#dfa8ff',
    whiteFasciaHex: '#f4f1f8',
    metalHex: '#e0dce8',
    glowRgba: 'rgba(176, 102, 255, 0.36)',
    unlockCost: 350,
  },
  white: {
    id: 'white',
    name: 'White Edition',
    shellHex: '#eceef2',
    neonHex: '#6ce8ff',
    ledHex: '#ffffff',
    whiteFasciaHex: '#fafafa',
    metalHex: '#d5dbe2',
    glowRgba: 'rgba(190, 236, 255, 0.32)',
    unlockCost: 400,
  },
  black_gold: {
    id: 'black_gold',
    name: 'Black Gold Edition',
    shellHex: '#1f2128',
    neonHex: '#f7c948',
    ledHex: '#ffe17d',
    whiteFasciaHex: '#2d3039',
    metalHex: '#e6be58',
    glowRgba: 'rgba(247, 201, 72, 0.38)',
    unlockCost: 800,
  },
};

export const BASE_TOY_SPECS: ToySpec[] = [
  { id: 'teddy_bear', name: 'Honey Teddy Bear', modelUrl: '/models/toys/teddy_bear.glb', rarity: 'common', massKg: 0.18, friction: 0.78, restitution: 0.15, softness: 0.65, radius: 0.068, height: 0.21, coinValue: 18, xpValue: 20, primaryHex: '#d09866' },
  { id: 'rabbit', name: 'Blossom Bunny', modelUrl: '/models/toys/rabbit.glb', rarity: 'common', massKg: 0.16, friction: 0.74, restitution: 0.16, softness: 0.72, radius: 0.065, height: 0.24, coinValue: 20, xpValue: 22, primaryHex: '#f6b2ca' },
  { id: 'panda', name: 'Bamboo Panda', modelUrl: '/models/toys/panda.glb', rarity: 'uncommon', massKg: 0.21, friction: 0.76, restitution: 0.14, softness: 0.62, radius: 0.070, height: 0.21, coinValue: 28, xpValue: 30, primaryHex: '#f6f6f8' },
  { id: 'cat', name: 'Mochi Kitty', modelUrl: '/models/toys/cat.glb', rarity: 'common', massKg: 0.15, friction: 0.72, restitution: 0.16, softness: 0.68, radius: 0.064, height: 0.21, coinValue: 18, xpValue: 20, primaryHex: '#cabae8' },
  { id: 'dog', name: 'Caramel Puppy', modelUrl: '/models/toys/dog.glb', rarity: 'common', massKg: 0.19, friction: 0.75, restitution: 0.15, softness: 0.64, radius: 0.067, height: 0.21, coinValue: 18, xpValue: 20, primaryHex: '#e0ae76' },
  { id: 'duck', name: 'Sunny Duckling', modelUrl: '/models/toys/duck.glb', rarity: 'common', massKg: 0.14, friction: 0.70, restitution: 0.18, softness: 0.70, radius: 0.064, height: 0.20, coinValue: 16, xpValue: 18, primaryHex: '#fade62' },
  { id: 'penguin', name: 'Frost Penguin', modelUrl: '/models/toys/penguin.glb', rarity: 'uncommon', massKg: 0.20, friction: 0.66, restitution: 0.14, softness: 0.58, radius: 0.068, height: 0.21, coinValue: 26, xpValue: 28, primaryHex: '#76a8da' },
  { id: 'dinosaur', name: 'Emerald Dino', modelUrl: '/models/toys/dinosaur.glb', rarity: 'rare', massKg: 0.24, friction: 0.80, restitution: 0.12, softness: 0.55, radius: 0.072, height: 0.22, coinValue: 40, xpValue: 42, primaryHex: '#7ccc98' },
  { id: 'elephant', name: 'Sky Elephant', modelUrl: '/models/toys/elephant.glb', rarity: 'uncommon', massKg: 0.23, friction: 0.79, restitution: 0.13, softness: 0.60, radius: 0.072, height: 0.21, coinValue: 30, xpValue: 32, primaryHex: '#98c4e8' },
  { id: 'fox', name: 'Autumn Fox', modelUrl: '/models/toys/fox.glb', rarity: 'uncommon', massKg: 0.17, friction: 0.74, restitution: 0.15, softness: 0.65, radius: 0.066, height: 0.22, coinValue: 28, xpValue: 30, primaryHex: '#ec8044' },
  { id: 'lion', name: 'Golden Lion Cub', modelUrl: '/models/toys/lion.glb', rarity: 'rare', massKg: 0.22, friction: 0.82, restitution: 0.13, softness: 0.62, radius: 0.071, height: 0.21, coinValue: 42, xpValue: 45, primaryHex: '#f0bc5c' },
  { id: 'monkey', name: 'Cocoa Monkey', modelUrl: '/models/toys/monkey.glb', rarity: 'common', massKg: 0.17, friction: 0.77, restitution: 0.15, softness: 0.66, radius: 0.066, height: 0.21, coinValue: 20, xpValue: 22, primaryHex: '#a6724e' },
  { id: 'koala', name: 'Eucalyptus Koala', modelUrl: '/models/toys/koala.glb', rarity: 'uncommon', massKg: 0.19, friction: 0.81, restitution: 0.14, softness: 0.68, radius: 0.069, height: 0.21, coinValue: 30, xpValue: 32, primaryHex: '#a8b0bc' },
  { id: 'turtle', name: 'Coral Sea Turtle', modelUrl: '/models/toys/turtle.glb', rarity: 'rare', massKg: 0.26, friction: 0.73, restitution: 0.12, softness: 0.50, radius: 0.074, height: 0.20, coinValue: 44, xpValue: 48, primaryHex: '#84d4a8' },
  { id: 'unicorn', name: 'Starlight Unicorn', modelUrl: '/models/toys/unicorn.glb', rarity: 'epic', massKg: 0.20, friction: 0.75, restitution: 0.15, softness: 0.70, radius: 0.068, height: 0.25, coinValue: 65, xpValue: 70, primaryHex: '#faf0fc' },
  { id: 'frog', name: 'Ribbit Frog', modelUrl: '/models/toys/frog.glb', rarity: 'common', massKg: 0.16, friction: 0.74, restitution: 0.16, softness: 0.68, radius: 0.065, height: 0.20, coinValue: 18, xpValue: 20, primaryHex: '#8ad876' },
  { id: 'sheep', name: 'Cloud Lamb', modelUrl: '/models/toys/sheep.glb', rarity: 'uncommon', massKg: 0.18, friction: 0.85, restitution: 0.14, softness: 0.76, radius: 0.068, height: 0.21, coinValue: 32, xpValue: 34, primaryHex: '#faf6ee' },
  { id: 'tiger', name: 'Amber Tiger Cub', modelUrl: '/models/toys/tiger.glb', rarity: 'rare', massKg: 0.22, friction: 0.79, restitution: 0.13, softness: 0.60, radius: 0.070, height: 0.21, coinValue: 45, xpValue: 50, primaryHex: '#f29c44' },
  { id: 'hamster', name: 'Mochi Hamster', modelUrl: '/models/toys/hamster.glb', rarity: 'common', massKg: 0.14, friction: 0.76, restitution: 0.17, softness: 0.74, radius: 0.064, height: 0.19, coinValue: 18, xpValue: 20, primaryHex: '#f6c694' },
  { id: 'dragon', name: 'Nebula Dragon', modelUrl: '/models/toys/dragon.glb', rarity: 'legendary', massKg: 0.25, friction: 0.80, restitution: 0.12, softness: 0.56, radius: 0.073, height: 0.24, coinValue: 95, xpValue: 110, primaryHex: '#8a84e8' },
  { id: 'alpaca', name: 'Fluffy Alpaca', modelUrl: '/models/toys/alpaca.glb', rarity: 'epic', massKg: 0.20, friction: 0.84, restitution: 0.14, softness: 0.75, radius: 0.068, height: 0.23, coinValue: 62, xpValue: 68, primaryHex: '#fceada' },
  { id: 'shiba', name: 'Shiba Inu', modelUrl: '/models/toys/shiba.glb', rarity: 'rare', massKg: 0.18, friction: 0.76, restitution: 0.15, softness: 0.64, radius: 0.067, height: 0.22, coinValue: 42, xpValue: 46, primaryHex: '#e8a252' },
];

const VARIANT_PREFIXES: Array<{ suffix: string; label: string; rarity: ToyRarity; mult: number; tint: string; scale: number }> = [
  { suffix: 'pastel', label: 'Cotton Candy', rarity: 'uncommon', mult: 1.25, tint: '#ffd6ec', scale: 0.96 },
  { suffix: 'royal', label: 'Royal Gold', rarity: 'rare', mult: 1.65, tint: '#ffe38a', scale: 1.04 },
  { suffix: 'galaxy', label: 'Galaxy Star', rarity: 'epic', mult: 2.2, tint: '#c8b8ff', scale: 1.06 },
  { suffix: 'winter', label: 'Festival Seasonal', rarity: 'seasonal', mult: 2.5, tint: '#b8f2ff', scale: 1.02 },
];

// 100 Collectible Plush Variants sharing the 22 optimized GLB meshes!
export const TOY_CATALOG: ToySpec[] = [
  ...BASE_TOY_SPECS.map((t) => ({ ...t, speciesId: t.id, scale: 1.0 })),
  ...Array.from({ length: 78 }, (_, idx) => {
    const base = BASE_TOY_SPECS[idx % BASE_TOY_SPECS.length];
    const v = VARIANT_PREFIXES[Math.floor(idx / BASE_TOY_SPECS.length) % VARIANT_PREFIXES.length];
    const seriesNum = Math.floor(idx / (BASE_TOY_SPECS.length * 4)) + 1;
    const tag = seriesNum > 1 ? ` S${seriesNum}` : '';
    return {
      ...base,
      id: `${base.id}_${v.suffix}_${idx + 1}`,
      speciesId: base.id,
      name: `${v.label} ${base.name}${tag}`,
      rarity: v.rarity,
      scale: v.scale,
      tintHex: v.tint,
      primaryHex: v.tint,
      coinValue: Math.round(base.coinValue * v.mult),
      xpValue: Math.round(base.xpValue * v.mult),
    };
  }),
];

export const TOY_BY_ID: Record<string, ToySpec> = Object.fromEntries(
  TOY_CATALOG.map((t) => [t.id, t])
);

const WORLDS: Array<{ id: 1 | 2 | 3 | 4 | 5; name: string; min: number; max: number }> = [
  { id: 1, name: 'Toy Land', min: 1, max: 10 },
  { id: 2, name: 'Candy Arcade', min: 11, max: 25 },
  { id: 3, name: 'Neon Arcade', min: 26, max: 50 },
  { id: 4, name: 'Golden Arcade', min: 51, max: 75 },
  { id: 5, name: 'Galaxy Arcade', min: 76, max: 100 },
];

export function getWorldForLevel(levelId: number) {
  return WORLDS.find((w) => levelId >= w.min && levelId <= w.max) ?? WORLDS[0];
}

export const LEVELS: LevelConfig[] = Array.from({ length: 100 }, (_, idx) => {
  const id = idx + 1;
  const world = getWorldForLevel(id);
  const progress = idx / 99;
  const difficulty =
    id <= 10 ? 'easy' : id <= 25 ? 'normal' : id <= 50 ? 'hard' : id <= 75 ? 'expert' : 'master';

  // Pick deterministic target toys from catalog scaling with world tier
  const pool = TOY_CATALOG.filter((t) => {
    if (world.id === 1) return t.rarity === 'common';
    if (world.id === 2) return t.rarity === 'common' || t.rarity === 'uncommon';
    if (world.id === 3) return t.rarity !== 'legendary';
    return true;
  });
  const targetA = pool[(id * 3) % pool.length].id;
  const targetB = pool[(id * 7 + 5) % pool.length].id;
  const requiredCatches = id <= 15 ? 1 : id <= 60 ? 2 : 3;
  const maxAttempts = requiredCatches + (id <= 20 ? 3 : 2);
  const timeLimitSec = Math.max(16, Math.round(32 - progress * 12));

  return {
    id,
    worldId: world.id,
    worldName: world.name,
    name: `${world.name} · Stage ${id - world.min + 1}`,
    targetToyIds: requiredCatches > 1 ? [targetA, targetB] : [targetA],
    requiredCatches,
    maxAttempts,
    timeLimitSec,
    coinCost: 10,
    rewardCoins: 25 + world.id * 12 + (id % 5 === 0 ? 30 : 0),
    rewardXp: 35 + world.id * 15,
    difficulty,
    clawGripForce: Math.max(0.72, 1.0 - progress * 0.22),
    clawSpeed: 0.42 + progress * 0.14,
    toyCount: Math.min(24, 14 + Math.floor(id / 10)),
    unlockLevel: id,
    seed: 1000 + id * 97,
  };
});

export const MACHINE_UPGRADES: MachineUpgrade[] = [
  {
    id: 'grip_servo',
    name: 'Precision Grip Servo',
    description: 'Increases finger clamping torque in single-player modes.',
    maxLevel: 5,
    baseCost: 120,
    bonusPerLevel: 0.06,
  },
  {
    id: 'gantry_speed',
    name: 'Linear Rail Stepper',
    description: 'Improves X/Z gantry travel speed and responsiveness.',
    maxLevel: 5,
    baseCost: 100,
    bonusPerLevel: 0.05,
  },
  {
    id: 'cable_stabilizer',
    name: 'Cable Dampener',
    description: 'Reduces pendulum cable swing during fast gantry stops.',
    maxLevel: 5,
    baseCost: 110,
    bonusPerLevel: 0.10,
  },
  {
    id: 'timer_capacitor',
    name: 'Arcade Timer Capacitor',
    description: 'Adds +2 seconds of positioning time per level.',
    maxLevel: 5,
    baseCost: 90,
    bonusPerLevel: 2,
  },
];

export const MISSIONS: MissionDef[] = [
  { id: 'd_play_3', kind: 'daily', title: 'Play 3 Arcade Rounds', target: 3, rewardCoins: 35, rewardXp: 40, metric: 'plays' },
  { id: 'd_catch_2', kind: 'daily', title: 'Catch 2 Plush Toys', target: 2, rewardCoins: 50, rewardXp: 60, metric: 'catches' },
  { id: 'd_rare_1', kind: 'daily', title: 'Catch a Rare+ Plushie', target: 1, rewardCoins: 80, rewardXp: 90, metric: 'wins_rare' },
  { id: 'w_catch_15', kind: 'weekly', title: 'Weekly Collector: Catch 15 Toys', target: 15, rewardCoins: 240, rewardXp: 300, metric: 'catches' },
  { id: 'w_levels_5', kind: 'weekly', title: 'Clear 5 Campaign Levels', target: 5, rewardCoins: 200, rewardXp: 250, metric: 'levels' },
  { id: 'w_mp_3', kind: 'weekly', title: 'Win 3 Multiplayer Matches', target: 3, rewardCoins: 300, rewardXp: 350, metric: 'multiplayer_wins' },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_grab', title: 'First Catch!', description: 'Physically drop your first plush into the chute.', target: 1, metric: 'total_catches', rewardCoins: 50, rewardXp: 60 },
  { id: 'collector_10', title: 'Plush Enthusiast', description: 'Unlock 10 unique plush species.', target: 10, metric: 'unique_toys', rewardCoins: 150, rewardXp: 200 },
  { id: 'collector_22', title: 'Master Curator', description: 'Collect all 22 plush species.', target: 22, metric: 'unique_toys', rewardCoins: 500, rewardXp: 650 },
  { id: 'world_2', title: 'Candy Challenger', description: 'Reach Level 11 (Candy Arcade).', target: 11, metric: 'level_reached', rewardCoins: 120, rewardXp: 150 },
  { id: 'world_5', title: 'Galaxy Champion', description: 'Reach Level 76 (Galaxy Arcade).', target: 76, metric: 'level_reached', rewardCoins: 600, rewardXp: 800 },
  { id: 'mp_victor', title: 'Arena Contender', description: 'Win 5 competitive 1v1 matches.', target: 5, metric: 'mp_wins', rewardCoins: 250, rewardXp: 300 },
];

export function getRankTier(points: number): { tier: RankTier; nextTierPoints: number; color: string } {
  if (points >= 3200) return { tier: 'Legend', nextTierPoints: 4000, color: '#ff52a8' };
  if (points >= 2600) return { tier: 'Grand Master', nextTierPoints: 3200, color: '#ff7b54' };
  if (points >= 2100) return { tier: 'Master', nextTierPoints: 2600, color: '#c472ff' };
  if (points >= 1700) return { tier: 'Diamond', nextTierPoints: 2100, color: '#5ce1ff' };
  if (points >= 1350) return { tier: 'Platinum', nextTierPoints: 1700, color: '#6ee7b7' };
  if (points >= 1050) return { tier: 'Gold', nextTierPoints: 1350, color: '#facc15' };
  if (points >= 800) return { tier: 'Silver', nextTierPoints: 1050, color: '#cbd5e1' };
  return { tier: 'Bronze', nextTierPoints: 800, color: '#d97757' };
}
