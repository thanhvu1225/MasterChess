import React from 'react';
import type { EvalScore } from '../types/chess';
import { evalToBarPercent, formatEval } from '../engine/gameReviewer';

interface EvalBarProps {
  score?: EvalScore;
  orientation: 'w' | 'b';
  layout?: 'vertical' | 'horizontal';
  className?: string;
}

/**
 * Authentic Chess.com Evaluation Bar:
 * - Vertical mode on Desktop (flush left of the chessboard)
 * - Horizontal full-width strip on Mobile (gives the chessboard 100% screen width!)
 */
export const EvalBar: React.FC<EvalBarProps> = ({
  score,
  orientation,
  layout = 'vertical',
  className = '',
}) => {
  const whitePercent = evalToBarPercent(score);
  const label = formatEval(score);

  const whiteAdvantage =
    score?.mate !== undefined
      ? score.mate > 0 || (score.mate === 0 && (score.cp ?? 0) >= 0)
      : (score?.cp ?? 0) >= 0;

  if (layout === 'horizontal') {
    const whiteOnLeft = orientation === 'w';
    return (
      <div
        className={`relative w-full h-5 rounded-md overflow-hidden select-none bg-[#403d39] border border-[#3d3a36] shadow-inner ${className}`}
        title={`Eval: ${label}`}
      >
        <div
          className="absolute top-0 bottom-0 bg-[#f0efec] transition-all duration-500 ease-out"
          style={
            whiteOnLeft
              ? { left: 0, width: `${whitePercent}%` }
              : { right: 0, width: `${whitePercent}%` }
          }
        />
        {/* Midpoint tick */}
        <div className="absolute top-0 bottom-0 left-1/2 w-[1.5px] bg-[#81b64c]/70 pointer-events-none z-10" />

        {whiteAdvantage ? (
          <span
            className={`absolute top-1/2 -translate-y-1/2 font-mono-chess text-[10px] font-extrabold leading-none z-20 text-[#1e1c1a] px-2 ${
              whiteOnLeft ? 'left-0' : 'right-0'
            }`}
          >
            {label}
          </span>
        ) : (
          <span
            className={`absolute top-1/2 -translate-y-1/2 font-mono-chess text-[10px] font-extrabold leading-none z-20 text-[#f3f2f0] px-2 ${
              whiteOnLeft ? 'right-0' : 'left-0'
            }`}
          >
            {label}
          </span>
        )}
      </div>
    );
  }

  // Vertical Chess.com Eval Bar
  const whiteAtBottom = orientation === 'w';

  return (
    <div
      className={`relative w-7 sm:w-8 h-full rounded-[5px] overflow-hidden select-none bg-[#403d39] border border-[#211f1c] shrink-0 shadow-inner ${className}`}
      title={`Eval: ${label}`}
    >
      <div
        className="absolute left-0 right-0 bg-[#f0efec] transition-all duration-500 ease-out"
        style={
          whiteAtBottom
            ? { bottom: 0, height: `${whitePercent}%` }
            : { top: 0, height: `${whitePercent}%` }
        }
      />

      {/* Midpoint tick */}
      <div className="absolute left-0 right-0 top-1/2 h-[1.5px] bg-[#81b64c]/60 pointer-events-none z-10" />

      {whiteAdvantage ? (
        <span
          className={`absolute left-0 right-0 text-center font-mono-chess text-[9.5px] sm:text-[10px] font-extrabold leading-none z-20 text-[#1e1c1a] px-0.5 ${
            whiteAtBottom ? 'bottom-1.5' : 'top-1.5'
          }`}
        >
          {label.replace(/^\+/, '')}
        </span>
      ) : (
        <span
          className={`absolute left-0 right-0 text-center font-mono-chess text-[9.5px] sm:text-[10px] font-extrabold leading-none z-20 text-[#f3f2f0] px-0.5 ${
            whiteAtBottom ? 'top-1.5' : 'bottom-1.5'
          }`}
        >
          {label.replace(/^-/, '')}
        </span>
      )}
    </div>
  );
};
