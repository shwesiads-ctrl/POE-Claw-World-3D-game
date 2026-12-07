export const APP_VERSION = '1.0.0-rc.1';

export type MachineState =
  | 'IDLE'
  | 'COIN_INSERTED'
  | 'POSITIONING'
  | 'DESCENDING'
  | 'GRIPPING'
  | 'LIFTING'
  | 'RETURNING'
  | 'RELEASING'
  | 'RESULT';

export type ToyRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'seasonal';

export type MachineVariantId =
  | 'classic_three_finger'
  | 'mini_claw'
  | 'large_plush'
  | 'candy_claw'
  | 'double_claw'
  | 'giant_prize';

export interface MachineVariantConfig {
  id: MachineVariantId;
  name: string;
  description: string;
  coinCost: number;
  clawScale: number;
  gripMultiplier: number;
  speedMultiplier: number;
  timeLimitSec: number;
  difficulty: 'Easy' | 'Normal' | 'Hard' | 'Expert';
  unlockLevel: number;
}

export type GraphicsQuality = 'auto' | 'ultra_low' | 'low' | 'medium' | 'high';
export type AppLanguage = 'en' | 'my';

export type CameraPreset =
  | 'front'
  | 'three_quarter'
  | 'left'
  | 'right'
  | 'top'
  | 'first_person'
  | 'closeup_claw'
  | 'closeup_toy'
  | 'orbit';

export type GameMode =
  | 'practice'
  | 'classic'
  | 'level'
  | 'time_attack'
  | 'target_toy'
  | 'survival'
  | 'daily_challenge'
  | 'weekly_challenge'
  | 'friend_challenge'
  | 'multiplayer_quick'
  | 'ranked'
  | 'tournament';

export type MachineSkinId =
  | 'pink'
  | 'yellow'
  | 'blue'
  | 'purple'
  | 'white'
  | 'black_gold';

export interface MachineSkinConfig {
  id: MachineSkinId;
  name: string;
  shellHex: string;
  neonHex: string;
  ledHex: string;
  whiteFasciaHex: string;
  metalHex: string;
  glowRgba: string;
  unlockCost: number;
}

export interface ToySpec {
  id: string;
  speciesId?: string;
  name: string;
  modelUrl: string;
  rarity: ToyRarity;
  massKg: number;
  friction: number;
  restitution: number;
  softness: number;
  radius: number;
  height: number;
  scale?: number;
  tintHex?: string;
  coinValue: number;
  xpValue: number;
  primaryHex: string;
}

export interface LevelConfig {
  id: number;
  worldId: 1 | 2 | 3 | 4 | 5;
  worldName: string;
  name: string;
  targetToyIds: string[];
  requiredCatches: number;
  maxAttempts: number;
  timeLimitSec: number;
  coinCost: number;
  rewardCoins: number;
  rewardXp: number;
  difficulty: 'easy' | 'normal' | 'hard' | 'expert' | 'master';
  clawGripForce: number;
  clawSpeed: number;
  toyCount: number;
  unlockLevel: number;
  seed: number;
}

export interface MachineUpgrade {
  id: 'grip_servo' | 'gantry_speed' | 'cable_stabilizer' | 'timer_capacitor';
  name: string;
  description: string;
  maxLevel: number;
  baseCost: number;
  bonusPerLevel: number;
}

export interface MissionDef {
  id: string;
  kind: 'daily' | 'weekly';
  title: string;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  metric: 'catches' | 'plays' | 'wins_rare' | 'levels' | 'multiplayer_wins';
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  target: number;
  metric: 'total_catches' | 'unique_toys' | 'level_reached' | 'wins' | 'coins_earned' | 'mp_wins';
  rewardCoins: number;
  rewardXp: number;
}

export type RankTier =
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Master'
  | 'Grand Master'
  | 'Legend';

export interface PlayerSave {
  version: string;
  username: string;
  avatarId: string;
  coins: number;
  xp: number;
  level: number;
  wins: number;
  attempts: number;
  selectedSkin: MachineSkinId;
  selectedMachineType?: MachineVariantId;
  unlockedSkins: MachineSkinId[];
  upgrades: Record<MachineUpgrade['id'], number>;
  collection: Record<string, number>;
  levelStars: Record<number, number>;
  highestUnlockedLevel: number;
  achievementsClaimed: string[];
  dailyLastClaimDate: string | null;
  dailyStreak: number;
  missionProgress: Record<string, number>;
  missionsClaimed: string[];
  history: Array<{
    timestamp: number;
    mode: GameMode;
    levelId?: number;
    won: boolean;
    toyId?: string;
    coinsDelta: number;
    xpDelta: number;
  }>;
  settings: {
    graphicsQuality: GraphicsQuality;
    masterVolume: number;
    musicVolume: number;
    sfxVolume: number;
    showVirtualControls: boolean;
    showPerfOverlay: boolean;
    language: AppLanguage;
    highContrastHud: boolean;
    reducedMotion: boolean;
    cameraAutoFollow: boolean;
    joystickSensitivity: number;
  };
  rankPoints: number;
  mpWins: number;
  mpLosses: number;
}

export interface UserRoleInfo {
  id: string;
  username: string;
  email: string;
  role: 'owner' | 'admin' | 'moderator' | 'player';
  verified: boolean;
  suspended: boolean;
  avatarId: string;
  rankPoints: number;
  coins: number;
  level: number;
}
