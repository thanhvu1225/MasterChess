import React, { useCallback, useEffect, useState } from 'react';
import { Crown, FileText, Github, Globe } from 'lucide-react';
import type {
  BoardThemeId,
  ChessComGame,
  ChessComProfile,
  ChessComStats,
  Language,
  ParsedGame,
} from './types/chess';
import {
  addRecentSearch,
  ChessApiError,
  fetchGameArchives,
  fetchMonthlyGames,
  fetchPlayerProfile,
  fetchPlayerStats,
  getRecentSearches,
  type GameArchiveMonth,
} from './utils/chessComApi';
import { parsePgnGame } from './utils/pgnParser';
import { UI_TEXT } from './utils/i18n';
import { ExplorerView } from './components/ExplorerView';
import { GameAnalysisView } from './components/GameAnalysisView';
import { PastePgnModal } from './components/PastePgnModal';

export function App() {
  const [lang, setLang] = useState<Language>('vi');
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>('classic');
  const [pgnModalOpen, setPgnModalOpen] = useState(false);

  // Player lookup state
  const [usernameInput, setUsernameInput] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => getRecentSearches());
  const [profile, setProfile] = useState<ChessComProfile | null>(null);
  const [stats, setStats] = useState<ChessComStats | null>(null);
  const [archives, setArchives] = useState<GameArchiveMonth[]>([]);
  const [selectedArchiveIdx, setSelectedArchiveIdx] = useState(0);
  const [games, setGames] = useState<ChessComGame[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Selected game for Game Review studio
  const [activeGame, setActiveGame] = useState<ParsedGame | null>(null);
  const [activeGameIdx, setActiveGameIdx] = useState<number>(-1);

  const t = UI_TEXT[lang];

  const loadMonthGames = useCallback(async (archiveList: GameArchiveMonth[], idx: number) => {
    const target = archiveList[idx];
    if (!target) {
      setGames([]);
      return;
    }
    setLoadingGames(true);
    try {
      const monthly = await fetchMonthlyGames(target.endpoint);
      setGames(monthly);
    } catch {
      setGames([]);
    } finally {
      setLoadingGames(false);
    }
  }, []);

  const handleSearchPlayer = useCallback(
    async (rawUsername: string) => {
      const username = rawUsername.trim();
      if (!username) return;

      setUsernameInput(username);
      setActiveGame(null);
      setActiveGameIdx(-1);
      setError(null);
      setLoadingProfile(true);
      setGames([]);
      setArchives([]);
      setSelectedArchiveIdx(0);

      try {
        const [prof, st, arch] = await Promise.all([
          fetchPlayerProfile(username),
          fetchPlayerStats(username).catch(() => null),
          fetchGameArchives(username).catch(() => [] as GameArchiveMonth[]),
        ]);

        setProfile(prof);
        setStats(st);
        setArchives(arch);
        setRecentSearches(addRecentSearch(prof.username));
        setLoadingProfile(false);

        if (arch.length > 0) {
          await loadMonthGames(arch, 0);
        }
      } catch (err) {
        setProfile(null);
        setStats(null);
        setLoadingProfile(false);
        if (err instanceof ChessApiError && err.code === 'NOT_FOUND') {
          setError(UI_TEXT[lang].playerNotFound);
        } else {
          setError(UI_TEXT[lang].rateLimitError);
        }
      }
    },
    [lang, loadMonthGames]
  );

  const handleSelectArchiveIdx = (idx: number) => {
    if (idx < 0 || idx >= archives.length) return;
    setSelectedArchiveIdx(idx);
    loadMonthGames(archives, idx);
  };

  const openGameAtIndex = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= games.length) return;
      const target = games[idx];
      if (!target || !target.pgn) return;
      const parsed = parsePgnGame(target.pgn, {
        chessComGame: target,
        perspectiveUsername: profile?.username,
        playerAvatar: profile?.avatar,
        playerTitle: profile?.title,
      });
      if (parsed) {
        setActiveGameIdx(idx);
        setActiveGame(parsed);
      }
    },
    [games, profile]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialPlayer = params.get('player');
    if (initialPlayer) {
      handleSearchPlayer(initialPlayer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#262421] text-[#f3f2f0]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#383531] bg-[#211f1c]/95 backdrop-blur-md">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => {
              setActiveGame(null);
              setActiveGameIdx(-1);
            }}
            className="flex items-center gap-2.5 group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#81b64c] to-[#5d8a32] flex items-center justify-center shadow-[0_2px_0_#3f6120] group-hover:brightness-110 transition">
              <Crown className="w-5 h-5 text-white" />
            </div>
            <div className="text-left">
              <div className="text-base font-extrabold tracking-tight text-white leading-none">
                Master <span className="text-[#96bc4b]">Chess</span>
              </div>
              <div className="text-[10px] font-semibold text-[#8d8983] mt-0.5 tracking-wide uppercase">
                Free Game Review
              </div>
            </div>
          </button>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPgnModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-xs font-semibold text-[#e7e5e4] transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#26c2a3]" />
              <span className="hidden sm:inline">{t.pastePgnBtn}</span>
              <span className="sm:hidden">PGN</span>
            </button>

            <button
              type="button"
              onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-xs font-bold text-[#e7e5e4] transition cursor-pointer"
              title="Switch Vietnamese / English"
            >
              <Globe className="w-3.5 h-3.5 text-[#96bc4b]" />
              <span>{lang.toUpperCase()}</span>
            </button>

            <a
              href="https://github.com/thanhvu1225/MasterChess"
              target="_blank"
              rel="noreferrer"
              className="p-2 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-[#c7c3bc] hover:text-white transition"
              title="GitHub Repository"
            >
              <Github className="w-4 h-4" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeGame ? (
          <GameAnalysisView
            game={activeGame}
            lang={lang}
            themeId={boardTheme}
            onChangeTheme={setBoardTheme}
            onBack={() => {
              setActiveGame(null);
              setActiveGameIdx(-1);
            }}
            gameListNav={
              activeGameIdx >= 0 && games.length > 1
                ? {
                    currentIndex: activeGameIdx,
                    total: games.length,
                    onPrevGame: () => openGameAtIndex(activeGameIdx - 1),
                    onNextGame: () => openGameAtIndex(activeGameIdx + 1),
                  }
                : undefined
            }
          />
        ) : (
          <ExplorerView
            lang={lang}
            usernameInput={usernameInput}
            onUsernameInputChange={setUsernameInput}
            onSearchPlayer={handleSearchPlayer}
            recentSearches={recentSearches}
            profile={profile}
            stats={stats}
            archives={archives}
            selectedArchiveIdx={selectedArchiveIdx}
            onSelectArchiveIdx={handleSelectArchiveIdx}
            games={games}
            loadingProfile={loadingProfile}
            loadingGames={loadingGames}
            error={error}
            onSelectGame={(g) => {
              const foundIdx = g.url ? games.findIndex((item) => item.url === g.url) : -1;
              setActiveGameIdx(foundIdx);
              setActiveGame(g);
            }}
            onOpenPgnModal={() => setPgnModalOpen(true)}
          />
        )}
      </main>

      {/* Paste PGN Modal */}
      <PastePgnModal
        isOpen={pgnModalOpen}
        lang={lang}
        onClose={() => setPgnModalOpen(false)}
        onLoadGame={(g) => {
          setActiveGameIdx(-1);
          setActiveGame(g);
        }}
      />
    </div>
  );
}

export default App;
