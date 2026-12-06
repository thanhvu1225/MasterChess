import React from 'react';
import { Keyboard, X } from 'lucide-react';
import type { Language } from '../types/chess';

interface ShortcutsModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, lang, onClose }) => {
  if (!isOpen) return null;

  const items: Array<{ keys: string[]; vi: string; en: string }> = [
    { keys: ['←', '→'], vi: 'Lùi / tiến 1 nước đi', en: 'Previous / Next move' },
    { keys: ['Scroll'], vi: 'Cuộn chuột trên bàn cờ để chuyển nước', en: 'Scroll over board to step moves' },
    { keys: ['Home', 'End'], vi: 'Về đầu ván / Tới cuối ván', en: 'Jump to start / end of game' },
    { keys: ['Space'], vi: 'Tự động phát / Tạm dừng', en: 'Play / Pause autoplay' },
    { keys: ['H'], vi: 'Bật / tắt gợi ý nước tốt nhất', en: 'Toggle best move hint arrows' },
    { keys: ['T'], vi: 'Bật / tắt mũi tên đe dọa đối thủ', en: 'Toggle opponent threat arrow' },
    { keys: ['L'], vi: 'Bật / tắt thanh phân tích Engine trực tiếp', en: 'Toggle live Stockfish MultiPV bar' },
    { keys: ['B'], vi: 'Ẩn / hiện huy hiệu phân loại trên bàn cờ', en: 'Toggle on-board move badges' },
    { keys: ['F'], vi: 'Xoay bàn cờ (Trắng / Đen)', en: 'Flip board orientation' },
    { keys: ['Z'], vi: 'Chế độ Tập trung (phóng to bàn cờ)', en: 'Toggle Focus / Theater mode' },
    { keys: ['Chuột phải'], vi: 'Kéo vẽ mũi tên / bấm tô đỏ ô cờ', en: 'Right-click drag arrows / highlight square' },
    { keys: ['?'], vi: 'Mở / đóng bảng phím tắt', en: 'Open / close shortcuts' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#262421] border border-[#3d3a36] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#383531] bg-[#211f1c]">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4.5 h-4.5 text-[#96bc4b]" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              {lang === 'vi' ? 'Phím tắt nhanh' : 'Keyboard Shortcuts'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#a6a29c] hover:text-white hover:bg-[#383531] transition cursor-pointer"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-4 divide-y divide-[#33302c] max-h-[70vh] overflow-y-auto">
          {items.map((item, idx) => (
            <div key={idx} className="py-2 flex items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="text-[#d6d3cd]">{lang === 'vi' ? item.vi : item.en}</span>
              <div className="flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="px-2 py-0.5 rounded-md bg-[#1a1816] border border-[#4a4640] font-mono-chess text-[11px] font-bold text-[#f3f2f0] shadow-xs"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
