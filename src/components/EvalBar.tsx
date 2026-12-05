import React from 'react';
import type { EvalScore } from '../types/chess';
import { evalToBarPercent, formatEval } from '../engine/gameReviewer';

interface EvalBarProps {
  score?: EvalScore;
  orientation: 'w' | 'b';
  className?: string;
}

/**
 * Vertical Chess.com-style animated Evaluation Bar
 */
export const EvalBar: React.FC<EvalBarProps> = ({ score, orientation, className = '' }) => {
  const whitePercent = evalToBarPercent(score);
  const label = formatEval(score);

  const whiteAdvantage =
    score?.mate !== undefined
      ? score.mate > 0 || (score.mate === 0 && (score.cp ?? 0) >= 0)
      : (score?.cp ?? 0) >= 0;

  // When orientation is 'w', White sits at bottom, Black at top.
  // When orientation is 'b', Black sits at bottom, White at top.
  const whiteAtBottom = orientation === 'w';

  return (
    <div
      className={`relative w-7 sm:w-8 h-full rounded-md overflow-hidden select-none bg-[#403d39] border border-[#3d3a36] shrink-0 shadow-inner ${className}`}
      title={`Eval: ${label}`}
    >
      {/* White bar portion */}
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

      {/* Score label positioned inside the winning side's end */}
      {whiteAdvantage ? (
        <span
          className={`absolute left-0 right-0 text-center font-mono-chess text-[9.5px] sm:text-[10px] font-extrabold leading-none z-20 text-[#262421] px-0.5 ${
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
