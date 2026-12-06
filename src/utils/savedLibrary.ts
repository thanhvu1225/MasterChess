import type { GameReviewResult, ParsedGame } from '../types/chess';

export interface SavedGameRecord {
  id: string;
  game: ParsedGame;
  savedAt: number;
  updatedAt: number;
  starred: boolean;
  note: string;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  reviewedDepth?: number;
}

const LIBRARY_KEY = 'master_chess_saved_library_v1';
const MAX_LIBRARY_ITEMS = 60;

function readAll(): SavedGameRecord[] {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedGameRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAll(records: SavedGameRecord[]) {
  try {
    // Keep all starred items plus newest non-starred up to cap
    const starred = records.filter((r) => r.starred);
    const nonStarred = records.filter((r) => !r.starred).slice(0, Math.max(10, MAX_LIBRARY_ITEMS - starred.length));
    const merged = [...starred, ...nonStarred].sort((a, b) => b.updatedAt - a.updatedAt);
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(merged));
  } catch {
    // Handle storage quota gracefully by trimming non-starred
    try {
      const trimmed = records
        .sort((a, b) => Number(b.starred) - Number(a.starred) || b.updatedAt - a.updatedAt)
        .slice(0, 20);
      localStorage.setItem(LIBRARY_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore
    }
  }
}

export function getSavedLibrary(): SavedGameRecord[] {
  return readAll().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getSavedRecord(gameId: string): SavedGameRecord | undefined {
  return readAll().find((r) => r.id === gameId);
}

export function isGameStarred(gameId: string): boolean {
  return Boolean(getSavedRecord(gameId)?.starred);
}

export function toggleStarGame(
  game: ParsedGame,
  review?: GameReviewResult | null
): { starred: boolean; records: SavedGameRecord[] } {
  const all = readAll();
  const idx = all.findIndex((r) => r.id === game.id);
  const now = Date.now();
  let nextStarred = true;

  if (idx >= 0) {
    nextStarred = !all[idx].starred;
    all[idx] = {
      ...all[idx],
      game,
      starred: nextStarred,
      updatedAt: now,
      whiteAccuracy: review?.whiteAccuracy ?? all[idx].whiteAccuracy,
      blackAccuracy: review?.blackAccuracy ?? all[idx].blackAccuracy,
      reviewedDepth: review?.depth ?? all[idx].reviewedDepth,
    };
  } else {
    all.unshift({
      id: game.id,
      game,
      savedAt: now,
      updatedAt: now,
      starred: true,
      note: '',
      whiteAccuracy: review?.whiteAccuracy,
      blackAccuracy: review?.blackAccuracy,
      reviewedDepth: review?.depth,
    });
  }

  writeAll(all);
  return { starred: nextStarred, records: getSavedLibrary() };
}

export function recordReviewedGame(game: ParsedGame, review: GameReviewResult): void {
  const all = readAll();
  const idx = all.findIndex((r) => r.id === game.id);
  const now = Date.now();

  if (idx >= 0) {
    all[idx] = {
      ...all[idx],
      game,
      updatedAt: now,
      whiteAccuracy: review.whiteAccuracy,
      blackAccuracy: review.blackAccuracy,
      reviewedDepth: review.depth,
    };
  } else {
    all.unshift({
      id: game.id,
      game,
      savedAt: now,
      updatedAt: now,
      starred: false,
      note: '',
      whiteAccuracy: review.whiteAccuracy,
      blackAccuracy: review.blackAccuracy,
      reviewedDepth: review.depth,
    });
  }

  writeAll(all);
}

export function updateSavedGameNote(gameId: string, note: string): SavedGameRecord[] {
  const all = readAll();
  const idx = all.findIndex((r) => r.id === gameId);
  if (idx >= 0) {
    all[idx] = {
      ...all[idx],
      note,
      updatedAt: Date.now(),
    };
    writeAll(all);
  }
  return getSavedLibrary();
}

export function removeSavedGame(gameId: string): SavedGameRecord[] {
  const next = readAll().filter((r) => r.id !== gameId);
  writeAll(next);
  return getSavedLibrary();
}
