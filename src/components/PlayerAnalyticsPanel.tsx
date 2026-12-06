import React, { useMemo } from 'react';
import { BarChart3, BookOpen, TrendingDown, TrendingUp } from 'lucide-react';
import type { ChessComGame, Language } from '../types/chess';
import { getPlayerOutcome } from '../utils/chessComApi';
import { parseEcoUrlName, translateOpeningName } from '../data/openings';

interface PlayerAnalyticsPanelProps {
  games: ChessComGame[];
  username: string;
  lang: Language;
  activeOpeningFilter: string;
  onSelectOpeningFilter: (opening: string) => void;
}

interface ColorStats {
  total: number;
  win: number;
  draw: number;
  loss: number;
}

interface OpeningStat {
  rawName: string;
  displayName: string;
  total: number;
  win: number;
  draw: number;
  loss: number;
}

export const PlayerAnalyticsPanel: React.FC<PlayerAnalyticsPanelProps> = ({
  games,
  username,
  lang,
  activeOpeningFilter,
  onSelectOpeningFilter,
}) => {
  const analytics = useMemo(() => {
    const lower = username.toLowerCase();
    const overall: ColorStats = { total: 0, win: 0, draw: 0, loss: 0 };
    const asWhite: ColorStats = { total: 0, win: 0, draw: 0, loss: 0 };
    const asBlack: ColorStats = { total: 0, win: 0, draw: 0, loss: 0 };
    const openingMap = new Map<string, OpeningStat>();

    // Track rating series by time class
    const ratingByClass = new Map<string, Array<{ ts: number; rating: number }>>();

    for (const g of games) {
      const isWhite = g.white.username.toLowerCase() === lower;
      const outcome = getPlayerOutcome(g, username);
      const playerSide = isWhite ? g.white : g.black;

      overall.total++;
      overall[outcome]++;

      const bucket = isWhite ? asWhite : asBlack;
      bucket.total++;
      bucket[outcome]++;

      // Opening aggregation
      const rawOp = parseEcoUrlName(g.eco);
      if (rawOp) {
        // Normalize family/main variation (first 3-4 words or before colon)
        const baseName = rawOp.split(':')[0].split(' ').slice(0, 4).join(' ');
        const existing = openingMap.get(baseName);
        if (existing) {
          existing.total++;
          existing[outcome]++;
        } else {
          openingMap.set(baseName, {
            rawName: baseName,
            displayName: translateOpeningName(baseName, lang),
            total: 1,
            win: outcome === 'win' ? 1 : 0,
            draw: outcome === 'draw' ? 1 : 0,
            loss: outcome === 'loss' ? 1 : 0,
          });
        }
      }

      // Rating series
      if (playerSide.rating && g.end_time) {
        const cls = g.time_class || 'other';
        if (!ratingByClass.has(cls)) ratingByClass.set(cls, []);
        ratingByClass.get(cls)!.push({ ts: g.end_time, rating: playerSide.rating });
      }
    }

    // Pick most-played time class for rating trend chart
    let primaryClass = '';
    let primaryPoints: Array<{ ts: number; rating: number }> = [];
    for (const [cls, pts] of ratingByClass.entries()) {
      if (pts.length > primaryPoints.length) {
        primaryClass = cls;
        primaryPoints = pts;
      }
    }
    primaryPoints = [...primaryPoints].sort((a, b) => a.ts - b.ts);

    const topOpenings = [...openingMap.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);

    return {
      overall,
      asWhite,
      asBlack,
      topOpenings,
      primaryClass,
      primaryPoints,
    };
  }, [games, username, lang]);

  if (games.length === 0) return null;

  const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

  const renderBarRow = (label: string, st: ColorStats, swatch?: 'w' | 'b') => {
    const wP = pct(st.win, st.total);
    const dP = pct(st.draw, st.total);
    const lP = Math.max(0, 100 - wP - dP);

    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#e7e5e4]">
            {swatch === 'w' && (
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#f0efec] border border-black/30" />
            )}
            {swatch === 'b' && (
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#161513] border border-[#5a5650]" />
            )}
            <span>{label}</span>
            <span className="text-[#8d8983] font-mono-chess">({st.total})</span>
          </span>
          <span className="font-mono-chess text-[11px]">
            <span className="text-[#81b64c] font-bold">{wP}%W</span> ·{' '}
            <span className="text-[#a6a29c]">{dP}%D</span> ·{' '}
            <span className="text-[#e05b52]">{lP}%L</span>
          </span>
        </div>
        <div className="h-2 rounded-full bg-[#1a1816] overflow-hidden flex">
          <div className="bg-[#81b64c] transition-all" style={{ width: `${wP}%` }} />
          <div className="bg-[#6e6a64] transition-all" style={{ width: `${dP}%` }} />
          <div className="bg-[#ca3431] transition-all flex-1" />
        </div>
      </div>
    );
  };

  // Build SVG polyline for rating progression
  const pts = analytics.primaryPoints;
  const ratingStart = pts[0]?.rating ?? 0;
  const ratingEnd = pts[pts.length - 1]?.rating ?? 0;
  const ratingDelta = ratingEnd - ratingStart;
  const ratingMin = pts.length > 0 ? Math.min(...pts.map((p) => p.rating)) : 0;
  const ratingMax = pts.length > 0 ? Math.max(...pts.map((p) => p.rating)) : 0;

  const chartW = 300;
  const chartH = 74;
  const pad = 6;
  const span = Math.max(10, ratingMax - ratingMin);

  const ratingPath =
    pts.length >= 2
      ? pts
          .map((p, idx) => {
            const x = pad + (idx / (pts.length - 1)) * (chartW - pad * 2);
            const y = chartH - pad - ((p.rating - ratingMin) / span) * (chartH - pad * 2);
            return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
      {/* Card 1: Winrate Split Overall + White vs Black */}
      <div className="rounded-2xl bg-[#2c2a27] border border-[#3d3a36] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#b8b4ad] inline-flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-[#81b64c]" />
            {lang === 'vi' ? 'Hiệu suất cầm quân' : 'Performance Split'}
          </h3>
          <span className="text-xs font-mono-chess font-bold text-white">
            {analytics.overall.total} {lang === 'vi' ? 'ván' : 'games'}
          </span>
        </div>

        <div className="space-y-2.5">
          {renderBarRow(lang === 'vi' ? 'Tổng thể' : 'Overall', analytics.overall)}
          {renderBarRow(lang === 'vi' ? 'Cầm Trắng' : 'As White', analytics.asWhite, 'w')}
          {renderBarRow(lang === 'vi' ? 'Cầm Đen' : 'As Black', analytics.asBlack, 'b')}
        </div>
      </div>

      {/* Card 2: Rating Trend Chart */}
      <div className="rounded-2xl bg-[#2c2a27] border border-[#3d3a36] p-4 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#b8b4ad] inline-flex items-center gap-1.5">
            {ratingDelta >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5 text-[#81b64c]" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-[#e05b52]" />
            )}
            <span>
              {lang === 'vi' ? 'Biến động Rating' : 'Rating Trend'}{' '}
              {analytics.primaryClass && (
                <span className="capitalize text-[#96bc4b]">({analytics.primaryClass})</span>
              )}
            </span>
          </h3>

          {pts.length >= 2 && (
            <span
              className={`px-2 py-0.5 rounded-md font-mono-chess text-xs font-extrabold ${
                ratingDelta >= 0
                  ? 'bg-[#81b64c]/20 text-[#9fd16b]'
                  : 'bg-[#ca3431]/20 text-[#fca5a5]'
              }`}
            >
              {ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta}
            </span>
          )}
        </div>

        {pts.length >= 2 ? (
          <>
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-[74px] rounded-lg bg-[#1d1b19] border border-[#35322e]">
              <path
                d={`${ratingPath} L ${chartW - pad} ${chartH} L ${pad} ${chartH} Z`}
                fill={ratingDelta >= 0 ? '#81b64c' : '#ca3431'}
                fillOpacity="0.14"
              />
              <path
                d={ratingPath}
                fill="none"
                stroke={ratingDelta >= 0 ? '#81b64c' : '#e05b52'}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
            <div className="flex items-center justify-between text-[11px] font-mono-chess text-[#a6a29c]">
              <span>Min: <strong className="text-white">{ratingMin}</strong></span>
              <span>Now: <strong className="text-white">{ratingEnd}</strong></span>
              <span>Max: <strong className="text-white">{ratingMax}</strong></span>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs text-[#78746d] py-6">
            {lang === 'vi' ? 'Chưa đủ dữ liệu biểu đồ' : 'Not enough rated games'}
          </div>
        )}
      </div>

      {/* Card 3: Top Openings Repertoire (Clickable filter!) */}
      <div className="rounded-2xl bg-[#2c2a27] border border-[#3d3a36] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#b8b4ad] inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#c9a682]" />
            {lang === 'vi' ? 'Khai cuộc hay dùng' : 'Top Openings'}
          </h3>
          {activeOpeningFilter && (
            <button
              type="button"
              onClick={() => onSelectOpeningFilter('')}
              className="text-[11px] font-semibold text-[#96bc4b] hover:underline cursor-pointer"
            >
              {lang === 'vi' ? 'Xóa lọc' : 'Clear'}
            </button>
          )}
        </div>

        <div className="space-y-1.5 max-h-[126px] overflow-y-auto pr-1">
          {analytics.topOpenings.length === 0 ? (
            <div className="text-xs text-[#78746d] py-4 text-center">
              {lang === 'vi' ? 'Không có dữ liệu khai cuộc' : 'No opening metadata'}
            </div>
          ) : (
            analytics.topOpenings.map((op) => {
              const winPct = pct(op.win, op.total);
              const isSelected = activeOpeningFilter.toLowerCase() === op.rawName.toLowerCase();
              return (
                <button
                  key={op.rawName}
                  type="button"
                  onClick={() => onSelectOpeningFilter(isSelected ? '' : op.rawName)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition flex items-center justify-between gap-2 cursor-pointer ${
                    isSelected
                      ? 'bg-[#81b64c]/22 border-[#81b64c] text-white'
                      : 'bg-[#211f1c] hover:bg-[#34312d] border-[#383531] text-[#d6d3cd]'
                  }`}
                >
                  <span className="text-xs font-semibold truncate">{op.displayName}</span>
                  <div className="flex items-center gap-2 shrink-0 font-mono-chess text-[11px]">
                    <span className="text-[#8d8983]">{op.total}</span>
                    <span
                      className={`font-bold ${
                        winPct >= 55 ? 'text-[#81b64c]' : winPct <= 40 ? 'text-[#e05b52]' : 'text-[#d6d3cd]'
                      }`}
                    >
                      {winPct}%
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
