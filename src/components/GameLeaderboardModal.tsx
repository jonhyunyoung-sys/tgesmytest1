import { useCallback, useEffect, useMemo, useState } from 'react';
import { Crown, Flame, RefreshCw, Trophy, Users, X } from 'lucide-react';
import { GAME_THEMES, type GameThemeId } from '../lib/gamificationEngine';
import { fetchLeaderboardFromSheets, normalizeClassName } from '../lib/sheetsApi';
import type { LeaderboardEntry } from '../types';

interface GameLeaderboardPanelProps {
  googleScriptUrl: string;
  accessCode: string;
  currentClassName?: string;
  currentStudentNumber?: string;
  currentLiveRp?: number;
  compact?: boolean;
  onRankResolved?: (info: { classRank: number | null; classTotal: number; overallRank: number | null; overallTotal: number }) => void;
}

const RANK_BADGE_STYLE: Record<string, string> = {
  S: 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950',
  A: 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white',
  B: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white',
  C: 'bg-slate-600 text-white',
};

const DICE_BOARD_THEME_META = {
  shortName: '사이언스 마블',
  iconImage: 'images/kenney/medal_1.png',
  heroImage: 'images/game/char_jump_duo.webp',
};

const DUNGEON_THEME_META = {
  shortName: '사이언스 던전',
  iconImage: 'images/kenney/icon_shield.png',
  heroImage: 'images/game/char_boy.webp',
};

const TD_THEME_META = {
  shortName: '사이언스 디펜스',
  iconImage: 'images/kenney/rpg_tower.png',
  heroImage: 'images/game/char_girl.webp',
};

const DECK_THEME_META = {
  shortName: '사이언스 덱빌더',
  iconImage: 'images/kenney/rpg_book.png',
  heroImage: 'images/game/char_sieve_girl.webp',
};

const ISLAND_THEME_META = {
  shortName: '무인도 과학 생존',
  iconImage: 'images/kenney/rpg_campfire.png',
  heroImage: 'images/game/char_trio.webp',
};

const PVP_THEME_META = {
  shortName: '사이언스 대전',
  iconImage: 'images/kenney/rpg_sword.png',
  heroImage: 'images/game/char_boy.webp',
};

type LeaderboardThemeFilter =
  | 'all'
  | 'pvp_arena'
  | 'dice_board'
  | 'dungeon_crawl'
  | 'tower_defense'
  | 'deck_builder'
  | 'island_survival';

const THEME_FILTER_OPTIONS: Array<{ id: LeaderboardThemeFilter; label: string }> = [
  { id: 'all', label: '전체' },
  { id: 'pvp_arena', label: '대전(PvP)' },
  { id: 'dice_board', label: '마블' },
  { id: 'dungeon_crawl', label: '던전' },
  { id: 'tower_defense', label: '디펜스' },
  { id: 'deck_builder', label: '덱빌더' },
  { id: 'island_survival', label: '무인도' },
];

function getSafeTheme(themeId: string) {
  if (themeId === 'pvp_arena') {
    return PVP_THEME_META;
  }
  if (themeId === 'dice_board') {
    return DICE_BOARD_THEME_META;
  }
  if (themeId === 'dungeon_crawl') {
    return DUNGEON_THEME_META;
  }
  if (themeId === 'tower_defense') {
    return TD_THEME_META;
  }
  if (themeId === 'deck_builder') {
    return DECK_THEME_META;
  }
  if (themeId === 'island_survival') {
    return ISLAND_THEME_META;
  }
  if (themeId === 'rhythm' || themeId === 'jump' || themeId === 'tower' || themeId === 'rocket') {
    return GAME_THEMES[themeId as GameThemeId];
  }
  return DICE_BOARD_THEME_META;
}

export function GameLeaderboardPanel({
  googleScriptUrl,
  accessCode,
  currentClassName = '',
  currentStudentNumber = '',
  currentLiveRp,
  compact = false,
  onRankResolved,
}: GameLeaderboardPanelProps) {
  const [scope, setScope] = useState<'class' | 'all'>(() =>
    currentClassName.trim() ? 'class' : 'all'
  );
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [liveCount, setLiveCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [themeFilter, setThemeFilter] = useState<LeaderboardThemeFilter>('all');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('');
  const [source, setSource] = useState<'sheets' | 'local'>('local');
  const [unsupported, setUnsupported] = useState(false);

  const loadLeaderboard = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      const res = await fetchLeaderboardFromSheets(googleScriptUrl, accessCode);
      setEntries(res.entries);
      setLiveCount(res.liveCount ?? res.entries.filter((e) => e.isLive).length);
      setSource(res.source);
      setUnsupported(Boolean(res.unsupported));
      setLastUpdatedLabel(
        new Date().toLocaleTimeString('ko-KR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setLoading(false);
      setRefreshing(false);
    },
    [googleScriptUrl, accessCode]
  );

  useEffect(() => {
    void loadLeaderboard(false);
  }, [loadLeaderboard]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void loadLeaderboard(true);
    }, 6000);
    return () => window.clearInterval(id);
  }, [autoRefresh, loadLeaderboard]);

  const normalizedMyClass = normalizeClassName(currentClassName);
  const classEntries = useMemo(() => {
    if (!normalizedMyClass) return entries;
    return entries.filter((e) => normalizeClassName(e.className) === normalizedMyClass);
  }, [entries, normalizedMyClass]);

  const scopedEntries = scope === 'class' && normalizedMyClass ? classEntries : entries;
  const displayedEntries = useMemo(() => {
    if (themeFilter === 'all') return scopedEntries;
    return scopedEntries.filter((e) => e.themeId === themeFilter);
  }, [scopedEntries, themeFilter]);

  const isMe = useCallback(
    (entry: LeaderboardEntry) =>
      Boolean(
        normalizedMyClass &&
          currentStudentNumber.trim() &&
          normalizeClassName(entry.className) === normalizedMyClass &&
          entry.studentNumber.trim() === currentStudentNumber.trim()
      ),
    [normalizedMyClass, currentStudentNumber]
  );

  const myClassRankIdx = useMemo(
    () => classEntries.findIndex((e) => isMe(e)),
    [classEntries, isMe]
  );
  const myOverallRankIdx = useMemo(() => entries.findIndex((e) => isMe(e)), [entries, isMe]);

  useEffect(() => {
    if (!onRankResolved || loading) return;
    onRankResolved({
      classRank: myClassRankIdx >= 0 ? myClassRankIdx + 1 : null,
      classTotal: classEntries.length,
      overallRank: myOverallRankIdx >= 0 ? myOverallRankIdx + 1 : null,
      overallTotal: entries.length,
    });
  }, [onRankResolved, loading, myClassRankIdx, classEntries.length, myOverallRankIdx, entries.length]);

  const top3 = displayedEntries.slice(0, 3);
  const restEntries = displayedEntries.slice(3, 30);

  // Order podium visually: 2nd (left), 1st (center), 3rd (right)
  const podiumOrder = [
    top3[1] ? { entry: top3[1], place: 2 as const } : null,
    top3[0] ? { entry: top3[0], place: 1 as const } : null,
    top3[2] ? { entry: top3[2], place: 3 as const } : null,
  ].filter(Boolean) as Array<{ entry: LeaderboardEntry; place: 1 | 2 | 3 }>;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Scope Switcher & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
          {currentClassName.trim() && (
            <button
              type="button"
              onClick={() => setScope('class')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                scope === 'class'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              우리 반 ({normalizedMyClass.replace('-', '학년 ')}반)
            </button>
          )}
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              scope === 'all'
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            5학년 전체 ({entries.length}명)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {liveCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2 py-1 text-[11px] font-black text-emerald-800">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              현재 {liveCount}명 접속 중
            </span>
          )}
          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-extrabold transition ${
              autoRefresh
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                autoRefresh ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            LIVE 6초
          </button>
          {typeof currentLiveRp === 'number' && (
            <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-mono text-xs font-black text-amber-900">
              내 현재 {currentLiveRp.toLocaleString()} RP
            </span>
          )}
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadLeaderboard(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>
      </div>

      {/* Game Filter Tabs & Updated Time */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {THEME_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setThemeFilter(opt.id)}
              className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                themeFilter === opt.id
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {lastUpdatedLabel && (
          <span className="font-mono text-[10px] font-semibold text-slate-400">
            갱신 {lastUpdatedLabel}
          </span>
        )}
      </div>

      {unsupported && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
          현재 이 기기의 기록만 표시 중입니다. 학급 전체 실시간 순위 &amp; 1:1 대전을 공유하려면
          선생님이 Apps Script(<code>Code.gs v3.0</code>)를 한 번 업데이트해 주시면 됩니다.
        </div>
      )}

      {loading && entries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 py-10 text-center">
          <RefreshCw className="mb-2 h-7 w-7 animate-spin text-blue-500" />
          <p className="text-xs font-bold text-slate-600">명예의 전당 순위를 불러오는 중...</p>
        </div>
      ) : displayedEntries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
          <img
            src="images/game/char_trio.webp"
            alt="교과서 캐릭터"
            className="mb-2 h-20 w-auto object-contain opacity-90"
          />
          <p className="font-arcade text-base text-slate-800">
            아직 등록된 탐험 기록이 없어요!
          </p>
          <p className="mt-1 text-xs text-slate-500">
            게임을 끝까지 완주하고 명예의 전당 첫 번째 주인공이 되어 보세요!
          </p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {/* Top 3 Textbook Character Podium */}
          <div
            className={`relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 px-3 pt-4 pb-3 text-white ${
              compact ? '' : 'sm:px-6'
            }`}
          >
            <img
              src="images/kenney/v2/bg_castle_hills.png"
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
            />
            <div className="relative z-10 grid grid-cols-3 items-end gap-2 sm:gap-3">
              {podiumOrder.map(({ entry, place }) => {
                const theme = getSafeTheme(entry.themeId);
                const mine = isMe(entry);
                const medalSrc =
                  place === 1
                    ? 'images/kenney/medal_1.png'
                    : place === 2
                      ? 'images/kenney/medal_2.png'
                      : 'images/kenney/medal_3.png';
                const pedestalCls =
                  place === 1
                    ? 'border-amber-300 bg-gradient-to-b from-amber-400/30 to-amber-600/20 pt-3'
                    : place === 2
                      ? 'border-slate-300/70 bg-gradient-to-b from-slate-300/20 to-slate-500/15 pt-2'
                      : 'border-orange-300/60 bg-gradient-to-b from-orange-400/20 to-orange-700/15 pt-2';
                const badgeCls =
                  place === 1
                    ? 'bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950'
                    : place === 2
                      ? 'bg-slate-200 text-slate-900'
                      : 'bg-orange-300 text-slate-950';

                return (
                  <div
                    key={`${entry.className}-${entry.studentNumber}-${place}`}
                    className={`relative flex flex-col items-center overflow-hidden rounded-2xl border px-2 pb-2.5 text-center backdrop-blur-xs ${pedestalCls} ${
                      mine ? 'ring-2 ring-cyan-300' : ''
                    } ${place === 1 ? 'order-2 -mt-1' : place === 2 ? 'order-1' : 'order-3'}`}
                  >
                    {place === 1 && (
                      <img
                        src="images/kenney/v2/vfx_light.png"
                        alt=""
                        className="vfx-screen animate-vfx-spin-glow pointer-events-none absolute -top-4 left-1/2 h-32 w-32 -translate-x-1/2 object-contain opacity-65"
                      />
                    )}
                    <div className="relative z-10 mb-1 flex items-center gap-1">
                      <img src={medalSrc} alt="" className="h-5 w-5 object-contain drop-shadow" />
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-black shadow-xs ${badgeCls}`}
                      >
                        {place === 1 && <Crown className="h-3 w-3" />}
                        {place === 1 ? '1ST' : place === 2 ? '2ND' : '3RD'}
                      </span>
                    </div>

                    <img
                      src={theme.heroImage}
                      alt={theme.shortName}
                      className={`relative z-10 w-auto object-contain drop-shadow-md ${
                        place === 1
                          ? compact
                            ? 'h-12 sm:h-14'
                            : 'h-16 sm:h-20'
                          : compact
                            ? 'h-10 sm:h-12'
                            : 'h-13 sm:h-16'
                      }`}
                    />

                    <p className="mt-1 truncate text-xs font-extrabold text-white">
                      {scope === 'all' ? `${entry.className} ` : ''}
                      {entry.studentNumber}번 {entry.displayName}
                      {mine && (
                        <span className="ml-1 rounded bg-cyan-400 px-1 py-0.2 text-[9px] font-black text-slate-950">
                          나
                        </span>
                      )}
                    </p>

                    <div className="mt-1 flex items-baseline gap-1">
                      <span className="font-mono text-sm font-black text-amber-300 sm:text-base">
                        {entry.rp.toLocaleString()}
                      </span>
                      <span className="text-[10px] font-bold text-slate-300">RP</span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center justify-center gap-1 text-[10px] font-bold text-slate-300">
                      {entry.isLive && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/25 px-1.5 py-0.2 text-[9px] font-black text-emerald-200">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                          진행중{' '}
                          {entry.progressTotal
                            ? `${entry.progressCurrent ?? 0}/${entry.progressTotal}`
                            : ''}
                        </span>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.2 font-mono text-[9px] font-black ${
                          RANK_BADGE_STYLE[entry.rankGrade] || RANK_BADGE_STYLE.C
                        }`}
                      >
                        {entry.rankGrade}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="h-2.5 w-2.5 text-amber-400" />
                        {entry.maxCombo}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Crown className="h-2.5 w-2.5 text-rose-400" />
                        {entry.bossesDefeated}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4th ~ 30th Scrollable Rows */}
          {restEntries.length > 0 && (
            <div
              className={`min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 ${
                compact ? 'max-h-40' : 'max-h-64'
              }`}
            >
              {restEntries.map((entry, idx) => {
                const rankNum = idx + 4;
                const theme = getSafeTheme(entry.themeId);
                const mine = isMe(entry);
                return (
                  <div
                    key={`${entry.submissionId}-${rankNum}`}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      mine
                        ? 'border-blue-400 bg-blue-50 ring-1 ring-blue-200'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-6 shrink-0 text-center font-mono text-xs font-black text-slate-500">
                        {rankNum}
                      </span>
                      <img
                        src={theme.iconImage}
                        alt={theme.shortName}
                        className="h-7 w-7 shrink-0 rounded-full border border-slate-200 bg-slate-50 object-contain p-0.5"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">
                          {scope === 'all' ? `${entry.className} ` : ''}
                          {entry.studentNumber}번 {entry.displayName}
                          {mine && (
                            <span className="ml-1.5 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                              나
                            </span>
                          )}
                          {entry.isLive && (
                            <span className="ml-1.5 inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-800">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                              진행중{' '}
                              {entry.progressTotal
                                ? `${entry.progressCurrent ?? 0}/${entry.progressTotal}`
                                : ''}
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] font-medium text-slate-500">
                          {theme.shortName} · 최고 {entry.maxCombo}콤보 · 보스 {entry.bossesDefeated}/3 ·
                          정독 {entry.focusRate}%
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-black ${
                          RANK_BADGE_STYLE[entry.rankGrade] || RANK_BADGE_STYLE.C
                        }`}
                      >
                        {entry.rankGrade}
                      </span>
                      <span className="font-mono text-sm font-black text-slate-900">
                        {entry.rp.toLocaleString()}
                        <span className="ml-0.5 text-[10px] font-semibold text-slate-400">RP</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Privacy & Sync Footer */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
        <span>
          ※ 리더보드는 집중 게임 점수(RP)만 표시하며, 실제 평가 점수는 공개되지 않습니다.
        </span>
        <span className="font-semibold text-slate-400">
          {source === 'sheets' ? '학급 실시간 시트 연동 중' : '로컬 기록 표시 중'}
        </span>
      </div>
    </div>
  );
}

interface GameLeaderboardModalProps {
  googleScriptUrl: string;
  accessCode: string;
  currentClassName?: string;
  currentStudentNumber?: string;
  currentLiveRp?: number;
  onClose: () => void;
}

export function GameLeaderboardModal({
  googleScriptUrl,
  accessCode,
  currentClassName,
  currentStudentNumber,
  currentLiveRp,
  onClose,
}: GameLeaderboardModalProps) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-game-pop flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-white/20 bg-white shadow-2xl"
      >
        {/* Header with Textbook Characters */}
        <div className="relative flex shrink-0 items-center justify-between overflow-hidden bg-gradient-to-r from-indigo-700 via-blue-700 to-cyan-600 px-5 py-4 text-white">
          <img
            src="images/game/bg_unit1_salt.webp"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
          />
          <div className="relative z-10 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border border-white/40 bg-white/90 p-1 shadow-md">
              <img
                src="images/game/char_trio.webp"
                alt="명예의 전당"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="text-[11px] font-bold text-cyan-100">5-2 과학 집중 탐험</p>
              <h2 className="font-arcade text-xl tracking-wide">명예의 전당 리더보드</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="relative z-10 rounded-xl bg-black/25 p-2 text-white transition hover:bg-black/40"
            aria-label="리더보드 닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
          <GameLeaderboardPanel
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCode}
            currentClassName={currentClassName}
            currentStudentNumber={currentStudentNumber}
            currentLiveRp={currentLiveRp}
          />
        </div>
      </div>
    </div>
  );
}
