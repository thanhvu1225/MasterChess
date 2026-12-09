import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, Crown, FileText, Github, Globe, Search, Settings, Swords } from 'lucide-react';
import type {
  ChessComGame,
  ChessComProfile,
  ChessComStats,
  GameSource,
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
import { fetchLichessProfileAndStats, fetchLichessRecentGames } from './utils/lichessApi';
import { parsePgnGame } from './utils/pgnParser';
import { getSavedLibrary, type SavedGameRecord } from './utils/savedLibrary';
import {
  loadUserSettings,
  saveUserSettings,
  type UserSettings,
} from './utils/userSettings';
import { soundEngine } from './utils/sound';
import { UI_TEXT } from './utils/i18n';
import { ExplorerView } from './components/ExplorerView';
import { GameAnalysisView } from './components/GameAnalysisView';
import { PastePgnModal } from './components/PastePgnModal';
import { SavedLibraryView } from './components/SavedLibraryView';
import { FreeBoardView } from './components/FreeBoardView';
import { SettingsModal } from './components/SettingsModal';

type TopView = 'explorer' | 'library' | 'sandbox';

export function App() {
  const [settings, setSettings] = useState<UserSettings>(() => loadUserSettings());
  const [pgnModalOpen, setPgnModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [topView, setTopView] = useState<TopView>('explorer');
  const [source, setSource] = useState<GameSource>('chesscom');
  const [savedLibrary, setSavedLibrary] = useState<SavedGameRecord[]>(() => getSavedLibrary());

  const lang = settings.lang;
  const boardTheme = settings.boardTheme;

  const updateSettings = useCallback((next: UserSettings) => {
    setSettings(next);
    saveUserSettings(next);
    soundEngine.setEnabled(next.soundEnabled);
  }, []);

  useEffect(() => {
    soundEngine.setEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  // Player lookup state
  const [usernameInput, setUsernameInput] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => getRecentSearches());
  const [profile, setProfile] = useState<ChessComProfile | null>(null);
  const [stats, setStats] = useState<ChessComStats | null>(null);
  const [archives, setArchives] = useState<GameArchiveMonth[]>([]);
  const [selectedArchiveIdx, setSelectedArchiveIdx] = useState(0);
  const [loadedMonthsCount, setLoadedMonthsCount] = useState(1);
  const [games, setGames] = useState<ChessComGame[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Selected game for Game Review studio
  const [activeGame, setActiveGame] = useState<ParsedGame | null>(null);
  const [activeGameIdx, setActiveGameIdx] = useState<number>(-1);

  const t = UI_TEXT[lang];

  const refreshLibrary = useCallback(() => {
    setSavedLibrary(getSavedLibrary());
  }, []);

  const loadMonthGames = useCallback(async (archiveList: GameArchiveMonth[], idx: number) => {
    const target = archiveList[idx];
    if (!target) {
      setGames([]);
      setLoadedMonthsCount(1);
      return;
    }
    setLoadingGames(true);
    setLoadedMonthsCount(1);
    try {
      const monthly = await fetchMonthlyGames(target.endpoint);
      setGames(monthly);
    } catch {
      setGames([]);
    } finally {
      setLoadingGames(false);
    }
  }, []);

  const handleLoadMoreMonth = useCallback(async () => {
    const nextIdx = selectedArchiveIdx + loadedMonthsCount;
    const target = archives[nextIdx];
    if (!target || loadingGames) return;
    setLoadingGames(true);
    try {
      const older = await fetchMonthlyGames(target.endpoint);
      setGames((prev) => {
        const seen = new Set(prev.map((g) => g.url));
        const merged = [...prev, ...older.filter((g) => !seen.has(g.url))];
        return merged.sort((a, b) => (b.end_time || 0) - (a.end_time || 0));
      });
      setLoadedMonthsCount((c) => c + 1);
    } catch {
      // ignore
    } finally {
      setLoadingGames(false);
    }
  }, [selectedArchiveIdx, loadedMonthsCount, archives, loadingGames]);

  const handleSearchPlayer = useCallback(
    async (rawUsername: string, overrideSource?: GameSource) => {
      const username = rawUsername.trim();
      if (!username) return;
      const targetSource = overrideSource ?? source;

      setUsernameInput(username);
      setTopView('explorer');
      setActiveGame(null);
      setActiveGameIdx(-1);
      setError(null);
      setLoadingProfile(true);
      setGames([]);
      setArchives([]);
      setSelectedArchiveIdx(0);
      setLoadedMonthsCount(1);

      try {
        if (targetSource === 'lichess') {
          const { profile: lp, stats: ls } = await fetchLichessProfileAndStats(username);
          setProfile(lp);
          setStats(ls);
          setRecentSearches(addRecentSearch(lp.username));
          setLoadingProfile(false);
          setLoadingGames(true);
          try {
            const recent = await fetchLichessRecentGames(lp.username, 50);
            setGames(recent);
          } finally {
            setLoadingGames(false);
          }
          return;
        }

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
        setLoadingGames(false);
        if (err instanceof ChessApiError && err.code === 'NOT_FOUND') {
          setError(
            targetSource === 'lichess'
              ? lang === 'vi'
                ? 'Không tìm thấy tài khoản này trên Lichess.org.'
                : 'Player not found on Lichess.org.'
              : UI_TEXT[lang].playerNotFound
          );
        } else {
          setError(UI_TEXT[lang].rateLimitError);
        }
      }
    },
    [source, lang, loadMonthGames]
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
    const srcParam = params.get('source') === 'lichess' ? 'lichess' : 'chesscom';
    if (initialPlayer) {
      setSource(srcParam);
      handleSearchPlayer(initialPlayer, srcParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#302e2b] text-[#f3f2f0]">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#3a3733] bg-[#211f1c]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Brand Logo + Navigation Tabs */}
          <div className="flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => {
                setActiveGame(null);
                setActiveGameIdx(-1);
                setTopView('explorer');
              }}
              className="flex items-center gap-2 group cursor-pointer shrink-0"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#8cc453] to-[#5d8a32] flex items-center justify-center shadow-[0_2px_0_#3f6120] group-hover:brightness-110 transition">
                <Crown className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-white" />
              </div>
              <div className="text-left">
                <div className="text-[15px] sm:text-base font-extrabold tracking-tight text-white leading-none">
                  Master <span className="text-[#96bc4b]">Chess</span>
                </div>
                <div className="text-[9.5px] sm:text-[10px] font-semibold text-[#8d8983] mt-0.5 tracking-wide uppercase">
                  Game Review v1.7
                </div>
              </div>
            </button>

            <nav className="hidden md:flex items-center gap-1 rounded-xl bg-[#191715] p-1 border border-[#34312d]">
              <button
                type="button"
                onClick={() => {
                  setActiveGame(null);
                  setTopView('explorer');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  !activeGame && topView === 'explorer'
                    ? 'bg-[#35322e] text-white'
                    : 'text-[#9e9b95] hover:text-white'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lang === 'vi' ? 'Tra cứu' : 'Explorer'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveGame(null);
                  setTopView('sandbox');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  !activeGame && topView === 'sandbox'
                    ? 'bg-[#35322e] text-white'
                    : 'text-[#9e9b95] hover:text-white'
                }`}
              >
                <Swords className="w-3.5 h-3.5 text-[#81b64c]" />
                <span>{lang === 'vi' ? 'Bàn cờ tự do' : 'Sandbox'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveGame(null);
                  refreshLibrary();
                  setTopView('library');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  !activeGame && topView === 'library'
                    ? 'bg-[#35322e] text-white'
                    : 'text-[#9e9b95] hover:text-white'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5 text-[#f7c631]" />
                <span>{lang === 'vi' ? 'Kho ván lưu' : 'Library'}</span>
                {savedLibrary.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#81b64c]/25 text-[#9fd16b] font-mono-chess text-[10px]">
                    {savedLibrary.length}
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setPgnModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-xs font-semibold text-[#e7e5e4] transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#26c2a3]" />
              <span>{t.pastePgnBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ ...settings, lang: lang === 'vi' ? 'en' : 'vi' })}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-xs font-bold text-[#e7e5e4] transition cursor-pointer"
              title="Switch Vietnamese / English"
            >
              <Globe className="w-3.5 h-3.5 text-[#96bc4b]" />
              <span>{lang.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="p-2 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-[#c7c3bc] hover:text-white transition cursor-pointer"
              title={lang === 'vi' ? 'Cài đặt' : 'Settings'}
            >
              <Settings className="w-4 h-4" />
            </button>

            <a
              href="https://github.com/thanhvu1225/MasterChess"
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex p-2 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] border border-[#45423d] text-[#c7c3bc] hover:text-white transition"
              title="GitHub Repository"
            >
              <Github className="w-4 h-4" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 ${!activeGame ? 'pb-20 md:pb-0' : ''}`}>
        {activeGame ? (
          <GameAnalysisView
            game={activeGame}
            lang={lang}
            themeId={boardTheme}
            settings={settings}
            onChangeTheme={(id) => updateSettings({ ...settings, boardTheme: id })}
            onLibraryChange={refreshLibrary}
            onBack={() => {
              setActiveGame(null);
              setActiveGameIdx(-1);
              refreshLibrary();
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
        ) : topView === 'sandbox' ? (
          <FreeBoardView
            lang={lang}
            themeId={boardTheme}
            showCoordinates={settings.showCoordinates}
            liveMultiPv={settings.liveMultiPv}
            onRunFullReview={(g) => {
              setActiveGameIdx(-1);
              setActiveGame(g);
            }}
          />
        ) : topView === 'library' ? (
          <SavedLibraryView
            records={savedLibrary}
            lang={lang}
            onRefresh={refreshLibrary}
            onOpenGame={(g) => {
              setActiveGameIdx(-1);
              // Recover move numbers and clocks from the original PGN in older records.
              const parsed = parsePgnGame(g.pgn, { timeControl: g.timeControl });
              setActiveGame(parsed ? { ...g, moves: parsed.moves } : g);
            }}
            onOpenPgnModal={() => setPgnModalOpen(true)}
          />
        ) : (
          <ExplorerView
            lang={lang}
            source={source}
            onChangeSource={(src) => {
              setSource(src);
              setProfile(null);
              setStats(null);
              setGames([]);
              setArchives([]);
              setError(null);
            }}
            usernameInput={usernameInput}
            onUsernameInputChange={setUsernameInput}
            onSearchPlayer={handleSearchPlayer}
            recentSearches={recentSearches}
            profile={profile}
            stats={stats}
            archives={archives}
            selectedArchiveIdx={selectedArchiveIdx}
            loadedMonthsCount={loadedMonthsCount}
            onSelectArchiveIdx={handleSelectArchiveIdx}
            onLoadMoreMonth={handleLoadMoreMonth}
            games={games}
            loadingProfile={loadingProfile}
            loadingGames={loadingGames}
            error={error}
            onLibraryChange={refreshLibrary}
            onSelectGame={(g) => {
              const foundIdx = g.url ? games.findIndex((item) => item.url === g.url) : -1;
              setActiveGameIdx(foundIdx);
              setActiveGame(g);
            }}
            onOpenPgnModal={() => setPgnModalOpen(true)}
          />
        )}
      </main>

      {/* Mobile App-Style Bottom Navigation Bar (hidden while inside Game Review Studio) */}
      {!activeGame && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#211f1c]/98 backdrop-blur-md border-t border-[#3a3733] px-2 pt-1.5 safe-bottom shadow-[0_-6px_24px_rgba(0,0,0,0.4)]">
          <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
            <button
              type="button"
              onClick={() => setTopView('explorer')}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10.5px] font-bold gap-0.5 transition cursor-pointer ${
                topView === 'explorer' ? 'text-[#96bc4b] bg-[#81b64c]/12' : 'text-[#9e9b95]'
              }`}
            >
              <Search className="w-4.5 h-4.5" />
              <span>{lang === 'vi' ? 'Tra cứu' : 'Explorer'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTopView('sandbox')}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10.5px] font-bold gap-0.5 transition cursor-pointer ${
                topView === 'sandbox' ? 'text-[#96bc4b] bg-[#81b64c]/12' : 'text-[#9e9b95]'
              }`}
            >
              <Swords className="w-4.5 h-4.5" />
              <span>{lang === 'vi' ? 'Bàn cờ' : 'Sandbox'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                refreshLibrary();
                setTopView('library');
              }}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-[10.5px] font-bold gap-0.5 transition cursor-pointer ${
                topView === 'library' ? 'text-[#f7c631] bg-[#f7c631]/12' : 'text-[#9e9b95]'
              }`}
            >
              <Bookmark className="w-4.5 h-4.5" />
              <span>{lang === 'vi' ? 'Kho lưu' : 'Library'}</span>
              {savedLibrary.length > 0 && (
                <span className="absolute top-1 right-4 px-1 rounded-full bg-[#81b64c] text-white text-[9px] font-mono-chess font-extrabold leading-tight">
                  {savedLibrary.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPgnModalOpen(true)}
              className="flex flex-col items-center justify-center py-1.5 rounded-xl text-[10.5px] font-bold gap-0.5 text-[#9e9b95] active:text-white transition cursor-pointer"
            >
              <FileText className="w-4.5 h-4.5 text-[#26c2a3]" />
              <span>PGN</span>
            </button>
          </div>
        </nav>
      )}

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

      {/* User Settings Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        onChange={updateSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default App;
