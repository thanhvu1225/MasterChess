import type { ChessComGame, ChessComProfile, ChessComStats } from '../types/chess';

const DIRECT_BASE = 'https://api.chess.com/pub';
const PROXY_BASE = '/chess-api';

const responseCache = new Map<string, unknown>();

export class ChessApiError extends Error {
  public readonly status: number;
  public readonly code: 'NOT_FOUND' | 'RATE_LIMIT' | 'NETWORK';

  constructor(message: string, status: number, code: 'NOT_FOUND' | 'RATE_LIMIT' | 'NETWORK') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function fetchJson<T>(endpoint: string): Promise<T> {
  if (responseCache.has(endpoint)) {
    return responseCache.get(endpoint) as T;
  }

  // Prefer Vite dev proxy locally (injects custom User-Agent), otherwise call Chess.com direct
  const candidates = import.meta.env.DEV
    ? [`${PROXY_BASE}${endpoint}`, `${DIRECT_BASE}${endpoint}`]
    : [`${DIRECT_BASE}${endpoint}`];

  let lastError: ChessApiError | null = null;

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (res.status === 404) {
        throw new ChessApiError('Player or resource not found', 404, 'NOT_FOUND');
      }
      if (res.status === 429) {
        throw new ChessApiError('Chess.com API rate limit reached', 429, 'RATE_LIMIT');
      }
      if (!res.ok) {
        lastError = new ChessApiError(`HTTP ${res.status}`, res.status, 'NETWORK');
        continue;
      }

      const data = (await res.json()) as T;
      responseCache.set(endpoint, data);
      return data;
    } catch (err) {
      if (err instanceof ChessApiError && err.code === 'NOT_FOUND') {
        throw err;
      }
      lastError =
        err instanceof ChessApiError
          ? err
          : new ChessApiError('Network error fetching Chess.com API', 0, 'NETWORK');
    }
  }

  throw lastError ?? new ChessApiError('Failed to fetch Chess.com API', 0, 'NETWORK');
}

export async function fetchPlayerProfile(username: string): Promise<ChessComProfile> {
  const clean = encodeURIComponent(username.trim().toLowerCase());
  return fetchJson<ChessComProfile>(`/player/${clean}`);
}

export async function fetchPlayerStats(username: string): Promise<ChessComStats> {
  const clean = encodeURIComponent(username.trim().toLowerCase());
  return fetchJson<ChessComStats>(`/player/${clean}/stats`);
}

/**
 * Returns archive months sorted NEWEST first, e.g. [{ year: '2026', month: '12', label: '12/2026', endpoint: '...' }]
 */
export interface GameArchiveMonth {
  year: string;
  month: string;
  key: string; // YYYY-MM
  endpoint: string;
}

export async function fetchGameArchives(username: string): Promise<GameArchiveMonth[]> {
  const clean = encodeURIComponent(username.trim().toLowerCase());
  const data = await fetchJson<{ archives: string[] }>(`/player/${clean}/games/archives`);
  const list = (data.archives || [])
    .map((url) => {
      const match = url.match(/\/games\/(\d{4})\/(\d{2})$/);
      if (!match) return null;
      const [, year, month] = match;
      return {
        year,
        month,
        key: `${year}-${month}`,
        endpoint: `/player/${clean}/games/${year}/${month}`,
      };
    })
    .filter((item): item is GameArchiveMonth => item !== null)
    .reverse(); // Newest first

  return list;
}

export async function fetchMonthlyGames(endpoint: string): Promise<ChessComGame[]> {
  const data = await fetchJson<{ games: ChessComGame[] }>(endpoint);
  // Filter to standard chess with PGN available and sort newest first
  return (data.games || [])
    .filter((g) => g.rules === 'chess' && Boolean(g.pgn))
    .sort((a, b) => (b.end_time || 0) - (a.end_time || 0));
}

export function extractCountryCode(countryUrl?: string): string {
  if (!countryUrl) return '';
  const parts = countryUrl.split('/');
  return (parts[parts.length - 1] || '').toUpperCase();
}

export function countryCodeToFlag(code: string): string {
  if (!code || code.length !== 2) return '🌍';
  const upper = code.toUpperCase();
  // Regional indicator symbols
  const codePoints = [...upper].map((c) => 127397 + c.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

export function formatTimeControl(tc?: string): string {
  if (!tc) return '-';
  if (tc.includes('/')) {
    const parts = tc.split('/');
    const days = Math.round(Number(parts[1]) / 86400);
    return days > 0 ? `${days}d` : 'Daily';
  }
  const [baseStr, incStr] = tc.split('+');
  const baseSec = Number(baseStr);
  if (Number.isNaN(baseSec)) return tc;
  const mins = baseSec >= 60 ? `${baseSec / 60}` : `${baseSec}s`;
  return incStr ? `${mins}+${incStr}` : `${mins} min`;
}

export function getPlayerOutcome(
  game: ChessComGame,
  username: string
): 'win' | 'loss' | 'draw' {
  const lower = username.toLowerCase();
  const isWhite = game.white.username.toLowerCase() === lower;
  const side = isWhite ? game.white : game.black;
  if (side.result === 'win') return 'win';
  const drawCodes = new Set([
    'agreed',
    'repetition',
    'stalemate',
    'insufficient',
    '50move',
    'timevsinsufficient',
  ]);
  if (drawCodes.has(side.result)) return 'draw';
  return 'loss';
}

const RECENT_KEY = 'master_chess_recent_players_v1';

export function getRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(username: string): string[] {
  const clean = username.trim();
  if (!clean) return getRecentSearches();
  const existing = getRecentSearches().filter((u) => u.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...existing].slice(0, 8);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore quota
  }
  return next;
}
