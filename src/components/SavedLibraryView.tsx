import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  FileText,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type { Language, ParsedGame } from '../types/chess';
import {
  removeSavedGame,
  toggleStarGame,
  updateSavedGameNote,
  type SavedGameRecord,
} from '../utils/savedLibrary';
import { translateOpeningName } from '../data/openings';

interface SavedLibraryViewProps {
  records: SavedGameRecord[];
  lang: Language;
  onRefresh: () => void;
  onOpenGame: (game: ParsedGame) => void;
  onOpenPgnModal: () => void;
}

export const SavedLibraryView: React.FC<SavedLibraryViewProps> = ({
  records,
  lang,
  onRefresh,
  onOpenGame,
  onOpenPgnModal,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'starred' | 'reviewed'>('all');
  const [query, setQuery] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (filterMode === 'starred' && !rec.starred) return false;
      if (filterMode === 'reviewed' && rec.whiteAccuracy === undefined) return false;
      if (q) {
        const hay = `${rec.game.white.name} ${rec.game.black.name} ${rec.game.openingName || ''} ${rec.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, filterMode, query]);

  const handleSaveNote = (id: string) => {
    updateSavedGameNote(id, noteDraft.trim());
    setEditingNoteId(null);
    onRefresh();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-[#2c2a27] border border-[#3d3a36] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#f7c631]/18 border border-[#f7c631]/40 text-[#f7c631] flex items-center justify-center shrink-0">
            <Bookmark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-white">
              {lang === 'vi' ? 'Kho ván đấu đã lưu & Đã phân tích' : 'Saved & Reviewed Games Library'}
            </h1>
            <p className="text-xs sm:text-sm text-[#a6a29c]">
              {lang === 'vi'
                ? 'Lưu trữ các ván hay, ghi chú cá nhân và mở lại Game Review tức thì không cần đợi phân tích lại.'
                : 'Bookmark favorite games, attach personal study notes, and reopen Game Reviews instantly.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenPgnModal}
          className="px-4 py-2 rounded-xl bg-[#81b64c] hover:bg-[#95cc5c] text-xs sm:text-sm font-bold text-white inline-flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <FileText className="w-4 h-4" />
          <span>{lang === 'vi' ? 'Thêm ván từ PGN' : 'Import PGN'}</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[#211f1c] p-1 border border-[#383531] self-start">
          {(
            [
              ['all', lang === 'vi' ? `Tất cả (${records.length})` : `All (${records.length})`],
              [
                'starred',
                lang === 'vi'
                  ? `Yêu thích (${records.filter((r) => r.starred).length})`
                  : `Starred (${records.filter((r) => r.starred).length})`,
              ],
              [
                'reviewed',
                lang === 'vi'
                  ? `Đã phân tích (${records.filter((r) => r.whiteAccuracy !== undefined).length})`
                  : `Reviewed (${records.filter((r) => r.whiteAccuracy !== undefined).length})`,
              ],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                filterMode === id ? 'bg-[#3d3a36] text-white' : 'text-[#9e9b95] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#78746d] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'vi' ? 'Tìm kỳ thủ, khai cuộc, ghi chú...' : 'Search players, opening, notes...'}
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#211f1c] border border-[#383531] focus:border-[#81b64c] focus:outline-none text-xs text-white placeholder:text-[#78746d]"
          />
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#211f1c] border border-[#383531] p-12 text-center space-y-2">
          <Bookmark className="w-8 h-8 text-[#5c5851] mx-auto" />
          <p className="text-sm font-semibold text-[#c7c3bc]">
            {lang === 'vi'
              ? 'Chưa có ván đấu nào trong mục này.'
              : 'No games saved in this view yet.'}
          </p>
          <p className="text-xs text-[#8d8983]">
            {lang === 'vi'
              ? 'Mỗi ván bạn phân tích bằng Stockfish hoặc bấm ngôi sao ★ sẽ tự động xuất hiện tại đây.'
              : 'Every game you review or star ★ will automatically appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => {
            const g = rec.game;
            const openingText = g.openingName ? translateOpeningName(g.openingName, lang) : '';
            const isEditing = editingNoteId === rec.id;

            return (
              <div
                key={rec.id}
                className="rounded-2xl bg-[#2c2a27] border border-[#3d3a36] hover:border-[#524e48] p-4 transition space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        toggleStarGame(g);
                        onRefresh();
                      }}
                      className={`p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                        rec.starred
                          ? 'bg-[#f7c631]/20 border-[#f7c631]/50 text-[#f7c631]'
                          : 'bg-[#211f1c] border-[#383531] text-[#78746d] hover:text-[#f7c631]'
                      }`}
                      title={lang === 'vi' ? 'Đánh dấu yêu thích' : 'Toggle favorite'}
                    >
                      <Star className={`w-4 h-4 ${rec.starred ? 'fill-current' : ''}`} />
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap text-sm font-bold text-white">
                        <span>{g.white.name}</span>
                        {g.white.rating && (
                          <span className="text-xs font-mono-chess text-[#8d8983]">({g.white.rating})</span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-[#1d1b19] font-mono-chess text-[11px] text-[#96bc4b]">
                          {g.result}
                        </span>
                        <span>{g.black.name}</span>
                        {g.black.rating && (
                          <span className="text-xs font-mono-chess text-[#8d8983]">({g.black.rating})</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap text-xs text-[#a6a29c]">
                        {openingText && (
                          <span className="text-[#c9a682] font-medium">
                            {g.eco ? `${g.eco} · ` : ''}
                            {openingText}
                          </span>
                        )}
                        <span className="font-mono-chess">
                          {Math.ceil(g.moves.length / 2)} {lang === 'vi' ? 'nước' : 'moves'}
                        </span>
                        <span>{g.date}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Accuracies + Actions */}
                  <div className="flex items-center justify-between sm:justify-end gap-2.5 pl-12 sm:pl-0">
                    {rec.whiteAccuracy !== undefined && rec.blackAccuracy !== undefined && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1d1b19] border border-[#383531] font-mono-chess text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#26c2a3]" />
                        <span className="text-white font-bold">{rec.whiteAccuracy.toFixed(1)}%</span>
                        <span className="text-[#6e6a64]">/</span>
                        <span className="text-[#c7c3bc] font-bold">{rec.blackAccuracy.toFixed(1)}%</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(isEditing ? null : rec.id);
                        setNoteDraft(rec.note || '');
                      }}
                      className="p-2 rounded-lg bg-[#211f1c] hover:bg-[#383531] border border-[#383531] text-[#c7c3bc] hover:text-white transition cursor-pointer"
                      title={lang === 'vi' ? 'Ghi chú cá nhân' : 'Study note'}
                    >
                      <StickyNote className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        removeSavedGame(rec.id);
                        onRefresh();
                      }}
                      className="p-2 rounded-lg bg-[#211f1c] hover:bg-[#ca3431]/25 border border-[#383531] text-[#8d8983] hover:text-[#fca5a5] transition cursor-pointer"
                      title={lang === 'vi' ? 'Xóa khỏi kho lưu' : 'Remove'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenGame(g)}
                      className="px-3.5 py-2 rounded-lg bg-[#81b64c] hover:bg-[#95cc5c] text-xs font-bold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{lang === 'vi' ? 'Mở phân tích' : 'Open Review'}</span>
                    </button>
                  </div>
                </div>

                {/* Personal Note Display / Editor */}
                {isEditing ? (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveNote(rec.id);
                        if (e.key === 'Escape') setEditingNoteId(null);
                      }}
                      placeholder={
                        lang === 'vi'
                          ? 'Viết ghi chú bài học rút ra từ ván này...'
                          : 'Write a study note for this game...'
                      }
                      className="flex-1 h-9 px-3 rounded-lg bg-[#1c1a18] border border-[#81b64c] text-xs text-white focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveNote(rec.id)}
                      className="px-3 h-9 rounded-lg bg-[#81b64c] hover:bg-[#95cc5c] text-xs font-bold text-white cursor-pointer"
                    >
                      {lang === 'vi' ? 'Lưu' : 'Save'}
                    </button>
                  </div>
                ) : rec.note ? (
                  <div className="px-3 py-2 rounded-lg bg-[#211f1c] border border-[#383531] text-xs text-[#d6d3cd] flex items-center gap-2">
                    <StickyNote className="w-3.5 h-3.5 text-[#f7c631] shrink-0" />
                    <span>{rec.note}</span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
