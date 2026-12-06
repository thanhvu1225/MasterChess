import React from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Eye,
  Lightbulb,
  RotateCcw,
  Target,
  Trophy,
} from 'lucide-react';
import type { AnalyzedMove, Language } from '../types/chess';
import { CLASSIFICATION_META, getClassificationLabel } from '../utils/i18n';
import { ClassificationBadge } from './ClassificationBadge';

export type DrillSideFilter = 'both' | 'w' | 'b';

interface MistakeDrillsPanelProps {
  lang: Language;
  drills: AnalyzedMove[];
  sideFilter: DrillSideFilter;
  onChangeSideFilter: (filter: DrillSideFilter) => void;
  activeIndex: number;
  solvedPlies: Set<number>;
  status: 'idle' | 'prompt' | 'checking' | 'solved' | 'wrong' | 'revealed';
  lastAttemptSan?: string;
  onSelectDrill: (index: number) => void;
  onHintPiece: () => void;
  onRevealAnswer: () => void;
  onRetryCurrent: () => void;
  onResetAll: () => void;
}

export const MistakeDrillsPanel: React.FC<MistakeDrillsPanelProps> = ({
  lang,
  drills,
  sideFilter,
  onChangeSideFilter,
  activeIndex,
  solvedPlies,
  status,
  lastAttemptSan,
  onSelectDrill,
  onHintPiece,
  onRevealAnswer,
  onRetryCurrent,
  onResetAll,
}) => {
  const current = drills[activeIndex];
  const solvedCount = drills.filter((d) => solvedPlies.has(d.ply)).length;
  const allSolved = drills.length > 0 && solvedCount === drills.length;

  return (
    <div className="space-y-3.5">
      {/* Header + Side Filter */}
      <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#26c2a3]" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-white">
              {lang === 'vi' ? 'Luyện tập từ sai lầm' : 'Mistake Drills'}
            </span>
          </div>
          {drills.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#26c2a3]/20 text-[#5eead4] font-mono-chess text-xs font-bold">
              {solvedCount}/{drills.length}
            </span>
          )}
        </div>

        {/* Filter who to train */}
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#141311] p-1 border border-[#2f2c28]">
          {(
            [
              ['both', lang === 'vi' ? 'Cả 2 bên' : 'Both'],
              ['w', lang === 'vi' ? '♔ Trắng' : '♔ White'],
              ['b', lang === 'vi' ? '♚ Đen' : '♚ Black'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onChangeSideFilter(val)}
              className={`py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                sideFilter === val ? 'bg-[#383531] text-white' : 'text-[#8d8983] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty state if clean GM game */}
      {drills.length === 0 ? (
        <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-6 text-center space-y-2">
          <Trophy className="w-8 h-8 text-[#f7c631] mx-auto" />
          <p className="text-sm font-bold text-white">
            {lang === 'vi' ? 'Không có sai lầm lớn nào!' : 'No major mistakes found!'}
          </p>
          <p className="text-xs text-[#a6a29c]">
            {lang === 'vi'
              ? 'Trận đấu này đánh cực kỳ chắc chắn ở phía đã chọn (không có Mistake / Miss / Blunder).'
              : 'This side played cleanly with zero Mistakes, Misses, or Blunders.'}
          </p>
        </div>
      ) : (
        <>
          {/* Completion Trophy Banner */}
          {allSolved && (
            <div className="rounded-xl bg-[#26c2a3]/18 border border-[#26c2a3]/50 p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-6 h-6 text-[#f7c631] shrink-0" />
                <div>
                  <div className="text-sm font-extrabold text-white">
                    {lang === 'vi' ? 'Xuất sắc! Hoàn thành toàn bộ bài tập!' : 'All Drills Completed!'}
                  </div>
                  <div className="text-xs text-[#a7f3d0]">
                    {lang === 'vi'
                      ? `Bạn đã sửa thành công ${solvedCount}/${drills.length} sai lầm quan trọng.`
                      : `You successfully solved ${solvedCount}/${drills.length} key mistakes.`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onResetAll}
                className="px-2.5 py-1.5 rounded-lg bg-[#211f1c] hover:bg-[#34312d] text-xs font-bold text-white shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Puzzle Card */}
          {current && (
            <div className="rounded-xl bg-[#24221f] border border-[#423e39] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClassificationBadge classification={current.classification} size="sm" />
                  <span className="text-xs font-bold text-white">
                    {lang === 'vi' ? 'Bài' : 'Puzzle'} {activeIndex + 1}/{drills.length} ·{' '}
                    {current.color === 'w'
                      ? lang === 'vi'
                        ? 'Lượt Trắng đi'
                        : 'White to move'
                      : lang === 'vi'
                        ? 'Lượt Đen đi'
                        : 'Black to move'}
                  </span>
                </div>
                <span
                  className="text-[11px] font-bold"
                  style={{ color: CLASSIFICATION_META[current.classification].textColor }}
                >
                  {getClassificationLabel(current.classification, lang)}
                </span>
              </div>

              <p className="text-xs sm:text-[13px] text-[#d6d3cd] leading-relaxed">
                {lang === 'vi' ? (
                  <>
                    Trong ván thật đã đi{' '}
                    <strong className="font-mono-chess text-[#fca5a5]">
                      {current.moveNumber}
                      {current.color === 'w' ? '.' : '...'}
                      {current.san}
                    </strong>
                    . Hãy đi trực tiếp một nước mạnh hơn lên bàn cờ!
                  </>
                ) : (
                  <>
                    In the game,{' '}
                    <strong className="font-mono-chess text-[#fca5a5]">
                      {current.moveNumber}
                      {current.color === 'w' ? '.' : '...'}
                      {current.san}
                    </strong>{' '}
                    was played. Play a stronger move directly on the board!
                  </>
                )}
              </p>

              {/* Feedback Box */}
              {status === 'checking' && (
                <div className="px-3 py-2 rounded-lg bg-[#5c8bb0]/20 border border-[#5c8bb0]/45 text-xs font-semibold text-[#bfdbfe]">
                  {lang === 'vi' ? 'Stockfish đang chấm nước đi của bạn...' : 'Stockfish is evaluating your move...'}
                </div>
              )}

              {status === 'solved' && (
                <div className="px-3 py-2.5 rounded-lg bg-[#26c2a3]/20 border border-[#26c2a3]/50 text-xs font-bold text-[#99f6e4] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? `Quá chuẩn! ${lastAttemptSan || current.bestMoveSan} là phương án cực mạnh (Đáp án Stockfish: ${current.bestMoveSan}).`
                      : `Brilliant find! ${lastAttemptSan || current.bestMoveSan} is top-tier (Engine #1: ${current.bestMoveSan}).`}
                  </span>
                </div>
              )}

              {status === 'wrong' && (
                <div className="px-3 py-2.5 rounded-lg bg-[#e58f2a]/20 border border-[#e58f2a]/50 text-xs font-semibold text-[#fed7aa]">
                  {lang === 'vi'
                    ? `Nước ${lastAttemptSan || ''} chưa đủ mạnh. Hãy thử lại hoặc bấm Gợi ý quân đi!`
                    : `${lastAttemptSan || 'That move'} isn't optimal yet. Try again or use a Hint!`}
                </div>
              )}

              {status === 'revealed' && (
                <div className="px-3 py-2.5 rounded-lg bg-[#81b64c]/20 border border-[#81b64c]/50 text-xs font-bold text-[#d9f99d]">
                  {lang === 'vi'
                    ? `Đáp án tốt nhất là ${current.bestMoveSan} (mũi tên xanh trên bàn cờ).`
                    : `Best move is ${current.bestMoveSan} (shown with green arrow).`}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex items-center gap-2 flex-wrap pt-0.5">
                {status !== 'solved' && status !== 'revealed' && (
                  <>
                    <button
                      type="button"
                      onClick={onHintPiece}
                      className="px-3 py-1.5 rounded-lg bg-[#f7c631]/20 hover:bg-[#f7c631]/32 border border-[#f7c631]/45 text-xs font-bold text-[#fde047] inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Gợi ý quân' : 'Hint'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onRevealAnswer}
                      className="px-3 py-1.5 rounded-lg bg-[#34312d] hover:bg-[#44403a] border border-[#4a4640] text-xs font-semibold text-[#e7e5e4] inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Xem đáp án' : 'Solution'}</span>
                    </button>
                  </>
                )}

                {status === 'wrong' && (
                  <button
                    type="button"
                    onClick={onRetryCurrent}
                    className="px-3 py-1.5 rounded-lg bg-[#5c8bb0] hover:bg-[#6d9dc4] text-xs font-bold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Thử lại' : 'Retry'}</span>
                  </button>
                )}

                {activeIndex < drills.length - 1 && (
                  <button
                    type="button"
                    onClick={() => onSelectDrill(activeIndex + 1)}
                    className="ml-auto px-3.5 py-1.5 rounded-lg bg-[#81b64c] hover:bg-[#95cc5c] text-xs font-bold text-white inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <span>{lang === 'vi' ? 'Bài tiếp' : 'Next'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Puzzle Navigator Pills */}
          <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] p-3">
            <div className="text-[11px] font-semibold text-[#8d8983] uppercase tracking-wider mb-2">
              {lang === 'vi' ? 'Danh sách tình huống' : 'Drill Queue'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {drills.map((d, idx) => {
                const isSolved = solvedPlies.has(d.ply);
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={d.ply}
                    type="button"
                    onClick={() => onSelectDrill(idx)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono-chess font-bold border inline-flex items-center gap-1 transition cursor-pointer ${
                      isActive
                        ? 'bg-[#81b64c]/25 border-[#81b64c] text-white'
                        : isSolved
                          ? 'bg-[#26c2a3]/18 border-[#26c2a3]/45 text-[#5eead4]'
                          : 'bg-[#262421] hover:bg-[#34312d] border-[#383531] text-[#c7c3bc]'
                    }`}
                  >
                    <span>
                      {d.moveNumber}
                      {d.color === 'w' ? '.' : '...'}
                      {d.san}
                    </span>
                    {isSolved && <CheckCircle2 className="w-3 h-3" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
