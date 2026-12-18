export type WeaponCategory =
  | 'pistol'
  | 'smg'
  | 'rifle'
  | 'sniper'
  | 'heavy'
  | 'special';

export type FireMode = 'auto' | 'semi' | 'burst' | 'melee' | 'taser';

export type GameMode = 'arsenal' | 'tactical';

export type PlayStyle = 'online' | 'solo';

export type MatchType = 'pvp' | 'survival';

export type ZombieKind = 'shambler' | 'runner' | 'brute';

export interface ZombieCompactTuple {
  // [id, kindCode (0=shambler,1=runner,2=brute), x, y, z, yaw, hp, maxHp]
  tuple: [string, number, number, number, number, number, number, number];
}

export type TeamFormat = '1v1' | '2v2' | '3v3' | '4v4' | '5v5' | '10v10';

export type TeamId = 'alpha' | 'bravo';

export type PreferredTeam = 'auto' | TeamId;

export const MATCH_DURATION_OPTIONS: { sec: number; label: string }[] = [
  { sec: 120, label: '2 min' },
  { sec: 180, label: '3 min' },
  { sec: 300, label: '5 min' },
  { sec: 480, label: '8 min' },
  { sec: 600, label: '10 min' },
  { sec: 900, label: '15 min' },
];

export type BotDifficulty = 'easy' | 'normal' | 'pro';

export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'buy'
  | 'roundEnd'
  | 'gameOver';

export const TEAM_FORMATS: { id: TeamFormat; label: string; perTeam: number }[] = [
  { id: '1v1', label: '1V1', perTeam: 1 },
  { id: '2v2', label: '2V2', perTeam: 2 },
  { id: '3v3', label: '3V3', perTeam: 3 },
  { id: '4v4', label: '4V4', perTeam: 4 },
  { id: '5v5', label: '5V5', perTeam: 5 },
  { id: '10v10', label: '10V10', perTeam: 10 },
];

export const MATCH_DURATION_SEC = 300; // 5-minute match timer

export function getTeamSize(format: TeamFormat): number {
  const f = TEAM_FORMATS.find((t) => t.id === format);
  return f ? f.perTeam : 5;
}

export interface WeaponDef {
  id: string;
  name: string;
  shortName: string;
  category: WeaponCategory;
  categoryLabel: string;
  slot: 1 | 2 | 3; // 1: primary, 2: secondary, 3: melee/special
  price: number;
  damage: number;
  headshotMult: number;
  rpm: number;
  magSize: number;
  reserveAmmo: number;
  reloadTime: number;
  fireMode: FireMode;
  burstCount?: number;
  pellets?: number;
  spread: number;
  moveSpread: number;
  jumpSpread: number;
  recoilPitch: number;
  recoilYaw: number;
  moveSpeed: number;
  range: number;
  armorPen: number;
  scopeFov?: number;
  scopeOverlay?: 'sniper' | 'aug' | 'reddot';
  suppressed?: boolean;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  metalness: number;
  roughness: number;
  barrelLength: number;
  bodyLength: number;
  bodyHeight: number;
  hasStock: boolean;
  hasMag: boolean;
  magStyle: 'straight' | 'curved' | 'drum' | 'top' | 'box' | 'none';
  hasScope?: 'sniper' | 'acog' | 'reddot' | 'none';
  modelType:
    | 'pistol'
    | 'dual'
    | 'smg'
    | 'p90'
    | 'bizon'
    | 'rifle'
    | 'bullpup'
    | 'sniper'
    | 'shotgun'
    | 'lmg'
    | 'knife'
    | 'taser';
  soundType:
    | 'pistol_light'
    | 'pistol_suppressed'
    | 'pistol_heavy'
    | 'smg_fast'
    | 'smg_suppressed'
    | 'smg_heavy'
    | 'rifle_ak'
    | 'rifle_m4'
    | 'rifle_suppressed'
    | 'rifle_burst'
    | 'sniper_scout'
    | 'sniper_awp'
    | 'sniper_auto'
    | 'shotgun_pump'
    | 'shotgun_auto'
    | 'lmg'
    | 'knife'
    | 'taser';
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  playerKill: boolean;
  wallSlideKill: boolean;
  killerTeam?: TeamId;
  timestamp: number;
}

export interface ScoreboardEntry {
  id: string;
  name: string;
  team: TeamId;
  kills: number;
  deaths: number;
  headshots: number;
  score: number;
  weaponName: string;
  alive: boolean;
  isBot: boolean;
  isSelf: boolean;
}

export interface RoomSummary {
  code: string;
  format: TeamFormat;
  matchType: MatchType;
  humanCount: number;
  totalCount: number;
  maxPlayers: number;
  timeLeft: number;
  alphaKills: number;
  bravoKills: number;
  fillBots: boolean;
  status: 'live' | 'ended';
  durationSec?: number;
  wave?: number;
  zombiesAlive?: number;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  team: TeamId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  weaponId: string;
  sprinting: boolean;
  crouching: boolean;
  wallSliding: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  score: number;
  isBot: boolean;
}

export interface RadarEntity {
  x: number;
  z: number;
  alive: boolean;
  shooting: boolean;
  team?: TeamId;
  isHuman?: boolean;
  isZombie?: boolean;
  zombieKind?: ZombieKind;
}

export interface RadarBox {
  x: number;
  z: number;
  w: number;
  d: number;
  wallRun?: boolean;
  low?: boolean;
}

export interface RadarHealthItem {
  x: number;
  z: number;
  active: boolean;
  full: boolean;
}

export interface GameSnapshot {
  phase: GamePhase;
  mode: GameMode;
  playStyle: PlayStyle;
  matchType: MatchType;
  teamFormat: TeamFormat;
  playerTeam: TeamId;
  playerName: string;
  botDifficulty: BotDifficulty;
  roomCode: string | null;
  onlineConnected: boolean;
  fillBots: boolean;
  realPlayerCount: number;
  wave: number;
  zombiesAlive: number;
  zombiesRemaining: number;
  zombieWavePause: number;
  alphaKills: number;
  bravoKills: number;
  matchTimeLeft: number; // 300s (5-minute countdown) or elapsed survival time
  matchWinner: TeamId | 'draw' | null;
  scoreboard: ScoreboardEntry[];
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  money: number;
  kills: number;
  deaths: number;
  headshots: number;
  streak: number;
  score: number;
  round: number;
  roundTimeLeft: number;
  enemiesAlive: number;
  enemiesTotal: number;
  playerWins: number;
  botWins: number;
  roundResult: 'win' | 'loss' | null;
  roundReason: string;
  activeWeapon: WeaponDef;
  loadout: {
    primaryId: string;
    secondaryId: string;
    specialId: string;
    activeSlot: 1 | 2 | 3;
  };
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  scoped: boolean;
  scopeType: 'sniper' | 'aug' | 'reddot' | null;
  crosshairSpread: number;
  hitMarker: number;
  hitHeadshot: boolean;
  damageFlash: number;
  damageAngle: number;
  healFlash: number;
  healBanner: { text: string; timer: number } | null;
  borderWarning: boolean;
  speed: number;
  sprinting: boolean;
  wallSliding: boolean;
  wallSlideSide: -1 | 0 | 1;
  jumpsLeft: number;
  grounded: boolean;
  crouching: boolean;
  killBanner: { text: string; sub: string; timer: number } | null;
  killFeed: KillFeedEntry[];
  radar: {
    playerX: number;
    playerZ: number;
    playerYaw: number;
    enemies: RadarEntity[];
    allies: RadarEntity[];
    boxes: RadarBox[];
    healthItems: RadarHealthItem[];
    mapSize: number;
  };
  muted: boolean;
  sensitivity: number;
  mouseSmoothing: number;
  isFullscreen: boolean;
  isSoftwareGl: boolean;
  fps: number;
  frameMs: number;
  graphics: GraphicsSettings;
}

export type ShaderPreset = 'daylight' | 'golden' | 'dusk' | 'flat';
export type FpsLimit = 'unlimited' | 60 | 120 | 144 | 240;
export type BoostPreset = 'mx940' | 'ultra_boost' | 'balanced' | 'realistic' | 'cinema';

export interface GraphicsSettings {
  preset: BoostPreset;
  fpsLimit: FpsLimit;
  renderScale: number; // 0.5 .. 1.5
  shadows: 'off' | 'fast' | 'soft';
  shader: ShaderPreset;
  fov: number; // 65 .. 110
  showFps: boolean;
  tracers: boolean;
  exposure: number; // 0.8 .. 1.4
  bulletDecals: boolean;
}

export const DEFAULT_GRAPHICS: GraphicsSettings = {
  preset: 'realistic',
  fpsLimit: 'unlimited',
  renderScale: 1.0,
  shadows: 'soft',
  shader: 'golden',
  fov: 80,
  showFps: true,
  tracers: true,
  exposure: 1.12,
  bulletDecals: true,
};
