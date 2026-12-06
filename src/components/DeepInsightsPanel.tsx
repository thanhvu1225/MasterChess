import React, { useMemo } from 'react';
import { Activity, Clock, Download, Flame, Zap } from 'lucide-react';
import type { AnalyzedMove, EvalScore, GameReviewResult, Language, ParsedGame } from '../types/chess';
import { formatEval } from '../engine/gameReviewer';
import { downloadAnnotatedPgn } from '../utils/annotatedPgn';
import { ClassificationBadge } from './ClassificationBadge';

interface DeepInsightsPanelProps {
  game: ParsedGame;
  review: GameReviewResult;
  currentPly: number;
  lang: Language;
  onJumpToPly: (ply: number) => void;
}

function clampCpForAcpl(score: EvalScore, perspective: 'w' | 'b'): number {
  if (score.mate !== undefined) {
    if (score.mate === 0) {
      const wWon = score.cp > 0;
      return (perspective === 'w' ? wWon : !wWon) ? 1000 : -1000;
    }
    const wMate = score.mate > 0;
    return (perspective === 'w' ? wMate : !wMate) ? 1000 : -1000;
  }
  const signed = perspective === 'w' ? score.cp : -score.cp;
  return Math.max(-1000, Math.min(1000, signed));
}

export const DeepInsightsPanel: React.FC<DeepInsightsPanelProps> = ({
  game,
  review,
  currentPly,
  lang,
  onJumpToPly,
}) => {
  const stats = useMemo(() => {
    const moves = review.moves;

    const calcAcpl = (side: 'w' | 'b') => {
      const list = moves.filter((m) => m.color === side && !m.isBook);
      if (list.length === 0) return 0;
      let totalLoss = 0;
      for (const m of list) {
        const before = clampCpForAcpl(m.evalBefore, side);
        const after = clampCpForAcpl(m.evalAfter, side);
        totalLoss += Math.max(0, before - after);
      }
      return Math.round(totalLoss / list.length);
    };

    const countTactics = (side: 'w' | 'b') => {
      const list = moves.filter((m) => m.color === side);
      const checks = list.filter((m) => m.san.includes('+') || m.san.includes('#')).length;
      const captures = list.filter((m) => Boolean(m.captured) || m.san.includes('x')).length;
      const castled = list.some((m) => m.san === 'O-O' || m.san === 'O-O-O');
      const promotions = list.filter((m) => Boolean(m.promotion)).length;
      const timed = list.filter((m) => m.timeSpentSec !== undefined);
      const avgTime =
        timed.length > 0
          ? timed.reduce((s, m) => s + (m.timeSpentSec || 0), 0) / timed.length
          : undefined;
      const longestMove =
        timed.length > 0
          ? timed.reduce((best, cur) =>
              (cur.timeSpentSec || 0) > (best.timeSpentSec || 0) ? cur : best
            )
          : undefined;
      const timeTroubleErrors = list.filter(
        (m) =>
          m.clockSeconds !== undefined &&
          m.clockSeconds < 30 &&
          (m.classification === 'blunder' || m.classification === 'mistake')
      ).length;

      return { checks, captures, castled, promotions, avgTime, longestMove, timeTroubleErrors };
    };

    // Top 3 biggest turning points by win probability swing
    const turningPoints = [...moves]
      .filter((m) => m.winProbLoss >= 10)
      .sort((a, b) => b.winProbLoss - a.winProbLoss)
      .slice(0, 3);

    // Pair moves for mirror time chart
    const timedMoves = moves.filter((m) => m.timeSpentSec !== undefined);
    const hasClocks = timedMoves.length >= 4;
    const maxSpent = Math.max(5, ...timedMoves.map((m) => m.timeSpentSec || 0));

    const movePairs: Array<{ moveNumber: number; w?: AnalyzedMove; b?: AnalyzedMove }> = [];
    for (let i = 0; i < moves.length; i += 2) {
      movePairs.push({
        moveNumber: moves[i].moveNumber,
        w: moves[i],
        b: moves[i + 1],
      });
    }

    return {
      wAcpl: calcAcpl('w'),
      bAcpl: calcAcpl('b'),
      wTactics: countTactics('w'),
      bTactics: countTactics('b'),
      turningPoints,
      hasClocks,
      maxSpent,
      movePairs,
    };
  }, [review.moves]);

  return (
    <div className="space-y-3.5 pt-2 border-t border-[#34312d]">
      {/* ACPL & Export Annotated PGN Row */}
      <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#b8b4ad] inline-flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#26c2a3]" />
            {lang === 'vi' ? 'Chỉ số chuyên sâu (ACPL)' : 'Deep Metrics (ACPL)'}
          </span>
          <button
            type="button"
            onClick={() => downloadAnnotatedPgn(game, review, lang)}
            className="px-2.5 py-1 rounded-lg bg-[#81b64c]/20 hover:bg-[#81b64c]/32 border border-[#81b64c]/50 text-[11px] font-bold text-[#b4e380] inline-flex items-center gap-1.5 transition cursor-pointer"
            title={
              lang === 'vi'
                ? 'Tải file PGN đã nhúng sẵn ký hiệu !!, ?, ??, [%eval] và nhận xét Coach'
                : 'Download PGN with !!, ?, ??, [%eval] & Coach notes'
            }
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Xuất PGN có phân tích' : 'Export Annotated PGN'}</span>
          </button>
        </div>

        {/* ACPL Comparison */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div className="rounded-lg bg-[#2a2825] border border-[#3d3a36] py-1.5 px-2">
            <div className="font-mono-chess text-lg font-black text-white">{stats.wAcpl}</div>
            <div className="text-[10px] text-[#8d8983]">ACPL {lang === 'vi' ? 'Trắng' : 'White'}</div>
          </div>
          <span className="text-[10px] text-[#78746d] font-semibold px-1">
            {lang === 'vi' ? 'Thấp = Tốt' : 'Lower = Better'}
          </span>
          <div className="rounded-lg bg-[#161513] border border-[#3d3a36] py-1.5 px-2">
            <div className="font-mono-chess text-lg font-black text-[#e7e5e4]">{stats.bAcpl}</div>
            <div className="text-[10px] text-[#8d8983]">ACPL {lang === 'vi' ? 'Đen' : 'Black'}</div>
          </div>
        </div>

        {/* Tactical Summary Rows */}
        <div className="divide-y divide-[#2a2724] text-xs pt-1">
          {[
            {
              label: lang === 'vi' ? 'Số lần chiếu' : 'Checks',
              w: String(stats.wTactics.checks),
              b: String(stats.bTactics.checks),
            },
            {
              label: lang === 'vi' ? 'Số lần ăn quân' : 'Captures',
              w: String(stats.wTactics.captures),
              b: String(stats.bTactics.captures),
            },
            {
              label: lang === 'vi' ? 'Nhập thành' : 'Castled',
              w: stats.wTactics.castled ? '✓' : '—',
              b: stats.bTactics.castled ? '✓' : '—',
            },
            ...(stats.hasClocks
              ? [
                  {
                    label: lang === 'vi' ? 'Thời gian TB / nước' : 'Avg Time / Move',
                    w:
                      stats.wTactics.avgTime !== undefined
                        ? `${stats.wTactics.avgTime.toFixed(1)}s`
                        : '—',
                    b:
                      stats.bTactics.avgTime !== undefined
                        ? `${stats.bTactics.avgTime.toFixed(1)}s`
                        : '—',
                  },
                  {
                    label: lang === 'vi' ? 'Lỗi dưới 30 giây' : 'Time-Trouble Errors',
                    w: String(stats.wTactics.timeTroubleErrors),
                    b: String(stats.bTactics.timeTroubleErrors),
                  },
                ]
              : []),
          ].map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[64px_1fr_64px] items-center py-1.5 text-center"
            >
              <span className="font-mono-chess font-bold text-[#f3f2f0]">{row.w}</span>
              <span className="text-[#a6a29c] font-medium">{row.label}</span>
              <span className="font-mono-chess font-bold text-[#c7c3bc]">{row.b}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Top 3 Turning Points */}
      {stats.turningPoints.length > 0 && (
        <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-3.5 space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#b8b4ad] inline-flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-[#f59e0b]" />
            {lang === 'vi' ? 'Bước ngoặt lớn nhất' : 'Biggest Turning Points'}
          </div>
          <div className="space-y-1.5">
            {stats.turningPoints.map((m) => (
              <button
                key={m.ply}
                type="button"
                onClick={() => onJumpToPly(m.ply)}
                className={`w-full px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                  currentPly === m.ply
                    ? 'bg-[#81b64c]/20 border-[#81b64c] text-white'
                    : 'bg-[#252320] hover:bg-[#322f2b] border-[#383531] text-[#e7e5e4]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ClassificationBadge classification={m.classification} size="sm" />
                  <span className="font-mono-chess text-xs font-bold">
                    {m.moveNumber}
                    {m.color === 'w' ? '.' : '...'}
                    {m.san}
                  </span>
                  <span className="text-[11px] text-[#a6a29c] truncate">
                    ({formatEval(m.evalBefore)} → {formatEval(m.evalAfter)})
                  </span>
                </div>
                <span className="font-mono-chess text-[11px] font-extrabold text-[#fca5a5] shrink-0">
                  -{Math.round(m.winProbLoss)}%
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mirror Time Usage Chart */}
      {stats.hasClocks && (
        <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-extrabold uppercase tracking-wider text-[#b8b4ad] inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#81b64c]" />
              {lang === 'vi' ? 'Biểu đồ thời gian suy nghĩ' : 'Move Time Usage'}
            </span>
            <span className="text-[10px] font-mono-chess text-[#8d8983]">
              Max {stats.maxSpent.toFixed(1)}s
            </span>
          </div>

          <div className="rounded-lg bg-[#161412] border border-[#2f2c28] p-2">
            <div className="flex items-center gap-[2px] h-[88px] overflow-x-auto">
              {stats.movePairs.map((pair) => {
                const wSpent = pair.w?.timeSpentSec ?? 0;
                const bSpent = pair.b?.timeSpentSec ?? 0;
                const wPct = Math.min(100, (wSpent / stats.maxSpent) * 100);
                const bPct = Math.min(100, (bSpent / stats.maxSpent) * 100);
                const wErr =
                  pair.w?.classification === 'blunder' || pair.w?.classification === 'mistake';
                const bErr =
                  pair.b?.classification === 'blunder' || pair.b?.classification === 'mistake';

                return (
                  <div
                    key={pair.moveNumber}
                    className="flex-1 min-w-[6px] h-full flex flex-col justify-center gap-[1px]"
                  >
                    {/* White bar (grows UP from center) */}
                    <button
                      type="button"
                      onClick={() => pair.w && onJumpToPly(pair.w.ply)}
                      className="flex-1 flex items-end cursor-pointer group"
                      title={
                        pair.w
                          ? `${pair.moveNumber}. ${pair.w.san} (${wSpent.toFixed(1)}s)`
                          : undefined
                      }
                    >
                      <div
                        className={`w-full rounded-t-[2px] transition-opacity ${
                          pair.w?.ply === currentPly
                            ? 'bg-[#81b64c]'
                            : wErr
                              ? 'bg-[#e05b52] opacity-85 group-hover:opacity-100'
                              : 'bg-[#e7e5e0] opacity-75 group-hover:opacity-100'
                        }`}
                        style={{ height: `${Math.max(wSpent > 0 ? 8 : 0, wPct)}%` }}
                      />
                    </button>

                    {/* Center divider */}
                    <div className="h-[1px] bg-[#383531]" />

                    {/* Black bar (grows DOWN from center) */}
                    <button
                      type="button"
                      onClick={() => pair.b && onJumpToPly(pair.b.ply)}
                      className="flex-1 flex items-start cursor-pointer group"
                      title={
                        pair.b
                          ? `${pair.moveNumber}... ${pair.b.san} (${bSpent.toFixed(1)}s)`
                          : undefined
                      }
                    >
                      <div
                        className={`w-full rounded-b-[2px] transition-opacity ${
                          pair.b?.ply === currentPly
                            ? 'bg-[#81b64c]'
                            : bErr
                              ? 'bg-[#e05b52] opacity-85 group-hover:opacity-100'
                              : 'bg-[#6e9bc2] opacity-75 group-hover:opacity-100'
                        }`}
                        style={{ height: `${Math.max(bSpent > 0 ? 8 : 0, bPct)}%` }}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Longest thinks */}
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#a6a29c] flex-wrap">
            {stats.wTactics.longestMove && (
              <button
                type="button"
                onClick={() => onJumpToPly(stats.wTactics.longestMove!.ply)}
                className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
              >
                <Zap className="w-3 h-3 text-[#f0efec]" />
                <span>
                  {lang === 'vi' ? 'Trắng nghĩ lâu nhất:' : 'White longest:'}{' '}
                  <strong className="font-mono-chess text-white">
                    {stats.wTactics.longestMove.moveNumber}.{stats.wTactics.longestMove.san} (
                    {stats.wTactics.longestMove.timeSpentSec?.toFixed(1)}s)
                  </strong>
                </span>
              </button>
            )}
            {stats.bTactics.longestMove && (
              <button
                type="button"
                onClick={() => onJumpToPly(stats.bTactics.longestMove!.ply)}
                className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
              >
                <Zap className="w-3 h-3 text-[#74b0df]" />
                <span>
                  {lang === 'vi' ? 'Đen nghĩ lâu nhất:' : 'Black longest:'}{' '}
                  <strong className="font-mono-chess text-white">
                    {stats.bTactics.longestMove.moveNumber}...{stats.bTactics.longestMove.san} (
                    {stats.bTactics.longestMove.timeSpentSec?.toFixed(1)}s)
                  </strong>
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
