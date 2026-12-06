import React from 'react';
import { ArrowRight, Eye, Lightbulb, Loader2, RotateCcw, ShieldAlert, Sparkles } from 'lucide-react';
import type { AnalyzedMove, EngineLine, Language } from '../types/chess';
import { buildCoachCommentary, formatEval } from '../engine/gameReviewer';
import { CLASSIFICATION_META, getClassificationLabel, UI_TEXT } from '../utils/i18n';
import { ClassificationBadge } from './ClassificationBadge';

interface CoachCardProps {
  move?: AnalyzedMove;
  isAnalyzing: boolean;
  hasReview: boolean;
  isStartPos: boolean;
  lang: Language;
  showBestArrow: boolean;
  onToggleBestArrow: () => void;
  onRetryMove: () => void;
  onPlayFollowUp: () => void;
  onPlayRefutation?: () => void;
  onHintRetryPiece?: () => void;
  // v1.6 Instant next-move suggestion at current position
  nextTurnColor?: 'w' | 'b';
  nextSuggestions?: EngineLine[];
  nextLoading?: boolean;
  showCurrentHint?: boolean;
  onPlayNextSuggestion?: (line: EngineLine, moveIdx: number) => void;
  // Variation / Retry mode overlay states
  inVariation: boolean;
  retryMode: boolean;
  retryFeedback?: 'prompt' | 'success' | 'fail' | null;
  onExitVariation: () => void;
}

const CoachAvatar: React.FC<{ accent?: string }> = ({ accent = '#81b64c' }) => (
  <div
    className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center border-2 shadow-md bg-[#2a2724]"
    style={{ borderColor: accent }}
  >
    <svg viewBox="0 0 36 36" className="w-8 h-8">
      <circle cx="18" cy="13" r="6" fill="#f0d9b5" />
      <path d="M12 12c0-4 2.5-6.5 6-6.5s6 2.5 6 6.5c-2-1.2-4-1.5-6-1.5s-4 .3-6 1.5z" fill="#4a4640" />
      <circle cx="15.8" cy="13.2" r="1" fill="#1f1d1a" />
      <circle cx="20.2" cy="13.2" r="1" fill="#1f1d1a" />
      <path d="M15.5 16.2c1.2 1.1 3.8 1.1 5 0" stroke="#1f1d1a" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <path d="M8 31c0-5.5 4.2-9.5 10-9.5s10 4 10 9.5" fill={accent} />
      <path d="M15 21.8l3 4.2 3-4.2" fill="#f3f2f0" />
    </svg>
  </div>
);

export const CoachCard: React.FC<CoachCardProps> = ({
  move,
  isAnalyzing,
  hasReview,
  isStartPos,
  lang,
  showBestArrow,
  onToggleBestArrow,
  onRetryMove,
  onPlayFollowUp,
  onPlayRefutation,
  onHintRetryPiece,
  nextTurnColor = 'w',
  nextSuggestions = [],
  nextLoading = false,
  showCurrentHint = true,
  onPlayNextSuggestion,
  inVariation,
  retryMode,
  retryFeedback,
  onExitVariation,
}) => {
  const t = UI_TEXT[lang];

  const renderNextMoveSuggestionStrip = () => {
    if (!showCurrentHint) return null;
    const validLines = nextSuggestions.filter((l) => l.pvSan.length > 0).slice(0, 2);
    if (validLines.length === 0 && !nextLoading) return null;

    const sideLabel =
      nextTurnColor === 'w'
        ? lang === 'vi'
          ? 'Trắng'
          : 'White'
        : lang === 'vi'
          ? 'Đen'
          : 'Black';

    const topLine = validLines[0];

    return (
      <div className="mt-2.5 pt-2.5 border-t border-white/10 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#b4e380]">
            <Lightbulb className="w-3.5 h-3.5 text-[#96bc4b]" />
            <span>
              {lang === 'vi'
                ? `Nên đánh tiếp (${sideLabel}):`
                : `Best next move (${sideLabel}):`}
            </span>
          </span>
          {nextLoading && validLines.length === 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#a6a29c]">
              <Loader2 className="w-3 h-3 animate-spin" />
              {t.thinking}
            </span>
          )}
        </div>

        {validLines.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {validLines.map((line, idx) => {
                const san = line.pvSan[0];
                const evalStr = formatEval(line.score);
                const isPrimary = idx === 0;
                return (
                  <button
                    key={`${line.multipv}-${san}`}
                    type="button"
                    onClick={() => onPlayNextSuggestion?.(line, 0)}
                    className={`px-2.5 py-1 rounded-lg font-mono-chess text-xs font-extrabold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                      isPrimary
                        ? 'bg-[#81b64c] hover:bg-[#95cc5c] text-white border-[#9fd16b] shadow-sm'
                        : 'bg-[#211f1c]/90 hover:bg-[#34312d] text-[#e7e5e4] border-[#4a4640]'
                    }`}
                    title={
                      lang === 'vi'
                        ? 'Bấm để đi thử nước gợi ý này trên bàn cờ'
                        : 'Click to play this suggested move on the board'
                    }
                  >
                    <span>{isPrimary ? '★' : '#2'} {san}</span>
                    <span
                      className={`px-1 py-0.2 rounded text-[10px] font-bold ${
                        isPrimary ? 'bg-black/25 text-white' : 'bg-[#141311] text-[#b8b4ad]'
                      }`}
                    >
                      {evalStr}
                    </span>
                  </button>
                );
              })}
            </div>

            {topLine && topLine.pvSan.length > 1 && (
              <div className="flex items-center gap-1 flex-wrap text-[11px] text-[#b8b4ad]">
                <span className="text-[#8d8983] font-medium">
                  {lang === 'vi' ? 'Diễn biến:' : 'Line:'}
                </span>
                {topLine.pvSan.slice(0, 5).map((san, idx) => (
                  <button
                    key={`${san}-${idx}`}
                    type="button"
                    onClick={() => onPlayNextSuggestion?.(topLine, idx)}
                    className="px-1 py-0.2 rounded hover:bg-[#81b64c]/25 hover:text-white font-mono-chess font-semibold text-[#d6d3cd] transition cursor-pointer"
                  >
                    {san}
                    {idx < Math.min(topLine.pvSan.length, 5) - 1 ? ' →' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // Retry Move interactive prompt
  if (retryMode) {
    const color =
      retryFeedback === 'success'
        ? '#26c2a3'
        : retryFeedback === 'fail'
          ? '#e58f2a'
          : '#5c8bb0';
    return (
      <div
        className="rounded-xl p-3.5 border flex items-start gap-3 transition"
        style={{ backgroundColor: `${color}1a`, borderColor: `${color}55` }}
      >
        <CoachAvatar accent={color} />
        <div className="flex-1 min-w-0 space-y-2">
          <p className="text-sm font-bold text-white">
            {retryFeedback === 'success'
              ? t.retrySuccess
              : retryFeedback === 'fail'
                ? t.retryFail
                : t.retryPrompt}
          </p>
          <div className="flex items-center gap-2 flex-wrap">
            {onHintRetryPiece && retryFeedback !== 'success' && (
              <button
                type="button"
                onClick={onHintRetryPiece}
                className="px-3 py-1 rounded-lg bg-[#f7c631]/20 hover:bg-[#f7c631]/35 border border-[#f7c631]/50 text-xs font-bold text-[#fde047] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                {t.hintSourcePiece}
              </button>
            )}
            <button
              type="button"
              onClick={onExitVariation}
              className="px-3 py-1 rounded-lg bg-[#383531] hover:bg-[#4a4640] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.exitVariation}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Free variation exploration mode
  if (inVariation) {
    return (
      <div className="rounded-xl p-3.5 bg-[#5c8bb0]/15 border border-[#5c8bb0]/45 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4.5 h-4.5 text-[#74b0df] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#dbeafe] truncate">
              {t.variationBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={onExitVariation}
            className="px-3 py-1.5 rounded-lg bg-[#5c8bb0] hover:bg-[#6d9dc4] text-xs font-bold text-white shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.exitVariation}
          </button>
        </div>
        {renderNextMoveSuggestionStrip()}
      </div>
    );
  }

  // Not yet analyzed or at starting position
  if (!move) {
    return (
      <div className="rounded-xl p-3.5 bg-[#2a2825] border border-[#3d3a36]">
        <div className="flex items-start gap-3">
          <CoachAvatar />
          <div className="flex-1 min-w-0 space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[#96bc4b]">
              Coach · Master Chess
            </div>
            <p className="text-sm text-[#d6d3cd] leading-relaxed">
              {isAnalyzing
                ? t.analyzing
                : isStartPos && hasReview
                  ? t.startPosCoach
                  : t.coachGreeting}
            </p>
          </div>
        </div>
        {renderNextMoveSuggestionStrip()}
      </div>
    );
  }

  const meta = CLASSIFICATION_META[move.classification];
  const commentary = buildCoachCommentary(move, lang);
  const isErrorMove =
    move.classification === 'inaccuracy' ||
    move.classification === 'mistake' ||
    move.classification === 'miss' ||
    move.classification === 'blunder';

  const hasDifferentBest = Boolean(move.bestMoveSan && move.bestMoveSan !== move.san);

  return (
    <div
      className="rounded-xl p-3.5 border transition-colors"
      style={{
        backgroundColor: meta.bgTint,
        borderColor: `${meta.color}55`,
      }}
    >
      <div className="flex items-start gap-3">
        <CoachAvatar accent={meta.color} />

        <div className="flex-1 min-w-0 space-y-2">
          {/* Top line: Badge + Move Title + Eval Pill */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ClassificationBadge classification={move.classification} size="md" />
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white leading-snug">
                  {commentary.title}
                </div>
                <div className="text-[11px] font-semibold" style={{ color: meta.textColor }}>
                  {getClassificationLabel(move.classification, lang)} · {move.moveNumber}
                  {move.color === 'w' ? '.' : '...'}
                  {move.san}
                </div>
              </div>
            </div>

            <span className="px-2 py-0.5 rounded-md bg-[#1c1a18]/90 border border-[#3d3a36] font-mono-chess text-xs font-bold text-white shrink-0">
              {formatEval(move.evalAfter)}
            </span>
          </div>

          {/* Body explanation */}
          <p className="text-xs sm:text-[13px] text-[#e7e5e4] leading-relaxed">
            {commentary.body}
          </p>

          {/* Best Move / Interactive Action Buttons */}
          {(hasDifferentBest || isErrorMove) && (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {hasDifferentBest && (
                <button
                  type="button"
                  onClick={onToggleBestArrow}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                    showBestArrow
                      ? 'bg-[#5c8bb0] text-white border-[#74b0df]'
                      : 'bg-[#211f1c]/90 hover:bg-[#302e2b] text-[#d6d3cd] border-[#45423d]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'vi' ? 'Đáng lẽ nên đi' : 'Should have played'}:{' '}
                    <strong className="font-mono-chess">{move.bestMoveSan}</strong>
                  </span>
                </button>
              )}

              {move.bestFollowUpSan.length > 1 && isErrorMove && (
                <button
                  type="button"
                  onClick={onPlayFollowUp}
                  className="px-2.5 py-1 rounded-lg bg-[#211f1c]/90 hover:bg-[#302e2b] text-xs font-semibold text-[#d6d3cd] border border-[#45423d] inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5 text-[#81b64c]" />
                  <span>{t.showFollowUp}</span>
                </button>
              )}

              {onPlayRefutation && move.playedRefutationSan.length > 0 && isErrorMove && (
                <button
                  type="button"
                  onClick={onPlayRefutation}
                  className="px-2.5 py-1 rounded-lg bg-[#ca3431]/20 hover:bg-[#ca3431]/35 text-xs font-semibold text-[#fca5a5] border border-[#ca3431]/45 inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-[#f05450]" />
                  <span>{t.showRefutation}</span>
                </button>
              )}

              {isErrorMove && (
                <button
                  type="button"
                  onClick={onRetryMove}
                  className="px-2.5 py-1 rounded-lg bg-[#5c8bb0]/25 hover:bg-[#5c8bb0]/40 text-xs font-bold text-[#93c5fd] border border-[#5c8bb0]/50 inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.retryMove}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* v1.6 Instant Next-Move Suggestion right at this board state! */}
      {renderNextMoveSuggestionStrip()}
    </div>
  );
};
