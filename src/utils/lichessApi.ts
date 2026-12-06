import type { ChessComGame, ChessComProfile, ChessComStats, RatingStat } from '../types/chess';
import { ChessApiError } from './chessComApi';
import type { GrandmasterPreset } from '../data/grandmasters';

const LICHESS_DIRECT = 'https://lichess.org/api';
const LICHESS_PROXY = '/lichess-api';

const lichessProfileCache = new Map<string, { profile: ChessComProfile; stats: ChessComStats }>();
const lichessGamesCache = new Map<string, ChessComGame[]>();

export const FEATURED_LICHESS_PLAYERS: GrandmasterPreset[] = [
  { username: 'DrNykterstein', displayName: 'Magnus Carlsen', title: 'GM', country: 'NO', flag: '🇳🇴' },
  { username: 'Liem_Chess', displayName: 'Lê Quang Liêm', title: 'GM', country: 'VN', flag: '🇻🇳' },
  { username: 'Alireza2003', displayName: 'Alireza Firouzja', title: 'GM', country: 'FR', flag: '🇫🇷' },
  { username: 'nihalsarin2004', displayName: 'Nihal Sarin', title: 'GM', country: 'IN', flag: '🇮🇳' },
  { username: 'penguingim1', displayName: 'Andrew Tang', title: 'GM', country: 'US', flag: '🇺🇸' },
  { username: 'RebeccaHarris', displayName: 'Daniel Naroditsky', title: 'GM', country: 'US', flag: '🇺🇸' },
  { username: 'EricRosen', displayName: 'Eric Rosen', title: 'IM', country: 'US', flag: '🇺🇸' },
  { username: 'Zhigalko_Sergei', displayName: 'Sergei Zhigalko', title: 'GM', country: 'BY', flag: '🇧🇾' },
];

interface LichessPerf {
  games?: number;
  rating?: number;
  rd?: number;
  prog?: number;
}

interface LichessUserResponse {
  id: string;
  username: string;
  title?: string;
  profile?: {
    realName?: string;
    firstName?: string;
    lastName?: string;
    country?: string;
    location?: string;
  };
  createdAt?: number;
  seenAt?: number;
  url?: string;
  count?: {
    all?: number;
    win?: number;
    loss?: number;
    draw?: number;
  };
  perfs?: {
    bullet?: LichessPerf;
    blitz?: LichessPerf;
    rapid?: LichessPerf;
    classical?: LichessPerf;
    correspondence?: LichessPerf;
  };
}

interface LichessGameItem {
  id: string;
  rated: boolean;
  variant: string;
  speed: string;
  perf: string;
  createdAt: number;
  lastMoveAt: number;
  status: string;
  winner?: 'white' | 'black';
  players: {
    white: {
      user?: { name: string; title?: string; id: string };
      rating?: number;
    };
    black: {
      user?: { name: string; title?: string; id: string };
      rating?: number;
    };
  };
  opening?: {
    eco?: string;
    name?: string;
  };
  clock?: {
    initial: number;
    increment: number;
  };
  pgn?: string;
}

function mapPerf(perf?: LichessPerf): RatingStat | undefined {
  if (!perf || !perf.rating) return undefined;
  return {
    last: {
      rating: perf.rating,
      date: Math.floor(Date.now() / 1000),
      rd: perf.rd,
    },
  };
}

async function fetchLichessText(endpoint: string, accept: string): Promise<string> {
  const candidates = import.meta.env.DEV
    ? [`${LICHESS_PROXY}${endpoint}`, `${LICHESS_DIRECT}${endpoint}`]
    : [`${LICHESS_DIRECT}${endpoint}`];

  let lastErr: ChessApiError | null = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url, { headers: { Accept: accept } });
      if (res.status === 404) {
        throw new ChessApiError('Lichess player not found', 404, 'NOT_FOUND');
      }
      if (res.status === 429) {
        throw new ChessApiError('Lichess rate limit reached', 429, 'RATE_LIMIT');
      }
      if (!res.ok) {
        lastErr = new ChessApiError(`Lichess HTTP ${res.status}`, res.status, 'NETWORK');
        continue;
      }
      return await res.text();
    } catch (err) {
      if (err instanceof ChessApiError && err.code === 'NOT_FOUND') throw err;
      lastErr =
        err instanceof ChessApiError
          ? err
          : new ChessApiError('Network error reaching Lichess API', 0, 'NETWORK');
    }
  }
  throw lastErr ?? new ChessApiError('Failed to reach Lichess API', 0, 'NETWORK');
}

export async function fetchLichessProfileAndStats(
  username: string
): Promise<{ profile: ChessComProfile; stats: ChessComStats }> {
  const clean = username.trim().toLowerCase();
  if (lichessProfileCache.has(clean)) {
    return lichessProfileCache.get(clean)!;
  }

  const raw = await fetchLichessText(`/user/${encodeURIComponent(clean)}`, 'application/json');
  const data = JSON.parse(raw) as LichessUserResponse;

  const fullName =
    data.profile?.realName ||
    [data.profile?.firstName, data.profile?.lastName].filter(Boolean).join(' ') ||
    undefined;

  const profile: ChessComProfile = {
    username: data.username,
    title: data.title,
    name: fullName,
    country: data.profile?.country ? `https://lichess.org/country/${data.profile.country}` : undefined,
    url: data.url || `https://lichess.org/@/${data.username}`,
    joined: data.createdAt ? Math.floor(data.createdAt / 1000) : undefined,
    last_online: data.seenAt ? Math.floor(data.seenAt / 1000) : undefined,
  };

  const stats: ChessComStats = {
    chess_bullet: mapPerf(data.perfs?.bullet),
    chess_blitz: mapPerf(data.perfs?.blitz),
    chess_rapid: mapPerf(data.perfs?.rapid || data.perfs?.classical),
    chess_daily: mapPerf(data.perfs?.correspondence),
  };

  if (data.count && stats.chess_blitz) {
    stats.chess_blitz.record = {
      win: data.count.win ?? 0,
      loss: data.count.loss ?? 0,
      draw: data.count.draw ?? 0,
    };
  }

  const result = { profile, stats };
  lichessProfileCache.set(clean, result);
  return result;
}

function mapLichessSpeed(speed: string): string {
  if (speed === 'ultraBullet' || speed === 'bullet') return 'bullet';
  if (speed === 'blitz') return 'blitz';
  if (speed === 'rapid' || speed === 'classical') return 'rapid';
  return 'daily';
}

export async function fetchLichessRecentGames(
  username: string,
  maxGames = 60
): Promise<ChessComGame[]> {
  const clean = username.trim().toLowerCase();
  const cacheKey = `${clean}_${maxGames}`;
  if (lichessGamesCache.has(cacheKey)) {
    return lichessGamesCache.get(cacheKey)!;
  }

  const raw = await fetchLichessText(
    `/games/user/${encodeURIComponent(clean)}?max=${maxGames}&pgnInJson=true&clocks=true&opening=true&perfType=bullet,blitz,rapid,classical,correspondence`,
    'application/x-ndjson'
  );

  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const mapped: ChessComGame[] = [];

  for (const line of lines) {
    try {
      const g = JSON.parse(line) as LichessGameItem;
      if (g.variant !== 'standard' || !g.pgn) continue;

      const whiteName = g.players.white.user?.name || 'Anonymous';
      const blackName = g.players.black.user?.name || 'Anonymous';

      const whiteResult =
        g.winner === 'white'
          ? 'win'
          : g.winner === 'black'
            ? g.status || 'resigned'
            : 'agreed';
      const blackResult =
        g.winner === 'black'
          ? 'win'
          : g.winner === 'white'
            ? g.status || 'resigned'
            : 'agreed';

      const tc = g.clock ? `${g.clock.initial}+${g.clock.increment}` : '1/86400';
      const ecoSlug = g.opening?.name
        ? `https://www.chess.com/openings/${encodeURIComponent(g.opening.name.replace(/\s+/g, '-'))}`
        : undefined;

      mapped.push({
        url: `https://lichess.org/${g.id}`,
        pgn: g.pgn,
        time_control: tc,
        end_time: Math.floor((g.lastMoveAt || g.createdAt) / 1000),
        rated: g.rated,
        time_class: mapLichessSpeed(g.speed),
        rules: 'chess',
        eco: ecoSlug,
        white: {
          username: whiteName,
          rating: g.players.white.rating || 1500,
          result: whiteResult,
        },
        black: {
          username: blackName,
          rating: g.players.black.rating || 1500,
          result: blackResult,
        },
      });
    } catch {
      // skip malformed NDJSON line
    }
  }

  lichessGamesCache.set(cacheKey, mapped);
  return mapped;
}
