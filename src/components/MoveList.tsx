import React, { useEffect, useRef } from 'react';
import { BookOpen } from 'lucide-react';
import type { AnalyzedMove, ParsedMove } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/i18n';
import { ClassificationBadge } from './ClassificationBadge';

interface MoveListProps {
  moves: ParsedMove[];
  analyzedMoves?: AnalyzedMove[];
  currentPly: number;
  openingEco?: string;
  openingName?: string;
  onSelectPly: (ply: number) => void;
}

export const MoveList: React.FC<MoveListProps> = ({
  moves,
  analyzedMoves,
  currentPly,
  openingEco,
  openingName,
  onSelectPly,
}) => {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [currentPly]);

  // Group into pairs: [whiteMove, blackMove?]
  const rows: Array<{ moveNumber: number; white: ParsedMove; black?: ParsedMove }> = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      moveNumber: moves[i].moveNumber,
      white: moves[i],
      black: moves[i + 1],
    });
  }

  const maxTimeSpent = Math.max(
    1,
    ...moves.map((m) => m.timeSpentSec ?? 0)
  );

  const renderCell = (move?: ParsedMove) => {
    if (!move) return <div />;
    const analyzed = analyzedMoves?.[move.ply - 1];
    const isActive = currentPly === move.ply;
    const meta = analyzed ? CLASSIFICATION_META[analyzed.classification] : null;
    const timeBarPct =
      move.timeSpentSec !== undefined
        ? Math.min(100, Math.max(6, (move.timeSpentSec / Math.min(maxTimeSpent, 30)) * 100))
        : 0;

    return (
      <button
        key={move.ply}
        ref={isActive ? activeRef : undefined}
        type="button"
        onClick={() => onSelectPly(move.ply)}
        className={`relative flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md text-left transition cursor-pointer ${
          isActive
            ? 'bg-[#81b64c]/28 ring-1 ring-[#81b64c]/70 text-white'
            : 'hover:bg-[#33302c] text-[#e2dfda]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {analyzed && (
            <ClassificationBadge classification={analyzed.classification} size="xs" />
          )}
          <span
            className="font-mono-chess text-[13px] font-bold truncate"
            style={
              !isActive && meta && (analyzed?.classification === 'blunder' || analyzed?.classification === 'brilliant' || analyzed?.classification === 'great' || analyzed?.classification === 'mistake' || analyzed?.classification === 'miss')
                ? { color: meta.textColor }
                : undefined
            }
          >
            {move.san}
          </span>
        </div>

        {move.timeSpentSec !== undefined && (
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[10px] font-mono-chess text-[#8d8983]">
              {move.timeSpentSec < 10 ? move.timeSpentSec.toFixed(1) : Math.round(move.timeSpentSec)}s
            </span>
            <div className="w-6 h-1.5 rounded-full bg-[#2a2724] overflow-hidden hidden sm:block">
              <div
                className="h-full rounded-full bg-[#78746d]"
                style={{ width: `${timeBarPct}%` }}
              />
            </div>
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col h-full">
      {openingName && (
        <div className="mb-2.5 px-3 py-2 rounded-lg bg-[#1e1c1a] border border-[#383531] flex items-center gap-2 text-xs">
          <BookOpen className="w-3.5 h-3.5 text-[#a88865] shrink-0" />
          {openingEco && (
            <span className="font-mono-chess font-bold text-[#c9a682] shrink-0">{openingEco}</span>
          )}
          <span className="text-[#d6d3cd] font-medium truncate" title={openingName}>
            {openingName}
          </span>
        </div>
      )}

      <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] divide-y divide-[#292623] overflow-y-auto max-h-[360px] sm:max-h-[420px]">
        {rows.map((row) => (
          <div
            key={row.moveNumber}
            className="grid grid-cols-[34px_1fr_1fr] items-center gap-1 px-1.5 py-0.5 odd:bg-[#23211e]"
          >
            <span className="text-center font-mono-chess text-[11px] font-semibold text-[#78746d] select-none">
              {row.moveNumber}.
            </span>
            {renderCell(row.white)}
            {renderCell(row.black)}
          </div>
        ))}
      </div>
    </div>
  );
};
