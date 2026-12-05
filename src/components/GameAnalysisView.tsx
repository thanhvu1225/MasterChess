import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  BarChart3,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  ExternalLink,
  ListOrdered,
  Loader2,
  Palette,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AnalyzedMove,
  BoardArrow,
  BoardThemeId,
  EngineLine,
  EvalScore,
  GameReviewResult,
  Language,
  MoveClassification,
  ParsedGame,
} from '../types/chess';
import {
  analyzeFullGame,
  evalToWinProbability,
  formatEval,
  getCachedReview,
  type ReviewProgress,
} from '../engine/gameReviewer';
import { liveEngine } from '../engine/stockfishService';
import { computeCapturedFromFen } from '../utils/pgnParser';
import { soundEngine } from '../utils/sound';
import { UI_TEXT } from '../utils/i18n';
import { BOARD_THEMES, ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { PlayerBar } from './PlayerBar';
import { CoachCard } from './CoachCard';
import { EvalGraph } from './EvalGraph';
import { ReviewSummary } from './ReviewSummary';
import { MoveList } from './MoveList';

interface GameAnalysisViewProps {
  game: ParsedGame;
  lang: Language;
  themeId: BoardThemeId;
  onChangeTheme: (id: BoardThemeId) => void;
  onBack: () => void;
}

type StudioTab = 'review' | 'moves' | 'analysis';

interface VariationStep {
  fen: string;
  san: string;
  from: string;
  to: string;
  flags: string;
}

export const GameAnalysisView: React.FC<GameAnalysisViewProps> = ({
  game,
  lang,
  themeId,
  onChangeTheme,
  onBack,
}) => {
  const t = UI_TEXT[lang];

  const [orientation, setOrientation] = useState<'w' | 'b'>(game.perspective || 'w');
  const [currentPly, setCurrentPly] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<StudioTab>('review');
  const [depth, setDepth] = useState<number>(14);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [showBestArrow, setShowBestArrow] = useState<boolean>(true);
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [copiedType, setCopiedType] = useState<'pgn' | 'fen' | null>(null);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(false);

  // Review state
  const [review, setReview] = useState<GameReviewResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [progress, setProgress] = useState<ReviewProgress | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const reviewAbortRef = useRef<AbortController | null>(null);

  // Variation / Retry Move state
  const [variationBasePly, setVariationBasePly] = useState<number | null>(null);
  const [variationSteps, setVariationSteps] = useState<VariationStep[]>([]);
  const [variationIdx, setVariationIdx] = useState<number>(0); // 0 = base position, >0 = steps[idx-1]
  const [retryTargetPly, setRetryTargetPly] = useState<number | null>(null);
  const [retryFeedback, setRetryFeedback] = useState<'prompt' | 'success' | 'fail' | null>(null);

  // Live MultiPV Engine state (Analysis tab & Variations)
  const [liveLines, setLiveLines] = useState<EngineLine[]>([]);
  const [liveDepth, setLiveDepth] = useState<number>(0);
  const [liveThinking, setLiveThinking] = useState<boolean>(false);

  // Sync sound setting
  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  // Reset board view when switching game
  useEffect(() => {
    setOrientation(game.perspective || 'w');
    setCurrentPly(0);
    setVariationBasePly(null);
    setVariationSteps([]);
    setVariationIdx(0);
    setRetryTargetPly(null);
    setRetryFeedback(null);
    setAutoPlaying(false);
  }, [game.id, game.perspective]);

  // Run or load cached Game Review whenever game or depth changes
  const startAnalysis = useCallback(
    async (targetDepth: number, forceRefresh = false) => {
      reviewAbortRef.current?.abort();

      if (!forceRefresh) {
        const cached = getCachedReview(game.id, targetDepth);
        if (cached) {
          setReview(cached);
          setIsAnalyzing(false);
          setProgress(null);
          setAnalysisError(null);
          return;
        }
      }

      const controller = new AbortController();
      reviewAbortRef.current = controller;
      setIsAnalyzing(true);
      setAnalysisError(null);
      setProgress({ completedPositions: 0, totalPositions: game.moves.length + 1, percent: 0 });

      try {
        const result = await analyzeFullGame(game, {
          depth: targetDepth,
          signal: controller.signal,
          onProgress: (p) => setProgress(p),
        });
        if (!controller.signal.aborted) {
          setReview(result);
          setIsAnalyzing(false);
          setProgress(null);
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'CANCELLED') {
          return;
        }
        if (!controller.signal.aborted) {
          setAnalysisError(err instanceof Error ? err.message : 'Stockfish analysis failed');
          setIsAnalyzing(false);
        }
      }
    },
    [game]
  );

  useEffect(() => {
    startAnalysis(depth, false);
    return () => {
      reviewAbortRef.current?.abort();
    };
  }, [game.id, depth, startAnalysis]);

  const inVariation = variationBasePly !== null;
  const retryMode = retryTargetPly !== null;

  const exitVariation = useCallback(() => {
    setVariationBasePly(null);
    setVariationSteps([]);
    setVariationIdx(0);
    setRetryTargetPly(null);
    setRetryFeedback(null);
  }, []);

  // Active FEN, last move, captured state
  const activeFen = useMemo(() => {
    if (inVariation) {
      if (variationIdx > 0 && variationSteps[variationIdx - 1]) {
        return variationSteps[variationIdx - 1].fen;
      }
      return variationBasePly === 0
        ? game.initialFen
        : game.moves[variationBasePly - 1]?.fenAfter || game.initialFen;
    }
    return currentPly === 0
      ? game.initialFen
      : game.moves[currentPly - 1]?.fenAfter || game.initialFen;
  }, [inVariation, variationIdx, variationSteps, variationBasePly, currentPly, game]);

  const activeLastMove = useMemo(() => {
    if (inVariation) {
      if (variationIdx > 0 && variationSteps[variationIdx - 1]) {
        const s = variationSteps[variationIdx - 1];
        return { from: s.from, to: s.to };
      }
      if (variationBasePly && variationBasePly > 0) {
        const m = game.moves[variationBasePly - 1];
        return m ? { from: m.from, to: m.to } : null;
      }
      return null;
    }
    if (currentPly === 0) return null;
    const m = game.moves[currentPly - 1];
    return m ? { from: m.from, to: m.to } : null;
  }, [inVariation, variationIdx, variationSteps, variationBasePly, currentPly, game.moves]);

  const activeAnalyzedMove: AnalyzedMove | undefined = useMemo(() => {
    if (inVariation || currentPly === 0 || !review) return undefined;
    return review.moves[currentPly - 1];
  }, [inVariation, currentPly, review]);

  const activeCaptured = useMemo(() => computeCapturedFromFen(activeFen), [activeFen]);
  const activeTurn: 'w' | 'b' = activeFen.split(' ')[1] === 'b' ? 'b' : 'w';

  // Extract latest known White and Black clocks up to currentPly
  const clocksAtPly = useMemo(() => {
    const refPly = inVariation ? variationBasePly ?? 0 : currentPly;
    let wClock: { sec?: number; raw?: string } = {};
    let bClock: { sec?: number; raw?: string } = {};
    for (let i = 0; i < refPly && i < game.moves.length; i++) {
      const m = game.moves[i];
      if (m.clock !== undefined) {
        if (m.color === 'w') wClock = { sec: m.clockSeconds, raw: m.clock };
        else bClock = { sec: m.clockSeconds, raw: m.clock };
      }
    }
    return { w: wClock, b: bClock };
  }, [currentPly, inVariation, variationBasePly, game.moves]);

  // Run Live Stockfish MultiPV when on Engine tab or exploring a variation (paused while batch review runs to keep CPU snappy, or runs immediately when batch finishes)
  useEffect(() => {
    const needLive = (activeTab === 'analysis' || inVariation) && !isAnalyzing;
    if (!needLive) {
      liveEngine.stopCurrent();
      setLiveThinking(false);
      return;
    }

    const controller = new AbortController();
    setLiveThinking(true);
    setLiveLines([]);
    setLiveDepth(0);

    liveEngine
      .evaluatePosition(activeFen, {
        depth: 18,
        multiPv: 3,
        signal: controller.signal,
        onUpdate: (lines, d) => {
          if (!controller.signal.aborted) {
            setLiveLines(lines);
            setLiveDepth(d);
          }
        },
      })
      .then((res) => {
        if (!controller.signal.aborted) {
          setLiveLines(res.lines);
          setLiveDepth(res.depth);
          setLiveThinking(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLiveThinking(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [activeFen, activeTab, inVariation, isAnalyzing]);

  // Active evaluation score for EvalBar
  const activeEvalScore: EvalScore | undefined = useMemo(() => {
    if (inVariation) {
      return liveLines[0]?.score;
    }
    if (activeTab === 'analysis' && liveLines[0]?.score && !isAnalyzing) {
      return liveLines[0].score;
    }
    if (!review) return undefined;
    if (currentPly === 0) return review.moves[0]?.evalBefore;
    return review.moves[currentPly - 1]?.evalAfter;
  }, [inVariation, liveLines, activeTab, isAnalyzing, review, currentPly]);

  // Best-move arrow & on-board badge
  const boardArrows: BoardArrow[] = useMemo(() => {
    if (retryMode && retryFeedback !== 'success') return [];

    if (inVariation) {
      const topUci = liveLines[0]?.pvUci[0];
      if (topUci && topUci.length >= 4) {
        return [{ from: topUci.slice(0, 2), to: topUci.slice(2, 4), color: '#81b64c', opacity: 0.82 }];
      }
      return [];
    }

    if (activeTab === 'analysis' && liveLines[0]?.pvUci[0]) {
      const out: BoardArrow[] = [];
      const u1 = liveLines[0].pvUci[0];
      out.push({ from: u1.slice(0, 2), to: u1.slice(2, 4), color: '#81b64c', opacity: 0.85 });
      if (liveLines[1]?.pvUci[0]) {
        const u2 = liveLines[1].pvUci[0];
        out.push({ from: u2.slice(0, 2), to: u2.slice(2, 4), color: '#5c8bb0', opacity: 0.55 });
      }
      return out;
    }

    if (showBestArrow && activeAnalyzedMove && activeAnalyzedMove.bestMoveUci.length >= 4) {
      const isError =
        activeAnalyzedMove.classification === 'inaccuracy' ||
        activeAnalyzedMove.classification === 'mistake' ||
        activeAnalyzedMove.classification === 'miss' ||
        activeAnalyzedMove.classification === 'blunder';
      if (isError && activeAnalyzedMove.bestMoveUci !== activeAnalyzedMove.uci) {
        return [
          {
            from: activeAnalyzedMove.bestMoveUci.slice(0, 2),
            to: activeAnalyzedMove.bestMoveUci.slice(2, 4),
            color: '#81b64c',
            opacity: 0.84,
          },
        ];
      }
    }
    return [];
  }, [retryMode, retryFeedback, inVariation, liveLines, activeTab, showBestArrow, activeAnalyzedMove]);

  const moveBadge = useMemo(() => {
    if (inVariation || !activeAnalyzedMove) return null;
    return {
      square: activeAnalyzedMove.to,
      classification: activeAnalyzedMove.classification,
    };
  }, [inVariation, activeAnalyzedMove]);

  // Navigation helpers
  const goToPly = useCallback(
    (ply: number, playAudio = true) => {
      const clamped = Math.max(0, Math.min(game.moves.length, ply));
      if (inVariation) exitVariation();
      setCurrentPly(clamped);
      if (playAudio && clamped > 0) {
        const mv = game.moves[clamped - 1];
        const cls = review?.moves[clamped - 1]?.classification;
        if (cls === 'brilliant') soundEngine.playBrilliant();
        else if (mv) soundEngine.playMoveSound(mv.san, mv.flags);
      }
    },
    [game.moves, inVariation, exitVariation, review]
  );

  const stepPrev = useCallback(() => {
    if (inVariation) {
      if (variationIdx > 0) {
        setVariationIdx((v) => v - 1);
      } else {
        exitVariation();
      }
      return;
    }
    if (currentPly > 0) goToPly(currentPly - 1, true);
  }, [inVariation, variationIdx, exitVariation, currentPly, goToPly]);

  const stepNext = useCallback(() => {
    if (inVariation) {
      if (variationIdx < variationSteps.length) {
        const nextStep = variationSteps[variationIdx];
        setVariationIdx((v) => v + 1);
        if (nextStep) soundEngine.playMoveSound(nextStep.san, nextStep.flags);
      }
      return;
    }
    if (currentPly < game.moves.length) goToPly(currentPly + 1, true);
  }, [inVariation, variationIdx, variationSteps, currentPly, game.moves.length, goToPly]);

  // Autoplay interval
  useEffect(() => {
    if (!autoPlaying) return;
    if (inVariation || currentPly >= game.moves.length) {
      setAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      goToPly(currentPly + 1, true);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [autoPlaying, inVariation, currentPly, game.moves.length, goToPly]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setAutoPlaying(false);
        stepPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setAutoPlaying(false);
        stepNext();
      } else if (e.key === 'ArrowUp' || e.key === 'Home') {
        e.preventDefault();
        setAutoPlaying(false);
        goToPly(0, false);
      } else if (e.key === 'ArrowDown' || e.key === 'End') {
        e.preventDefault();
        setAutoPlaying(false);
        goToPly(game.moves.length, false);
      } else if (e.key === 'f' || e.key === 'F') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [stepPrev, stepNext, goToPly, game.moves.length]);

  // Handle user playing a move on the board (Variation exploration OR Retry Move)
  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      const chess = new Chess(activeFen);
      let res;
      try {
        res = chess.move({ from, to, promotion: promotion || 'q' });
      } catch {
        return false;
      }
      if (!res) return false;

      soundEngine.playMoveSound(res.san, res.flags);
      const uci = `${res.from}${res.to}${res.promotion || ''}`;

      // If in Retry Move mode, evaluate whether the user found the best move or a strong alternative!
      if (retryMode && retryTargetPly !== null && review) {
        const targetMove = review.moves[retryTargetPly - 1];
        const newStep: VariationStep = {
          fen: chess.fen(),
          san: res.san,
          from: res.from,
          to: res.to,
          flags: res.flags,
        };
        setVariationSteps([newStep]);
        setVariationIdx(1);

        if (targetMove && uci.toLowerCase() === targetMove.bestMoveUci.toLowerCase()) {
          setRetryFeedback('success');
          soundEngine.playBrilliant();
          return true;
        }

        // Verify alternative via quick live Stockfish check
        setRetryFeedback(null);
        liveEngine
          .evaluatePosition(chess.fen(), { depth: 12, multiPv: 1 })
          .then((evalRes) => {
            const score = evalRes.lines[0]?.score;
            if (!score || !targetMove) return;
            const winAfter = evalToWinProbability(score, targetMove.color);
            const drop = Math.max(0, targetMove.winProbBefore - winAfter);
            if (drop <= 3.5) {
              setRetryFeedback('success');
              soundEngine.playBrilliant();
            } else {
              setRetryFeedback('fail');
            }
          })
          .catch(() => {});

        return true;
      }

      // If not in variation yet, check if user simply played the exact main-line next move
      if (!inVariation && currentPly < game.moves.length) {
        const nextMain = game.moves[currentPly];
        if (nextMain && nextMain.uci.toLowerCase() === uci.toLowerCase()) {
          setCurrentPly(currentPly + 1);
          return true;
        }
      }

      // Start or append to variation
      const step: VariationStep = {
        fen: chess.fen(),
        san: res.san,
        from: res.from,
        to: res.to,
        flags: res.flags,
      };

      if (!inVariation) {
        setVariationBasePly(currentPly);
        setVariationSteps([step]);
        setVariationIdx(1);
      } else {
        const sliced = variationSteps.slice(0, variationIdx);
        sliced.push(step);
        setVariationSteps(sliced);
        setVariationIdx(sliced.length);
      }
      return true;
    },
    [activeFen, retryMode, retryTargetPly, review, inVariation, currentPly, game.moves, variationSteps, variationIdx]
  );

  // Coach action: Retry Move (rewind to fenBefore in retry mode)
  const handleStartRetry = () => {
    if (!activeAnalyzedMove) return;
    setAutoPlaying(false);
    setRetryTargetPly(activeAnalyzedMove.ply);
    setRetryFeedback('prompt');
    setVariationBasePly(activeAnalyzedMove.ply - 1);
    setVariationSteps([]);
    setVariationIdx(0);
  };

  // Coach action: Play Follow-Up (rewind to fenBefore and load best engine PV moves into variation!)
  const handlePlayFollowUp = () => {
    if (!activeAnalyzedMove || !activeAnalyzedMove.topLines[0]) return;
    setAutoPlaying(false);
    const pvUci = activeAnalyzedMove.topLines[0].pvUci.slice(0, 6);
    const chess = new Chess(activeAnalyzedMove.fenBefore);
    const steps: VariationStep[] = [];

    for (const uci of pvUci) {
      if (uci.length < 4) break;
      try {
        const m = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (!m) break;
        steps.push({
          fen: chess.fen(),
          san: m.san,
          from: m.from,
          to: m.to,
          flags: m.flags,
        });
      } catch {
        break;
      }
    }

    if (steps.length > 0) {
      setRetryTargetPly(null);
      setRetryFeedback(null);
      setVariationBasePly(activeAnalyzedMove.ply - 1);
      setVariationSteps(steps);
      setVariationIdx(1);
      soundEngine.playMoveSound(steps[0].san, steps[0].flags);
    }
  };

  // Jump to next move matching a specific classification for White or Black
  const handleJumpToClassification = (side: 'w' | 'b', cls: MoveClassification) => {
    if (!review) return;
    const matchingPlies = review.moves
      .filter((m) => m.color === side && m.classification === cls)
      .map((m) => m.ply);
    if (matchingPlies.length === 0) return;
    const next = matchingPlies.find((p) => p > currentPly) ?? matchingPlies[0];
    goToPly(next, true);
  };

  const handleCopy = (type: 'pgn' | 'fen') => {
    const content = type === 'pgn' ? game.pgn : activeFen;
    navigator.clipboard?.writeText(content).catch(() => {});
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 1600);
  };

  // Click on any MultiPV engine line's move to play it
  const handlePlayEngineLineMove = (line: EngineLine, moveIdx: number) => {
    const chess = new Chess(activeFen);
    const newSteps: VariationStep[] = [];
    for (let i = 0; i <= moveIdx && i < line.pvUci.length; i++) {
      const uci = line.pvUci[i];
      if (!uci || uci.length < 4) break;
      try {
        const res = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        if (!res) break;
        newSteps.push({
          fen: chess.fen(),
          san: res.san,
          from: res.from,
          to: res.to,
          flags: res.flags,
        });
      } catch {
        break;
      }
    }
    if (newSteps.length === 0) return;
    soundEngine.playMoveSound(newSteps[newSteps.length - 1].san, newSteps[newSteps.length - 1].flags);

    if (!inVariation) {
      setVariationBasePly(currentPly);
      setVariationSteps(newSteps);
      setVariationIdx(newSteps.length);
    } else {
      const combined = [...variationSteps.slice(0, variationIdx), ...newSteps];
      setVariationSteps(combined);
      setVariationIdx(combined.length);
    }
  };

  const topColor: 'w' | 'b' = orientation === 'w' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation === 'w' ? 'w' : 'b';

  const topPlayer = topColor === 'w' ? game.white : game.black;
  const bottomPlayer = bottomColor === 'w' ? game.white : game.black;

  const topAccuracy = review ? (topColor === 'w' ? review.whiteAccuracy : review.blackAccuracy) : undefined;
  const bottomAccuracy = review
    ? bottomColor === 'w'
      ? review.whiteAccuracy
      : review.blackAccuracy
    : undefined;

  return (
    <div className="max-w-[1380px] mx-auto px-3 sm:px-5 py-4">
      {/* Sub-header Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] text-xs sm:text-sm font-semibold text-[#e7e5e4] border border-[#3d3a36] transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.backToHistory}</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-[#a6a29c] flex-wrap">
          {game.openingName && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#211f1c] border border-[#383531] text-[#d6d3cd]">
              {game.eco && <strong className="font-mono-chess text-[#c9a682]">{game.eco}</strong>}
              <span className="truncate max-w-[280px]">{game.openingName}</span>
            </span>
          )}
          {game.url && (
            <a
              href={game.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#211f1c] hover:bg-[#302e2b] border border-[#383531] text-[#96bc4b] font-semibold transition"
            >
              <span>{t.openOnChessCom}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Main Split Layout: Board + EvalBar on Left, Review Studio on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_450px] gap-4 sm:gap-5 items-start">
        {/* LEFT COLUMN: PlayerBar + EvalBar + Board + PlayerBar + Controls */}
        <div className="flex flex-col items-center w-full">
          <div className="w-full max-w-[660px] space-y-1">
            {/* Top Player Bar */}
            <div className="pl-9 sm:pl-10">
              <PlayerBar
                name={topPlayer.name}
                rating={topPlayer.rating}
                title={topPlayer.title}
                avatar={topPlayer.avatar}
                color={topColor}
                capturedState={activeCaptured}
                clockSeconds={clocksAtPly[topColor].sec}
                rawClock={clocksAtPly[topColor].raw}
                isActiveTurn={activeTurn === topColor}
                accuracy={topAccuracy}
                isWinner={
                  (topColor === 'w' && game.result === '1-0') ||
                  (topColor === 'b' && game.result === '0-1')
                }
              />
            </div>

            {/* Eval Bar + Interactive Chessboard */}
            <div className="flex items-stretch gap-2">
              <div className="flex">
                <EvalBar score={activeEvalScore} orientation={orientation} />
              </div>

              <div className="flex-1 min-w-0">
                <ChessBoard
                  fen={activeFen}
                  orientation={orientation}
                  themeId={themeId}
                  lastMove={activeLastMove}
                  moveBadge={moveBadge}
                  arrows={boardArrows}
                  interactive={true}
                  onMove={handleBoardMove}
                />
              </div>
            </div>

            {/* Bottom Player Bar */}
            <div className="pl-9 sm:pl-10">
              <PlayerBar
                name={bottomPlayer.name}
                rating={bottomPlayer.rating}
                title={bottomPlayer.title}
                avatar={bottomPlayer.avatar}
                color={bottomColor}
                capturedState={activeCaptured}
                clockSeconds={clocksAtPly[bottomColor].sec}
                rawClock={clocksAtPly[bottomColor].raw}
                isActiveTurn={activeTurn === bottomColor}
                accuracy={bottomAccuracy}
                isWinner={
                  (bottomColor === 'w' && game.result === '1-0') ||
                  (bottomColor === 'b' && game.result === '0-1')
                }
              />
            </div>

            {/* Playback & Utility Toolbar */}
            <div className="pl-0 sm:pl-10 pt-1">
              <div className="rounded-xl bg-[#211f1c] border border-[#383531] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                {/* Move Stepping Controls */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlaying(false);
                      goToPly(0, false);
                    }}
                    disabled={!inVariation && currentPly === 0}
                    className="p-2 rounded-lg hover:bg-[#34312d] disabled:opacity-30 text-[#e7e5e4] transition cursor-pointer"
                    title="Start (Home)"
                  >
                    <ChevronFirst className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlaying(false);
                      stepPrev();
                    }}
                    disabled={!inVariation && currentPly === 0}
                    className="p-2 rounded-lg hover:bg-[#34312d] disabled:opacity-30 text-[#e7e5e4] transition cursor-pointer"
                    title="Previous (←)"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoPlaying((p) => !p)}
                    className={`p-2 rounded-lg transition cursor-pointer ${
                      autoPlaying
                        ? 'bg-[#81b64c] text-white'
                        : 'hover:bg-[#34312d] text-[#e7e5e4]'
                    }`}
                    title="Play / Pause (Space)"
                  >
                    {autoPlaying ? <Pause className="w-4.5 h-4.5" /> : <Play className="w-4.5 h-4.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlaying(false);
                      stepNext();
                    }}
                    disabled={
                      inVariation
                        ? variationIdx >= variationSteps.length
                        : currentPly >= game.moves.length
                    }
                    className="p-2 rounded-lg hover:bg-[#34312d] disabled:opacity-30 text-[#e7e5e4] transition cursor-pointer"
                    title="Next (→)"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlaying(false);
                      goToPly(game.moves.length, false);
                    }}
                    disabled={!inVariation && currentPly >= game.moves.length}
                    className="p-2 rounded-lg hover:bg-[#34312d] disabled:opacity-30 text-[#e7e5e4] transition cursor-pointer"
                    title="End (End)"
                  >
                    <ChevronLast className="w-5 h-5" />
                  </button>
                </div>

                {/* Board Actions: Flip, Theme, Sound, Copy FEN/PGN */}
                <div className="flex items-center gap-1 relative">
                  <button
                    type="button"
                    onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                    className="p-2 rounded-lg hover:bg-[#34312d] text-[#c7c3bc] hover:text-white transition cursor-pointer"
                    title={`${t.flipBoard} (F)`}
                  >
                    <Repeat className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    className="p-2 rounded-lg hover:bg-[#34312d] text-[#c7c3bc] hover:text-white transition cursor-pointer"
                    title={soundEnabled ? t.soundOn : t.soundOff}
                  >
                    {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#78746d]" />}
                  </button>

                  {/* Board Theme Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowThemeMenu((s) => !s)}
                      className="p-2 rounded-lg hover:bg-[#34312d] text-[#c7c3bc] hover:text-white transition cursor-pointer"
                      title={t.boardTheme}
                    >
                      <Palette className="w-4 h-4" />
                    </button>

                    {showThemeMenu && (
                      <div className="absolute right-0 bottom-11 z-40 w-44 rounded-xl bg-[#262421] border border-[#45423d] shadow-2xl p-1.5 space-y-1">
                        {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                          const pal = BOARD_THEMES[id];
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                onChangeTheme(id);
                                setShowThemeMenu(false);
                              }}
                              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                themeId === id
                                  ? 'bg-[#81b64c]/20 text-white'
                                  : 'text-[#d6d3cd] hover:bg-[#34312d]'
                              }`}
                            >
                              <span className="w-4 h-4 rounded overflow-hidden grid grid-cols-2 shrink-0 border border-black/30">
                                <span style={{ background: pal.light }} />
                                <span style={{ background: pal.dark }} />
                                <span style={{ background: pal.dark }} />
                                <span style={{ background: pal.light }} />
                              </span>
                              <span>{lang === 'vi' ? pal.nameVi : pal.nameEn}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy('fen')}
                    className="px-2 py-1.5 rounded-lg hover:bg-[#34312d] text-[11px] font-semibold text-[#c7c3bc] hover:text-white inline-flex items-center gap-1 transition cursor-pointer"
                    title={t.copyFen}
                  >
                    {copiedType === 'fen' ? (
                      <Check className="w-3.5 h-3.5 text-[#81b64c]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>FEN</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy('pgn')}
                    className="px-2 py-1.5 rounded-lg hover:bg-[#34312d] text-[11px] font-semibold text-[#c7c3bc] hover:text-white inline-flex items-center gap-1 transition cursor-pointer"
                    title={t.copyPgn}
                  >
                    {copiedType === 'pgn' ? (
                      <Check className="w-3.5 h-3.5 text-[#81b64c]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>PGN</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Chess.com Game Review Studio Panel */}
        <aside className="rounded-2xl bg-[#262421] border border-[#3d3a36] shadow-xl overflow-hidden flex flex-col">
          {/* Top Engine Header: Depth Selector + Re-Analyze */}
          <div className="px-4 py-3 bg-[#211f1c] border-b border-[#383531] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#81b64c] shadow-[0_0_8px_#81b64c]" />
              <span className="font-extrabold text-sm text-white tracking-tight">
                Game Review
              </span>
              <span className="text-[11px] font-mono-chess px-1.5 py-0.5 rounded bg-[#302e2b] text-[#a6a29c]">
                SF 17.1
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={depth}
                onChange={(e) => setDepth(Number(e.target.value))}
                disabled={isAnalyzing}
                className="h-8 px-2 rounded-lg bg-[#2c2a27] border border-[#45423d] text-xs font-semibold text-[#e7e5e4] focus:outline-none focus:border-[#81b64c] cursor-pointer"
              >
                <option value={12}>{t.depthFast}</option>
                <option value={14}>{t.depthStandard}</option>
                <option value={16}>{t.depthDeep}</option>
                <option value={18}>{t.depthMaster}</option>
              </select>

              <button
                type="button"
                onClick={() => startAnalysis(depth, true)}
                disabled={isAnalyzing}
                className="h-8 px-2.5 rounded-lg bg-[#34312d] hover:bg-[#44403a] disabled:opacity-40 text-xs font-semibold text-white inline-flex items-center gap-1 transition cursor-pointer"
                title={t.reAnalyze}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin text-[#81b64c]' : ''}`} />
              </button>
            </div>
          </div>

          {/* Analysis Progress Bar */}
          {isAnalyzing && progress && (
            <div className="px-4 py-3 bg-[#1e1c1a] border-b border-[#383531] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-semibold text-[#e7e5e4]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#81b64c]" />
                  {t.analyzing}
                </span>
                <span className="font-mono-chess font-bold text-[#96bc4b]">
                  {progress.completedPositions}/{progress.totalPositions} ({progress.percent}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#302e2b] overflow-hidden">
                <div
                  className="h-full progress-shimmer rounded-full transition-all duration-200"
                  style={{ width: `${Math.max(4, progress.percent)}%` }}
                />
              </div>
            </div>
          )}

          {analysisError && (
            <div className="mx-4 mt-3 p-3 rounded-lg bg-[#ca3431]/15 border border-[#ca3431]/40 text-xs text-[#fca5a5]">
              {analysisError}
            </div>
          )}

          {/* Studio Tab Switcher */}
          <div className="grid grid-cols-3 border-b border-[#383531] bg-[#211f1c]">
            {(
              [
                ['review', t.tabReview, BarChart3],
                ['moves', t.tabMoves, ListOrdered],
                ['analysis', t.tabAnalysis, Cpu],
              ] as const
            ).map(([tabId, label, Icon]) => {
              const active = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 border-b-2 transition cursor-pointer ${
                    active
                      ? 'border-[#81b64c] text-white bg-[#2a2825]'
                      : 'border-transparent text-[#96918a] hover:text-white hover:bg-[#282623]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Panel Body */}
          <div className="p-3.5 sm:p-4 space-y-3.5 overflow-y-auto max-h-[760px]">
            {/* Always-visible Coach Commentary Card */}
            <CoachCard
              move={activeAnalyzedMove}
              isAnalyzing={isAnalyzing}
              hasReview={Boolean(review)}
              isStartPos={currentPly === 0}
              lang={lang}
              showBestArrow={showBestArrow}
              onToggleBestArrow={() => setShowBestArrow((s) => !s)}
              onRetryMove={handleStartRetry}
              onPlayFollowUp={handlePlayFollowUp}
              inVariation={inVariation}
              retryMode={retryMode}
              retryFeedback={retryFeedback}
              onExitVariation={exitVariation}
            />

            {/* Interactive Variation Move Strip */}
            {inVariation && variationSteps.length > 0 && (
              <div className="rounded-lg bg-[#1c1a18] border border-[#5c8bb0]/40 px-3 py-2 flex items-center gap-1.5 flex-wrap">
                {variationSteps.map((s, idx) => (
                  <button
                    key={`${s.san}-${idx}`}
                    type="button"
                    onClick={() => setVariationIdx(idx + 1)}
                    className={`px-2 py-0.5 rounded text-xs font-mono-chess font-bold transition cursor-pointer ${
                      variationIdx === idx + 1
                        ? 'bg-[#5c8bb0] text-white'
                        : 'bg-[#2c2a27] text-[#d6d3cd] hover:bg-[#3d3a36]'
                    }`}
                  >
                    {s.san}
                  </button>
                ))}
              </div>
            )}

            {/* Advantage Eval Graph (shown once review completes) */}
            {review && !inVariation && (
              <EvalGraph
                moves={review.moves}
                currentPly={currentPly}
                onSelectPly={(p) => goToPly(p, true)}
                lang={lang}
              />
            )}

            {/* TAB 1: Review Summary */}
            {activeTab === 'review' && review && (
              <ReviewSummary
                game={game}
                review={review}
                currentPly={currentPly}
                lang={lang}
                onJumpToPly={(p) => goToPly(p, true)}
                onJumpToClassification={handleJumpToClassification}
              />
            )}

            {/* TAB 2: Moves List */}
            {activeTab === 'moves' && (
              <MoveList
                moves={game.moves}
                analyzedMoves={review?.moves}
                currentPly={currentPly}
                openingEco={review?.openingEco || game.eco}
                openingName={review?.openingName || game.openingName}
                onSelectPly={(p) => goToPly(p, true)}
              />
            )}

            {/* TAB 3: Live Stockfish MultiPV Analysis */}
            {activeTab === 'analysis' && (
              <div className="space-y-3">
                <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] overflow-hidden">
                  <div className="px-3 py-2 border-b border-[#2e2b27] flex items-center justify-between text-xs">
                    <span className="font-bold text-[#d6d3cd] inline-flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-[#81b64c]" />
                      {t.liveEngineLines}
                    </span>
                    <span className="font-mono-chess text-[11px] text-[#96bc4b]">
                      {liveThinking ? `${t.thinking} D${liveDepth}` : `Depth ${liveDepth}`}
                    </span>
                  </div>

                  <div className="divide-y divide-[#2a2724]">
                    {liveLines.length === 0 ? (
                      <div className="p-4 text-center text-xs text-[#8d8983]">
                        {isAnalyzing ? t.analyzing : t.thinking}
                      </div>
                    ) : (
                      liveLines.map((line) => {
                        const evalStr = formatEval(line.score);
                        const isWhiteBetter =
                          line.score.mate !== undefined
                            ? line.score.mate > 0
                            : line.score.cp >= 0;

                        return (
                          <div
                            key={line.multipv}
                            className="px-3 py-2 flex items-start gap-2.5 hover:bg-[#272421] transition"
                          >
                            <span
                              className={`px-2 py-0.5 rounded font-mono-chess text-xs font-extrabold shrink-0 min-w-[48px] text-center ${
                                isWhiteBetter
                                  ? 'bg-[#f0efec] text-[#1c1a18]'
                                  : 'bg-[#141311] text-[#f0efec] border border-[#4a4640]'
                              }`}
                            >
                              {evalStr}
                            </span>

                            <div className="flex flex-wrap gap-1 text-xs font-mono-chess">
                              {line.pvSan.slice(0, 7).map((san, idx) => (
                                <button
                                  key={`${san}-${idx}`}
                                  type="button"
                                  onClick={() => handlePlayEngineLineMove(line, idx)}
                                  className="px-1.5 py-0.5 rounded hover:bg-[#81b64c]/25 hover:text-white text-[#d6d3cd] transition cursor-pointer"
                                >
                                  {san}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Compact move list below engine lines so user can step freely while analyzing */}
                <MoveList
                  moves={game.moves}
                  analyzedMoves={review?.moves}
                  currentPly={currentPly}
                  openingEco={review?.openingEco || game.eco}
                  openingName={review?.openingName || game.openingName}
                  onSelectPly={(p) => goToPly(p, true)}
                />
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
