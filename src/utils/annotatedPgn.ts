import type {
  AnalyzedMove,
  EvalScore,
  GameReviewResult,
  Language,
  MoveClassification,
  ParsedGame,
} from '../types/chess';
import { buildCoachCommentary } from '../engine/gameReviewer';

function classificationToNag(cls: MoveClassification): string {
  switch (cls) {
    case 'brilliant':
      return '$3'; // !!
    case 'great':
      return '$1'; // !
    case 'inaccuracy':
      return '$6'; // ?!
    case 'mistake':
      return '$2'; // ?
    case 'miss':
      return '$2';
    case 'blunder':
      return '$4'; // ??
    default:
      return '';
  }
}

function formatPgnEval(score: EvalScore): string {
  if (score.mate !== undefined) {
    if (score.mate === 0) return score.cp >= 0 ? '#0' : '#-0';
    return `#${score.mate}`;
  }
  return (score.cp / 100).toFixed(2);
}

function sanitizeComment(text: string): string {
  return text.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

export function buildAnnotatedPgn(
  game: ParsedGame,
  review: GameReviewResult,
  lang: Language
): string {
  const headers: Array<[string, string]> = [
    ['Event', game.timeClass ? `Master Chess (${game.timeClass})` : 'Master Chess Game Review'],
    ['Site', game.url || 'Master Chess'],
    ['Date', game.date.replace(/-/g, '.')],
    ['White', game.white.name],
    ['Black', game.black.name],
    ['Result', game.result],
  ];

  if (game.white.rating) headers.push(['WhiteElo', String(game.white.rating)]);
  if (game.black.rating) headers.push(['BlackElo', String(game.black.rating)]);
  if (review.openingEco) headers.push(['ECO', review.openingEco]);
  if (review.openingName) headers.push(['Opening', review.openingName]);
  if (game.timeControl) headers.push(['TimeControl', game.timeControl]);
  if (
    game.initialFen &&
    game.initialFen !== 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  ) {
    headers.push(['SetUp', '1'], ['FEN', game.initialFen]);
  }
  headers.push([
    'Annotator',
    `Master Chess Stockfish 17.1 (D${review.depth}) | White ${review.whiteAccuracy.toFixed(1)}% / Black ${review.blackAccuracy.toFixed(1)}%`,
  ]);

  const headerLines = headers.map(([k, v]) => `[${k} "${v.replace(/"/g, "'")}"]`).join('\n');

  const tokens: string[] = [];
  review.moves.forEach((m: AnalyzedMove) => {
    if (m.color === 'w') {
      tokens.push(`${m.moveNumber}.`);
    } else if (m.ply === 1) {
      tokens.push(`${m.moveNumber}...`);
    }

    const nag = classificationToNag(m.classification);
    tokens.push(nag ? `${m.san} ${nag}` : m.san);

    const commentParts: string[] = [`[%eval ${formatPgnEval(m.evalAfter)}]`];
    if (m.clock) {
      commentParts.push(`[%clk ${m.clock}]`);
    }

    const noteworthy =
      m.classification === 'brilliant' ||
      m.classification === 'great' ||
      m.classification === 'inaccuracy' ||
      m.classification === 'mistake' ||
      m.classification === 'miss' ||
      m.classification === 'blunder';

    if (noteworthy) {
      const coach = buildCoachCommentary(m, lang);
      commentParts.push(sanitizeComment(`${coach.title}. ${coach.body}`));
    }

    tokens.push(`{ ${commentParts.join(' ')} }`);
  });

  tokens.push(game.result || '*');

  return `${headerLines}\n\n${tokens.join(' ')}\n`;
}

export function downloadAnnotatedPgn(
  game: ParsedGame,
  review: GameReviewResult,
  lang: Language
): void {
  const pgn = buildAnnotatedPgn(game, review, lang);
  const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = `${game.white.name}_vs_${game.black.name}_${game.date}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 70);

  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}_review.pgn`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
