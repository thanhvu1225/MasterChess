import React, { useRef, useState } from 'react';
import { FileText, FolderOpen, Sparkles, X } from 'lucide-react';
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
  const [error, setError] = useState<'invalidPgn' | 'fileReadError' | 'fileTooLarge' | null>(null);
  const [reading, setReading] = useState(false);
  const fileRequest = useRef(0);
  const t = UI_TEXT[lang];

  if (!isOpen) return null;

  const close = () => {
    fileRequest.current++;
    setReading(false);
    setError(null);
    onClose();
  };

  const readFile = async (file: File) => {
    const request = ++fileRequest.current;
    setError(null);
    if (file.size > 2 * 1024 * 1024) {
      setReading(false);
      setError('fileTooLarge');
      return;
    }
    setReading(true);
    try {
      const text = await file.text();
      if (request !== fileRequest.current) return;
      if (text.trim()) setPgnText(text.trim());
      else setError('invalidPgn');
    } catch {
      if (request === fileRequest.current) setError('fileReadError');
    } finally {
      if (request === fileRequest.current) setReading(false);
    }
  };

  const handleSubmit = () => {
    setError(null);
    const parsed = parsePgnGame(pgnText);
    if (!parsed) {
      setError('invalidPgn');
      return;
    }
    onLoadGame(parsed);
    setPgnText('');
    close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="pgn-title" className="w-full max-w-2xl max-h-full overflow-y-auto rounded-2xl bg-[#262421] border border-[#3d3a36] shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#383531] bg-[#211f1c]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#81b64c]/20 text-[#96bc4b] flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <h2 id="pgn-title" className="text-base font-bold text-white">{t.pastePgnTitle}</h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={t.cancel}
            className="p-1.5 rounded-lg text-[#a6a29c] hover:text-white hover:bg-[#383531] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-[#b8b4ad]">{t.pastePgnDesc}</p>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] focus-within:ring-2 focus-within:ring-[#81b64c] border border-[#45423d] text-sm font-semibold text-white cursor-pointer">
            <FolderOpen className="w-4 h-4 text-[#96bc4b]" />
            {reading ? t.readingPgn : t.choosePgn}
            <input
              type="file"
              accept=".pgn,application/x-chess-pgn"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void readFile(file);
              }}
            />
          </label>

          <textarea
            aria-label="PGN"
            disabled={reading}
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
            <div role="alert" className="text-sm text-[#f05450] bg-[#ca3431]/15 border border-[#ca3431]/40 rounded-lg px-3.5 py-2">
              {t[error]}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={reading}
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
                onClick={close}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-[#b8b4ad] hover:text-white hover:bg-[#383531] transition cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={reading || error !== null || !pgnText.trim()}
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
