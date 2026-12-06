export type Language = 'vi' | 'en';

export type BoardThemeId = 'classic' | 'wood' | 'slate' | 'ocean' | 'emerald' | 'midnight';

export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'daily';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'
  | 'forced';

export interface ChessComProfile {
  username: string;
  player_id?: number;
  title?: string;
  name?: string;
  avatar?: string;
  location?: string;
  country?: string;
  followers?: number;
  joined?: number;
  last_online?: number;
  status?: string;
  url?: string;
  is_streamer?: boolean;
}

export interface RatingStat {
  last?: {
    rating: number;
    date: number;
    rd?: number;
  };
  best?: {
    rating: number;
    date: number;
    game?: string;
  };
  record?: {
    win: number;
    loss: number;
    draw: number;
  };
}

export interface ChessComStats {
  chess_bullet?: RatingStat;
  chess_blitz?: RatingStat;
  chess_rapid?: RatingStat;
  chess_daily?: RatingStat;
  tactics?: {
    highest?: { rating: number; date: number };
    lowest?: { rating: number; date: number };
  };
  puzzle_rush?: {
    best?: { total_attempts: number; score: number };
  };
}

export interface ChessComPlayerSide {
  rating: number;
  result: string;
  username: string;
  uuid?: string;
  '@id'?: string;
}

export interface ChessComGame {
  url: string;
  pgn?: string;
  time_control: string;
  end_time: number;
  rated: boolean;
  accuracies?: {
    white?: number;
    black?: number;
  };
  tcn?: string;
  uuid?: string;
  initial_setup?: string;
  fen?: string;
  time_class: TimeClass | string;
  rules: string;
  white: ChessComPlayerSide;
  black: ChessComPlayerSide;
  eco?: string;
}

export interface EvalScore {
  /** Centipawns from WHITE's perspective */
  cp: number;
  /** Mate in N moves from WHITE's perspective (+N = White mates in N, -N = Black mates in N) */
  mate?: number;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  score: EvalScore;
  pvUci: string[];
  pvSan: string[];
}

export interface CapturedPieces {
  /** Pieces captured BY White (so black pieces removed) */
  byWhite: string[];
  /** Pieces captured BY Black (so white pieces removed) */
  byBlack: string[];
  /** Positive means White is up material */
  materialDiff: number;
}

export interface ParsedMove {
  ply: number; // 1-based half-move index
  moveNumber: number; // 1-based full move number
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  piece: string;
  captured?: string;
  promotion?: string;
  flags: string;
  fenBefore: string;
  fenAfter: string;
  clock?: string; // e.g. "0:02:58.4"
  clockSeconds?: number;
  timeSpentSec?: number;
  capturedState: CapturedPieces;
}

export interface ParsedGame {
  id: string;
  pgn: string;
  url?: string;
  white: {
    name: string;
    rating?: number;
    title?: string;
    avatar?: string;
    result?: string;
  };
  black: {
    name: string;
    rating?: number;
    title?: string;
    avatar?: string;
    result?: string;
  };
  result: string; // "1-0" | "0-1" | "1/2-1/2" | "*"
  date: string;
  timeControl?: string;
  timeClass?: string;
  termination?: string;
  eco?: string;
  openingName?: string;
  initialFen: string;
  moves: ParsedMove[];
  chessComAccuracies?: {
    white?: number;
    black?: number;
  };
  perspective?: 'w' | 'b';
}

export interface AnalyzedMove extends ParsedMove {
  evalBefore: EvalScore;
  evalAfter: EvalScore;
  /** Win probability for the MOVING side (0..100) before making the move */
  winProbBefore: number;
  /** Win probability for the MOVING side (0..100) after making the move */
  winProbAfter: number;
  /** Expected points lost (0..100) */
  winProbLoss: number;
  /** Move accuracy (0..100) */
  accuracy: number;
  classification: MoveClassification;
  bestMoveUci: string;
  bestMoveSan: string;
  topLines: EngineLine[];
  isBook: boolean;
  bookOpening?: {
    eco: string;
    name: string;
  };
  /** Coach explanation keys & computed details */
  coachReason: {
    code:
      | 'book'
      | 'forced'
      | 'brilliant_sac'
      | 'great_only'
      | 'best_move'
      | 'best_mate'
      | 'excellent_move'
      | 'good_move'
      | 'inaccuracy'
      | 'mistake'
      | 'miss_mate'
      | 'miss_punish'
      | 'blunder_mate'
      | 'blunder_drop'
      | 'blunder_hung';
    hungPiece?: string;
    mateIn?: number;
    missedMateIn?: number;
    sacrificedPiece?: string;
  };
  /** Optional refutation / follow-up PV after the played move or best move */
  bestFollowUpSan: string[];
  playedRefutationSan: string[];
}

export type PhaseGrade = 'brilliant' | 'great' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'none';

export interface PlayerPhaseGrades {
  opening: PhaseGrade;
  middlegame: PhaseGrade;
  endgame: PhaseGrade;
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface GameReviewResult {
  gameId: string;
  depth: number;
  analyzedAt: number;
  moves: AnalyzedMove[];
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteEstimatedElo: number;
  blackEstimatedElo: number;
  whiteCounts: ClassificationCounts;
  blackCounts: ClassificationCounts;
  whitePhases: PlayerPhaseGrades;
  blackPhases: PlayerPhaseGrades;
  openingEco: string;
  openingName: string;
  keyMomentPlies: number[];
}

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
  opacity?: number;
  label?: string;
}

export type GameSource = 'chesscom' | 'lichess';

