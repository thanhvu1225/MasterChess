import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Flame,
  Loader2,
  PlusCircle,
  Search,
  Sparkles,
  Star,
  Sun,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type {
  ChessComGame,
  ChessComProfile,
  ChessComStats,
  GameSource,
  Language,
  ParsedGame,
  RatingStat,
} from '../types/chess';
import { FEATURED_GRANDMASTERS } from '../data/grandmasters';
import { FEATURED_LICHESS_PLAYERS } from '../utils/lichessApi';
import { parseEcoUrlName, translateOpeningName } from '../data/openings';
import {
  countryCodeToFlag,
  extractCountryCode,
  formatTimeControl,
  getPlayerOutcome,
  type GameArchiveMonth,
} from '../utils/chessComApi';
import { UI_TEXT } from '../utils/i18n';
import { getChessComGameId, parsePgnGame } from '../utils/pgnParser';
import { hasAnyCachedReview } from '../engine/gameReviewer';
import { isGameStarred, toggleStarGame } from '../utils/savedLibrary';
import { PlayerAnalyticsPanel } from './PlayerAnalyticsPanel';

interface ExplorerViewProps {
  lang: Language;
  source: GameSource;
  onChangeSource: (src: GameSource) => void;
  usernameInput: string;
  onUsernameInputChange: (val: string) => void;
  onSearchPlayer: (username: string, overrideSource?: GameSource) => void;
  recentSearches: string[];
  profile: ChessComProfile | null;
  stats: ChessComStats | null;
  archives: GameArchiveMonth[];
  selectedArchiveIdx: number;
  loadedMonthsCount: number;
  onSelectArchiveIdx: (idx: number) => void;
  onLoadMoreMonth: () => void;
  games: ChessComGame[];
  loadingProfile: boolean;
  loadingGames: boolean;
  error: string | null;
  onSelectGame: (game: ParsedGame, index?: number) => void;
  onOpenPgnModal: () => void;
  onLibraryChange: () => void;
}

function getMoveCountFromPgn(pgn?: string): number {
  if (!pgn) return 0;
  const matches = pgn.match(/\b\d+\./g);
  if (!matches || matches.length === 0) return 0;
  const last = matches[matches.length - 1];
  return parseInt(last, 10) || matches.length;
}

const TimeClassIcon: React.FC<{ timeClass: string; className?: string }> = ({
  timeClass,
  className = 'w-4 h-4',
}) => {
  switch (timeClass) {
    case 'bullet':
      return <Zap className={`${className} text-[#e5a93c]`} />;
    case 'blitz':
      return <Flame className={`${className} text-[#f59e0b]`} />;
    case 'rapid':
      return <Clock className={`${className} text-[#81b64c]`} />;
    case 'daily':
      return <Sun className={`${className} text-[#eab308]`} />;
    default:
      return <Trophy className={`${className} text-[#a6a29c]`} />;
  }
};

const RatingCard: React.FC<{
  label: string;
  timeClass: string;
  stat?: RatingStat;
  lang: Language;
}> = ({ label, timeClass, stat, lang }) => {
  const t = UI_TEXT[lang];
  const current = stat?.last?.rating;
  const best = stat?.best?.rating;
  const rec = stat?.record;
  const total = rec ? rec.win + rec.loss + rec.draw : 0;
  const winPct = total > 0 && rec ? Math.round((rec.win / total) * 100) : 0;

  return (
    <div className="rounded-xl bg-[#211f1c] border border-[#383531] p-3.5 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#a6a29c]">
          <TimeClassIcon timeClass={timeClass} className="w-3.5 h-3.5" />
          {label}
        </span>
        {best && (
          <span className="text-[11px] text-[#8d8983]">
            {t.bestRating}: <strong className="text-[#d6d3cd] font-mono-chess">{best}</strong>
          </span>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <span className="text-2xl font-extrabold font-mono-chess text-white">
          {current ?? '—'}
        </span>
        {rec && total > 0 && (
          <span className="text-[11px] font-mono-chess text-[#a6a29c]">
            <span className="text-[#81b64c]">{rec.win}W</span> /{' '}
            <span>{rec.draw}D</span> /{' '}
            <span className="text-[#e05b52]">{rec.loss}L</span>
          </span>
        )}
      </div>

      {rec && total > 0 && (
        <div className="h-1.5 rounded-full bg-[#383531] overflow-hidden flex">
          <div className="bg-[#81b64c]" style={{ width: `${winPct}%` }} />
          <div
            className="bg-[#78746d]"
            style={{ width: `${Math.round((rec.draw / total) * 100)}%` }}
          />
          <div className="bg-[#ca3431] flex-1" />
        </div>
      )}
    </div>
  );
};

export const ExplorerView: React.FC<ExplorerViewProps> = ({
  lang,
  source,
  onChangeSource,
  usernameInput,
  onUsernameInputChange,
  onSearchPlayer,
  recentSearches,
  profile,
  stats,
  archives,
  selectedArchiveIdx,
  loadedMonthsCount,
  onSelectArchiveIdx,
  onLoadMoreMonth,
  games,
  loadingProfile,
  loadingGames,
  error,
  onSelectGame,
  onOpenPgnModal,
  onLibraryChange,
}) => {
  const t = UI_TEXT[lang];
  const [timeFilter, setTimeFilter] = useState<'all' | 'bullet' | 'blitz' | 'rapid' | 'daily'>('all');
  const [resultFilter, setResultFilter] = useState<'all' | 'win' | 'loss' | 'draw'>('all');
  const [colorFilter, setColorFilter] = useState<'all' | 'w' | 'b'>('all');
  const [openingFilter, setOpeningFilter] = useState('');
  const [textFilter, setTextFilter] = useState('');
  const [, setStarTick] = useState(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (usernameInput.trim()) {
      onSearchPlayer(usernameInput.trim());
    }
  };

  const filteredGames = useMemo(() => {
    if (!profile) return [];
    const q = textFilter.trim().toLowerCase();
    const opQ = openingFilter.trim().toLowerCase();
    return games.filter((g) => {
      if (timeFilter !== 'all' && g.time_class !== timeFilter) return false;
      const isWhite = g.white.username.toLowerCase() === profile.username.toLowerCase();
      if (colorFilter === 'w' && !isWhite) return false;
      if (colorFilter === 'b' && isWhite) return false;
      const outcome = getPlayerOutcome(g, profile.username);
      if (resultFilter !== 'all' && outcome !== resultFilter) return false;
      const opening = (parseEcoUrlName(g.eco) || '').toLowerCase();
      if (opQ && !opening.includes(opQ)) return false;
      if (q) {
        const opp = isWhite
          ? g.black.username.toLowerCase()
          : g.white.username.toLowerCase();
        if (!opp.includes(q) && !opening.includes(q)) return false;
      }
      return true;
    });
  }, [games, profile, timeFilter, colorFilter, resultFilter, openingFilter, textFilter]);

  const handleToggleStarRow = (e: React.MouseEvent, cg: ChessComGame) => {
    e.stopPropagation();
    if (!cg.pgn) return;
    const parsed = parsePgnGame(cg.pgn, {
      chessComGame: cg,
      perspectiveUsername: profile?.username,
      playerAvatar: profile?.avatar,
      playerTitle: profile?.title,
    });
    if (parsed) {
      toggleStarGame(parsed);
      setStarTick((n) => n + 1);
      onLibraryChange();
    }
  };

  const handleOpenChessComGame = (cg: ChessComGame) => {
    if (!cg.pgn) return;
    const parsed = parsePgnGame(cg.pgn, {
      chessComGame: cg,
      perspectiveUsername: profile?.username,
      playerAvatar: profile?.avatar,
      playerTitle: profile?.title,
    });
    if (parsed) {
      const origIdx = games.findIndex((item) => item.url === cg.url);
      onSelectGame(parsed, origIdx >= 0 ? origIdx : undefined);
    }
  };

  const countryCode = extractCountryCode(profile?.country);
  const countryFlag = countryCodeToFlag(countryCode);

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-5">
      {/* Search Hero */}
      <section className="rounded-2xl bg-gradient-to-br from-[#2a2825] via-[#262421] to-[#211f1c] border border-[#3d3a36] p-4 sm:p-7 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 mb-4 sm:mb-5">
          <div className="max-w-3xl space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#81b64c]/15 border border-[#81b64c]/30 text-[#9fd16b] text-[11px] font-semibold">
              <Sparkles className="w-3 h-3" />
              <span>Stockfish 17.1 NNUE · Chess.com & Lichess</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white">
              {lang === 'vi'
                ? 'Phân tích ván đấu Kiện tướng chuẩn Chess.com'
                : 'Chess.com-Style Grandmaster Game Review'}
            </h1>
            <p className="text-xs sm:text-[15px] text-[#b8b4ad]">{t.appTagline}</p>
          </div>

          {/* Source Switcher: Chess.com <-> Lichess.org */}
          <div className="inline-flex rounded-xl bg-[#1a1816] p-1 border border-[#3d3a36] self-start shrink-0">
            <button
              type="button"
              onClick={() => onChangeSource('chesscom')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                source === 'chesscom'
                  ? 'bg-[#81b64c] text-white shadow-sm'
                  : 'text-[#a6a29c] hover:text-white'
              }`}
            >
              Chess.com
            </button>
            <button
              type="button"
              onClick={() => onChangeSource('lichess')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                source === 'lichess'
                  ? 'bg-[#e7e5e4] text-[#1c1a18] shadow-sm'
                  : 'text-[#a6a29c] hover:text-white'
              }`}
            >
              Lichess.org
            </button>
          </div>
        </div>

        {/* Search Form */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4.5 h-4.5 text-[#8d8983] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => onUsernameInputChange(e.target.value)}
              placeholder={
                source === 'lichess'
                  ? lang === 'vi'
                    ? 'Nhập tên tài khoản Lichess (vd: DrNykterstein, Liem_Chess, Alireza2003...)'
                    : 'Enter Lichess username (e.g. DrNykterstein, Alireza2003, EricRosen...)'
                  : t.searchPlaceholder
              }
              className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#1c1a18] border border-[#45423d] focus:border-[#81b64c] focus:ring-2 focus:ring-[#81b64c]/25 focus:outline-none text-sm sm:text-base text-white placeholder:text-[#78746d] transition"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loadingProfile || !usernameInput.trim()}
              className="h-12 px-6 rounded-xl chess-btn-green disabled:opacity-50 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer flex-1 sm:flex-initial"
            >
              {loadingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{t.searchBtn}</span>
            </button>

            <button
              type="button"
              onClick={onOpenPgnModal}
              className="h-12 px-4 rounded-xl bg-[#383531] hover:bg-[#46423d] border border-[#4d4943] text-[#f3f2f0] font-semibold text-sm transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <FileText className="w-4 h-4 text-[#26c2a3]" />
              <span>{t.pastePgnBtn}</span>
            </button>
          </div>
        </form>

        {/* Featured Grandmasters Quick Chips — horizontal scroll on mobile, wrap on desktop */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <span className="text-xs font-semibold text-[#8d8983] mr-0.5 shrink-0">{t.popularGms}</span>
            {(source === 'lichess' ? FEATURED_LICHESS_PLAYERS : FEATURED_GRANDMASTERS).map((gm) => {
              const active = profile?.username.toLowerCase() === gm.username.toLowerCase();
              return (
                <button
                  key={gm.username}
                  type="button"
                  onClick={() => onSearchPlayer(gm.username, source)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#81b64c]/20 border-[#81b64c] text-white'
                      : 'bg-[#211f1c] hover:bg-[#383531] border-[#3d3a36] text-[#d6d3cd]'
                  }`}
                >
                  <span className="px-1 py-0.2 rounded bg-[#b33430] text-[9px] font-extrabold text-white leading-tight">
                    {gm.title}
                  </span>
                  <span>{gm.username}</span>
                  <span className="text-[11px] opacity-85">{gm.flag}</span>
                </button>
              );
            })}
          </div>

          {recentSearches.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-[#8d8983] mr-1">{t.recentSearches}</span>
              {recentSearches.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => onSearchPlayer(u)}
                  className="px-2.5 py-0.5 rounded-md bg-[#262421] hover:bg-[#383531] border border-[#383531] text-xs text-[#b8b4ad] hover:text-white transition cursor-pointer"
                >
                  {u}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div className="rounded-xl bg-[#ca3431]/15 border border-[#ca3431]/40 px-5 py-4 text-sm text-[#fca5a5] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={onOpenPgnModal}
            className="px-3 py-1.5 rounded-lg bg-[#383531] hover:bg-[#4a4640] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            {t.pastePgnBtn}
          </button>
        </div>
      )}

      {/* Loading Profile Skeleton */}
      {loadingProfile && (
        <div className="rounded-2xl bg-[#211f1c] border border-[#383531] p-10 flex flex-col items-center justify-center gap-3 text-[#b8b4ad]">
          <Loader2 className="w-8 h-8 animate-spin text-[#81b64c]" />
          <p className="text-sm font-medium">{t.loadingProfile}</p>
        </div>
      )}

      {/* Player Profile & Match History */}
      {!loadingProfile && profile && (
        <div className="space-y-5">
          {/* Profile Overview + Rating Cards */}
          <section className="rounded-2xl bg-[#2c2a27] border border-[#3d3a36] p-5 space-y-4 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-xl overflow-hidden bg-[#1c1a18] border-2 border-[#45423d] shrink-0 flex items-center justify-center">
                  {profile.avatar ? (
                    <img
                      src={profile.avatar}
                      alt={profile.username}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-3xl">♚</span>
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {profile.title && (
                      <span className="px-2 py-0.5 rounded bg-[#b33430] text-white text-xs font-extrabold tracking-wide">
                        {profile.title}
                      </span>
                    )}
                    <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                      {profile.username}
                    </h2>
                    <span className="text-lg" title={countryCode}>
                      {countryFlag}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 mt-1 text-xs sm:text-sm text-[#a6a29c] flex-wrap">
                    {profile.name && <span className="text-[#d6d3cd] font-medium">{profile.name}</span>}
                    {profile.followers !== undefined && (
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {profile.followers.toLocaleString()} {t.followers}
                      </span>
                    )}
                    {profile.url && (
                      <a
                        href={profile.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#96bc4b] hover:underline"
                      >
                        Chess.com <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Rating Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <RatingCard label="Bullet" timeClass="bullet" stat={stats?.chess_bullet} lang={lang} />
              <RatingCard label="Blitz" timeClass="blitz" stat={stats?.chess_blitz} lang={lang} />
              <RatingCard label="Rapid" timeClass="rapid" stat={stats?.chess_rapid} lang={lang} />
              <RatingCard label="Daily" timeClass="daily" stat={stats?.chess_daily} lang={lang} />
            </div>
          </section>

          {/* v1.2 Monthly Performance Analytics Dashboard */}
          {!loadingGames && games.length > 0 && (
            <PlayerAnalyticsPanel
              games={games}
              username={profile.username}
              lang={lang}
              activeOpeningFilter={openingFilter}
              onSelectOpeningFilter={setOpeningFilter}
            />
          )}

          {/* Match History Panel */}
          <section className="rounded-2xl bg-[#2c2a27] border border-[#3d3a36] overflow-hidden shadow-lg">
            {/* Toolbar: Archive Month Selector + Mode/Result/Text Filters */}
            <div className="p-4 border-b border-[#383531] bg-[#24221f] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {source === 'chesscom' ? (
                  <>
                    <div className="inline-flex items-center rounded-lg bg-[#1c1a18] border border-[#3d3a36] overflow-hidden">
                      <button
                        type="button"
                        disabled={selectedArchiveIdx >= archives.length - 1 || loadingGames}
                        onClick={() => onSelectArchiveIdx(selectedArchiveIdx + 1)}
                        className="p-2 text-[#b8b4ad] hover:text-white hover:bg-[#302e2b] disabled:opacity-30 transition cursor-pointer"
                        title="Tháng trước"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <div className="flex items-center gap-1.5 px-2.5">
                        <Calendar className="w-3.5 h-3.5 text-[#81b64c]" />
                        <select
                          value={selectedArchiveIdx}
                          onChange={(e) => onSelectArchiveIdx(Number(e.target.value))}
                          disabled={archives.length === 0 || loadingGames}
                          className="bg-transparent text-xs sm:text-sm font-bold text-white focus:outline-none cursor-pointer py-1.5"
                        >
                          {archives.map((a, idx) => (
                            <option key={a.key} value={idx} className="bg-[#211f1c] text-white">
                              {a.month}/{a.year}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        disabled={selectedArchiveIdx <= 0 || loadingGames}
                        onClick={() => onSelectArchiveIdx(selectedArchiveIdx - 1)}
                        className="p-2 text-[#b8b4ad] hover:text-white hover:bg-[#302e2b] disabled:opacity-30 transition cursor-pointer"
                        title="Tháng sau"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <span className="text-xs font-medium text-[#8d8983] px-1">
                      {filteredGames.length} / {games.length} {t.totalGamesInMonth}
                      {loadedMonthsCount > 1 && (
                        <span className="ml-1 text-[#96bc4b] font-bold">
                          ({loadedMonthsCount} {lang === 'vi' ? 'tháng' : 'mos'})
                        </span>
                      )}
                    </span>

                    {selectedArchiveIdx + loadedMonthsCount < archives.length && (
                      <button
                        type="button"
                        disabled={loadingGames}
                        onClick={onLoadMoreMonth}
                        className="px-2.5 py-1 rounded-lg bg-[#302e2b] hover:bg-[#3d3a36] disabled:opacity-40 border border-[#45423d] text-[11px] font-semibold text-[#e7e5e4] inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5 text-[#81b64c]" />
                        <span>{lang === 'vi' ? '+ Gộp tháng trước' : '+ Load Prev Month'}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1c1a18] border border-[#3d3a36] text-xs font-bold text-white">
                    <span>Lichess · {filteredGames.length} / {games.length} {lang === 'vi' ? 'ván gần nhất' : 'recent games'}</span>
                  </span>
                )}
              </div>

              {/* Filter Pills + Search — clean swipeable single row on mobile */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                  <div className="inline-flex rounded-lg bg-[#1c1a18] p-0.5 border border-[#383531] shrink-0">
                    {(['all', 'bullet', 'blitz', 'rapid', 'daily'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setTimeFilter(mode)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition cursor-pointer ${
                          timeFilter === mode
                            ? 'bg-[#3d3a36] text-white'
                            : 'text-[#9e9b95] hover:text-white'
                        }`}
                      >
                        {mode === 'all' ? t.allModes : mode}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-lg bg-[#1c1a18] p-0.5 border border-[#383531] shrink-0">
                    {(
                      [
                        ['all', lang === 'vi' ? 'Cả 2' : 'Both'],
                        ['w', '♔'],
                        ['b', '♚'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setColorFilter(val)}
                        className={`px-2 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                          colorFilter === val
                            ? 'bg-[#3d3a36] text-white'
                            : 'text-[#9e9b95] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-lg bg-[#1c1a18] p-0.5 border border-[#383531] shrink-0">
                    {(
                      [
                        ['all', t.allResults],
                        ['win', t.wins],
                        ['loss', t.losses],
                        ['draw', t.draws],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setResultFilter(val)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                          resultFilter === val
                            ? 'bg-[#3d3a36] text-white'
                            : 'text-[#9e9b95] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  type="text"
                  value={textFilter}
                  onChange={(e) => setTextFilter(e.target.value)}
                  placeholder={t.filterOpponent}
                  className="h-9 sm:h-8 px-3 rounded-lg bg-[#1c1a18] border border-[#3d3a36] focus:border-[#81b64c] focus:outline-none text-xs text-white placeholder:text-[#78746d] w-full sm:w-48"
                />
              </div>
            </div>

            {/* Games List */}
            {source === 'chesscom' && archives.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#a6a29c]">{t.noArchive}</div>
            ) : loadingGames ? (
              <div className="p-12 flex flex-col items-center justify-center gap-3 text-[#b8b4ad]">
                <Loader2 className="w-7 h-7 animate-spin text-[#81b64c]" />
                <span className="text-sm">{t.loadingGames}</span>
              </div>
            ) : filteredGames.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#a6a29c]">{t.noGamesFound}</div>
            ) : (
              <div className="divide-y divide-[#383531]">
                {filteredGames.map((g) => {
                  const outcome = getPlayerOutcome(g, profile.username);
                  const opening = parseEcoUrlName(g.eco);
                  const moveCount = getMoveCountFromPgn(g.pgn);
                  const dateLabel = g.end_time
                    ? new Date(g.end_time * 1000).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '';

                  const gameId = getChessComGameId(g.url);
                  const reviewedLocally = hasAnyCachedReview(gameId);
                  const starred = isGameStarred(gameId);
                  const openingLabel = opening ? translateOpeningName(opening, lang) : undefined;

                  const isProfileWhite =
                    g.white.username.toLowerCase() === profile.username.toLowerCase();

                  return (
                    <div
                      key={g.url}
                      onClick={() => handleOpenChessComGame(g)}
                      className="px-4 py-3 hover:bg-[#34312d] transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
                    >
                      {/* Left: Time class + Players */}
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        {/* Time control badge */}
                        <div className="w-14 shrink-0 flex flex-col items-center justify-center text-center">
                          <TimeClassIcon timeClass={g.time_class} className="w-5 h-5" />
                          <span className="text-[11px] font-mono-chess font-semibold text-[#a6a29c] mt-0.5">
                            {formatTimeControl(g.time_control)}
                          </span>
                        </div>

                        {/* Result square (Chess.com green +, red -, grey =) */}
                        <div
                          className={`w-6 h-6 rounded flex items-center justify-center font-extrabold text-sm shrink-0 ${
                            outcome === 'win'
                              ? 'bg-[#81b64c] text-white'
                              : outcome === 'loss'
                                ? 'bg-[#ca3431] text-white'
                                : 'bg-[#6b6760] text-white'
                          }`}
                          title={outcome.toUpperCase()}
                        >
                          {outcome === 'win' ? '+' : outcome === 'loss' ? '−' : '='}
                        </div>

                        {/* Players stacked */}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5 text-sm">
                            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#f0efec] border border-black/30 shrink-0" />
                            <span
                              className={`truncate ${
                                isProfileWhite ? 'font-bold text-white' : 'font-medium text-[#d6d3cd]'
                              }`}
                            >
                              {g.white.username}
                            </span>
                            <span className="text-xs text-[#8d8983] font-mono-chess">
                              ({g.white.rating})
                            </span>
                            {g.white.result === 'win' && (
                              <span className="text-[10px] font-bold text-[#81b64c]">1</span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-sm">
                            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1a1917] border border-[#5a5650] shrink-0" />
                            <span
                              className={`truncate ${
                                !isProfileWhite ? 'font-bold text-white' : 'font-medium text-[#d6d3cd]'
                              }`}
                            >
                              {g.black.username}
                            </span>
                            <span className="text-xs text-[#8d8983] font-mono-chess">
                              ({g.black.rating})
                            </span>
                            {g.black.result === 'win' && (
                              <span className="text-[10px] font-bold text-[#81b64c]">1</span>
                            )}
                          </div>

                          {openingLabel && (
                            <p className="text-[11px] text-[#96918a] truncate pt-0.5">{openingLabel}</p>
                          )}
                        </div>
                      </div>

                      {/* Middle/Right: Accuracy (if Chess.com has it), Moves, Date, Analyze Button */}
                      <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5 pt-1 sm:pt-0 border-t sm:border-t-0 border-[#383531]/60">
                        <div className="flex items-center gap-3 sm:gap-4 text-xs text-[#a6a29c]">
                          {g.accuracies?.white !== undefined && g.accuracies?.black !== undefined && (
                            <div className="hidden md:flex flex-col items-end font-mono-chess text-[11px] leading-tight">
                              <span className="text-[#f0efec]">{g.accuracies.white.toFixed(1)}%</span>
                              <span className="text-[#a6a29c]">{g.accuracies.black.toFixed(1)}%</span>
                            </div>
                          )}

                          <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-0">
                            <div className="font-mono-chess text-[#d6d3cd] font-semibold">
                              {moveCount} {t.moves}
                            </div>
                            <div className="text-[11px] text-[#8d8983]">{dateLabel}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => handleToggleStarRow(e, g)}
                            className={`p-2 rounded-lg border transition cursor-pointer ${
                              starred
                                ? 'bg-[#f7c631]/20 border-[#f7c631]/50 text-[#f7c631]'
                                : 'bg-[#24221f] border-[#383531] text-[#78746d] hover:text-[#f7c631]'
                            }`}
                            title={lang === 'vi' ? 'Lưu ván yêu thích' : 'Bookmark game'}
                          >
                            <Star className={`w-3.5 h-3.5 ${starred ? 'fill-current' : ''}`} />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenChessComGame(g);
                            }}
                            className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
                              reviewedLocally
                                ? 'bg-[#26c2a3]/18 text-[#2dd4bf] border border-[#26c2a3]/40 hover:bg-[#26c2a3]/28'
                                : 'chess-btn-green text-white'
                            }`}
                          >
                            {reviewedLocally ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{t.analyzedCached}</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{t.analyzeGame}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
