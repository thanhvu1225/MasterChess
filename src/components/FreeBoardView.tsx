import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  GitBranch,
  Lightbulb,
  Repeat,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import type { BoardArrow, BoardThemeId, EngineLine, Language, ParsedGame } from '../types/chess';
import { buildThreatFen, liveEngine } from '../engine/stockfishService';
import { formatEval } from '../engine/gameReviewer';
import { parsePgnGame } from '../utils/pgnParser';
import { soundEngine } from '../utils/sound';
import { lookupOpeningByFen, translateOpeningName } from '../data/openings';
import { ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';

interface FreeBoardViewProps {
  lang: Language;
  themeId: BoardThemeId;
  showCoordinates?: boolean;
  liveMultiPv?: number;
  onRunFullReview: (game: ParsedGame) => void;
}

interface SandboxNode {
  fen: string;
  san?: string;
  from?: string;
  to?: string;
  flags?: string;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const STUDY_PRESETS: Array<{ labelVi: string; labelEn: string; fen: string }> = [
  {
    labelVi: 'Thế cờ xuất phát',
    labelEn: 'Starting Position',
    fen: START_FEN,
  },
  {
    labelVi: 'Tàn cuộc Xe Lucena',
    labelEn: 'Lucena Rook Endgame',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
  },
  {
    labelVi: 'Phòng thủ Philidor',
    labelEn: 'Philidor Rook Defense',
    fen: '4k3/R7/4P3/4K3/8/r7/8/8 b - - 0 1',
  },
  {
    labelVi: 'Đòn Chiếu ngạt (Smothered)',
    labelEn: 'Smothered Mate Pattern',
    fen: 'r4rk1/pp3ppp/8/3N4/8/1Q6/PPP2PPP/R5K1 w - - 0 1',
  },
];

export const FreeBoardView: React.FC<FreeBoardViewProps> = ({
  lang,
  themeId,
  showCoordinates = true,
  liveMultiPv = 3,
  onRunFullReview,
}) => {
  const [history, setHistory] = useState<SandboxNode[]>([{ fen: START_FEN }]);
  const [cursor, setCursor] = useState(0);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [fenInput, setFenInput] = useState(START_FEN);
  const [fenError, setFenError] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(true);
  const [showMulti, setShowMulti] = useState(false);
  const [showThreat, setShowThreat] = useState(false);
  const [copied, setCopied] = useState<'fen' | 'pgn' | null>(null);

  const [lines, setLines] = useState<EngineLine[]>([]);
  const [depth, setDepth] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [threat, setThreat] = useState<{ from: string; to: string; san: string } | null>(null);

  const currentNode = history[cursor] || history[0];
  const currentFen = currentNode.fen;

  useEffect(() => {
    setFenInput(currentFen);
  }, [currentFen]);

  // Live Stockfish MultiPV + Threat search
  useEffect(() => {
    const controller = new AbortController();
    setThinking(true);
    setThreat(null);

    const run = async () => {
      try {
        const res = await liveEngine.evaluatePosition(currentFen, {
          depth: 18,
          multiPv: liveMultiPv,
          signal: controller.signal,
          onUpdate: (l, d) => {
            if (!controller.signal.aborted) {
              setLines(l);
              setDepth(d);
            }
          },
        });
        if (!controller.signal.aborted) {
          setLines(res.lines);
          setDepth(res.depth);
        }

        if (showThreat && !controller.signal.aborted) {
          const tf = buildThreatFen(currentFen);
          if (tf) {
            const tr = await liveEngine.evaluatePosition(tf, {
              depth: 11,
              multiPv: 1,
              signal: controller.signal,
            });
            if (!controller.signal.aborted && tr.bestMoveUci.length >= 4) {
              setThreat({
                from: tr.bestMoveUci.slice(0, 2),
                to: tr.bestMoveUci.slice(2, 4),
                san: tr.lines[0]?.pvSan[0] || tr.bestMoveUci,
              });
            }
          }
        }
      } catch {
        // cancelled
      } finally {
        if (!controller.signal.aborted) setThinking(false);
      }
    };

    run();
    return () => controller.abort();
  }, [currentFen, showThreat, liveMultiPv]);

  const handleMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      const chess = new Chess(currentFen);
      let res;
      try {
        res = chess.move({ from, to, promotion: promotion || 'q' });
      } catch {
        return false;
      }
      if (!res) return false;
      soundEngine.playMoveSound(res.san, res.flags);

      const nextHistory = history.slice(0, cursor + 1);
      nextHistory.push({
        fen: chess.fen(),
        san: res.san,
        from: res.from,
        to: res.to,
        flags: res.flags,
      });
      setHistory(nextHistory);
      setCursor(nextHistory.length - 1);
      return true;
    },
    [currentFen, history, cursor]
  );

  const handlePlayLine = (line: EngineLine, moveIdx: number) => {
    const chess = new Chess(currentFen);
    const added: SandboxNode[] = [];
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
        added.push({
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
    if (added.length === 0) return;
    soundEngine.playMoveSound(added[added.length - 1].san || '', added[added.length - 1].flags);
    const nextHistory = [...history.slice(0, cursor + 1), ...added];
    setHistory(nextHistory);
    setCursor(nextHistory.length - 1);
  };

  const loadFen = (targetFen: string) => {
    const clean = targetFen.trim();
    try {
      const c = new Chess(clean);
      setFenError(null);
      setHistory([{ fen: c.fen() }]);
      setCursor(0);
    } catch {
      setFenError(lang === 'vi' ? 'Mã FEN không hợp lệ!' : 'Invalid FEN string!');
    }
  };

  const buildPgnFromHistory = (): string => {
    const start = history[0].fen;
    const chess = new Chess(start);
    for (let i = 1; i < history.length; i++) {
      const n = history[i];
      if (n.san) {
        try {
          chess.move(n.san);
        } catch {
          break;
        }
      }
    }
    if (start !== START_FEN) {
      chess.header('SetUp', '1', 'FEN', start);
    }
    chess.header('Event', 'Master Chess Sandbox', 'White', 'White', 'Black', 'Black');
    return chess.pgn();
  };

  const handleCopy = (kind: 'fen' | 'pgn') => {
    const text = kind === 'fen' ? currentFen : buildPgnFromHistory();
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(kind);
    setTimeout(() => setCopied(null), 1500);
  };

  const handleReviewCurrentGame = () => {
    if (history.length <= 1) return;
    const pgn = buildPgnFromHistory();
    const parsed = parsePgnGame(pgn);
    if (parsed) onRunFullReview(parsed);
  };

  const arrows: BoardArrow[] = useMemo(() => {
    const out: BoardArrow[] = [];
    if (showThreat && threat) {
      out.push({ from: threat.from, to: threat.to, color: '#ef4444', opacity: 0.78, label: '⚡' });
    }
    if (showMulti && lines.length > 0) {
      const colors = ['#81b64c', '#5c8bb0', '#e5a93c'];
      lines.slice(0, 3).forEach((l, idx) => {
        const u = l.pvUci[0];
        if (u && u.length >= 4) {
          out.push({
            from: u.slice(0, 2),
            to: u.slice(2, 4),
            color: colors[idx],
            opacity: idx === 0 ? 0.88 : 0.65,
            label: formatEval(l.score),
          });
        }
      });
    } else if (showHint && lines[0]?.pvUci[0]) {
      const u = lines[0].pvUci[0];
      out.push({
        from: u.slice(0, 2),
        to: u.slice(2, 4),
        color: '#81b64c',
        opacity: 0.86,
        label: formatEval(lines[0].score),
      });
    }
    return out;
  }, [showThreat, threat, showMulti, showHint, lines]);

  const detectedOpening = useMemo(() => {
    for (let i = cursor; i >= 1; i--) {
      const hit = lookupOpeningByFen(history[i].fen);
      if (hit) return hit;
    }
    return null;
  }, [history, cursor]);

  return (
    <div className="max-w-[1340px] mx-auto px-0 sm:px-5 py-3 sm:py-5">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_430px] gap-4 sm:gap-5 items-start">
        {/* Left: Board + Eval Bar + Controls */}
        <div className="flex flex-col items-center">
          <div className="w-full max-w-[660px] space-y-2">
            <div className="flex items-center justify-between gap-2 px-3 sm:px-0 lg:pl-10">
              <div className="flex items-center gap-2 min-w-0">
                <Swords className="w-4.5 h-4.5 text-[#81b64c] shrink-0" />
                <h1 className="text-sm sm:text-lg font-extrabold text-white truncate">
                  {lang === 'vi' ? 'Bàn cờ phân tích tự do' : 'Free Analysis Board'}
                </h1>
              </div>
              {detectedOpening && (
                <span className="text-[11px] sm:text-xs px-2 py-0.5 sm:py-1 rounded-lg bg-[#211f1c] border border-[#383531] text-[#c9a682] font-semibold truncate max-w-[180px] sm:max-w-[260px]">
                  {detectedOpening.eco} · {translateOpeningName(detectedOpening.name, lang)}
                </span>
              )}
            </div>

            {/* Mobile horizontal Eval Bar */}
            <div className="lg:hidden px-2">
              <EvalBar score={lines[0]?.score} orientation={orientation} layout="horizontal" />
            </div>

            <div className="flex items-stretch gap-2">
              <div className="hidden lg:flex">
                <EvalBar score={lines[0]?.score} orientation={orientation} layout="vertical" />
              </div>
              <div className="flex-1 min-w-0">
                <ChessBoard
                  fen={currentFen}
                  orientation={orientation}
                  themeId={themeId}
                  lastMove={
                    currentNode.from && currentNode.to
                      ? { from: currentNode.from, to: currentNode.to }
                      : null
                  }
                  arrows={arrows}
                  interactive={true}
                  showCoordinates={showCoordinates}
                  onMove={handleMove}
                  onWheelStep={(dir) => {
                    if (dir > 0 && cursor < history.length - 1) setCursor((c) => c + 1);
                    if (dir < 0 && cursor > 0) setCursor((c) => c - 1);
                  }}
                />
              </div>
            </div>

            {/* Sandbox Controls */}
            <div className="px-2 sm:px-0 lg:pl-10 space-y-2">
              <div className="rounded-xl bg-[#211f1c] border border-[#383531] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowHint((s) => !s)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 border transition cursor-pointer ${
                      showHint
                        ? 'bg-[#81b64c]/22 border-[#81b64c] text-[#b4e380]'
                        : 'bg-[#2a2825] border-[#3d3a36] text-[#c7c3bc]'
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Gợi ý' : 'Hint'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowThreat((s) => !s)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 border transition cursor-pointer ${
                      showThreat
                        ? 'bg-[#ef4444]/20 border-[#ef4444] text-[#fca5a5]'
                        : 'bg-[#2a2825] border-[#3d3a36] text-[#c7c3bc]'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Đe dọa' : 'Threat'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowMulti((s) => !s)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 border transition cursor-pointer ${
                      showMulti
                        ? 'bg-[#5c8bb0]/25 border-[#5c8bb0] text-[#93c5fd]'
                        : 'bg-[#2a2825] border-[#3d3a36] text-[#c7c3bc]'
                    }`}
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Top 3</span>
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={cursor <= 0}
                    onClick={() => setCursor((c) => Math.max(0, c - 1))}
                    className="p-2 rounded-lg hover:bg-[#34312d] disabled:opacity-30 text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4.5 h-4.5" />
                  </button>
                  <button
                    type="button"
                    disabled={cursor >= history.length - 1}
                    onClick={() => setCursor((c) => Math.min(history.length - 1, c + 1))}
                    className="p-2 rounded-lg hover:bg-[#34312d] disabled:opacity-30 text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4.5 h-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                    className="p-2 rounded-lg hover:bg-[#34312d] text-[#c7c3bc] hover:text-white cursor-pointer"
                    title={lang === 'vi' ? 'Xoay bàn cờ' : 'Flip'}
                  >
                    <Repeat className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => loadFen(START_FEN)}
                    className="p-2 rounded-lg hover:bg-[#34312d] text-[#c7c3bc] hover:text-white cursor-pointer"
                    title={lang === 'vi' ? 'Đặt lại ván mới' : 'Reset board'}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Stockfish Live MultiPV + Moves + FEN Setup + Presets */}
        <aside className="mx-2 sm:mx-0 rounded-2xl bg-[#262421] border border-[#3d3a36] shadow-xl overflow-hidden space-y-4 p-3.5 sm:p-4">
          {/* Stockfish Live MultiPV */}
          <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] overflow-hidden">
            <div className="px-3 py-2 border-b border-[#2e2b27] flex items-center justify-between text-xs">
              <span className="font-bold text-white inline-flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#81b64c]" />
                Stockfish 17.1 MultiPV
              </span>
              <span className="font-mono-chess text-[11px] text-[#96bc4b]">
                {thinking ? `D${depth}...` : `Depth ${depth}`}
              </span>
            </div>
            <div className="divide-y divide-[#2a2724]">
              {lines.map((line) => {
                const evalStr = formatEval(line.score);
                const whiteBetter =
                  line.score.mate !== undefined ? line.score.mate > 0 : line.score.cp >= 0;
                return (
                  <div key={line.multipv} className="px-3 py-2 flex items-start gap-2 hover:bg-[#272421]">
                    <span
                      className={`px-2 py-0.5 rounded font-mono-chess text-xs font-extrabold shrink-0 min-w-[48px] text-center ${
                        whiteBetter
                          ? 'bg-[#f0efec] text-[#1c1a18]'
                          : 'bg-[#141311] text-[#f0efec] border border-[#4a4640]'
                      }`}
                    >
                      {evalStr}
                    </span>
                    <div className="flex flex-wrap gap-1 font-mono-chess text-xs">
                      {line.pvSan.slice(0, 7).map((san, idx) => (
                        <button
                          key={`${san}-${idx}`}
                          type="button"
                          onClick={() => handlePlayLine(line, idx)}
                          className="px-1.5 py-0.5 rounded hover:bg-[#81b64c]/25 text-[#d6d3cd] hover:text-white cursor-pointer"
                        >
                          {san}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Played Moves Strip */}
          <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#a6a29c] uppercase tracking-wider">
                {lang === 'vi' ? 'Nước đã đi' : 'Played Moves'} ({history.length - 1})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy('fen')}
                  className="px-2 py-1 rounded bg-[#2c2a27] hover:bg-[#383531] text-[11px] font-semibold text-[#d6d3cd] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copied === 'fen' ? <Check className="w-3 h-3 text-[#81b64c]" /> : <Copy className="w-3 h-3" />}
                  FEN
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('pgn')}
                  className="px-2 py-1 rounded bg-[#2c2a27] hover:bg-[#383531] text-[11px] font-semibold text-[#d6d3cd] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copied === 'pgn' ? <Check className="w-3 h-3 text-[#81b64c]" /> : <Copy className="w-3 h-3" />}
                  PGN
                </button>
              </div>
            </div>

            {history.length <= 1 ? (
              <p className="text-xs text-[#78746d]">
                {lang === 'vi'
                  ? 'Kéo quân trên bàn cờ hoặc bấm trực tiếp vào nước gợi ý của Stockfish để thử biến.'
                  : 'Drag pieces on the board or click any Stockfish PV move to explore.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1 max-h-[140px] overflow-y-auto">
                {history.slice(1).map((node, i) => {
                  const ply = i + 1;
                  return (
                    <button
                      key={ply}
                      type="button"
                      onClick={() => setCursor(ply)}
                      className={`px-2 py-0.5 rounded font-mono-chess text-xs font-bold cursor-pointer ${
                        cursor === ply
                          ? 'bg-[#81b64c] text-white'
                          : 'bg-[#2a2825] hover:bg-[#383531] text-[#d6d3cd]'
                      }`}
                    >
                      {ply % 2 === 1 ? `${Math.ceil(ply / 2)}. ` : ''}
                      {node.san}
                    </button>
                  );
                })}
              </div>
            )}

            {history.length >= 3 && (
              <button
                type="button"
                onClick={handleReviewCurrentGame}
                className="w-full mt-2 py-2 rounded-lg bg-[#81b64c] hover:bg-[#95cc5c] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 shadow-[0_2px_0_#4e7328] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {lang === 'vi' ? 'Chạy Game Review ván cờ này' : 'Run Full Game Review'}
                </span>
              </button>
            )}
          </div>

          {/* Load Custom FEN + Study Presets */}
          <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-3 space-y-2.5">
            <label className="text-xs font-bold text-[#a6a29c] uppercase tracking-wider block">
              {lang === 'vi' ? 'Nạp thế cờ bằng mã FEN' : 'Load Custom FEN'}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={fenInput}
                onChange={(e) => {
                  setFenInput(e.target.value);
                  setFenError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') loadFen(fenInput);
                }}
                className="flex-1 h-9 px-2.5 rounded-lg bg-[#151311] border border-[#383531] focus:border-[#81b64c] focus:outline-none font-mono-chess text-[11px] text-[#e7e5e4]"
              />
              <button
                type="button"
                onClick={() => loadFen(fenInput)}
                className="px-3 h-9 rounded-lg bg-[#34312d] hover:bg-[#46423d] text-xs font-bold text-white cursor-pointer shrink-0"
              >
                {lang === 'vi' ? 'Nạp' : 'Load'}
              </button>
            </div>
            {fenError && <p className="text-xs text-[#fca5a5]">{fenError}</p>}

            <div className="flex flex-wrap gap-1.5 pt-1">
              {STUDY_PRESETS.map((p) => (
                <button
                  key={p.labelEn}
                  type="button"
                  onClick={() => loadFen(p.fen)}
                  className="px-2.5 py-1 rounded-lg bg-[#282623] hover:bg-[#36332f] border border-[#383531] text-[11px] font-semibold text-[#d6d3cd] cursor-pointer"
                >
                  {lang === 'vi' ? p.labelVi : p.labelEn}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
