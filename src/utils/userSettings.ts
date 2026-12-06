import type { BoardThemeId, Language } from '../types/chess';

export interface UserSettings {
  lang: Language;
  boardTheme: BoardThemeId;
  defaultDepth: 12 | 14 | 16 | 18;
  liveMultiPv: 1 | 2 | 3 | 4 | 5;
  soundEnabled: boolean;
  showCoordinates: boolean;
  autoShowHints: boolean;
  autoShowLiveStrip: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  lang: 'vi',
  boardTheme: 'classic',
  defaultDepth: 14,
  liveMultiPv: 3,
  soundEnabled: true,
  showCoordinates: true,
  autoShowHints: false,
  autoShowLiveStrip: false,
};

const SETTINGS_KEY = 'master_chess_user_settings_v1';

export function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_USER_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function clearReviewCache(): number {
  let removed = 0;
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('master_chess_review_v2_') || k === 'master_chess_review_index_v2')) {
        keysToDelete.push(k);
      }
    }
    for (const k of keysToDelete) {
      localStorage.removeItem(k);
      removed++;
    }
  } catch {
    // ignore
  }
  return removed;
}
