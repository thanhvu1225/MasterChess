import React, { useState } from 'react';
import type { AnalyzedMove, Language } from '../types/chess';
import { evalToBarPercent, formatEval } from '../engine/gameReviewer';
import { CLASSIFICATION_META, UI_TEXT } from '../utils/i18n';

interface EvalGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
  lang: Language;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({
  moves,
  currentPly,
  onSelectPly,
  lang,
}) => {
  const [hoverPly, setHoverPly] = useState<number | null>(null);
  const t = UI_TEXT[lang];

  if (moves.length === 0) return null;

  const width = 400;
  const height = 84;
  const totalPoints = moves.length + 1; // ply 0 .. moves.length

  const points = Array.from({ length: totalPoints }, (_, ply) => {
    const x = totalPoints > 1 ? (ply / (totalPoints - 1)) * width : 0;
    const score = ply === 0 ? moves[0]?.evalBefore : moves[ply - 1]?.evalAfter;
    const whitePct = evalToBarPercent(score); // 0..100 (100 = White winning, top of graph)
    const y = height - (whitePct / 100) * height;
    return { ply, x, y, score };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  // White area fills from curve DOWN to bottom (Wait: on Chess.com, White is BOTTOM or TOP?
  // On Chess.com Advantage Graph: WHITE is filled at the BOTTOM up to the curve when curve rises,
  // OR White area is below the line and Dark area is above the line so going UP = White advantage!)
  const whiteAreaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  const activePoint = points[Math.min(currentPly, points.length - 1)];
  const hoveredMove = hoverPly && hoverPly > 0 ? moves[hoverPly - 1] : null;

  const handlePointerToPly = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ply = Math.round(ratio * (totalPoints - 1));
    return ply;
  };

  return (
    <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] px-3 py-2.5 select-none">
      <div className="flex items-center justify-between mb-1.5 text-[11px]">
        <span className="font-semibold text-[#a6a29c] uppercase tracking-wider">
          {t.evalGraphTitle}
        </span>
        {hoveredMove ? (
          <span className="font-mono-chess font-bold text-[#e7e5e4]">
            {hoveredMove.moveNumber}
            {hoveredMove.color === 'w' ? '.' : '...'} {hoveredMove.san}{' '}
            <span className="text-[#96bc4b]">({formatEval(hoveredMove.evalAfter)})</span>
          </span>
        ) : activePoint ? (
          <span className="font-mono-chess font-bold text-[#d6d3cd]">
            {formatEval(activePoint.score)}
          </span>
        ) : null}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-[72px] rounded-md overflow-hidden cursor-pointer bg-[#312e2b]"
        onClick={(e) => onSelectPly(handlePointerToPly(e))}
        onMouseMove={(e) => setHoverPly(handlePointerToPly(e))}
        onMouseLeave={() => setHoverPly(null)}
      >
        {/* White advantage fill (under curve: higher curve = more white fill = White winning) */}
        <path d={whiteAreaPath} fill="#e8e6e1" fillOpacity="0.92" />

        {/* 0.0 equal midpoint line */}
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="#81b64c"
          strokeOpacity="0.45"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Evaluation curve stroke */}
        <path d={linePath} fill="none" stroke="#96bc4b" strokeWidth="1.6" />

        {/* Key moment dots (Brilliant, Great, Mistake, Miss, Blunder) */}
        {moves.map((m) => {
          if (
            m.classification !== 'brilliant' &&
            m.classification !== 'great' &&
            m.classification !== 'mistake' &&
            m.classification !== 'miss' &&
            m.classification !== 'blunder'
          ) {
            return null;
          }
          const pt = points[m.ply];
          if (!pt) return null;
          const color = CLASSIFICATION_META[m.classification].color;
          return (
            <circle
              key={m.ply}
              cx={pt.x}
              cy={pt.y}
              r={m.ply === currentPly ? 4.4 : 2.8}
              fill={color}
              stroke="#1b1917"
              strokeWidth="0.9"
            />
          );
        })}

        {/* Active ply indicator line & dot */}
        {activePoint && (
          <>
            <line
              x1={activePoint.x}
              y1="0"
              x2={activePoint.x}
              y2={height}
              stroke="#81b64c"
              strokeWidth="1.6"
              strokeOpacity="0.85"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="3.8"
              fill="#81b64c"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          </>
        )}
      </svg>
    </div>
  );
};
