import React, { useState } from 'react';
import { FileText, Sparkles, X } from 'lucide-react';
import type { Language, ParsedGame } from '../types/chess';
import { UI_TEXT } from '../utils/i18n';
import { parsePgnGame, SAMPLE_IMMORTAL_PGN } from '../utils/pgnParser';

interface PastePgnModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
  onLoadGame: (game: ParsedGame) => void;
}

export const PastePgnModal: React.FC<PastePgnModalProps> = ({
  isOpen,
  lang,
  onClose,
  onLoadGame,
}) => {
  const [pgnText, setPgnText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const t = UI_TEXT[lang];

  if (!isOpen) return null;

  const handleSubmit = () => {
    setError(null);
    const parsed = parsePgnGame(pgnText);
    if (!parsed) {
      setError(t.invalidPgn);
      return;
    }
    onLoadGame(parsed);
    setPgnText('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-[#262421] border border-[#3d3a36] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#383531] bg-[#211f1c]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#81b64c]/20 text-[#96bc4b] flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <h2 className="text-base font-bold text-white">{t.pastePgnTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#a6a29c] hover:text-white hover:bg-[#383531] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-[#b8b4ad]">{t.pastePgnDesc}</p>

          <textarea
            value={pgnText}
            onChange={(e) => {
              setPgnText(e.target.value);
              if (error) setError(null);
            }}
            rows={9}
            placeholder={t.pastePgnPlaceholder}
            className="w-full rounded-xl bg-[#1b1917] border border-[#3d3a36] focus:border-[#81b64c] focus:outline-none p-3.5 text-sm font-mono-chess text-[#f3f2f0] placeholder:text-[#6e6a64] resize-y"
          />

          {error && (
            <div className="text-sm text-[#f05450] bg-[#ca3431]/15 border border-[#ca3431]/40 rounded-lg px-3.5 py-2">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setPgnText(SAMPLE_IMMORTAL_PGN);
                setError(null);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] text-xs sm:text-sm font-semibold text-[#e7e5e4] border border-[#45423d] transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#26c2a3]" />
              {t.loadSampleGame}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-[#b8b4ad] hover:text-white hover:bg-[#383531] transition cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!pgnText.trim()}
                className="px-5 py-2 rounded-lg bg-[#81b64c] hover:bg-[#95cc5c] disabled:opacity-40 disabled:cursor-not-allowed text-sm font-bold text-white shadow-[0_3px_0_#537a2b] active:translate-y-[1px] transition cursor-pointer"
              >
                {t.analyzePgnNow}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
