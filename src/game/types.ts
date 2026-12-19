export type GamePhase = 'title' | 'playing' | 'paused' | 'victory';

export type SkinId = 'classic' | 'lava' | 'cyber' | 'gold';

export interface SkinDefinition {
  id: SkinId;
  name: string;
  swatch: string;
  head: number;
  torso: number;
  accent: number;
  arms: number;
  legs: number;
  shoes: number;
  cap: number;
  hatBand: number;
  trail: number;
  metalness: number;
  roughness: number;
  faceVariant: 'happy' | 'cool' | 'determined' | 'crown';
}

export const SKINS: SkinDefinition[] = [
  {
    id: 'classic',
    name: 'Klassik',
    swatch: '#2563eb',
    head: 0xffd166,
    torso: 0x2563eb,
    accent: 0x60a5fa,
    arms: 0xffd166,
    legs: 0x16a34a,
    shoes: 0x1e293b,
    cap: 0xef4444,
    hatBand: 0xf8fafc,
    trail: 0x38bdf8,
    metalness: 0.08,
    roughness: 0.35,
    faceVariant: 'happy',
  },
  {
    id: 'lava',
    name: 'Vulkan',
    swatch: '#f97316',
    head: 0xfdba74,
    torso: 0x1f2937,
    accent: 0xf97316,
    arms: 0x334155,
    legs: 0x111827,
    shoes: 0xea580c,
    cap: 0xf97316,
    hatBand: 0xfef08a,
    trail: 0xfb923c,
    metalness: 0.2,
    roughness: 0.32,
    faceVariant: 'determined',
  },
  {
    id: 'cyber',
    name: 'Smaragd',
    swatch: '#10b981',
    head: 0xe2e8f0,
    torso: 0x0f172a,
    accent: 0x10b981,
    arms: 0x1e293b,
    legs: 0x0f766e,
    shoes: 0x34d399,
    cap: 0x059669,
    hatBand: 0x6ee7b7,
    trail: 0x34d399,
    metalness: 0.35,
    roughness: 0.28,
    faceVariant: 'cool',
  },
  {
    id: 'gold',
    name: 'Champion',
    swatch: '#eab308',
    head: 0xfde047,
    torso: 0xd97706,
    accent: 0xfef08a,
    arms: 0xfacc15,
    legs: 0x1e293b,
    shoes: 0xfacc15,
    cap: 0xfacc15,
    hatBand: 0xffffff,
    trail: 0xfde047,
    metalness: 0.72,
    roughness: 0.22,
    faceVariant: 'crown',
  },
];

export interface StageInfo {
  index: number;
  name: string;
}

export const STAGES: StageInfo[] = [
  { index: 1, name: 'Startinsel' },
  { index: 2, name: 'Smaragd-Kurve' },
  { index: 3, name: 'Lava-Brücke' },
  { index: 4, name: 'Himmels-S-Kurve' },
  { index: 5, name: 'Bewegende Bögen' },
  { index: 6, name: 'Sprungfeder-Schlucht' },
  { index: 7, name: 'Drehwalze' },
  { index: 8, name: 'Bröckel-Bogen' },
  { index: 9, name: 'Turbo-Steilkurve' },
  { index: 10, name: 'Schwebende Säulen' },
  { index: 11, name: 'Doppel-Walze' },
  { index: 12, name: 'Lava-Labyrinth' },
  { index: 13, name: 'Serpentinen-Pass' },
  { index: 14, name: 'Super-Sprung-Türme' },
  { index: 15, name: 'Gletscher-Slalom' },
  { index: 16, name: 'Bröckel-Sprint' },
  { index: 17, name: 'Vulkan-Bogen' },
  { index: 18, name: 'Himmels-Spirale' },
  { index: 19, name: 'Laser-Haarnadel' },
  { index: 20, name: 'Wolken-Festung' },
  { index: 21, name: 'Verbotene Platten' },
  { index: 22, name: 'Regenbogen-Kurve' },
  { index: 23, name: 'Eis-Serpentinen' },
  { index: 24, name: 'Magma-Zickzack' },
  { index: 25, name: 'Triple-Walze' },
  { index: 26, name: 'Katapult-Kamm' },
  { index: 27, name: 'Donner-Boost' },
  { index: 28, name: 'Schatten-Bögen' },
  { index: 29, name: 'Bröckel-Spirale' },
  { index: 30, name: 'Laser-Schachbrett' },
  { index: 31, name: 'Sturm-Plattformen' },
  { index: 32, name: 'Sonnen-S-Kurve' },
  { index: 33, name: 'Vulkan-Turm' },
  { index: 34, name: 'Kristall-Slalom' },
  { index: 35, name: 'Mega-Turbo-Ring' },
  { index: 36, name: 'Königs-Walzen' },
  { index: 37, name: 'Himmels-Sprünge' },
  { index: 38, name: 'Omega-Bröckel' },
  { index: 39, name: 'Giganten-Spirale' },
  { index: 40, name: 'Olymp-Zitadelle' },
];

export interface MinimapPoint {
  x: number;
  z: number;
  stage: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  stage: number;
  totalStages: number;
  stageName: string;
  highestStage: number;
  coins: number;
  totalCoins: number;
  elapsedTime: number;
  deaths: number;
  bestTime: number | null;
  isNewBest: boolean;
  dashReadyRatio: number; // 0..1
  jumpsLeft: number;
  skin: SkinId;
  muted: boolean;
  musicMuted: boolean;
  toast: { id: number; text: string; tone: 'success' | 'warn' | 'info' } | null;
  flash: { id: number; color: 'red' | 'green' | 'gold' } | null;
  cameraZoom: 'near' | 'normal' | 'far';
  progressRatio: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
}

export interface SavedStats {
  bestTime: number | null;
  totalCoinsEver: number;
  selectedSkin: SkinId;
}

const STORAGE_KEY = 'mega_obby_stats_v1';

export function loadSavedStats(): SavedStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestTime: null, totalCoinsEver: 0, selectedSkin: 'classic' };
    const parsed = JSON.parse(raw) as Partial<SavedStats>;
    const validSkins: SkinId[] = ['classic', 'lava', 'cyber', 'gold'];
    return {
      bestTime: typeof parsed.bestTime === 'number' && parsed.bestTime > 0 ? parsed.bestTime : null,
      totalCoinsEver: typeof parsed.totalCoinsEver === 'number' ? parsed.totalCoinsEver : 0,
      selectedSkin: validSkins.includes(parsed.selectedSkin as SkinId)
        ? (parsed.selectedSkin as SkinId)
        : 'classic',
    };
  } catch {
    return { bestTime: null, totalCoinsEver: 0, selectedSkin: 'classic' };
  }
}

export function saveStats(stats: SavedStats): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}
