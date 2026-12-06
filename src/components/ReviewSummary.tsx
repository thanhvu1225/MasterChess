import React from 'react';
import { Award, ChevronLeft, ChevronRight, Crown, Sparkles } from 'lucide-react';
import type {
  GameReviewResult,
  Language,
  MoveClassification,
  ParsedGame,
  PhaseGrade,
} from '../types/chess';
import {
  CLASSIFICATION_META,
  DISPLAY_CLASSIFICATIONS,
  getClassificationLabel,
  UI_TEXT,
} from '../utils/i18n';
import { ClassificationBadge } from './ClassificationBadge';
import { DeepInsightsPanel } from './DeepInsightsPanel';

interface ReviewSummaryProps {
  game: ParsedGame;
  review: GameReviewResult;
  currentPly: number;
  lang: Language;
  onJumpToPly: (ply: number) => void;
  onJumpToClassification: (side: 'w' | 'b', cls: MoveClassification) => void;
}

const PhaseBadge: React.FC<{ grade: PhaseGrade }> = ({ grade }) => {
  if (grade === 'none') {
    return <span className="text-xs text-[#6e6a64]">—</span>;
  }
  if (grade === 'brilliant') {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#26c2a3] text-white" title="Brilliant">
        <Sparkles className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (grade === 'great') {
    return (
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#81b64c] text-white" title="Great">
        <Crown className="w-3.5 h-3.5" />
      </span>
    );
  }
  const map: Record<Exclude<PhaseGrade, 'none' | 'brilliant' | 'great'>, MoveClassification> = {
    good: 'good',
    inaccuracy: 'inaccuracy',
    mistake: 'mistake',
    blunder: 'blunder',
  };
  return <ClassificationBadge classification={map[grade]} size="md" />;
};

export const ReviewSummary: React.FC<ReviewSummaryProps> = ({
  game,
  review,
  currentPly,
  lang,
  onJumpToPly,
  onJumpToClassification,
}) => {
  const t = UI_TEXT[lang];

  const prevKeyPly = [...review.keyMomentPlies].reverse().find((p) => p < currentPly);
  const nextKeyPly = review.keyMomentPlies.find((p) => p > currentPly);

  return (
    <div className="space-y-4">
      {/* Players Header + Accuracy Big Boxes (Exact Chess.com Review Card) */}
      <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-3.5 space-y-3">
        {/* Player Names Row */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div className="flex flex-col items-center min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#f0efec] text-[#1f1d1a] flex items-center justify-center font-bold overflow-hidden border border-[#5a5650]">
              {game.white.avatar ? (
                <img src={game.white.avatar} alt={game.white.name} className="w-full h-full object-cover" />
              ) : (
                '♔'
              )}
            </div>
            <span className="mt-1 text-xs font-bold text-white truncate max-w-[115px]">
              {game.white.name}
            </span>
            {game.white.rating && (
              <span className="text-[11px] text-[#8d8983] font-mono-chess">{game.white.rating}</span>
            )}
          </div>

          <div className="text-[11px] font-bold uppercase tracking-widest text-[#78746d]">
            {game.result}
          </div>

          <div className="flex flex-col items-center min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#151412] text-[#f0efec] flex items-center justify-center font-bold overflow-hidden border border-[#4a4640]">
              {game.black.avatar ? (
                <img src={game.black.avatar} alt={game.black.name} className="w-full h-full object-cover" />
              ) : (
                '♚'
              )}
            </div>
            <span className="mt-1 text-xs font-bold text-white truncate max-w-[115px]">
              {game.black.name}
            </span>
            {game.black.rating && (
              <span className="text-[11px] text-[#8d8983] font-mono-chess">{game.black.rating}</span>
            )}
          </div>
        </div>

        {/* Accuracy Row */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="rounded-lg bg-[#f0efec] text-[#1c1a18] py-2 px-3 text-center font-mono-chess text-xl font-black shadow-sm">
            {review.whiteAccuracy.toFixed(1)}
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#a6a29c] text-center px-1">
            {t.accuracy}
          </span>
          <div className="rounded-lg bg-[#141311] text-[#f3f2f0] border border-[#46433e] py-2 px-3 text-center font-mono-chess text-xl font-black shadow-sm">
            {review.blackAccuracy.toFixed(1)}
          </div>
        </div>

        {/* Estimated Game Rating Row */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 pt-1 border-t border-[#2f2c28]">
          <div className="text-center font-mono-chess text-sm font-extrabold text-white">
            {review.whiteEstimatedElo}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#a6a29c]">
            <Award className="w-3.5 h-3.5 text-[#f7c631]" />
            {t.gameRating}
          </span>
          <div className="text-center font-mono-chess text-sm font-extrabold text-white">
            {review.blackEstimatedElo}
          </div>
        </div>
      </div>

      {/* Key Moments Quick Jump Bar */}
      {review.keyMomentPlies.length > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#262421] border border-[#383531] px-3 py-2">
          <span className="text-xs font-semibold text-[#b8b4ad]">
            {t.keyMoments} ({review.keyMomentPlies.length})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={prevKeyPly === undefined}
              onClick={() => prevKeyPly !== undefined && onJumpToPly(prevKeyPly)}
              className="px-2.5 py-1 rounded-lg bg-[#34312d] hover:bg-[#423e39] disabled:opacity-35 text-xs font-semibold text-white inline-flex items-center gap-1 transition cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              {t.prevKey}
            </button>
            <button
              type="button"
              disabled={nextKeyPly === undefined}
              onClick={() => nextKeyPly !== undefined && onJumpToPly(nextKeyPly)}
              className="px-2.5 py-1 rounded-lg bg-[#81b64c] hover:bg-[#95cc5c] disabled:opacity-35 text-xs font-bold text-white inline-flex items-center gap-1 transition cursor-pointer"
            >
              {t.nextKey}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 10-Row Move Classification Breakdown Table */}
      <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] overflow-hidden divide-y divide-[#2d2a26]">
        {DISPLAY_CLASSIFICATIONS.map((cls) => {
          const meta = CLASSIFICATION_META[cls];
          const wCount = review.whiteCounts[cls];
          const bCount = review.blackCounts[cls];

          return (
            <div
              key={cls}
              className="grid grid-cols-[56px_1fr_56px] items-center px-3 py-1.5 text-xs hover:bg-[#282522] transition"
            >
              <button
                type="button"
                disabled={wCount === 0}
                onClick={() => onJumpToClassification('w', cls)}
                className={`font-mono-chess text-sm font-extrabold text-center py-0.5 rounded transition ${
                  wCount > 0
                    ? 'hover:bg-white/10 cursor-pointer'
                    : 'opacity-25 cursor-default'
                }`}
                style={{ color: wCount > 0 ? meta.textColor : '#78746d' }}
              >
                {wCount}
              </button>

              <div className="flex items-center justify-center gap-2 min-w-0">
                <ClassificationBadge classification={cls} size="sm" />
                <span className="font-semibold text-[#d6d3cd] truncate">
                  {getClassificationLabel(cls, lang)}
                </span>
              </div>

              <button
                type="button"
                disabled={bCount === 0}
                onClick={() => onJumpToClassification('b', cls)}
                className={`font-mono-chess text-sm font-extrabold text-center py-0.5 rounded transition ${
                  bCount > 0
                    ? 'hover:bg-white/10 cursor-pointer'
                    : 'opacity-25 cursor-default'
                }`}
                style={{ color: bCount > 0 ? meta.textColor : '#78746d' }}
              >
                {bCount}
              </button>
            </div>
          );
        })}
      </div>

      {/* Phase Grades: Opening / Middlegame / Endgame */}
      <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] overflow-hidden divide-y divide-[#2d2a26]">
        {(
          [
            ['opening', t.openingPhase],
            ['middlegame', t.middlegamePhase],
            ['endgame', t.endgamePhase],
          ] as const
        ).map(([phaseKey, label]) => (
          <div
            key={phaseKey}
            className="grid grid-cols-[56px_1fr_56px] items-center px-3 py-2 text-xs"
          >
            <div className="flex justify-center">
              <PhaseBadge grade={review.whitePhases[phaseKey]} />
            </div>
            <div className="text-center font-semibold text-[#c7c3bc]">{label}</div>
            <div className="flex justify-center">
              <PhaseBadge grade={review.blackPhases[phaseKey]} />
            </div>
          </div>
        ))}
      </div>

      {/* v1.4 Deep Insights: ACPL, Turning Points, Time Chart & Annotated PGN Export */}
      <DeepInsightsPanel
        game={game}
        review={review}
        currentPly={currentPly}
        lang={lang}
        onJumpToPly={onJumpToPly}
      />
    </div>
  );
};
