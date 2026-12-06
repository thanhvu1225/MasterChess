import React from 'react';
import { Clock } from 'lucide-react';
import type { CapturedPieces } from '../types/chess';
import { CAPTURED_UNICODE } from './ChessPieces';
import { formatClockDisplay } from '../utils/pgnParser';

interface PlayerBarProps {
  name: string;
  rating?: number;
  title?: string;
  avatar?: string;
  color: 'w' | 'b';
  capturedState: CapturedPieces;
  clockSeconds?: number;
  rawClock?: string;
  isActiveTurn: boolean;
  accuracy?: number;
  isWinner?: boolean;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  name,
  rating,
  title,
  avatar,
  color,
  capturedState,
  clockSeconds,
  rawClock,
  isActiveTurn,
  accuracy,
  isWinner,
}) => {
  const capturedList = color === 'w' ? capturedState.byWhite : capturedState.byBlack;
  const advantage =
    color === 'w'
      ? capturedState.materialDiff > 0
        ? capturedState.materialDiff
        : 0
      : capturedState.materialDiff < 0
        ? -capturedState.materialDiff
        : 0;

  const hasClock = clockSeconds !== undefined || Boolean(rawClock);
  const lowTime = clockSeconds !== undefined && clockSeconds < 20;

  return (
    <div className="flex items-center justify-between gap-2 py-1 sm:py-1.5 px-2 sm:px-1 select-none">
      {/* Left: Avatar + Name + Title + Captured Material */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <div
          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md overflow-hidden shrink-0 flex items-center justify-center border ${
            isWinner
              ? 'border-[#81b64c] ring-1 ring-[#81b64c]/60'
              : 'border-[#45423d]'
          } ${color === 'w' ? 'bg-[#e7e5e0] text-[#262421]' : 'bg-[#1c1a18] text-[#e7e5e0]'}`}
        >
          {avatar ? (
            <img src={avatar} alt={name} className="w-full h-full object-cover" />
          ) : (
            <span className="text-base sm:text-lg font-bold leading-none">{color === 'w' ? '♔' : '♚'}</span>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1 sm:gap-1.5">
            {title && (
              <span className="px-1.5 py-0.5 text-[9.5px] sm:text-[10px] font-extrabold tracking-wide rounded bg-[#b33430] text-white leading-none shrink-0">
                {title}
              </span>
            )}
            <span className="font-bold text-[13px] sm:text-[15px] text-white truncate max-w-[130px] sm:max-w-[230px]">
              {name}
            </span>
            {rating && (
              <span className="text-[11px] sm:text-[13px] font-medium text-[#a6a29c] shrink-0">
                ({rating})
              </span>
            )}
            {accuracy !== undefined && (
              <span
                className={`ml-0.5 px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-bold font-mono-chess leading-none shrink-0 ${
                  color === 'w'
                    ? 'bg-[#f0efec] text-[#262421]'
                    : 'bg-[#1b1917] text-[#f0efec] border border-[#4a4640]'
                }`}
              >
                {accuracy.toFixed(1)}%
              </span>
            )}
          </div>

          {/* Captured Pieces & Material Advantage */}
          <div className="flex items-center gap-0.5 min-h-[14px] text-[#b8b4ad]">
            {capturedList.map((piece, idx) => (
              <span
                key={`${piece}-${idx}`}
                className="text-[12px] sm:text-[13px] leading-none -mr-0.5 opacity-85"
                style={{ color: color === 'w' ? '#9e9b95' : '#e5e2dc' }}
              >
                {CAPTURED_UNICODE[piece] || ''}
              </span>
            ))}
            {advantage > 0 && (
              <span className="ml-1 text-[10.5px] sm:text-[11px] font-bold text-[#a6a29c] font-mono-chess">
                +{advantage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: Digital Clock */}
      {hasClock && (
        <div
          className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-md font-mono-chess text-xs sm:text-[15px] font-bold transition-colors shrink-0 ${
            isActiveTurn
              ? lowTime
                ? 'bg-[#b33430] text-white shadow-sm'
                : color === 'w'
                  ? 'bg-[#f3f2f0] text-[#1f1d1a] shadow-sm'
                  : 'bg-[#171513] text-white border border-[#5a5650] shadow-sm'
              : 'bg-[#262421] text-[#8d8983] border border-[#383531]'
          }`}
        >
          <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-70" />
          <span>{formatClockDisplay(clockSeconds, rawClock)}</span>
        </div>
      )}
    </div>
  );
};
