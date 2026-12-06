import { Chess } from 'chess.js';
import type {
  AnalyzedMove,
  ClassificationCounts,
  EvalScore,
  GameReviewResult,
  Language,
  MoveClassification,
  ParsedGame,
  ParsedMove,
  PhaseGrade,
  PlayerPhaseGrades,
} from '../types/chess';
import { detectGameOpening, lookupOpeningByFen } from '../data/openings';
import { PIECE_NAMES } from '../utils/i18n';
import { recordReviewedGame } from '../utils/savedLibrary';
import { reviewEngine, type PositionEvalResult } from './stockfishService';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Convert evaluation score (White's perspective) to Win Probability (0..100) for the specified side.
 * Uses the exact Chess.com / Lichess logistic Expected Points formula.
 */
export function evalToWinProbability(score: EvalScore, perspective: 'w' | 'b'): number {
  if (score.mate !== undefined) {
    // Check special mate: 0 / -0 (already checkmated on board)
    if (score.mate === 0) {
      const whiteWon = score.cp > 0;
      return (perspective === 'w' ? whiteWon : !whiteWon) ? 100 : 0;
    }
    const whiteMating = score.mate > 0;
    const sideMating = perspective === 'w' ? whiteMating : !whiteMating;
    return sideMating ? 100 : 0;
  }

  const cpForSide = perspective === 'w' ? score.cp : -score.cp;
  const clampedCp = Math.max(-4000, Math.min(4000, cpForSide));
  const winChance = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clampedCp)) - 1);
  return Math.max(0, Math.min(100, winChance));
}

/**
 * Convert Win% drop (Expected Points Lost) to per-move Accuracy (0..100).
 * Mirrors Chess.com CAPS2 / Lichess accuracy curve.
 */
export function winLossToMoveAccuracy(winLoss: number): number {
  if (winLoss <= 0.2) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Format an EvalScore for display (e.g. "+1.4", "-0.3", "M3", "-M2", "0.0")
 */
export function formatEval(score?: EvalScore): string {
  if (!score) return '0.0';
  if (score.mate !== undefined) {
    if (score.mate === 0) {
      return score.cp >= 0 ? '1-0' : '0-1';
    }
    const abs = Math.abs(score.mate);
    return score.mate > 0 ? `M${abs}` : `-M${abs}`;
  }
  const pawns = score.cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

/**
 * Compute White's visual bar percentage (5..95, or 0/100 for mate)
 */
export function evalToBarPercent(score?: EvalScore): number {
  if (!score) return 50;
  if (score.mate !== undefined) {
    if (score.mate === 0) return score.cp >= 0 ? 100 : 0;
    return score.mate > 0 ? 100 : 0;
  }
  // Smooth sigmoid centered at 0cp; +4.0 -> ~82%, +8.0 -> ~94%
  const win = evalToWinProbability(score, 'w');
  return Math.max(3, Math.min(97, win));
}

function createEmptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    forced: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function getMaterialForSide(fen: string, side: 'w' | 'b'): number {
  const board = fen.split(' ')[0];
  let total = 0;
  for (const ch of board) {
    const lower = ch.toLowerCase();
    if (!(lower in PIECE_VALUES)) continue;
    const isWhite = ch === ch.toUpperCase();
    if ((side === 'w' && isWhite) || (side === 'b' && !isWhite)) {
      total += PIECE_VALUES[lower];
    }
  }
  return total;
}

/**
 * Detect whether the played move sacrifices a piece (or offers an exchange/piece sacrifice)
 * that the opponent can legally capture for material profit on the very next turn.
 */
function detectPieceSacrifice(
  move: ParsedMove,
  evalAfterLines: PositionEvalResult
): { isSacrifice: boolean; sacrificedPiece?: string } {
  const movedVal = PIECE_VALUES[move.piece] || 0;
  const capturedVal = move.captured ? PIECE_VALUES[move.captured] || 0 : 0;

  // Pawn moves generally aren't piece sacrifices (except promotions which gain material)
  if (movedVal < 3) return { isSacrifice: false };

  try {
    const afterChess = new Chess(move.fenAfter);
    const opponentMoves = afterChess.moves({ verbose: true });

    // Case 1: The moved piece moved onto a square where opponent can immediately capture it
    // with net material gain (e.g. Rxd4 where pawn/knight takes rook -> loses 4 or 2 pts)
    const capturesOnDest = opponentMoves.filter((m) => m.to === move.to && m.captured);
    if (capturesOnDest.length > 0 && movedVal - capturedVal >= 2) {
      // Check if recapture leaves mover down material OR if a cheaper attacker takes it
      const cheapestAttacker = Math.min(...capturesOnDest.map((m) => PIECE_VALUES[m.piece] || 9));
      if (cheapestAttacker < movedVal || capturesOnDest.length >= 2) {
        return { isSacrifice: true, sacrificedPiece: move.piece };
      }
      // Or check if engine's top reply for opponent actually captures the piece and leaves mover down material
      const topOppUci = evalAfterLines.bestMoveUci;
      if (topOppUci && topOppUci.slice(2, 4) === move.to) {
        return { isSacrifice: true, sacrificedPiece: move.piece };
      }
    }

    // Case 2: Leaving a piece en prise (silent sacrifice / counter-attack)
    // Check if opponent's best move captures a friendly piece worth >= 3 and 2 plies later mover is still down material
    const pv = evalAfterLines.lines[0]?.pvUci;
    if (pv && pv.length >= 1) {
      const oppMoveUci = pv[0];
      const oppFrom = oppMoveUci.slice(0, 2);
      const oppTo = oppMoveUci.slice(2, 4);
      const oppPromo = oppMoveUci.length > 4 ? oppMoveUci[4] : undefined;
      const matBefore =
        getMaterialForSide(move.fenBefore, move.color) -
        getMaterialForSide(move.fenBefore, move.color === 'w' ? 'b' : 'w');

      const sim = new Chess(move.fenAfter);
      const oppRes = sim.move({ from: oppFrom, to: oppTo, promotion: oppPromo });
      if (oppRes && oppRes.captured && (PIECE_VALUES[oppRes.captured] || 0) >= 3) {
        // Also simulate mover's best response if present
        if (pv.length >= 2) {
          const reply = pv[1];
          try {
            sim.move({
              from: reply.slice(0, 2),
              to: reply.slice(2, 4),
              promotion: reply.length > 4 ? reply[4] : undefined,
            });
          } catch {
            // ignore
          }
        }
        const matAfterLine =
          getMaterialForSide(sim.fen(), move.color) -
          getMaterialForSide(sim.fen(), move.color === 'w' ? 'b' : 'w');

        if (matBefore - matAfterLine >= 2) {
          return { isSacrifice: true, sacrificedPiece: oppRes.captured };
        }
      }
    }
  } catch {
    return { isSacrifice: false };
  }

  return { isSacrifice: false };
}

/**
 * Detect if the player's blunder simply hung a piece on the destination square
 */
function detectHungPiece(move: ParsedMove, evalAfter: PositionEvalResult): string | undefined {
  const bestReply = evalAfter.bestMoveUci;
  if (!bestReply || bestReply.length < 4) return undefined;
  try {
    const chess = new Chess(move.fenAfter);
    const replyMove = chess.move({
      from: bestReply.slice(0, 2),
      to: bestReply.slice(2, 4),
      promotion: bestReply.length > 4 ? bestReply[4] : undefined,
    });
    if (replyMove && replyMove.captured && (PIECE_VALUES[replyMove.captured] || 0) >= 3) {
      return replyMove.captured;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Compute overall player accuracy combining volatility-weighted mean and harmonic mean
 * (closely matching Chess.com CAPS2 distribution: GM games ~88-98%, club games ~65-85%)
 */
function computePlayerAccuracy(moves: AnalyzedMove[], side: 'w' | 'b'): number {
  const sideMoves = moves.filter((m) => m.color === side);
  if (sideMoves.length === 0) return 100;

  // Exclude trivial opening book moves beyond 1st move from over-inflating accuracy, unless game is all book
  const nonBook = sideMoves.filter((m) => !m.isBook && m.classification !== 'forced');
  const pool = nonBook.length >= 4 ? nonBook : sideMoves;

  let weightedSum = 0;
  let weightTotal = 0;
  let harmonicDenom = 0;

  for (const m of pool) {
    // Volatility weight: positions near equal/decisive swings matter more than +10 blowouts
    const winSpread = Math.abs(m.winProbBefore - 50);
    const weight = Math.max(0.35, 1.2 - winSpread / 65);
    weightedSum += m.accuracy * weight;
    weightTotal += weight;

    // Floored harmonic mean so a single blunder drops score realistically
    harmonicDenom += 1 / Math.max(12, m.accuracy);
  }

  const weightedMean = weightTotal > 0 ? weightedSum / weightTotal : 100;
  const harmonicMean = pool.length / harmonicDenom;
  const combined = weightedMean * 0.65 + harmonicMean * 0.35;

  return Number(Math.max(0, Math.min(100, combined)).toFixed(1));
}

/**
 * Estimate single-game Performance ELO ("Game Rating") just like Chess.com Game Review
 */
function computeEstimatedGameRating(
  accuracy: number,
  playerRating?: number,
  opponentRating?: number,
  resultFactor?: number // 1 = win, 0.5 = draw, 0 = loss
): number {
  // Base ELO curve purely from accuracy
  // 50% -> 850, 65% -> 1300, 75% -> 1650, 82% -> 1950, 88% -> 2250, 93% -> 2550, 97% -> 2850, 99.5% -> 3050
  let baseElo = 400 + Math.pow(Math.max(0, accuracy) / 100, 2.25) * 2650;

  if (resultFactor === 1) baseElo += 100;
  else if (resultFactor === 0) baseElo -= 100;

  // Anchor slightly toward known game rating pool (just as Chess.com blends game rating with lobby ELO)
  const avgKnown =
    playerRating && opponentRating
      ? (playerRating + opponentRating) / 2
      : playerRating || opponentRating;

  if (avgKnown && avgKnown > 200) {
    const accuracyDelta = (accuracy - 78) * 26;
    const anchored = avgKnown + accuracyDelta + ((resultFactor ?? 0.5) - 0.5) * 180;
    baseElo = baseElo * 0.45 + anchored * 0.55;
  }

  // Round to nearest 50 (Chess.com style: 2450, 2600, 1850...)
  const clamped = Math.max(200, Math.min(3400, baseElo));
  return Math.round(clamped / 50) * 50;
}

function gradePhase(moves: AnalyzedMove[]): PhaseGrade {
  if (moves.length === 0) return 'none';
  const avgAcc = moves.reduce((acc, m) => acc + m.accuracy, 0) / moves.length;
  const blunders = moves.filter((m) => m.classification === 'blunder').length;
  const mistakes = moves.filter((m) => m.classification === 'mistake' || m.classification === 'miss').length;
  const brilliants = moves.filter((m) => m.classification === 'brilliant').length;

  if (blunders >= 2 || avgAcc < 58) return 'blunder';
  if (blunders === 1 || mistakes >= 2 || avgAcc < 72) return 'mistake';
  if (mistakes === 1 || avgAcc < 82) return 'inaccuracy';
  if (brilliants >= 1 && avgAcc >= 90) return 'brilliant';
  if (avgAcc >= 91) return 'great';
  return 'good';
}

function computePhaseGrades(moves: AnalyzedMove[], side: 'w' | 'b'): PlayerPhaseGrades {
  const totalPlies = moves.length;
  // Opening: plies 1..20 (or until out of book + 4 plies)
  const openingEnd = Math.min(20, Math.max(10, Math.floor(totalPlies * 0.25)));

  // Endgame: when total non-pawn material on board <= 26 (e.g., queens off or rooks+minor) or last 30% of long game
  let endgameStart = totalPlies + 1;
  for (let i = openingEnd; i < totalPlies; i++) {
    const fen = moves[i].fenBefore;
    const board = fen.split(' ')[0];
    let nonPawnMat = 0;
    for (const ch of board) {
      const l = ch.toLowerCase();
      if (l === 'q') nonPawnMat += 9;
      else if (l === 'r') nonPawnMat += 5;
      else if (l === 'b' || l === 'n') nonPawnMat += 3;
    }
    if (nonPawnMat <= 24) {
      endgameStart = i + 1;
      break;
    }
  }

  const sideMoves = moves.filter((m) => m.color === side);
  const openingMoves = sideMoves.filter((m) => m.ply <= openingEnd);
  const middleMoves = sideMoves.filter((m) => m.ply > openingEnd && m.ply < endgameStart);
  const endgameMoves = sideMoves.filter((m) => m.ply >= endgameStart);

  return {
    opening: gradePhase(openingMoves),
    middlegame: gradePhase(middleMoves),
    endgame: gradePhase(endgameMoves),
  };
}

/**
 * Generate natural, informative Chess.com-style Coach explanation in Vietnamese or English
 */
export function buildCoachCommentary(
  move: AnalyzedMove,
  lang: Language
): { title: string; body: string } {
  const { san, bestMoveSan, coachReason, bookOpening } = move;
  const pieceLabel = (p?: string) =>
    p && PIECE_NAMES[p] ? PIECE_NAMES[p][lang] : lang === 'vi' ? 'quân' : 'piece';

  if (lang === 'vi') {
    switch (coachReason.code) {
      case 'book':
        return {
          title: `${san} là nước đi khai cuộc chuẩn sách`,
          body: bookOpening
            ? `Nước đi nằm trong lý thuyết khai cuộc ${bookOpening.name} (${bookOpening.eco}).`
            : 'Nước đi theo đúng lý thuyết khai cuộc chuẩn mực.',
        };
      case 'forced':
        return {
          title: `${san} là nước đi bắt buộc`,
          body: 'Đây là nước đi hợp lệ duy nhất trong thế cờ hiện tại.',
        };
      case 'brilliant_sac':
        return {
          title: `${san} là một nước đi THIÊN TÀI!!`,
          body: `Quá đẳng cấp! Bạn đã mạnh dạn thí ${pieceLabel(coachReason.sacrificedPiece)} để mở toang thế trận và tạo đòn chiến thuật chí mạng.`,
        };
      case 'great_only':
        return {
          title: `${san} là một nước đi TUYỆT VỜI!`,
          body: 'Bạn đã tìm ra nước đi duy nhất giữ vững hoặc bứt phá thế trận trong tình huống cực kỳ căng thẳng.',
        };
      case 'best_mate':
        return {
          title: `${san} tiến sát chiếu hết!`,
          body: coachReason.mateIn
            ? `Nước đi tối ưu! Thế cờ đã dẫn tới chiếu hết bắt buộc trong ${coachReason.mateIn} nước.`
            : 'Nước đi chí mạng kết thúc ván đấu.',
        };
      case 'best_move':
        return {
          title: `${san} là nước đi tốt nhất`,
          body: 'Hoàn hảo! Nước đi này trùng khớp với lựa chọn số 1 của Stockfish.',
        };
      case 'excellent_move':
        return {
          title: `${san} là nước đi xuất sắc`,
          body:
            bestMoveSan && bestMoveSan !== san
              ? `Rất chắc chắn và sắc bén. Nước ${bestMoveSan} cũng là một phương án cực mạnh.`
              : 'Nước đi rất chuẩn xác, duy trì tối đa áp lực trên bàn cờ.',
        };
      case 'good_move':
        return {
          title: `${san} là một nước đi tốt`,
          body:
            bestMoveSan && bestMoveSan !== san
              ? `Nước đi hợp lý, tuy nhiên ${bestMoveSan} sẽ tạo ra nhiều ưu thế hơn một chút.`
              : 'Nước đi ổn định, giữ vững cấu trúc thế cờ.',
        };
      case 'inaccuracy':
        return {
          title: `${san} là nước đi chưa chính xác`,
          body: bestMoveSan
            ? `Nước đi này làm giảm nhẹ ưu thế của bạn. Phương án ${bestMoveSan} sẽ chính xác hơn.`
            : 'Nước đi này hơi thụ động và cho đối thủ cơ hội phản công.',
        };
      case 'mistake':
        return {
          title: `${san} là một sai lầm`,
          body: bestMoveSan
            ? `Nước đi này đánh mất một phần lợi thế đáng kể. Đáng lẽ nên đi ${bestMoveSan} để kiểm soát thế trận tốt hơn.`
            : 'Nước đi này tạo sơ hở cho đối phương khai thác.',
        };
      case 'miss_mate':
        return {
          title: `${san} đã BỎ LỠ đòn chiếu hết!`,
          body: bestMoveSan
            ? `Tiếc quá! Bạn đã bỏ lỡ cơ hội chiếu hết bắt buộc với nước ${bestMoveSan}.`
            : 'Bạn vừa bỏ lỡ một chuỗi chiếu hết bắt buộc.',
        };
      case 'miss_punish':
        return {
          title: `${san} đã BỎ LỠ cơ hội trừng phạt`,
          body: bestMoveSan
            ? `Đối thủ vừa mắc lỗi ngay nước trước, nhưng bạn bỏ lỡ đòn phản công mạnh nhất là ${bestMoveSan}.`
            : 'Bạn đã bỏ lỡ cơ hội giành ưu thế lớn sau sai lầm của đối thủ.',
        };
      case 'blunder_mate':
        return {
          title: `${san} là nước đi THẢM HỌA!`,
          body: bestMoveSan
            ? `Sai lầm chí mạng — nước đi này để đối thủ có đòn chiếu hết bắt buộc! Đáng lẽ phải chơi ${bestMoveSan}.`
            : 'Nước đi này dẫn trực tiếp tới chiếu hết bắt buộc cho đối phương.',
        };
      case 'blunder_hung':
        return {
          title: `${san} là nước đi THẢM HỌA (treo quân)!`,
          body: bestMoveSan
            ? `Nước đi này khiến bạn mất không quân ${pieceLabel(coachReason.hungPiece)}. Lựa chọn cứu vãn tốt nhất là ${bestMoveSan}.`
            : `Nước đi này làm rơi mất quân ${pieceLabel(coachReason.hungPiece)}.`,
        };
      default:
        return {
          title: `${san} là nước đi THẢM HỌA`,
          body: bestMoveSan
            ? `Nước đi này làm đảo chiều thế cờ rất nặng. Phương án tốt nhất trong vị trí này là ${bestMoveSan}.`
            : 'Sai lầm nghiêm trọng làm mất thế trận.',
        };
    }
  } else {
    switch (coachReason.code) {
      case 'book':
        return {
          title: `${san} is a book move`,
          body: bookOpening
            ? `Standard opening theory in the ${bookOpening.name} (${bookOpening.eco}).`
            : 'Well-established opening theory.',
        };
      case 'forced':
        return {
          title: `${san} is forced`,
          body: 'This was the only legal move available in the position.',
        };
      case 'brilliant_sac':
        return {
          title: `${san} is BRILLIANT!!`,
          body: `Incredible find! You sacrificed your ${pieceLabel(coachReason.sacrificedPiece)} to unleash a winning tactical idea.`,
        };
      case 'great_only':
        return {
          title: `${san} is a GREAT move!`,
          body: 'You found the only strong move that holds or takes over this critical position.',
        };
      case 'best_mate':
        return {
          title: `${san} forces checkmate!`,
          body: coachReason.mateIn
            ? `Clinical finish — forced mate in ${coachReason.mateIn}.`
            : 'A decisive checkmating blow.',
        };
      case 'best_move':
        return {
          title: `${san} is the best move`,
          body: 'Spot on! This matches Stockfish’s #1 engine recommendation.',
        };
      case 'excellent_move':
        return {
          title: `${san} is an excellent move`,
          body:
            bestMoveSan && bestMoveSan !== san
              ? `Very strong choice. ${bestMoveSan} was also top-tier here.`
              : 'Keeps maximum pressure on your opponent.',
        };
      case 'good_move':
        return {
          title: `${san} is a good move`,
          body:
            bestMoveSan && bestMoveSan !== san
              ? `Solid move, though ${bestMoveSan} would have been slightly stronger.`
              : 'A solid developing move.',
        };
      case 'inaccuracy':
        return {
          title: `${san} is an inaccuracy`,
          body: bestMoveSan
            ? `Gives away a bit of your edge. ${bestMoveSan} was more accurate.`
            : 'Slightly imprecise, giving your opponent breathing room.',
        };
      case 'mistake':
        return {
          title: `${san} is a mistake`,
          body: bestMoveSan
            ? `This significantly worsens your position. ${bestMoveSan} was much better.`
            : 'Allows your opponent to take over the initiative.',
        };
      case 'miss_mate':
        return {
          title: `${san} MISSED a forced checkmate`,
          body: bestMoveSan
            ? `You had a winning mating attack starting with ${bestMoveSan}.`
            : 'You missed a forced checkmate sequence.',
        };
      case 'miss_punish':
        return {
          title: `${san} MISSED a winning opportunity`,
          body: bestMoveSan
            ? `Your opponent slipped on the previous turn, and ${bestMoveSan} would have punished it.`
            : 'You missed a strong tactical punishment.',
        };
      case 'blunder_mate':
        return {
          title: `${san} is a BLUNDER!`,
          body: bestMoveSan
            ? `This walks straight into a forced checkmate. ${bestMoveSan} was needed to stay alive.`
            : 'This allows a forced checkmate.',
        };
      case 'blunder_hung':
        return {
          title: `${san} is a BLUNDER!`,
          body: bestMoveSan
            ? `This hangs your ${pieceLabel(coachReason.hungPiece)}. ${bestMoveSan} would have kept you safe.`
            : `This drops your ${pieceLabel(coachReason.hungPiece)}.`,
        };
      default:
        return {
          title: `${san} is a BLUNDER`,
          body: bestMoveSan
            ? `A major turning point that hurts your position. The best move was ${bestMoveSan}.`
            : 'A decisive error that shifts the evaluation dramatically.',
        };
    }
  }
}

// LocalStorage review cache (stores last 25 analyzed games for instant reopen)
const CACHE_PREFIX = 'master_chess_review_v2_';
const CACHE_INDEX_KEY = 'master_chess_review_index_v2';

export function getCachedReview(gameId: string, depth?: number): GameReviewResult | null {
  try {
    if (depth) {
      const raw = localStorage.getItem(`${CACHE_PREFIX}${gameId}_d${depth}`);
      return raw ? (JSON.parse(raw) as GameReviewResult) : null;
    }
    // Check any cached depth (prefer highest)
    for (const d of [18, 16, 14, 12]) {
      const raw = localStorage.getItem(`${CACHE_PREFIX}${gameId}_d${d}`);
      if (raw) return JSON.parse(raw) as GameReviewResult;
    }
    return null;
  } catch {
    return null;
  }
}

export function hasAnyCachedReview(gameId: string): boolean {
  return getCachedReview(gameId) !== null;
}

function saveCachedReview(result: GameReviewResult) {
  const key = `${CACHE_PREFIX}${result.gameId}_d${result.depth}`;
  try {
    const rawIndex = localStorage.getItem(CACHE_INDEX_KEY);
    let index: string[] = rawIndex ? JSON.parse(rawIndex) : [];
    index = [key, ...index.filter((k) => k !== key)];

    // Evict oldest entries if more than 20 cached reviews
    while (index.length > 20) {
      const removed = index.pop();
      if (removed) localStorage.removeItem(removed);
    }

    localStorage.setItem(key, JSON.stringify(result));
    localStorage.setItem(CACHE_INDEX_KEY, JSON.stringify(index));
  } catch {
    // Handle storage quota by clearing oldest half
    try {
      const rawIndex = localStorage.getItem(CACHE_INDEX_KEY);
      if (rawIndex) {
        const index: string[] = JSON.parse(rawIndex);
        for (const oldKey of index.slice(5)) {
          localStorage.removeItem(oldKey);
        }
        localStorage.setItem(CACHE_INDEX_KEY, JSON.stringify(index.slice(0, 5)));
      }
      localStorage.setItem(key, JSON.stringify(result));
    } catch {
      // ignore
    }
  }
}

export interface ReviewProgress {
  completedPositions: number;
  totalPositions: number;
  percent: number;
  currentMoveSan?: string;
}

/**
 * Build a GameReviewResult from a prefix (or complete array) of position evaluations.
 * Enables smooth real-time streaming updates while Stockfish is still reviewing later moves.
 */
function compileReviewFromEvaluations(
  game: ParsedGame,
  evaluations: PositionEvalResult[],
  depth: number
): GameReviewResult {
  const moves = game.moves;
  const maxAnalyzedPlies = Math.min(moves.length, Math.max(0, evaluations.length - 1));

  const analyzedMoves: AnalyzedMove[] = [];
  const whiteCounts = createEmptyCounts();
  const blackCounts = createEmptyCounts();
  const keyMomentPlies: number[] = [];

  let stillInBook = true;

  for (let i = 0; i < maxAnalyzedPlies; i++) {
    const move = moves[i];
    const beforeRes = evaluations[i];
    const afterRes = evaluations[i + 1];

    const evalBefore: EvalScore = beforeRes.lines[0]?.score ?? { cp: 0 };
    const evalAfter: EvalScore = afterRes.lines[0]?.score ?? { cp: 0 };

    const winProbBefore = evalToWinProbability(evalBefore, move.color);
    const winProbAfter = evalToWinProbability(evalAfter, move.color);
    const winProbLoss = Math.max(0, winProbBefore - winProbAfter);

    const bestMoveUci = beforeRes.bestMoveUci || beforeRes.lines[0]?.pvUci[0] || '';
    const bestMoveSan = beforeRes.lines[0]?.pvSan[0] || '';
    const playedBest = bestMoveUci !== '' && move.uci.toLowerCase() === bestMoveUci.toLowerCase();

    let legalCount = 2;
    try {
      const c = new Chess(move.fenBefore);
      legalCount = c.moves().length;
    } catch {
      // ignore
    }

    let bookHit = null;
    if (stillInBook && move.ply <= 24) {
      bookHit = lookupOpeningByFen(move.fenAfter);
      if (!bookHit) {
        stillInBook = false;
      }
    }

    const secondLine = beforeRes.lines[1];
    const secondWinProb = secondLine
      ? evalToWinProbability(secondLine.score, move.color)
      : undefined;
    const topGap = secondWinProb !== undefined ? winProbBefore - secondWinProb : 0;

    const prevMove = i > 0 ? analyzedMoves[i - 1] : undefined;
    const oppJustBlundered = prevMove ? prevMove.winProbLoss >= 14 : false;

    const hadForcedMate =
      evalBefore.mate !== undefined &&
      ((move.color === 'w' && evalBefore.mate > 0) ||
        (move.color === 'b' && evalBefore.mate < 0));
    const keptForcedMate =
      evalAfter.mate !== undefined &&
      ((move.color === 'w' && (evalAfter.mate > 0 || (evalAfter.mate === 0 && evalAfter.cp > 0))) ||
        (move.color === 'b' && (evalAfter.mate < 0 || (evalAfter.mate === 0 && evalAfter.cp < 0))));
    const walkedIntoMate =
      evalAfter.mate !== undefined &&
      ((move.color === 'w' && evalAfter.mate < 0) ||
        (move.color === 'b' && evalAfter.mate > 0));

    let classification: MoveClassification = 'good';
    let coachReason: AnalyzedMove['coachReason'] = { code: 'good_move' };

    if (bookHit && winProbLoss < 7) {
      classification = 'book';
      coachReason = { code: 'book' };
    } else if (legalCount === 1) {
      classification = 'forced';
      coachReason = { code: 'forced' };
    } else {
      const sacCheck =
        winProbLoss <= 2.5 && winProbAfter >= 44 && (winProbBefore < 94 || keptForcedMate)
          ? detectPieceSacrifice(move, afterRes)
          : { isSacrifice: false };

      if (sacCheck.isSacrifice) {
        classification = 'brilliant';
        coachReason = { code: 'brilliant_sac', sacrificedPiece: sacCheck.sacrificedPiece };
      } else if (
        (playedBest || winProbLoss <= 1.2) &&
        topGap >= 14 &&
        winProbAfter >= 35 &&
        !hadForcedMate
      ) {
        classification = 'great';
        coachReason = { code: 'great_only' };
      } else if (playedBest || winProbLoss <= 0.6) {
        classification = 'best';
        if (keptForcedMate) {
          coachReason = {
            code: 'best_mate',
            mateIn: evalAfter.mate ? Math.abs(evalAfter.mate) : undefined,
          };
        } else {
          coachReason = { code: 'best_move' };
        }
      } else if (winProbLoss <= 2.5) {
        classification = 'excellent';
        coachReason = { code: 'excellent_move' };
      } else if (winProbLoss <= 5.5) {
        classification = 'good';
        coachReason = { code: 'good_move' };
      } else if (winProbLoss <= 11.5) {
        classification = 'inaccuracy';
        coachReason = { code: 'inaccuracy' };
      } else if (hadForcedMate && !keptForcedMate && winProbAfter >= 50) {
        classification = 'miss';
        coachReason = {
          code: 'miss_mate',
          missedMateIn: evalBefore.mate ? Math.abs(evalBefore.mate) : undefined,
        };
      } else if (oppJustBlundered && winProbLoss >= 13 && winProbAfter >= 38 && !walkedIntoMate) {
        classification = 'miss';
        coachReason = { code: 'miss_punish' };
      } else if (winProbLoss <= 20.5 && !walkedIntoMate) {
        classification = 'mistake';
        coachReason = { code: 'mistake' };
      } else {
        classification = 'blunder';
        if (walkedIntoMate) {
          coachReason = { code: 'blunder_mate' };
        } else {
          const hung = detectHungPiece(move, afterRes);
          coachReason = hung ? { code: 'blunder_hung', hungPiece: hung } : { code: 'blunder_drop' };
        }
      }
    }

    const accuracy =
      classification === 'book' || classification === 'forced' || classification === 'brilliant'
        ? 100
        : playedBest
          ? 100
          : winLossToMoveAccuracy(winProbLoss);

    if (move.color === 'w') {
      whiteCounts[classification]++;
    } else {
      blackCounts[classification]++;
    }

    if (
      classification === 'brilliant' ||
      classification === 'great' ||
      classification === 'mistake' ||
      classification === 'miss' ||
      classification === 'blunder'
    ) {
      keyMomentPlies.push(move.ply);
    }

    analyzedMoves.push({
      ...move,
      evalBefore,
      evalAfter,
      winProbBefore,
      winProbAfter,
      winProbLoss,
      accuracy,
      classification,
      bestMoveUci,
      bestMoveSan,
      topLines: beforeRes.lines,
      isBook: classification === 'book',
      bookOpening: bookHit ?? undefined,
      coachReason,
      bestFollowUpSan: beforeRes.lines[0]?.pvSan ?? [],
      playedRefutationSan: afterRes.lines[0]?.pvSan ?? [],
    });
  }

  const whiteAccuracy = computePlayerAccuracy(analyzedMoves, 'w');
  const blackAccuracy = computePlayerAccuracy(analyzedMoves, 'b');

  const whiteResFactor = game.result === '1-0' ? 1 : game.result === '0-1' ? 0 : 0.5;
  const blackResFactor = game.result === '0-1' ? 1 : game.result === '1-0' ? 0 : 0.5;

  const whiteEstimatedElo = computeEstimatedGameRating(
    whiteAccuracy,
    game.white.rating,
    game.black.rating,
    whiteResFactor
  );
  const blackEstimatedElo = computeEstimatedGameRating(
    blackAccuracy,
    game.black.rating,
    game.white.rating,
    blackResFactor
  );

  const detectedOpening = detectGameOpening(
    moves.map((m) => m.fenAfter),
    game.eco,
    game.openingName
  );

  return {
    gameId: game.id,
    depth,
    analyzedAt: Date.now(),
    moves: analyzedMoves,
    whiteAccuracy,
    blackAccuracy,
    whiteEstimatedElo,
    blackEstimatedElo,
    whiteCounts,
    blackCounts,
    whitePhases: computePhaseGrades(analyzedMoves, 'w'),
    blackPhases: computePhaseGrades(analyzedMoves, 'b'),
    openingEco: game.eco || detectedOpening.eco,
    openingName: game.openingName || detectedOpening.name,
    keyMomentPlies,
  };
}

/**
 * Run a complete Chess.com-style Game Review on a ParsedGame using Stockfish 17.1 WASM.
 * Evaluates all N+1 positions sequentially with MultiPV=2, streaming partial results
 * incrementally so the UI updates live while analyzing.
 */
export async function analyzeFullGame(
  game: ParsedGame,
  options: {
    depth: number;
    onProgress?: (progress: ReviewProgress) => void;
    onPartialResult?: (partial: GameReviewResult) => void;
    signal?: AbortSignal;
  }
): Promise<GameReviewResult> {
  const { depth, onProgress, onPartialResult, signal } = options;
  const moves = game.moves;
  const totalPositions = moves.length + 1;

  const fens: string[] = [game.initialFen, ...moves.map((m) => m.fenAfter)];

  await reviewEngine.init();
  reviewEngine.newGame();

  const evaluations: PositionEvalResult[] = [];

  for (let i = 0; i < totalPositions; i++) {
    if (signal?.aborted) {
      throw new Error('CANCELLED');
    }

    const isFinal = i === totalPositions - 1;
    const posDepth = i === 0 ? Math.min(depth, 12) : depth;
    const multiPv = isFinal ? 1 : 2;

    const evalRes = await reviewEngine.evaluatePosition(fens[i], {
      depth: posDepth,
      multiPv,
      signal,
    });

    evaluations.push(evalRes);

    onProgress?.({
      completedPositions: i + 1,
      totalPositions,
      percent: Math.round(((i + 1) / totalPositions) * 100),
      currentMoveSan: i > 0 ? moves[i - 1].san : undefined,
    });

    // Stream incremental partial review every 4 plies so users can inspect moves right away
    if (onPartialResult && i >= 1 && (i % 4 === 0 || i === 2) && !isFinal) {
      onPartialResult(compileReviewFromEvaluations(game, evaluations, depth));
    }
  }

  const result = compileReviewFromEvaluations(game, evaluations, depth);
  saveCachedReview(result);
  recordReviewedGame(game, result);
  return result;
}
