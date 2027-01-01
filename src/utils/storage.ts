import type { GameSettings, GameSpeed, SavedMatchState, ThemeColor } from '../game/types';

const SETTINGS_KEY = 'hokm_settings_v4';
const PREV_SETTINGS_KEY = 'hokm_settings_v3';
const SAVED_MATCH_KEY = 'hokm_saved_match_v2';

const VALID_THEMES: ThemeColor[] = ['gold', 'red', 'blue', 'green', 'turquoise'];

export const DEFAULT_SETTINGS: GameSettings = {
  speed: 4,
  musicEnabled: true,
  musicTrack: 'stay',
  musicVolume: 0.35,
  videoBackgroundEnabled: false,
  sfxEnabled: true,
  cardBackId: 'royal-obsidian-crown',
  carpetId: 'abrisam-emerald',
  themeColor: 'gold',
};

export const SPEED_LABELS: Record<GameSpeed, string> = {
  1: 'خیلی آهسته',
  2: 'آهسته',
  3: 'متوسط',
  4: 'سریع',
  5: 'خیلی سریع',
};

export function getSpeedMultipliers(speed: GameSpeed): {
  dealDelay: number;
  dealFlightSec: number;
  cardPlaySec: number;
  botTurnDelay: number;
  trickHoldDelay: number;
} {
  switch (speed) {
    case 1:
      return {
        dealDelay: 290,
        dealFlightSec: 0.44,
        cardPlaySec: 0.4,
        botTurnDelay: 1050,
        trickHoldDelay: 1600,
      };
    case 2:
      return {
        dealDelay: 210,
        dealFlightSec: 0.34,
        cardPlaySec: 0.31,
        botTurnDelay: 760,
        trickHoldDelay: 1200,
      };
    case 3:
      return {
        dealDelay: 145,
        dealFlightSec: 0.25,
        cardPlaySec: 0.23,
        botTurnDelay: 520,
        trickHoldDelay: 900,
      };
    case 4:
      return {
        dealDelay: 95,
        dealFlightSec: 0.18,
        cardPlaySec: 0.17,
        botTurnDelay: 350,
        trickHoldDelay: 660,
      };
    case 5:
      return {
        dealDelay: 58,
        dealFlightSec: 0.13,
        cardPlaySec: 0.12,
        botTurnDelay: 210,
        trickHoldDelay: 450,
      };
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        speed:
          parsed.speed && parsed.speed >= 1 && parsed.speed <= 5
            ? (parsed.speed as GameSpeed)
            : DEFAULT_SETTINGS.speed,
        musicEnabled:
          typeof parsed.musicEnabled === 'boolean'
            ? parsed.musicEnabled
            : DEFAULT_SETTINGS.musicEnabled,
        musicTrack: parsed.musicTrack === 'pixtam' ? 'pixtam' : 'stay',
        musicVolume: typeof parsed.musicVolume === 'number' ? Math.min(1, Math.max(0, parsed.musicVolume)) : DEFAULT_SETTINGS.musicVolume,
        videoBackgroundEnabled: typeof parsed.videoBackgroundEnabled === 'boolean' ? parsed.videoBackgroundEnabled : false,
        sfxEnabled:
          typeof parsed.sfxEnabled === 'boolean'
            ? parsed.sfxEnabled
            : DEFAULT_SETTINGS.sfxEnabled,
        cardBackId: parsed.cardBackId || DEFAULT_SETTINGS.cardBackId,
        carpetId: parsed.carpetId || DEFAULT_SETTINGS.carpetId,
        themeColor:
          parsed.themeColor && VALID_THEMES.includes(parsed.themeColor)
            ? parsed.themeColor
            : DEFAULT_SETTINGS.themeColor,
      };
    }
    const prevRaw = localStorage.getItem(PREV_SETTINGS_KEY);
    if (prevRaw) {
      const prev = JSON.parse(prevRaw) as Partial<GameSettings>;
      return {
        speed:
          prev.speed && prev.speed >= 1 && prev.speed <= 5
            ? (prev.speed as GameSpeed)
            : DEFAULT_SETTINGS.speed,
        musicEnabled:
          typeof prev.musicEnabled === 'boolean'
            ? prev.musicEnabled
            : DEFAULT_SETTINGS.musicEnabled,
        musicTrack: 'stay',
        musicVolume: DEFAULT_SETTINGS.musicVolume,
        videoBackgroundEnabled: false,
        sfxEnabled:
          typeof prev.sfxEnabled === 'boolean'
            ? prev.sfxEnabled
            : DEFAULT_SETTINGS.sfxEnabled,
        cardBackId: prev.cardBackId || DEFAULT_SETTINGS.cardBackId,
        carpetId: DEFAULT_SETTINGS.carpetId,
        themeColor: DEFAULT_SETTINGS.themeColor,
      };
    }
    return DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedMatch(): SavedMatchState | null {
  try {
    const raw = localStorage.getItem(SAVED_MATCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedMatchState;
    if (!parsed || typeof parsed.usScore !== 'number' || !parsed.hands) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveMatchState(state: SavedMatchState): void {
  try {
    localStorage.setItem(SAVED_MATCH_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearSavedMatch(): void {
  try {
    localStorage.removeItem(SAVED_MATCH_KEY);
  } catch {
    // Ignore
  }
}
