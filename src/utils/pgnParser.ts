import { Chess } from 'chess.js';
import type { CapturedPieces, ChessComGame, ParsedGame, ParsedMove } from '../types/chess';
import { detectGameOpening, parseEcoUrlName } from '../data/openings';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const START_COUNTS: Record<string, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
};

const PIECE_SORT_ORDER = ['q', 'r', 'b', 'n', 'p'];

export function computeCapturedFromFen(fen: string): CapturedPieces {
  const boardPart = fen.split(' ')[0];
  const whitePresent: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const blackPresent: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    if (!(lower in PIECE_VALUES)) continue;
    if (ch === ch.toUpperCase()) {
      if (lower in whitePresent) whitePresent[lower]++;
      whiteMaterial += PIECE_VALUES[lower];
    } else {
      if (lower in blackPresent) blackPresent[lower]++;
      blackMaterial += PIECE_VALUES[lower];
    }
  }

  const byWhite: string[] = [];
  const byBlack: string[] = [];

  for (const p of PIECE_SORT_ORDER) {
    const missingBlack = Math.max(0, START_COUNTS[p] - blackPresent[p]);
    for (let i = 0; i < missingBlack; i++) byWhite.push(p);

    const missingWhite = Math.max(0, START_COUNTS[p] - whitePresent[p]);
    for (let i = 0; i < missingWhite; i++) byBlack.push(p);
  }

  return {
    byWhite,
    byBlack,
    materialDiff: whiteMaterial - blackMaterial,
  };
}

/**
 * Parse clock string "H:MM:SS.d" or "M:SS" into seconds
 */
export function parseClockToSeconds(clock?: string): number | undefined {
  if (!clock) return undefined;
  const parts = clock.trim().split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return undefined;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0];
}

export function formatClockDisplay(seconds?: number, rawClock?: string): string {
  if (seconds === undefined && !rawClock) return '--:--';
  const s = seconds ?? parseClockToSeconds(rawClock) ?? 0;
  const clamped = Math.max(0, s);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);

  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  if (clamped < 20) {
    return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Extract [%clk H:MM:SS.d] annotations in exact move order from raw Chess.com PGN
 */
function extractClocksFromPgn(pgn: string): (string | undefined)[] {
  // Strip header tags first
  const body = pgn.replace(/^\[[^\]]*\]\s*$/gm, '').trim();
  const clocks: (string | undefined)[] = [];
  // Split around comment blocks while tracking SAN tokens
  const regex = /\{\s*\[%clk\s+([0-9:.]+)\][^}]*\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    clocks.push(match[1]);
  }
  return clocks;
}

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function getChessComGameId(url: string): string {
  return `chesscom_${hashString(url)}`;
}

/**
 * Parse any PGN string into a rich ParsedGame object
 */
export function parsePgnGame(
  pgn: string,
  extra?: {
    chessComGame?: ChessComGame;
    perspectiveUsername?: string;
    playerAvatar?: string;
    playerTitle?: string;
  }
): ParsedGame | null {
  if (!pgn || !pgn.trim()) return null;

  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    // Fallback: try stripping tricky comments/annotations and retry
    try {
      const cleaned = pgn
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\$\d+/g, ' ');
      chess.loadPgn(cleaned);
    } catch {
      return null;
    }
  }

  const headers = chess.header();
  const verboseMoves = chess.history({ verbose: true });
  if (verboseMoves.length === 0) return null;

  const clocks = extractClocksFromPgn(pgn);
  const initialFen = headers.FEN || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const replay = new Chess(initialFen);
  const parsedMoves: ParsedMove[] = [];
  const fensAfter: string[] = [];

  // Parse time control base+increment to compute time spent per move
  const tcRaw = extra?.chessComGame?.time_control || headers.TimeControl || '';
  const tcParts = tcRaw.split('+').map(Number);
  const baseSec = !Number.isNaN(tcParts[0]) && tcParts[0] > 0 ? tcParts[0] : undefined;
  const incSec = !Number.isNaN(tcParts[1]) && tcParts[1] >= 0 ? tcParts[1] : 0;

  let prevWhiteClock = baseSec;
  let prevBlackClock = baseSec;

  for (let i = 0; i < verboseMoves.length; i++) {
    const m = verboseMoves[i];
    const fenBefore = replay.fen();
    replay.move({
      from: m.from,
      to: m.to,
      promotion: m.promotion,
    });
    const fenAfter = replay.fen();
    fensAfter.push(fenAfter);

    const rawClock = clocks[i];
    const clockSec = parseClockToSeconds(rawClock);
    let timeSpentSec: number | undefined;

    if (clockSec !== undefined) {
      if (m.color === 'w') {
        if (prevWhiteClock !== undefined) {
          timeSpentSec = Math.max(0, Number((prevWhiteClock + (i >= 2 ? incSec : 0) - clockSec).toFixed(1)));
        }
        prevWhiteClock = clockSec;
      } else {
        if (prevBlackClock !== undefined) {
          timeSpentSec = Math.max(0, Number((prevBlackClock + (i >= 2 ? incSec : 0) - clockSec).toFixed(1)));
        }
        prevBlackClock = clockSec;
      }
    }

    parsedMoves.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: m.color,
      san: m.san,
      uci: `${m.from}${m.to}${m.promotion || ''}`,
      from: m.from,
      to: m.to,
      piece: m.piece,
      captured: m.captured,
      promotion: m.promotion,
      flags: m.flags,
      fenBefore,
      fenAfter,
      clock: rawClock,
      clockSeconds: clockSec,
      timeSpentSec,
      capturedState: computeCapturedFromFen(fenAfter),
    });
  }

  const cg = extra?.chessComGame;
  const whiteName = cg?.white.username || headers.White || 'White';
  const blackName = cg?.black.username || headers.Black || 'Black';
  const whiteRating = cg?.white.rating ?? (headers.WhiteElo ? Number(headers.WhiteElo) : undefined);
  const blackRating = cg?.black.rating ?? (headers.BlackElo ? Number(headers.BlackElo) : undefined);

  const ecoFromUrl = parseEcoUrlName(cg?.eco || headers.ECOUrl || undefined);
  const detectedOpening = detectGameOpening(
    fensAfter,
    headers.ECO || undefined,
    ecoFromUrl || headers.Opening || undefined
  );

  const perspectiveUser = extra?.perspectiveUsername?.toLowerCase();
  let perspective: 'w' | 'b' = 'w';
  if (perspectiveUser) {
    if (blackName.toLowerCase() === perspectiveUser) {
      perspective = 'b';
    }
  }

  const dateStr = cg?.end_time
    ? new Date(cg.end_time * 1000).toISOString().slice(0, 10)
    : headers.UTCDate || headers.Date || new Date().toISOString().slice(0, 10);

  let result = headers.Result || '*';
  if (result === '*' && cg) {
    if (cg.white.result === 'win') result = '1-0';
    else if (cg.black.result === 'win') result = '0-1';
    else result = '1/2-1/2';
  }

  const id = cg?.url ? `chesscom_${hashString(cg.url)}` : `pgn_${hashString(pgn.trim())}`;

  return {
    id,
    pgn,
    url: cg?.url || headers.Link || undefined,
    white: {
      name: whiteName,
      rating: Number.isFinite(whiteRating) ? whiteRating : undefined,
      title:
        perspectiveUser && whiteName.toLowerCase() === perspectiveUser
          ? extra?.playerTitle
          : undefined,
      avatar:
        perspectiveUser && whiteName.toLowerCase() === perspectiveUser
          ? extra?.playerAvatar
          : undefined,
      result: cg?.white.result,
    },
    black: {
      name: blackName,
      rating: Number.isFinite(blackRating) ? blackRating : undefined,
      title:
        perspectiveUser && blackName.toLowerCase() === perspectiveUser
          ? extra?.playerTitle
          : undefined,
      avatar:
        perspectiveUser && blackName.toLowerCase() === perspectiveUser
          ? extra?.playerAvatar
          : undefined,
      result: cg?.black.result,
    },
    result,
    date: dateStr,
    timeControl: tcRaw || undefined,
    timeClass: cg?.time_class,
    termination: headers.Termination || undefined,
    eco: headers.ECO || detectedOpening.eco || undefined,
    openingName: ecoFromUrl || detectedOpening.name,
    initialFen,
    moves: parsedMoves,
    chessComAccuracies: cg?.accuracies,
    perspective,
  };
}

/**
 * Classic Kasparov vs Topalov (1999) — "Kasparov's Immortal" for instant PGN demo
 */
export const SAMPLE_IMMORTAL_PGN = `[Event "Hoogovens Group A"]
[Site "Wijk aan Zee NED"]
[Date "1999.01.20"]
[White "Garry Kasparov"]
[Black "Veselin Topalov"]
[Result "1-0"]
[WhiteElo "2812"]
[BlackElo "2700"]
[ECO "B07"]
[Opening "Pirc Defense"]

1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 Rd3 40. Qa8 c3 41. Qa4+ Ke1 42. f4 f5 43. Kc1 Rd2 44. Qa7 1-0`;
