import React, { useState } from 'react';
import { Check, RotateCcw, Settings, Trash2, X } from 'lucide-react';
import type { BoardThemeId } from '../types/chess';
import {
  clearReviewCache,
  DEFAULT_USER_SETTINGS,
  type UserSettings,
} from '../utils/userSettings';
import { BOARD_THEMES } from './ChessBoard';

interface SettingsModalProps {
  isOpen: boolean;
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onChange,
  onClose,
}) => {
  const [cacheClearedMsg, setCacheClearedMsg] = useState(false);

  if (!isOpen) return null;

  const lang = settings.lang;

  const update = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const ToggleRow: React.FC<{
    label: string;
    desc: string;
    checked: boolean;
    onToggle: () => void;
  }> = ({ label, desc, checked, onToggle }) => (
    <button
      type="button"
      onClick={onToggle}
      className="w-full py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer group"
    >
      <div>
        <div className="text-xs sm:text-sm font-bold text-white group-hover:text-[#b4e380] transition">
          {label}
        </div>
        <div className="text-[11px] text-[#8d8983]">{desc}</div>
      </div>
      <div
        className={`w-10 h-5.5 rounded-full p-0.5 transition-colors shrink-0 ${
          checked ? 'bg-[#81b64c]' : 'bg-[#3d3a36]'
        }`}
      >
        <div
          className={`w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-4.5' : 'translate-x-0'
          }`}
        />
      </div>
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#262421] border border-[#3d3a36] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#383531] bg-[#211f1c]">
          <div className="flex items-center gap-2.5">
            <Settings className="w-4.5 h-4.5 text-[#96bc4b]" />
            <h2 className="text-base font-extrabold text-white">
              {lang === 'vi' ? 'Cài đặt Master Chess' : 'Master Chess Settings'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#a6a29c] hover:text-white hover:bg-[#383531] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* 6 Board Themes Swatches */}
          <div className="space-y-2">
            <label className="text-xs font-extrabold uppercase tracking-wider text-[#a6a29c]">
              {lang === 'vi' ? 'Giao diện bàn cờ (6 chủ đề)' : 'Board Theme (6 themes)'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                const pal = BOARD_THEMES[id];
                const active = settings.boardTheme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => update('boardTheme', id)}
                    className={`flex items-center gap-2.5 p-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#81b64c]/20 border-[#81b64c] text-white'
                        : 'bg-[#1e1c1a] hover:bg-[#302e2b] border-[#383531] text-[#d6d3cd]'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-md overflow-hidden grid grid-cols-2 shrink-0 border border-black/30">
                      <span style={{ background: pal.light }} />
                      <span style={{ background: pal.dark }} />
                      <span style={{ background: pal.dark }} />
                      <span style={{ background: pal.light }} />
                    </span>
                    <span className="truncate">{lang === 'vi' ? pal.nameVi : pal.nameEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Engine Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#c7c3bc]">
                {lang === 'vi' ? 'Độ sâu Game Review mặc định' : 'Default Review Depth'}
              </label>
              <select
                value={settings.defaultDepth}
                onChange={(e) =>
                  update('defaultDepth', Number(e.target.value) as UserSettings['defaultDepth'])
                }
                className="w-full h-9 px-3 rounded-xl bg-[#1d1b19] border border-[#3d3a36] text-xs font-bold text-white focus:border-[#81b64c] focus:outline-none cursor-pointer"
              >
                <option value={12}>{lang === 'vi' ? 'Nhanh (Depth 12)' : 'Fast (Depth 12)'}</option>
                <option value={14}>{lang === 'vi' ? 'Chuẩn (Depth 14)' : 'Standard (Depth 14)'}</option>
                <option value={16}>{lang === 'vi' ? 'Chuyên sâu (Depth 16)' : 'Deep (Depth 16)'}</option>
                <option value={18}>{lang === 'vi' ? 'Đại kiện tướng (Depth 18)' : 'Grandmaster (Depth 18)'}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#c7c3bc]">
                {lang === 'vi' ? 'Số nhánh phân tích Engine (MultiPV)' : 'Engine Lines (MultiPV)'}
              </label>
              <div className="grid grid-cols-5 gap-1 rounded-xl bg-[#1d1b19] p-1 border border-[#3d3a36]">
                {([1, 2, 3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => update('liveMultiPv', n)}
                    className={`py-1 rounded-lg font-mono-chess text-xs font-bold transition cursor-pointer ${
                      settings.liveMultiPv === n
                        ? 'bg-[#81b64c] text-white'
                        : 'text-[#a6a29c] hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Toggles */}
          <div className="rounded-xl bg-[#1e1c1a] border border-[#383531] px-3.5 divide-y divide-[#2d2a26]">
            <ToggleRow
              label={lang === 'vi' ? 'Âm thanh bàn cờ' : 'Board Sound Effects'}
              desc={
                lang === 'vi'
                  ? 'Phát tiếng đi quân, ăn quân, chiếu và hiệu ứng Thiên tài (!!)'
                  : 'Play acoustic piece move, capture, check, and Brilliant sounds'
              }
              checked={settings.soundEnabled}
              onToggle={() => update('soundEnabled', !settings.soundEnabled)}
            />
            <ToggleRow
              label={lang === 'vi' ? 'Hiển thị tọa độ (a-h, 1-8)' : 'Board Coordinates (a-h, 1-8)'}
              desc={
                lang === 'vi'
                  ? 'Hiện ký hiệu cột và hàng ở mép bàn cờ'
                  : 'Display rank & file coordinates along board edges'
              }
              checked={settings.showCoordinates}
              onToggle={() => update('showCoordinates', !settings.showCoordinates)}
            />
            <ToggleRow
              label={
                lang === 'vi'
                  ? 'Tự động bật Gợi ý nước tốt nhất khi xem lại'
                  : 'Auto-Enable Best-Move Hint Arrows'
              }
              desc={
                lang === 'vi'
                  ? 'Luôn vẽ mũi tên xanh cho nước mạnh nhất ngay khi mở ván đấu'
                  : 'Automatically show Stockfish’s #1 suggestion arrow on every move'
              }
              checked={settings.autoShowHints}
              onToggle={() => update('autoShowHints', !settings.autoShowHints)}
            />
            <ToggleRow
              label={
                lang === 'vi'
                  ? 'Tự động ghim thanh Stockfish Live'
                  : 'Auto-Pin Live Engine Bar'
              }
              desc={
                lang === 'vi'
                  ? 'Luôn hiển thị thanh nhánh phân tích trực tiếp ở mọi tab'
                  : 'Keep real-time Stockfish MultiPV lines pinned across all tabs'
              }
              checked={settings.autoShowLiveStrip}
              onToggle={() => update('autoShowLiveStrip', !settings.autoShowLiveStrip)}
            />
          </div>

          {/* Footer Utilities */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  clearReviewCache();
                  setCacheClearedMsg(true);
                  setTimeout(() => setCacheClearedMsg(false), 2000);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-xs font-semibold text-[#fca5a5] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {cacheClearedMsg ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#81b64c]" />
                    <span className="text-[#b4e380]">
                      {lang === 'vi' ? 'Đã xóa cache!' : 'Cache cleared!'}
                    </span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Xóa cache phân tích' : 'Clear Review Cache'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onChange({ ...DEFAULT_USER_SETTINGS })}
                className="px-3 py-1.5 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-xs font-semibold text-[#c7c3bc] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Mặc định' : 'Reset'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-lg bg-[#81b64c] hover:bg-[#95cc5c] text-xs sm:text-sm font-bold text-white cursor-pointer"
            >
              {lang === 'vi' ? 'Xong' : 'Done'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
