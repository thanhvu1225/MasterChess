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
  Download,
  ExternalLink,
  EyeOff,
  Gauge,
  GitBranch,
  Keyboard,
  Lightbulb,
  ListOrdered,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  ShieldAlert,
  Star,
  Target,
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
import { buildThreatFen, liveEngine } from '../engine/stockfishService';
import { computeCapturedFromFen } from '../utils/pgnParser';
import { downloadAnnotatedPgn } from '../utils/annotatedPgn';
import { translateOpeningName } from '../data/openings';
import { isGameStarred, toggleStarGame } from '../utils/savedLibrary';
import { soundEngine } from '../utils/sound';
import type { UserSettings } from '../utils/userSettings';
import { UI_TEXT } from '../utils/i18n';
import { BOARD_THEMES, ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { PlayerBar } from './PlayerBar';
import { CoachCard } from './CoachCard';
import { EvalGraph } from './EvalGraph';
import { ReviewSummary } from './ReviewSummary';
import { MoveList } from './MoveList';
import { MobileMoveRibbon } from './MobileMoveRibbon';
import { ShortcutsModal } from './ShortcutsModal';
import { MistakeDrillsPanel, type DrillSideFilter } from './MistakeDrillsPanel';

interface GameAnalysisViewProps {
  game: ParsedGame;
  lang: Language;
  themeId: BoardThemeId;
  settings: UserSettings;
  onChangeTheme: (id: BoardThemeId) => void;
  onBack: () => void;
  onLibraryChange?: () => void;
  gameListNav?: {
    currentIndex: number;
    total: number;
    onPrevGame: () => void;
    onNextGame: () => void;
  };
}

type StudioTab = 'review' | 'moves' | 'analysis' | 'drills';
type PlaySpeed = 0.5 | 1 | 2;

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
  settings,
  onChangeTheme,
  onBack,
  onLibraryChange,
  gameListNav,
}) => {
  const t = UI_TEXT[lang];

  const [orientation, setOrientation] = useState<'w' | 'b'>(game.perspective || 'w');
  const [currentPly, setCurrentPly] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<StudioTab>('review');
  const [depth, setDepth] = useState<number>(settings.defaultDepth);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(settings.soundEnabled);
  const [showBestArrow, setShowBestArrow] = useState<boolean>(false);
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [copiedType, setCopiedType] = useState<'pgn' | 'fen' | null>(null);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(false);
  const [playSpeed, setPlaySpeed] = useState<PlaySpeed>(1);

  // Study & Analysis toggles
  const [showCurrentHint, setShowCurrentHint] = useState<boolean>(settings.autoShowHints);
  const [showThreatArrow, setShowThreatArrow] = useState<boolean>(false);
  const [showMultiArrows, setShowMultiArrows] = useState<boolean>(false);
  const [showLiveStrip, setShowLiveStrip] = useState<boolean>(settings.autoShowLiveStrip);
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [starred, setStarred] = useState<boolean>(() => isGameStarred(game.id));

  // Review state
  const [review, setReview] = useState<GameReviewResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [progress, setProgress] = useState<ReviewProgress | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const reviewAbortRef = useRef<AbortController | null>(null);

  // Variation / Retry Move state
  const [variationBasePly, setVariationBasePly] = useState<number | null>(null);
  const [variationSteps, setVariationSteps] = useState<VariationStep[]>([]);
  const [variationIdx, setVariationIdx] = useState<number>(0);
  const [variationAutoPlaying, setVariationAutoPlaying] = useState<boolean>(false);
  const [retryTargetPly, setRetryTargetPly] = useState<number | null>(null);
  const [retryFeedback, setRetryFeedback] = useState<'prompt' | 'success' | 'fail' | null>(null);
  const [retryHintSquare, setRetryHintSquare] = useState<string | null>(null);

  // Mistake Drills state
  const [drillSideFilter, setDrillSideFilter] = useState<DrillSideFilter>('both');
  const [drillIdx, setDrillIdx] = useState<number>(0);
  const [drillSolvedPlies, setDrillSolvedPlies] = useState<Set<number>>(new Set());
  const [drillStatus, setDrillStatus] = useState<
    'idle' | 'prompt' | 'checking' | 'solved' | 'wrong' | 'revealed'
  >('prompt');
  const [drillAttemptStep, setDrillAttemptStep] = useState<VariationStep | null>(null);
  const [drillHintSquare, setDrillHintSquare] = useState<string | null>(null);

  // Live MultiPV Engine + Threat state (tagged with FEN so stale lines can NEVER leak across plies!)
  const [liveEvalState, setLiveEvalState] = useState<{
    fen: string;
    lines: EngineLine[];
    depth: number;
  }>({ fen: '', lines: [], depth: 0 });
  const [liveThinking, setLiveThinking] = useState<boolean>(false);
  const [threatArrow, setThreatArrow] = useState<{
    fen: string;
    from: string;
    to: string;
    san: string;
  } | null>(null);

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    setOrientation(game.perspective || 'w');
    setCurrentPly(0);
    setVariationBasePly(null);
    setVariationSteps([]);
    setVariationIdx(0);
    setVariationAutoPlaying(false);
    setRetryTargetPly(null);
    setRetryFeedback(null);
    setRetryHintSquare(null);
    setAutoPlaying(false);
    setThreatArrow(null);
    setStarred(isGameStarred(game.id));
    setDrillIdx(0);
    setDrillSolvedPlies(new Set());
    setDrillStatus('prompt');
    setDrillAttemptStep(null);
    setDrillHintSquare(null);
  }, [game.id, game.perspective]);

  // Run or load cached Game Review (streaming partial updates live!)
  const startAnalysis = useCallback(
    async (targetDepth: number, forceRefresh = false) => {
      reviewAbortRef.current?.abort();

      if (!forceRefresh) {
        const cached = getCachedReview(game.id, targetDepth);
        if (cached && cached.moves.length === game.moves.length &&
            cached.moves.every((m, i) => m.fenAfter === game.moves[i].fenAfter)) {
          // Reuse the engine results with timing from the current PGN.
          setReview({ ...cached, moves: cached.moves.map((m, i) => ({ ...m, ...game.moves[i] })) });
          setIsAnalyzing(false);
          setProgress(null);
          setAnalysisError(null);
          return;
        }
      }

      const controller = new AbortController();
      reviewAbortRef.current = controller;
      setReview(null);
      setIsAnalyzing(true);
      setAnalysisError(null);
      setProgress({ completedPositions: 0, totalPositions: game.moves.length + 1, percent: 0 });

      try {
        const result = await analyzeFullGame(game, {
          depth: targetDepth,
          signal: controller.signal,
          onProgress: (p) => setProgress(p),
          onPartialResult: (partial) => {
            if (!controller.signal.aborted) {
              setReview(partial);
            }
          },
        });
        if (!controller.signal.aborted) {
          setReview(result);
          setIsAnalyzing(false);
          setProgress(null);
          onLibraryChange?.();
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
    [game, onLibraryChange]
  );

  useEffect(() => {
    startAnalysis(depth, false);
    return () => {
      reviewAbortRef.current?.abort();
    };
  }, [game.id, depth, startAnalysis]);

  const inVariation = variationBasePly !== null;
  const retryMode = retryTargetPly !== null;
  const inDrills = activeTab === 'drills';

  const drillList = useMemo(() => {
    if (!review) return [];
    return review.moves.filter((m) => {
      const isErr =
        m.classification === 'blunder' ||
        m.classification === 'mistake' ||
        m.classification === 'miss';
      if (!isErr) return false;
      if (drillSideFilter !== 'both' && m.color !== drillSideFilter) return false;
      return true;
    });
  }, [review, drillSideFilter]);

  const activeDrill = inDrills ? drillList[drillIdx] : undefined;

  useEffect(() => {
    if (inDrills && activeDrill) {
      setOrientation(activeDrill.color);
      setDrillAttemptStep(null);
      setDrillHintSquare(null);
      setDrillStatus(drillSolvedPlies.has(activeDrill.ply) ? 'solved' : 'prompt');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inDrills, activeDrill?.ply]);

  const exitVariation = useCallback(() => {
    setVariationBasePly(null);
    setVariationSteps([]);
    setVariationIdx(0);
    setVariationAutoPlaying(false);
    setRetryTargetPly(null);
    setRetryFeedback(null);
    setRetryHintSquare(null);
  }, []);

  const activeFen = useMemo(() => {
    if (inDrills && activeDrill) {
      return drillAttemptStep ? drillAttemptStep.fen : activeDrill.fenBefore;
    }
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
  }, [
    inDrills,
    activeDrill,
    drillAttemptStep,
    inVariation,
    variationIdx,
    variationSteps,
    variationBasePly,
    currentPly,
    game,
  ]);

  const activeLastMove = useMemo(() => {
    if (inDrills && activeDrill) {
      if (drillAttemptStep) return { from: drillAttemptStep.from, to: drillAttemptStep.to };
      if (activeDrill.ply >= 2) {
        const prev = game.moves[activeDrill.ply - 2];
        return prev ? { from: prev.from, to: prev.to } : null;
      }
      return null;
    }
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
  }, [
    inDrills,
    activeDrill,
    drillAttemptStep,
    inVariation,
    variationIdx,
    variationSteps,
    variationBasePly,
    currentPly,
    game.moves,
  ]);

  const activeAnalyzedMove: AnalyzedMove | undefined = useMemo(() => {
    if (inVariation || currentPly === 0 || !review) return undefined;
    return review.moves[currentPly - 1];
  }, [inVariation, currentPly, review]);

  const cachedNextPositionLines: EngineLine[] = useMemo(() => {
    if (inVariation || !review) return [];
    const nextMove = review.moves[currentPly];
    return nextMove?.topLines ?? [];
  }, [inVariation, review, currentPly]);

  const activeCaptured = useMemo(() => computeCapturedFromFen(activeFen), [activeFen]);
  const activeTurn: 'w' | 'b' = activeFen.split(' ')[1] === 'b' ? 'b' : 'w';

  const clocksAtPly = useMemo(() => {
    const refPly = inVariation ? variationBasePly ?? 0 : currentPly;
    let wClock: { sec?: number; raw?: string } = {};
    let bClock: { sec?: number; raw?: string } = {};
    for (let i = 0; i < refPly && i < game.moves.length; i++) {
      const m = game.moves[i];
      if (m.color === 'w') wClock = { sec: m.clockSeconds, raw: m.clock };
      else bClock = { sec: m.clockSeconds, raw: m.clock };
    }
    return { w: wClock, b: bClock };
  }, [currentPly, inVariation, variationBasePly, game.moves]);

  // Instant 0ms reuse of cached Stockfish lines when only showCurrentHint is on
  const hasInstantCachedHint = !inVariation && cachedNextPositionLines.length > 0;
  const needLiveEngine =
    !blindMode &&
    !retryMode &&
    !inDrills &&
    (activeTab === 'analysis' ||
      inVariation ||
      showLiveStrip ||
      showMultiArrows ||
      showThreatArrow ||
      (showCurrentHint && !hasInstantCachedHint));

  useEffect(() => {
    if (!needLiveEngine) {
      liveEngine.stopCurrent();
      setLiveThinking(false);
      setLiveEvalState({ fen: '', lines: [], depth: 0 });
      setThreatArrow(null);
      return;
    }

    const controller = new AbortController();
    setLiveThinking(true);
    setThreatArrow(null);
    if (cachedNextPositionLines.length > 0 && !inVariation) {
      setLiveEvalState({
        fen: activeFen,
        lines: cachedNextPositionLines,
        depth: cachedNextPositionLines[0]?.depth ?? 0,
      });
    } else {
      setLiveEvalState({ fen: activeFen, lines: [], depth: 0 });
    }

    const targetDepth = activeTab === 'analysis' || showLiveStrip ? 18 : 14;
    const multiPvCount =
      activeTab === 'analysis' || showLiveStrip
        ? settings.liveMultiPv
        : showMultiArrows
          ? Math.max(3, settings.liveMultiPv)
          : 2;

    const runLive = async () => {
      try {
        const res = await liveEngine.evaluatePosition(activeFen, {
          depth: targetDepth,
          multiPv: multiPvCount,
          signal: controller.signal,
          onUpdate: (lines, d) => {
            if (!controller.signal.aborted) {
              setLiveEvalState({ fen: activeFen, lines, depth: d });
            }
          },
        });
        if (!controller.signal.aborted) {
          setLiveEvalState({ fen: activeFen, lines: res.lines, depth: res.depth });
        }

        if (showThreatArrow && !controller.signal.aborted) {
          const threatFen = buildThreatFen(activeFen);
          if (threatFen) {
            const threatRes = await liveEngine.evaluatePosition(threatFen, {
              depth: 11,
              multiPv: 1,
              signal: controller.signal,
            });
            if (!controller.signal.aborted && threatRes.bestMoveUci.length >= 4) {
              setThreatArrow({
                fen: activeFen,
                from: threatRes.bestMoveUci.slice(0, 2),
                to: threatRes.bestMoveUci.slice(2, 4),
                san: threatRes.lines[0]?.pvSan[0] || threatRes.bestMoveUci,
              });
            }
          }
        }
      } catch {
        // cancelled cleanly
      } finally {
        if (!controller.signal.aborted) {
          setLiveThinking(false);
        }
      }
    };

    runLive();
    return () => {
      controller.abort();
    };
  }, [
    activeFen,
    needLiveEngine,
    activeTab,
    inVariation,
    showLiveStrip,
    showMultiArrows,
    showThreatArrow,
    cachedNextPositionLines,
    settings.liveMultiPv,
  ]);

  // Only accept liveLines if they match activeFen — guarantees zero stale arrows!
  const matchedLiveLines = liveEvalState.fen === activeFen ? liveEvalState.lines : [];
  const liveDepth =
    liveEvalState.fen === activeFen
      ? liveEvalState.depth
      : cachedNextPositionLines[0]?.depth ?? 0;
  const effectiveLiveLines =
    matchedLiveLines.length > 0 ? matchedLiveLines : !inVariation ? cachedNextPositionLines : [];
  const activeThreatArrow = threatArrow && threatArrow.fen === activeFen ? threatArrow : null;

  const activeEvalScore: EvalScore | undefined = useMemo(() => {
    if (inVariation) {
      return effectiveLiveLines[0]?.score;
    }
    if ((activeTab === 'analysis' || showLiveStrip) && effectiveLiveLines[0]?.score) {
      return effectiveLiveLines[0].score;
    }
    if (!review) return effectiveLiveLines[0]?.score;
    if (currentPly === 0) return review.moves[0]?.evalBefore;
    return review.moves[currentPly - 1]?.evalAfter;
  }, [inVariation, effectiveLiveLines, activeTab, showLiveStrip, review, currentPly]);

  // Board arrows
  const boardArrows: BoardArrow[] = useMemo(() => {
    if (inDrills && activeDrill) {
      if ((drillStatus === 'revealed' || drillStatus === 'solved') && activeDrill.bestMoveUci.length >= 4) {
        return [
          {
            from: activeDrill.bestMoveUci.slice(0, 2),
            to: activeDrill.bestMoveUci.slice(2, 4),
            color: '#81b64c',
            opacity: 0.88,
            label: activeDrill.bestMoveSan || undefined,
          },
        ];
      }
      return [];
    }
    if (blindMode) return [];
    if (retryMode && retryFeedback !== 'success') return [];

    const out: BoardArrow[] = [];

    if (showThreatArrow && activeThreatArrow) {
      out.push({
        from: activeThreatArrow.from,
        to: activeThreatArrow.to,
        color: '#ef4444',
        opacity: 0.78,
        label: '⚡',
      });
    }

    if (showMultiArrows && effectiveLiveLines.length > 0) {
      const palette = ['#81b64c', '#5c8bb0', '#e5a93c'];
      const opacities = [0.88, 0.68, 0.56];
      effectiveLiveLines.slice(0, 3).forEach((line, idx) => {
        const u = line.pvUci[0];
        if (u && u.length >= 4) {
          out.push({
            from: u.slice(0, 2),
            to: u.slice(2, 4),
            color: palette[idx],
            opacity: opacities[idx],
            label: formatEval(line.score),
          });
        }
      });
      return out;
    }

    if (showCurrentHint || inVariation || activeTab === 'analysis') {
      const topLine = effectiveLiveLines[0];
      const u1 = topLine?.pvUci[0];
      if (u1 && u1.length >= 4) {
        out.push({
          from: u1.slice(0, 2),
          to: u1.slice(2, 4),
          color: '#81b64c',
          opacity: 0.88,
          label: showCurrentHint ? topLine.pvSan[0] || formatEval(topLine.score) : undefined,
        });
      }
      if (activeTab === 'analysis' && effectiveLiveLines[1]?.pvUci[0]) {
        const u2 = effectiveLiveLines[1].pvUci[0];
        out.push({
          from: u2.slice(0, 2),
          to: u2.slice(2, 4),
          color: '#5c8bb0',
          opacity: 0.55,
        });
      }
      if (showBestArrow && activeAnalyzedMove && activeAnalyzedMove.bestMoveUci.length >= 4) {
        const prevUci = activeAnalyzedMove.bestMoveUci;
        if (prevUci !== activeAnalyzedMove.uci && prevUci !== u1) {
          out.push({
            from: prevUci.slice(0, 2),
            to: prevUci.slice(2, 4),
            color: '#5c8bb0',
            opacity: 0.72,
            label: activeAnalyzedMove.bestMoveSan || undefined,
          });
        }
      }
      return out;
    }

    if (showBestArrow && activeAnalyzedMove && activeAnalyzedMove.bestMoveUci.length >= 4) {
      if (activeAnalyzedMove.bestMoveUci !== activeAnalyzedMove.uci) {
        out.push({
          from: activeAnalyzedMove.bestMoveUci.slice(0, 2),
          to: activeAnalyzedMove.bestMoveUci.slice(2, 4),
          color: '#5c8bb0',
          opacity: 0.82,
          label: activeAnalyzedMove.bestMoveSan || undefined,
        });
      }
    }

    return out;
  }, [
    inDrills,
    activeDrill,
    drillStatus,
    blindMode,
    retryMode,
    retryFeedback,
    showThreatArrow,
    activeThreatArrow,
    showMultiArrows,
    effectiveLiveLines,
    showCurrentHint,
    inVariation,
    activeTab,
    showBestArrow,
    activeAnalyzedMove,
  ]);

  const moveBadge = useMemo(() => {
    if (blindMode || inVariation || inDrills || !activeAnalyzedMove) return null;
    return {
      square: activeAnalyzedMove.to,
      classification: activeAnalyzedMove.classification,
    };
  }, [blindMode, inVariation, inDrills, activeAnalyzedMove]);

  // Navigation helpers
  const goToPly = useCallback(
    (ply: number, playAudio = true) => {
      const clamped = Math.max(0, Math.min(game.moves.length, ply));
      if (inVariation) exitVariation();
      setCurrentPly(clamped);
      if (playAudio && clamped > 0) {
        const mv = game.moves[clamped - 1];
        const cls = review?.moves[clamped - 1]?.classification;
        if (!blindMode && cls === 'brilliant') soundEngine.playBrilliant();
        else if (mv) soundEngine.playMoveSound(mv.san, mv.flags);
      }
    },
    [game.moves, inVariation, exitVariation, review, blindMode]
  );

  const stepPrev = useCallback(() => {
    setVariationAutoPlaying(false);
    if (inVariation) {
      if (variationIdx > 0) setVariationIdx((v) => v - 1);
      else exitVariation();
      return;
    }
    if (currentPly > 0) goToPly(currentPly - 1, true);
  }, [inVariation, variationIdx, exitVariation, currentPly, goToPly]);

  const stepNext = useCallback(() => {
    setVariationAutoPlaying(false);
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

  // Autoplay
  useEffect(() => {
    if (!autoPlaying) return;
    if (inVariation || currentPly >= game.moves.length) {
      setAutoPlaying(false);
      return;
    }
    const delayMs = playSpeed === 0.5 ? 1400 : playSpeed === 2 ? 420 : 800;
    const timer = window.setTimeout(() => goToPly(currentPly + 1, true), delayMs);
    return () => window.clearTimeout(timer);
  }, [autoPlaying, playSpeed, inVariation, currentPly, game.moves.length, goToPly]);

  // Follow-up / refutation auto-playback
  useEffect(() => {
    if (!variationAutoPlaying || !inVariation) return;
    if (variationIdx >= variationSteps.length) {
      setVariationAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextStep = variationSteps[variationIdx];
      setVariationIdx((v) => v + 1);
      if (nextStep) soundEngine.playMoveSound(nextStep.san, nextStep.flags);
    }, 680);
    return () => window.clearTimeout(timer);
  }, [variationAutoPlaying, inVariation, variationIdx, variationSteps]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((s) => !s);
      } else if (e.key === 'Escape') {
        if (shortcutsOpen) setShortcutsOpen(false);
        else if (inVariation) exitVariation();
      } else if (e.key === 'ArrowLeft') {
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
      } else if (e.key === 'h' || e.key === 'H') {
        setShowCurrentHint((s) => !s);
      } else if (e.key === 't' || e.key === 'T') {
        setShowThreatArrow((s) => !s);
      } else if (e.key === 'l' || e.key === 'L') {
        setShowLiveStrip((s) => !s);
      } else if (e.key === 'b' || e.key === 'B') {
        setBlindMode((s) => !s);
      } else if (e.key === 'z' || e.key === 'Z') {
        setFocusMode((s) => !s);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [stepPrev, stepNext, goToPly, game.moves.length, shortcutsOpen, inVariation, exitVariation]);

  // Board move interaction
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

      setVariationAutoPlaying(false);
      setRetryHintSquare(null);
      setDrillHintSquare(null);
      soundEngine.playMoveSound(res.san, res.flags);
      const uci = `${res.from}${res.to}${res.promotion || ''}`;

      if (inDrills && activeDrill) {
        const attempt: VariationStep = {
          fen: chess.fen(),
          san: res.san,
          from: res.from,
          to: res.to,
          flags: res.flags,
        };
        setDrillAttemptStep(attempt);

        if (uci.toLowerCase() === activeDrill.bestMoveUci.toLowerCase()) {
          setDrillStatus('solved');
          setDrillSolvedPlies((prev) => new Set(prev).add(activeDrill.ply));
          soundEngine.playBrilliant();
          return true;
        }

        setDrillStatus('checking');
        liveEngine
          .evaluatePosition(chess.fen(), { depth: 12, multiPv: 1 })
          .then((evalRes) => {
            const score = evalRes.lines[0]?.score;
            if (!score) return;
            const winAfter = evalToWinProbability(score, activeDrill.color);
            const drop = Math.max(0, activeDrill.winProbBefore - winAfter);
            if (drop <= 3.5) {
              setDrillStatus('solved');
              setDrillSolvedPlies((prev) => new Set(prev).add(activeDrill.ply));
              soundEngine.playBrilliant();
            } else {
              setDrillStatus('wrong');
            }
          })
          .catch(() => setDrillStatus('wrong'));

        return true;
      }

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

      if (!inVariation && currentPly < game.moves.length) {
        const nextMain = game.moves[currentPly];
        if (nextMain && nextMain.uci.toLowerCase() === uci.toLowerCase()) {
          setCurrentPly(currentPly + 1);
          return true;
        }
      }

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
    [
      activeFen,
      inDrills,
      activeDrill,
      retryMode,
      retryTargetPly,
      review,
      inVariation,
      currentPly,
      game.moves,
      variationSteps,
      variationIdx,
    ]
  );

  // Coach actions
  const handleStartRetry = () => {
    if (!activeAnalyzedMove) return;
    setAutoPlaying(false);
    setVariationAutoPlaying(false);
    setRetryTargetPly(activeAnalyzedMove.ply);
    setRetryFeedback('prompt');
    setRetryHintSquare(null);
    setVariationBasePly(activeAnalyzedMove.ply - 1);
    setVariationSteps([]);
    setVariationIdx(0);
  };

  const handleHintRetryPiece = () => {
    if (retryTargetPly === null || !review) return;
    const targetMove = review.moves[retryTargetPly - 1];
    if (targetMove?.bestMoveUci && targetMove.bestMoveUci.length >= 2) {
      setVariationSteps([]);
      setVariationIdx(0);
      setRetryFeedback('prompt');
      setRetryHintSquare(targetMove.bestMoveUci.slice(0, 2));
    }
  };

  const loadPvLineIntoVariation = (basePly: number, startFen: string, pvUci: string[]) => {
    setAutoPlaying(false);
    const chess = new Chess(startFen);
    const steps: VariationStep[] = [];
    for (const uci of pvUci.slice(0, 6)) {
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
      setRetryHintSquare(null);
      setVariationBasePly(basePly);
      setVariationSteps(steps);
      setVariationIdx(1);
      setVariationAutoPlaying(steps.length > 1);
      soundEngine.playMoveSound(steps[0].san, steps[0].flags);
    }
  };

  const handlePlayFollowUp = () => {
    if (!activeAnalyzedMove || !activeAnalyzedMove.topLines[0]) return;
    loadPvLineIntoVariation(
      activeAnalyzedMove.ply - 1,
      activeAnalyzedMove.fenBefore,
      activeAnalyzedMove.topLines[0].pvUci
    );
  };

  const handlePlayRefutation = () => {
    if (!activeAnalyzedMove || !review) return;
    const nextMove = review.moves[activeAnalyzedMove.ply];
    const refPvUci = nextMove?.topLines[0]?.pvUci;
    if (refPvUci && refPvUci.length > 0) {
      loadPvLineIntoVariation(activeAnalyzedMove.ply, activeAnalyzedMove.fenAfter, refPvUci);
      return;
    }
    if (activeAnalyzedMove.playedRefutationSan.length > 0) {
      const chess = new Chess(activeAnalyzedMove.fenAfter);
      const ucis: string[] = [];
      for (const san of activeAnalyzedMove.playedRefutationSan.slice(0, 6)) {
        try {
          const m = chess.move(san);
          if (!m) break;
          ucis.push(`${m.from}${m.to}${m.promotion || ''}`);
        } catch {
          break;
        }
      }
      if (ucis.length > 0) {
        loadPvLineIntoVariation(activeAnalyzedMove.ply, activeAnalyzedMove.fenAfter, ucis);
      }
    }
  };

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
    setVariationAutoPlaying(false);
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

  const cyclePlaySpeed = () => {
    setPlaySpeed((s) => (s === 0.5 ? 1 : s === 1 ? 2 : 0.5));
  };

  const topColor: 'w' | 'b' = orientation === 'w' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation === 'w' ? 'w' : 'b';
  const topPlayer = topColor === 'w' ? game.white : game.black;
  const bottomPlayer = bottomColor === 'w' ? game.white : game.black;

  const topAccuracy =
    !blindMode && review
      ? topColor === 'w'
        ? review.whiteAccuracy
        : review.blackAccuracy
      : undefined;
  const bottomAccuracy =
    !blindMode && review
      ? bottomColor === 'w'
        ? review.whiteAccuracy
        : review.blackAccuracy
      : undefined;

  const canStepPrev = inVariation ? variationIdx > 0 || true : currentPly > 0;
  const canStepNext = inVariation
    ? variationIdx < variationSteps.length
    : currentPly < game.moves.length;

  // Shared Quick Study Toggle Buttons (used in Mobile horizontal chip bar & Desktop pinned dock)
  const renderStudyToggles = (compactBar = false) => (
    <div
      className={`flex items-center gap-1.5 ${
        compactBar ? 'overflow-x-auto no-scrollbar whitespace-nowrap' : 'flex-wrap'
      }`}
    >
      <button
        type="button"
        onClick={() => {
          setBlindMode(false);
          setShowCurrentHint((s) => !s);
        }}
        title={t.hintTooltip}
        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition shrink-0 cursor-pointer ${
          showCurrentHint && !blindMode
            ? 'bg-[#81b64c]/22 border-[#81b64c] text-[#b4e380]'
            : 'bg-[#2a2825] hover:bg-[#35322e] border-[#3d3a36] text-[#c7c3bc]'
        }`}
      >
        <Lightbulb className="w-3.5 h-3.5" />
        <span>{t.toggleHint}</span>
        {showCurrentHint && !blindMode && effectiveLiveLines[0]?.pvSan[0] && (
          <span className="px-1 rounded bg-[#81b64c] text-white font-mono-chess text-[10px]">
            {effectiveLiveLines[0].pvSan[0]}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => {
          setBlindMode(false);
          setShowThreatArrow((s) => !s);
        }}
        title={t.threatTooltip}
        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition shrink-0 cursor-pointer ${
          showThreatArrow && !blindMode
            ? 'bg-[#ef4444]/20 border-[#ef4444] text-[#fca5a5]'
            : 'bg-[#2a2825] hover:bg-[#35322e] border-[#3d3a36] text-[#c7c3bc]'
        }`}
      >
        <ShieldAlert className="w-3.5 h-3.5" />
        <span>{t.toggleThreat}</span>
        {showThreatArrow && !blindMode && activeThreatArrow?.san && (
          <span className="px-1 rounded bg-[#ca3431] text-white font-mono-chess text-[10px]">
            {activeThreatArrow.san}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => {
          setBlindMode(false);
          setShowMultiArrows((s) => !s);
        }}
        title={t.multiArrowTooltip}
        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition shrink-0 cursor-pointer ${
          showMultiArrows && !blindMode
            ? 'bg-[#5c8bb0]/25 border-[#5c8bb0] text-[#93c5fd]'
            : 'bg-[#2a2825] hover:bg-[#35322e] border-[#3d3a36] text-[#c7c3bc]'
        }`}
      >
        <GitBranch className="w-3.5 h-3.5" />
        <span>{t.toggleMultiArrows}</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setBlindMode(false);
          setShowLiveStrip((s) => !s);
        }}
        title="Live Stockfish MultiPV Strip (L)"
        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition shrink-0 cursor-pointer ${
          showLiveStrip && !blindMode
            ? 'bg-[#26c2a3]/20 border-[#26c2a3] text-[#5eead4]'
            : 'bg-[#2a2825] hover:bg-[#35322e] border-[#3d3a36] text-[#c7c3bc]'
        }`}
      >
        <Cpu className="w-3.5 h-3.5" />
        <span>Live</span>
      </button>

      <button
        type="button"
        onClick={() => setBlindMode((s) => !s)}
        title={t.blindTooltip}
        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition shrink-0 cursor-pointer ${
          blindMode
            ? 'bg-[#f7c631]/22 border-[#f7c631] text-[#fde047]'
            : 'bg-[#2a2825] hover:bg-[#35322e] border-[#3d3a36] text-[#c7c3bc]'
        }`}
      >
        <EyeOff className="w-3.5 h-3.5" />
        <span>{t.toggleBlindMode}</span>
      </button>

      {compactBar && (
        <>
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border bg-[#2a2825] border-[#3d3a36] text-[#c7c3bc] shrink-0 cursor-pointer"
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Xoay' : 'Flip'}</span>
          </button>

          {review && (
            <button
              type="button"
              onClick={() => downloadAnnotatedPgn(game, review, lang)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border bg-[#2a2825] border-[#3d3a36] text-[#96bc4b] shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PGN</span>
            </button>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="lg:h-[calc(100vh-56px)] lg:overflow-hidden flex flex-col lg:flex-row bg-[#302e2b] pb-20 lg:pb-0">
      {/* ================= LEFT STAGE: BOARD + EVAL + PLAYER BARS ================= */}
      <div className="flex-1 min-w-0 flex flex-col lg:h-full lg:overflow-hidden">
        {/* Compact Sub-header Strip (Desktop & Mobile) */}
        <div className="px-2.5 sm:px-4 py-2 bg-[#262421] lg:bg-transparent border-b border-[#383531] lg:border-b-0 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#383531] hover:bg-[#46423d] text-xs font-bold text-white border border-[#4a4640] transition shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.backToHistory}</span>
              <span className="sm:hidden">{lang === 'vi' ? 'Lịch sử' : 'Back'}</span>
            </button>

            {gameListNav && gameListNav.total > 1 && (
              <div className="inline-flex items-center rounded-lg bg-[#211f1c] border border-[#383531] overflow-hidden text-xs shrink-0">
                <button
                  type="button"
                  disabled={gameListNav.currentIndex <= 0}
                  onClick={gameListNav.onPrevGame}
                  className="p-1.5 hover:bg-[#34312d] disabled:opacity-30 text-[#d6d3cd] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 font-mono-chess font-bold text-[#a6a29c] text-[11px]">
                  {gameListNav.currentIndex + 1}/{gameListNav.total}
                </span>
                <button
                  type="button"
                  disabled={gameListNav.currentIndex >= gameListNav.total - 1}
                  onClick={gameListNav.onNextGame}
                  className="p-1.5 hover:bg-[#34312d] disabled:opacity-30 text-[#d6d3cd] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {game.openingName && (
              <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#262421] border border-[#3d3a36] text-xs text-[#d6d3cd] min-w-0">
                {game.eco && <strong className="font-mono-chess text-[#c9a682]">{game.eco}</strong>}
                <span className="truncate max-w-[230px]">
                  {translateOpeningName(game.openingName, lang)}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Mobile inline depth picker */}
            <select
              value={depth}
              onChange={(e) => setDepth(Number(e.target.value))}
              disabled={isAnalyzing}
              className="lg:hidden h-8 px-2 rounded-lg bg-[#211f1c] border border-[#3d3a36] text-[11px] font-bold text-[#e7e5e4] focus:outline-none"
            >
              <option value={12}>D12</option>
              <option value={14}>D14</option>
              <option value={16}>D16</option>
              <option value={18}>D18</option>
            </select>

            <button
              type="button"
              onClick={() => {
                const res = toggleStarGame(game, review);
                setStarred(res.starred);
                onLibraryChange?.();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                starred
                  ? 'bg-[#f7c631]/20 border-[#f7c631]/60 text-[#fde047]'
                  : 'bg-[#211f1c] hover:bg-[#383531] border-[#3d3a36] text-[#d6d3cd]'
              }`}
              title={lang === 'vi' ? 'Lưu ván yêu thích' : 'Save game'}
            >
              <Star className={`w-3.5 h-3.5 ${starred ? 'fill-current' : ''}`} />
              <span className="hidden sm:inline">
                {starred ? (lang === 'vi' ? 'Đã lưu' : 'Saved') : lang === 'vi' ? 'Lưu' : 'Save'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFocusMode((f) => !f)}
              className={`hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                focusMode
                  ? 'bg-[#81b64c]/20 border-[#81b64c]/60 text-[#b4e380]'
                  : 'bg-[#211f1c] hover:bg-[#383531] border-[#3d3a36] text-[#d6d3cd]'
              }`}
              title="Focus Mode (Z)"
            >
              {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hidden lg:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#211f1c] hover:bg-[#383531] border border-[#3d3a36] text-xs font-bold text-[#c7c3bc] hover:text-white cursor-pointer"
              title={`${t.shortcutsTitle} (?)`}
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>

            {game.url && (
              <a
                href={game.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#211f1c] hover:bg-[#383531] border border-[#3d3a36] text-xs font-bold text-[#96bc4b] transition"
                title={t.openOnChessCom}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* MOBILE-ONLY: Live analysis thin progress bar */}
        {isAnalyzing && progress && (
          <div className="lg:hidden px-3 py-1.5 bg-[#1e1c1a] border-b border-[#383531] flex items-center gap-2.5 text-[11px]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#81b64c] shrink-0" />
            <div className="flex-1 h-1.5 rounded-full bg-[#302e2b] overflow-hidden">
              <div
                className="h-full progress-shimmer rounded-full transition-all duration-200"
                style={{ width: `${Math.max(4, progress.percent)}%` }}
              />
            </div>
            <span className="font-mono-chess font-bold text-[#96bc4b] shrink-0">
              {progress.percent}%
            </span>
          </div>
        )}

        {/* MOBILE-ONLY: Compact Top-of-Board Coach Speech Strip (swipeable!) */}
        {!blindMode && !inDrills && (
          <div className="lg:hidden">
            <CoachCard
              compact
              move={activeAnalyzedMove}
              isAnalyzing={isAnalyzing}
              hasReview={Boolean(review)}
              isStartPos={currentPly === 0}
              lang={lang}
              showBestArrow={showBestArrow}
              onToggleBestArrow={() => setShowBestArrow((s) => !s)}
              onRetryMove={handleStartRetry}
              onPlayFollowUp={handlePlayFollowUp}
              onPlayRefutation={handlePlayRefutation}
              onHintRetryPiece={handleHintRetryPiece}
              nextTurnColor={activeTurn}
              nextSuggestions={effectiveLiveLines}
              nextLoading={liveThinking}
              showCurrentHint={showCurrentHint && !blindMode}
              onPlayNextSuggestion={handlePlayEngineLineMove}
              inVariation={inVariation}
              retryMode={retryMode}
              retryFeedback={retryFeedback}
              onExitVariation={exitVariation}
              onSwipeStep={(dir) => {
                setAutoPlaying(false);
                if (dir > 0) stepNext();
                else stepPrev();
              }}
            />
          </div>
        )}

        {/* MOBILE-ONLY: Horizontal Full-Width Eval Bar (gives chessboard 100% phone width!) */}
        {!blindMode && (
          <div className="lg:hidden px-2 pt-1.5">
            <EvalBar score={activeEvalScore} orientation={orientation} layout="horizontal" />
          </div>
        )}

        {/* BOARD STAGE — Viewport-fitted on Desktop, Edge-to-Edge on Mobile */}
        <div className="flex-1 flex flex-col items-center justify-center sm:px-4 lg:py-1 min-h-0">
          <div
            className="w-full mx-auto flex flex-col"
            style={{
              maxWidth: focusMode
                ? 'min(100%, calc(100vh - 155px), 820px)'
                : 'min(100%, calc(100vh - 170px), 680px)',
            }}
          >
            {/* Top Player Bar */}
            <div className={blindMode ? '' : 'lg:pl-10'}>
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

            {/* Desktop Vertical EvalBar + Interactive Chessboard */}
            <div className="flex items-stretch gap-2">
              {!blindMode && (
                <div className="hidden lg:flex">
                  <EvalBar score={activeEvalScore} orientation={orientation} layout="vertical" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <ChessBoard
                  fen={activeFen}
                  orientation={orientation}
                  themeId={themeId}
                  lastMove={activeLastMove}
                  moveBadge={moveBadge}
                  highlightSquare={inDrills ? drillHintSquare : retryHintSquare}
                  arrows={boardArrows}
                  interactive={true}
                  showCoordinates={settings.showCoordinates}
                  onMove={handleBoardMove}
                  onWheelStep={(dir) => {
                    setAutoPlaying(false);
                    if (dir > 0) stepNext();
                    else stepPrev();
                  }}
                />
              </div>
            </div>

            {/* Bottom Player Bar */}
            <div className={blindMode ? '' : 'lg:pl-10'}>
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
          </div>
        </div>

        {/* MOBILE-ONLY: Chess.com Horizontal Move Ribbon + Swipeable Quick Toggles */}
        <div className="lg:hidden space-y-1.5">
          <MobileMoveRibbon
            moves={game.moves}
            analyzedMoves={review?.moves}
            currentPly={currentPly}
            blindMode={blindMode}
            onSelectPly={(p) => goToPly(p, true)}
          />
          <div className="px-2.5 pb-2">{renderStudyToggles(true)}</div>
        </div>
      </div>

      {/* ================= RIGHT STUDIO PANEL (CHESS.COM FIXED-HEIGHT DOCKED PANEL) ================= */}
      <aside
        className={`w-full ${
          focusMode ? 'lg:w-[375px]' : 'lg:w-[415px] xl:w-[445px]'
        } lg:h-full bg-[#262421] lg:border-l border-t lg:border-t-0 border-[#3a3733] flex flex-col shrink-0`}
      >
        {/* Top Engine Header (Desktop) */}
        <div className="hidden lg:flex px-4 py-2.5 bg-[#211f1c] border-b border-[#383531] items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#81b64c] shadow-[0_0_8px_#81b64c]" />
            <span className="font-extrabold text-sm text-white tracking-tight">Game Review</span>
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
              <RefreshCw
                className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin text-[#81b64c]' : ''}`}
              />
            </button>
          </div>
        </div>

        {/* Desktop Analysis Progress Bar */}
        {isAnalyzing && progress && (
          <div className="hidden lg:block px-4 py-2.5 bg-[#1e1c1a] border-b border-[#383531] space-y-1.5 shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-[#e7e5e4]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#81b64c]" />
                {t.analyzing}
              </span>
              <span className="font-mono-chess font-bold text-[#96bc4b]">
                {progress.completedPositions}/{progress.totalPositions} ({progress.percent}%)
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[#302e2b] overflow-hidden">
              <div
                className="h-full progress-shimmer rounded-full transition-all duration-200"
                style={{ width: `${Math.max(4, progress.percent)}%` }}
              />
            </div>
          </div>
        )}

        {/* Pinned Live Stockfish Strip (Visible across all tabs when toggled ON!) */}
        {showLiveStrip && !blindMode && (
          <div className="px-3.5 py-2 bg-[#1a1816] border-b border-[#383531] space-y-1.5 shrink-0">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#5eead4] inline-flex items-center gap-1.5">
                <Cpu className="w-3 h-3" />
                Stockfish Live · D{liveDepth}
              </span>
              {activeThreatArrow && showThreatArrow && (
                <span className="font-mono-chess text-[#fca5a5] font-semibold">
                  {t.opponentThreat}: {activeThreatArrow.san}
                </span>
              )}
            </div>
            <div className="space-y-1">
              {effectiveLiveLines.slice(0, 2).map((line) => {
                const evalStr = formatEval(line.score);
                const whiteBetter =
                  line.score.mate !== undefined ? line.score.mate > 0 : line.score.cp >= 0;
                return (
                  <div key={line.multipv} className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono-chess text-[11px] font-extrabold shrink-0 min-w-[42px] text-center ${
                        whiteBetter
                          ? 'bg-[#f0efec] text-[#1c1a18]'
                          : 'bg-[#2a2825] text-[#f0efec] border border-[#4a4640]'
                      }`}
                    >
                      {evalStr}
                    </span>
                    <div className="flex items-center gap-0.5 font-mono-chess text-[11px] whitespace-nowrap">
                      {line.pvSan.slice(0, 6).map((san, idx) => (
                        <button
                          key={`${san}-${idx}`}
                          type="button"
                          onClick={() => handlePlayEngineLineMove(line, idx)}
                          className="px-1 py-0.5 rounded hover:bg-[#81b64c]/30 text-[#d6d3cd] hover:text-white cursor-pointer"
                        >
                          {san}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
              {effectiveLiveLines.length === 0 && (
                <div className="text-[11px] text-[#8d8983]">{t.thinking}</div>
              )}
            </div>
          </div>
        )}

        {analysisError && (
          <div className="mx-3.5 mt-3 p-3 rounded-lg bg-[#ca3431]/15 border border-[#ca3431]/40 text-xs text-[#fca5a5] flex items-center justify-between gap-2 shrink-0">
            <span>{analysisError}</span>
            <button
              type="button"
              onClick={() => startAnalysis(depth, true)}
              className="px-2.5 py-1 rounded bg-[#ca3431] text-white font-bold shrink-0 cursor-pointer"
            >
              {lang === 'vi' ? 'Thử lại' : 'Retry'}
            </button>
          </div>
        )}

        {/* Studio Tab Switcher */}
        <div className="grid grid-cols-4 border-b border-[#383531] bg-[#211f1c] shrink-0">
          {(
            [
              ['review', t.tabReview, BarChart3],
              ['moves', t.tabMoves, ListOrdered],
              ['analysis', t.tabAnalysis, Cpu],
              ['drills', lang === 'vi' ? 'Luyện tập' : 'Drills', Target],
            ] as const
          ).map(([tabId, label, Icon]) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`py-2.5 text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 border-b-2 transition cursor-pointer ${
                  active
                    ? 'border-[#81b64c] text-white bg-[#2c2a27]'
                    : 'border-transparent text-[#96918a] hover:text-white hover:bg-[#282623]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Panel Body */}
        <div className="flex-1 lg:overflow-y-auto p-3.5 space-y-3.5">
          {/* Full Coach Speech Bubble Card (Always shown on Desktop; also visible in full below tabs on Mobile for detailed buttons) */}
          {!blindMode && !inDrills && (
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
              onPlayRefutation={handlePlayRefutation}
              onHintRetryPiece={handleHintRetryPiece}
              nextTurnColor={activeTurn}
              nextSuggestions={effectiveLiveLines}
              nextLoading={liveThinking}
              showCurrentHint={showCurrentHint && !blindMode}
              onPlayNextSuggestion={handlePlayEngineLineMove}
              inVariation={inVariation}
              retryMode={retryMode}
              retryFeedback={retryFeedback}
              onExitVariation={exitVariation}
            />
          )}

          {/* Interactive Variation Move Strip */}
          {inVariation && variationSteps.length > 0 && (
            <div className="rounded-lg bg-[#1c1a18] border border-[#5c8bb0]/40 px-3 py-2 space-y-1.5">
              {variationAutoPlaying && (
                <div className="text-[11px] font-semibold text-[#74b0df] flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{t.autoPlayFollowUp}</span>
                </div>
              )}
              <div className="flex items-center gap-1.5 flex-wrap">
                {variationSteps.map((s, idx) => (
                  <button
                    key={`${s.san}-${idx}`}
                    type="button"
                    onClick={() => {
                      setVariationAutoPlaying(false);
                      setVariationIdx(idx + 1);
                    }}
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
            </div>
          )}

          {/* Advantage Eval Graph */}
          {review && !inVariation && !blindMode && !inDrills && (
            <EvalGraph
              moves={review.moves}
              currentPly={currentPly}
              onSelectPly={(p) => goToPly(p, true)}
              lang={lang}
            />
          )}

          {/* TAB 1: Review Summary */}
          {activeTab === 'review' && review && !blindMode && (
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
          {(activeTab === 'moves' || (blindMode && activeTab === 'review')) && (
            <MoveList
              moves={game.moves}
              analyzedMoves={blindMode ? undefined : review?.moves}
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
                  {effectiveLiveLines.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#8d8983]">
                      {blindMode ? t.toggleBlindMode : t.thinking}
                    </div>
                  ) : (
                    effectiveLiveLines.map((line) => {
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

              <MoveList
                moves={game.moves}
                analyzedMoves={blindMode ? undefined : review?.moves}
                currentPly={currentPly}
                openingEco={review?.openingEco || game.eco}
                openingName={review?.openingName || game.openingName}
                onSelectPly={(p) => goToPly(p, true)}
              />
            </div>
          )}

          {/* TAB 4: Mistake Drills Trainer */}
          {activeTab === 'drills' && (
            <MistakeDrillsPanel
              lang={lang}
              drills={drillList}
              sideFilter={drillSideFilter}
              onChangeSideFilter={(f) => {
                setDrillSideFilter(f);
                setDrillIdx(0);
                setDrillAttemptStep(null);
                setDrillHintSquare(null);
                setDrillStatus('prompt');
              }}
              activeIndex={drillIdx}
              solvedPlies={drillSolvedPlies}
              status={drillStatus}
              lastAttemptSan={drillAttemptStep?.san}
              onSelectDrill={(idx) => {
                setDrillIdx(idx);
                setDrillAttemptStep(null);
                setDrillHintSquare(null);
              }}
              onHintPiece={() => {
                if (activeDrill?.bestMoveUci && activeDrill.bestMoveUci.length >= 2) {
                  setDrillAttemptStep(null);
                  setDrillStatus('prompt');
                  setDrillHintSquare(activeDrill.bestMoveUci.slice(0, 2));
                }
              }}
              onRevealAnswer={() => {
                setDrillAttemptStep(null);
                setDrillHintSquare(null);
                setDrillStatus('revealed');
              }}
              onRetryCurrent={() => {
                setDrillAttemptStep(null);
                setDrillHintSquare(null);
                setDrillStatus('prompt');
              }}
              onResetAll={() => {
                setDrillSolvedPlies(new Set());
                setDrillIdx(0);
                setDrillAttemptStep(null);
                setDrillHintSquare(null);
                setDrillStatus('prompt');
              }}
            />
          )}
        </div>

        {/* DESKTOP PINNED BOTTOM DOCK (Exact Chess.com Right-Panel Control Footer!) */}
        <div className="hidden lg:block border-t border-[#383531] bg-[#211f1c] px-3.5 py-3 space-y-2.5 shrink-0">
          {/* Quick Toggles Row */}
          <div className="flex items-center justify-between gap-2">
            {renderStudyToggles(false)}
          </div>

          {/* Primary Chess.com Playback Bar */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAutoPlaying(false);
                goToPly(0, false);
              }}
              disabled={!inVariation && currentPly === 0}
              className="p-2.5 rounded-lg bg-[#2e2c29] hover:bg-[#3c3935] disabled:opacity-30 text-[#e7e5e4] transition cursor-pointer"
              title="Start (Home)"
            >
              <ChevronFirst className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setAutoPlaying(false);
                stepPrev();
              }}
              disabled={!canStepPrev}
              className="p-2.5 rounded-lg bg-[#2e2c29] hover:bg-[#3c3935] disabled:opacity-30 text-[#e7e5e4] transition cursor-pointer"
              title="Previous (←)"
            >
              <ChevronLeft className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => setAutoPlaying((p) => !p)}
              className={`p-2.5 rounded-lg transition cursor-pointer ${
                autoPlaying
                  ? 'bg-[#81b64c] text-white'
                  : 'bg-[#2e2c29] hover:bg-[#3c3935] text-[#e7e5e4]'
              }`}
              title="Play / Pause (Space)"
            >
              {autoPlaying ? <Pause className="w-4.5 h-4.5" /> : <Play className="w-4.5 h-4.5" />}
            </button>

            {/* Chess.com Big 3D Green Next Button */}
            <button
              type="button"
              onClick={() => {
                setAutoPlaying(false);
                stepNext();
              }}
              disabled={!canStepNext}
              className="flex-1 h-10 rounded-lg chess-btn-green disabled:opacity-40 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
              title="Next (→)"
            >
              <span>{lang === 'vi' ? 'Tiếp theo' : 'Next'}</span>
              <ChevronRight className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setAutoPlaying(false);
                goToPly(game.moves.length, false);
              }}
              disabled={!inVariation && currentPly >= game.moves.length}
              className="p-2.5 rounded-lg bg-[#2e2c29] hover:bg-[#3c3935] disabled:opacity-30 text-[#e7e5e4] transition cursor-pointer"
              title="End (End)"
            >
              <ChevronLast className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Utility Row: Speed, Flip, Sound, Theme, Copy FEN/PGN, Download */}
          <div className="flex items-center justify-between gap-1 pt-0.5 text-[#a6a29c]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={cyclePlaySpeed}
                className="px-2 py-1 rounded-md hover:bg-[#34312d] text-[11px] font-mono-chess font-bold hover:text-white inline-flex items-center gap-1 cursor-pointer"
                title={lang === 'vi' ? 'Tốc độ tự phát' : 'Autoplay speed'}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{playSpeed}x</span>
              </button>

              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                className="p-1.5 rounded-md hover:bg-[#34312d] hover:text-white cursor-pointer"
                title={`${t.flipBoard} (F)`}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                className="p-1.5 rounded-md hover:bg-[#34312d] hover:text-white cursor-pointer"
                title={soundEnabled ? t.soundOn : t.soundOff}
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-[#6e6a64]" />}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowThemeMenu((s) => !s)}
                  className="p-1.5 rounded-md hover:bg-[#34312d] hover:text-white cursor-pointer"
                  title={t.boardTheme}
                >
                  <Palette className="w-3.5 h-3.5" />
                </button>
                {showThemeMenu && (
                  <div className="absolute left-0 bottom-9 z-40 w-44 rounded-xl bg-[#262421] border border-[#45423d] shadow-2xl p-1.5 space-y-1">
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
            </div>

            <div className="flex items-center gap-1">
              <span className="text-[11px] font-mono-chess text-[#78746d] mr-1">
                {currentPly}/{game.moves.length}
              </span>
              <button
                type="button"
                onClick={() => handleCopy('fen')}
                className="px-1.5 py-1 rounded-md hover:bg-[#34312d] text-[11px] font-semibold hover:text-white inline-flex items-center gap-1 cursor-pointer"
                title={t.copyFen}
              >
                {copiedType === 'fen' ? <Check className="w-3 h-3 text-[#81b64c]" /> : <Copy className="w-3 h-3" />}
                <span>FEN</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy('pgn')}
                className="px-1.5 py-1 rounded-md hover:bg-[#34312d] text-[11px] font-semibold hover:text-white inline-flex items-center gap-1 cursor-pointer"
                title={t.copyPgn}
              >
                {copiedType === 'pgn' ? <Check className="w-3 h-3 text-[#81b64c]" /> : <Copy className="w-3 h-3" />}
                <span>PGN</span>
              </button>
              {review && (
                <button
                  type="button"
                  onClick={() => downloadAnnotatedPgn(game, review, lang)}
                  className="p-1.5 rounded-md hover:bg-[#34312d] text-[#96bc4b] hover:text-[#b4e380] cursor-pointer"
                  title={lang === 'vi' ? 'Tải Annotated PGN' : 'Download Annotated PGN'}
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* ================= MOBILE STICKY THUMB-FRIENDLY BOTTOM PLAYBACK BAR ================= */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#211f1c]/98 backdrop-blur-md border-t border-[#3d3a36] px-2.5 pt-2 safe-bottom shadow-[0_-6px_24px_rgba(0,0,0,0.45)]">
        <div className="flex items-center gap-1.5 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => {
              setAutoPlaying(false);
              goToPly(0, false);
            }}
            disabled={!inVariation && currentPly === 0}
            className="w-11 h-11 rounded-xl bg-[#2f2c29] active:bg-[#3f3c37] disabled:opacity-30 text-[#e7e5e4] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Start"
          >
            <ChevronFirst className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoPlaying(false);
              stepPrev();
            }}
            disabled={!canStepPrev}
            className="w-12 h-11 rounded-xl bg-[#2f2c29] active:bg-[#3f3c37] disabled:opacity-30 text-white flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Previous"
          >
            <ChevronLeft className="w-5.5 h-5.5" />
          </button>

          <button
            type="button"
            onClick={() => setAutoPlaying((p) => !p)}
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
              autoPlaying ? 'bg-[#81b64c] text-white' : 'bg-[#2f2c29] text-[#e7e5e4]'
            }`}
            aria-label="Autoplay"
          >
            {autoPlaying ? <Pause className="w-4.5 h-4.5" /> : <Play className="w-4.5 h-4.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoPlaying(false);
              stepNext();
            }}
            disabled={!canStepNext}
            className="flex-1 h-11 rounded-xl chess-btn-green disabled:opacity-40 text-white font-extrabold text-sm inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <span>{lang === 'vi' ? 'Tiếp' : 'Next'}</span>
            <ChevronRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoPlaying(false);
              goToPly(game.moves.length, false);
            }}
            disabled={!inVariation && currentPly >= game.moves.length}
            className="w-11 h-11 rounded-xl bg-[#2f2c29] active:bg-[#3f3c37] disabled:opacity-30 text-[#e7e5e4] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="End"
          >
            <ChevronLast className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Shortcuts Help Modal */}
      <ShortcutsModal isOpen={shortcutsOpen} lang={lang} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
};
