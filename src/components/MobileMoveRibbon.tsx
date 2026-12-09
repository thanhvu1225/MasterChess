import React, { useEffect, useRef } from 'react';
import type { AnalyzedMove, ParsedMove } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/i18n';
import { ClassificationBadge } from './ClassificationBadge';

interface MobileMoveRibbonProps {
  moves: ParsedMove[];
  analyzedMoves?: AnalyzedMove[];
  currentPly: number;
  blindMode?: boolean;
  onSelectPly: (ply: number) => void;
}

/**
 * Chess.com mobile-style single-row horizontally scrollable move ribbon
 * pinned neatly below the board for effortless thumb navigation.
 */
export const MobileMoveRibbon: React.FC<MobileMoveRibbonProps> = ({
  moves,
  analyzedMoves,
  currentPly,
  blindMode = false,
  onSelectPly,
}) => {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      inline: 'center',
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [currentPly]);

  if (moves.length === 0) return null;

  return (
    <div className="w-full bg-[#211f1c] border-y border-[#383531] px-2 py-1.5 overflow-x-auto no-scrollbar">
      <div className="flex items-center gap-1 whitespace-nowrap">
        <button
          type="button"
          ref={currentPly === 0 ? activeRef : undefined}
          onClick={() => onSelectPly(0)}
          className={`px-2 py-1 rounded-md text-[11px] font-mono-chess font-bold transition shrink-0 cursor-pointer ${
            currentPly === 0
              ? 'bg-[#81b64c] text-white'
              : 'text-[#8d8983] hover:bg-[#302e2b] hover:text-white'
          }`}
        >
          Start
        </button>

        {moves.map((m) => {
          const analyzed = !blindMode ? analyzedMoves?.[m.ply - 1] : undefined;
          const isActive = currentPly === m.ply;
          const meta = analyzed ? CLASSIFICATION_META[analyzed.classification] : null;
          const highlightColor =
            !isActive &&
            meta &&
            (analyzed?.classification === 'brilliant' ||
              analyzed?.classification === 'great' ||
              analyzed?.classification === 'mistake' ||
              analyzed?.classification === 'miss' ||
              analyzed?.classification === 'blunder')
              ? meta.textColor
              : undefined;

          return (
            <button
              key={m.ply}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={() => onSelectPly(m.ply)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono-chess font-bold transition shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#81b64c] text-white shadow-sm'
                  : 'bg-[#2a2825] text-[#e2dfda] active:bg-[#3b3834]'
              }`}
            >
              {(m.color === 'w' || m.ply === 1) && (
                <span className={`text-[10px] ${isActive ? 'text-white/80' : 'text-[#8d8983]'}`}>
                  {m.moveNumber}{m.color === 'w' ? '.' : '...'}
                </span>
              )}
              {analyzed && <ClassificationBadge classification={analyzed.classification} size="xs" />}
              <span style={highlightColor ? { color: highlightColor } : undefined}>{m.san}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
