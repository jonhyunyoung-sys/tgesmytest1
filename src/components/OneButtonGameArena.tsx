import { useMemo } from 'react';
import { Flame, Music, Rocket, Sparkles, Zap } from 'lucide-react';
import {
  GAME_THEMES,
  type GameThemeId,
  type QuestionOutcome,
} from '../lib/gamificationEngine';

interface OneButtonGameArenaProps {
  themeId: GameThemeId;
  unitNumber: number;
  stageIndex: number;
  totalStages: number;
  combo: number;
  correctCount: number;
  wrongCount: number;
  isFocusedReady: boolean;
  isStillRushing: boolean;
  currentOutcome: QuestionOutcome | null;
  actionSeq: number;
}

const UNIT_BACKDROPS: Record<number, string> = {
  1: 'images/game/bg_unit1_salt.webp',
  2: 'images/game/bg_unit2_dew.webp',
  3: 'images/game/bg_unit3_fire.webp',
};

const UNIT_OBSTACLES: Record<number, { icon: string; label: string }> = {
  1: { icon: '🪨', label: '자갈·모래 언덕' },
  2: { icon: '⛈️', label: '먹구름 장벽' },
  3: { icon: '🌋', label: '열에너지 함정' },
};

const UNIT_BLOCK_COLORS: Record<number, string> = {
  1: 'from-indigo-500 to-cyan-500 border-cyan-200',
  2: 'from-sky-500 to-emerald-500 border-emerald-200',
  3: 'from-amber-500 to-rose-500 border-amber-200',
};

export function OneButtonGameArena({
  themeId,
  unitNumber,
  stageIndex,
  totalStages,
  combo,
  correctCount,
  wrongCount,
  isFocusedReady,
  isStillRushing,
  currentOutcome,
  actionSeq,
}: OneButtonGameArenaProps) {
  const theme = GAME_THEMES[themeId];
  const unitBg = UNIT_BACKDROPS[unitNumber] ?? UNIT_BACKDROPS[1];
  const isSuccess = Boolean(currentOutcome && currentOutcome.isPositive && currentOutcome.kind !== 'correct_rushed');
  const isRushedOk = currentOutcome?.kind === 'correct_rushed';
  const isFail = Boolean(currentOutcome && currentOutcome.isCriticalLoss);
  const isFever = combo >= 3;

  const actionStatusBadge = useMemo(() => {
    if (!currentOutcome) {
      if (isFocusedReady) {
        return {
          text: `✨ 정독 완료! ${theme.actionVerb} 준비`,
          cls: 'bg-emerald-500/95 text-white',
        };
      }
      if (isStillRushing) {
        return {
          text: '📖 천천히 읽는 중... (성급히 누르면 불발 위험!)',
          cls: 'bg-amber-500/95 text-white',
        };
      }
      return {
        text: '🔍 핵심 단서 파악 중...',
        cls: 'bg-slate-900/75 text-white',
      };
    }

    if (isFail) {
      return {
        text: `❌ ${theme.failActionText}`,
        cls: 'bg-rose-600 text-white shadow-lg',
      };
    }
    if (isRushedOk) {
      return {
        text: '⚡ 너무 빨라 동작이 약했어요! 다음엔 정독해 보세요',
        cls: 'bg-amber-500 text-white',
      };
    }
    return {
      text: `🎉 ${theme.successActionText}`,
      cls: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-lg',
    };
  }, [currentOutcome, isFail, isRushedOk, isFocusedReady, isStillRushing, theme]);

  // ---------------- 1. RHYTHM SCIENCE STAGE ----------------
  if (themeId === 'rhythm') {
    const leadChar =
      unitNumber === 1
        ? 'images/game/char_girl.webp'
        : unitNumber === 2
          ? 'images/game/char_boy.webp'
          : 'images/game/char_penguin_fox.webp';
    const sideChar =
      unitNumber === 1
        ? 'images/game/char_sieve_girl.webp'
        : unitNumber === 2
          ? 'images/game/char_juice.webp'
          : 'images/game/char_stove_kid.webp';

    return (
      <div
        className={`relative overflow-hidden rounded-3xl border-2 shadow-lg transition-all ${
          isFail
            ? 'border-rose-400'
            : isFever
              ? 'border-fuchsia-400 shadow-fuchsia-200/60'
              : 'border-indigo-200'
        }`}
      >
        {/* Layered Textbook Scenic Stage Backdrop */}
        <div className="relative h-52 w-full overflow-hidden bg-slate-950 sm:h-56">
          <img
            src={unitBg}
            alt="교과서 단원 무대 배경"
            className={`absolute inset-0 h-full w-full object-cover transition-all duration-500 ${
              isFail ? 'scale-105 opacity-25 grayscale' : 'opacity-45'
            }`}
          />
          <div
            className={`absolute inset-0 bg-gradient-to-b ${
              isFail
                ? 'from-rose-950/75 via-slate-950/65 to-slate-950/95'
                : isFever
                  ? 'from-fuchsia-900/55 via-purple-900/45 to-slate-950/90'
                  : 'from-indigo-950/55 via-slate-900/45 to-slate-950/90'
            }`}
          />

          {/* Stage Spotlights */}
          {!isFail && (
            <>
              <div className="pointer-events-none absolute -top-8 left-1/4 h-44 w-28 -rotate-12 bg-gradient-to-b from-fuchsia-400/35 to-transparent blur-md" />
              <div className="pointer-events-none absolute -top-8 right-1/4 h-44 w-28 rotate-12 bg-gradient-to-b from-cyan-300/35 to-transparent blur-md" />
            </>
          )}

          {/* Top Ribbon */}
          <div className="relative z-10 flex items-center justify-between px-4 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-[11px] font-extrabold text-fuchsia-200 backdrop-blur-xs">
              <Music className="h-3.5 w-3.5" />
              리듬 과학 스테이지 · BEAT {stageIndex + 1}/{totalStages}
            </span>
            <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${actionStatusBadge.cls}`}>
              {actionStatusBadge.text}
            </span>
          </div>

          {/* Live Equalizer Bars (frozen on Fail!) */}
          <div className="pointer-events-none absolute right-4 bottom-16 left-4 flex h-12 items-end justify-between gap-1.5 opacity-45">
            {Array.from({ length: 16 }, (_, idx) => (
              <div
                key={idx}
                className={`flex-1 rounded-t-full transition-colors ${
                  isFail
                    ? 'h-2 bg-rose-500/60'
                    : isFever
                      ? 'animate-arcade-eq bg-gradient-to-t from-fuchsia-500 to-amber-300'
                      : 'animate-arcade-eq bg-gradient-to-t from-indigo-500 to-cyan-300'
                }`}
                style={{
                  height: isFail ? '16%' : `${38 + ((idx * 19) % 58)}%`,
                  animationDelay: `${(idx % 5) * 0.11}s`,
                  animationDuration: isSuccess ? '0.32s' : '0.68s',
                }}
              />
            ))}
          </div>

          {/* Textbook Characters Performing on Stage */}
          <div className="relative z-10 flex h-28 items-end justify-center gap-5 px-4 pt-1 sm:gap-10">
            <img
              key={`side-${actionSeq}`}
              src={sideChar}
              alt="교과서 보조 캐릭터"
              className={`h-20 w-auto object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)] sm:h-24 ${
                isFail
                  ? 'animate-arcade-bonk opacity-65 grayscale'
                  : isSuccess
                    ? 'animate-arcade-dance'
                    : 'animate-arcade-bob'
              }`}
              style={{ animationDelay: '0.08s' }}
            />

            <div className="relative flex flex-col items-center">
              {isSuccess && (
                <div
                  key={`judge-ok-${actionSeq}`}
                  className="animate-game-pop mb-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 px-3 py-0.5 text-xs font-black text-slate-950 shadow-md"
                >
                  {currentOutcome?.wasFocused ? '✨ PERFECT BEAT!!' : '🎵 GREAT HIT!'}
                </div>
              )}
              {isFail && (
                <div
                  key={`judge-fail-${actionSeq}`}
                  className="animate-game-pop mb-1 rounded-full bg-rose-600 px-3 py-0.5 text-xs font-black text-white shadow-md"
                >
                  💫 MISS! 음 이탈
                </div>
              )}
              <img
                key={`lead-${actionSeq}`}
                src={leadChar}
                alt="교과서 주인공 캐릭터"
                className={`h-24 w-auto object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)] sm:h-28 ${
                  isFail
                    ? 'animate-arcade-bonk opacity-70 grayscale'
                    : isSuccess
                      ? 'animate-arcade-dance'
                      : 'animate-arcade-bob'
                }`}
              />
            </div>

            <img
              key={`bird-${actionSeq}`}
              src="images/game/char_bird.webp"
              alt="노래하는 새 캐릭터"
              className={`mb-4 h-14 w-auto object-contain drop-shadow-md sm:h-16 ${
                isFail
                  ? 'animate-arcade-bonk opacity-50'
                  : isSuccess
                    ? 'animate-arcade-dance'
                    : 'animate-arcade-bob'
              }`}
              style={{ animationDelay: '0.18s' }}
            />
          </div>

          {/* Bottom Rhythm Beat Track */}
          <div className="absolute right-0 bottom-0 left-0 z-10 flex h-13 items-center border-t border-white/15 bg-black/55 px-4 backdrop-blur-xs">
            <div className="relative h-8 w-full overflow-hidden rounded-full border border-white/20 bg-slate-900/80">
              {/* Target Hit Ring */}
              <div
                className={`absolute top-1/2 left-[14%] flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 font-black ${
                  isFail
                    ? 'border-rose-500 bg-rose-500/30 text-rose-200'
                    : isSuccess
                      ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_16px_#fbbf24]'
                      : isFocusedReady
                        ? 'border-emerald-400 bg-emerald-400/25 text-emerald-200 shadow-[0_0_12px_#34d399]'
                        : 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
                }`}
              >
                <span className="text-xs">♪</span>
                {isSuccess && (
                  <span
                    key={`ring-${actionSeq}`}
                    className="animate-arcade-ring pointer-events-none absolute inset-0 rounded-full border-2 border-amber-300"
                  />
                )}
              </div>

              {/* Gliding Science Beat Notes */}
              {!isFail &&
                ['🧪', '🎵', '⚡'].map((sym, idx) => (
                  <span
                    key={idx}
                    className="animate-arcade-note absolute top-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-400 to-cyan-400 text-xs shadow-sm"
                    style={{
                      animationDelay: `${idx * 0.8}s`,
                      animationDuration: isFever ? '1.8s' : '2.4s',
                    }}
                  >
                    {sym}
                  </span>
                ))}

              {isFail && (
                <div className="flex h-full items-center justify-center text-xs font-extrabold text-rose-300">
                  ⚡ 리듬이 끊어졌습니다! 다음 문항을 정확히 풀어 비트를 되살리세요!
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- 2. JUMP ADVENTURE STAGE ----------------
  if (themeId === 'jump') {
    const obstacle = UNIT_OBSTACLES[unitNumber] ?? UNIT_OBSTACLES[1];
    const progressPct = Math.min(100, Math.round(((stageIndex + (isSuccess ? 1 : 0)) / Math.max(1, totalStages)) * 100));
    const worldBg =
      unitNumber === 1
        ? 'images/game/bg_unit1_salt.webp'
        : unitNumber === 2
          ? 'images/textbook/u2_beach_day.webp'
          : 'images/textbook/u3_camping.webp';

    return (
      <div
        className={`relative overflow-hidden rounded-3xl border-2 shadow-lg transition-all ${
          isFail
            ? 'border-rose-400'
            : isFever
              ? 'border-emerald-400 shadow-emerald-200/60'
              : 'border-teal-200'
        }`}
      >
        <div className="relative h-52 w-full overflow-hidden bg-sky-900 sm:h-56">
          <img
            src={worldBg}
            alt="교과서 탐험 월드 배경"
            className={`absolute inset-0 h-full w-full object-cover transition-all duration-500 ${
              isFail ? 'opacity-45 grayscale' : 'opacity-85'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/20 to-slate-950/45" />

          {/* Top HUD */}
          <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-[11px] font-extrabold text-emerald-200 backdrop-blur-xs">
              <Zap className="h-3.5 w-3.5" />
              점프 어드벤처 · 이동 거리 {(correctCount * 50).toLocaleString()}m
            </span>
            <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${actionStatusBadge.cls}`}>
              {actionStatusBadge.text}
            </span>
          </div>

          {/* Flying textbook bird */}
          <img
            src="images/game/char_bird.webp"
            alt="길잡이 새"
            className="animate-arcade-bob pointer-events-none absolute top-11 right-8 z-10 h-11 w-auto object-contain opacity-90 drop-shadow-md"
          />

          {/* Track Scene */}
          <div className="relative z-10 flex h-32 items-end justify-between px-5 pb-3 sm:px-10">
            {/* Support Jeep behind */}
            <img
              src="images/game/char_jeep.webp"
              alt="탐험 지프"
              className="hidden h-18 w-auto object-contain opacity-90 drop-shadow-md sm:block"
            />

            {/* Main Jumping Character Duo */}
            <div className="relative flex flex-col items-center">
              {isSuccess && (
                <span
                  key={`jump-pop-${actionSeq}`}
                  className="animate-game-pop mb-1 rounded-full bg-emerald-400 px-2.5 py-0.5 text-[11px] font-black text-slate-950 shadow-sm"
                >
                  ⚡ SUPER JUMP!
                </span>
              )}
              {isFail && (
                <span
                  key={`bonk-pop-${actionSeq}`}
                  className="animate-game-pop mb-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-black text-white shadow-sm"
                >
                  💫 쿵! 점프 불발
                </span>
              )}
              <img
                key={`runner-${actionSeq}`}
                src="images/game/char_jump_duo.webp"
                alt="점프하는 교과서 주인공들"
                className={`h-22 w-auto object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.45)] sm:h-24 ${
                  isFail
                    ? 'animate-arcade-bonk grayscale'
                    : isSuccess
                      ? 'animate-arcade-jump'
                      : 'animate-arcade-bob'
                }`}
              />
            </div>

            {/* Obstacle ahead */}
            <div className="flex flex-col items-center">
              <div
                className={`flex h-14 w-14 items-center justify-center rounded-2xl border-2 text-2xl shadow-lg backdrop-blur-xs transition-all ${
                  isSuccess
                    ? 'scale-90 border-emerald-300/60 bg-emerald-500/30 opacity-60'
                    : isFail
                      ? 'scale-110 border-rose-400 bg-rose-600/60'
                      : 'border-white/40 bg-slate-900/55'
                }`}
              >
                {isSuccess ? '✅' : obstacle.icon}
              </div>
              <span className="mt-1 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white">
                {isSuccess ? '돌파 완료!' : obstacle.label}
              </span>
            </div>
          </div>

          {/* Ground Progress Track */}
          <div className="absolute right-0 bottom-0 left-0 z-10 border-t border-white/20 bg-slate-950/70 px-4 py-2">
            <div className="flex items-center gap-2 text-[10px] font-bold text-emerald-200">
              <span>START</span>
              <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 transition-all duration-500"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
              <span>🏁 {totalStages}단계</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- 3. SCIENCE TOWER STACK ----------------
  if (themeId === 'tower') {
    const towerFloors = Math.max(1, correctCount + 1);
    const visibleBlocks = Math.min(5, towerFloors);
    const skyBg =
      towerFloors >= 10
        ? 'images/textbook/u2_sat_clear.webp'
        : 'images/textbook/u2_clouds_sky.webp';

    return (
      <div
        className={`relative overflow-hidden rounded-3xl border-2 shadow-lg transition-all ${
          isFail
            ? 'border-rose-400'
            : isFever
              ? 'border-sky-400 shadow-sky-200/60'
              : 'border-blue-200'
        }`}
      >
        <div className="relative h-52 w-full overflow-hidden bg-sky-900 sm:h-56">
          <img
            src={skyBg}
            alt="과학 타워 하늘 배경"
            className={`absolute inset-0 h-full w-full object-cover transition-all duration-500 ${
              isFail ? 'opacity-40 grayscale' : 'opacity-85'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-sky-900/20 to-slate-950/45" />

          {/* Top HUD */}
          <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-[11px] font-extrabold text-sky-200 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5" />
              과학 타워 · 현재 높이 {towerFloors}층 (실수 {wrongCount}회)
            </span>
            <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${actionStatusBadge.cls}`}>
              {actionStatusBadge.text}
            </span>
          </div>

          {/* Side Textbook Cheerleaders */}
          <img
            key={`sieve-girl-${actionSeq}`}
            src="images/game/char_sieve_girl.webp"
            alt="체질하는 교과서 소녀"
            className={`absolute bottom-3 left-4 z-10 h-20 w-auto object-contain drop-shadow-md sm:left-8 sm:h-24 ${
              isSuccess ? 'animate-arcade-dance' : isFail ? 'animate-arcade-bonk' : 'animate-arcade-bob'
            }`}
          />
          <img
            key={`juice-char-${actionSeq}`}
            src="images/game/char_juice.webp"
            alt="교과서 주스 캐릭터"
            className={`absolute right-4 bottom-3 z-10 h-18 w-auto object-contain drop-shadow-md sm:right-8 sm:h-22 ${
              isSuccess ? 'animate-arcade-dance' : isFail ? 'animate-arcade-bonk' : 'animate-arcade-bob'
            }`}
            style={{ animationDelay: '0.15s' }}
          />

          {/* Center Swaying Crane + Stacking Tower */}
          <div className="relative z-10 flex h-40 flex-col items-center justify-end pb-3">
            {/* Crane carrying next block */}
            {!currentOutcome && (
              <div className="animate-arcade-sway mb-3 flex flex-col items-center">
                <img
                  src="images/game/char_sieve.webp"
                  alt="교과서 체 캐릭터"
                  className="h-9 w-auto object-contain drop-shadow-md"
                />
                <div
                  className={`mt-0.5 flex h-7 w-28 items-center justify-center rounded-lg border-2 bg-gradient-to-r text-[11px] font-black text-white shadow-md ${
                    UNIT_BLOCK_COLORS[unitNumber] ?? UNIT_BLOCK_COLORS[1]
                  }`}
                >
                  {towerFloors + 1}층 블록
                </div>
              </div>
            )}

            {/* Tumbling failed block */}
            {isFail && (
              <div
                key={`tumble-${actionSeq}`}
                className="animate-arcade-tumble mb-1 flex h-7 w-28 items-center justify-center rounded-lg border-2 border-rose-200 bg-rose-600 text-[11px] font-black text-white shadow-lg"
              >
                💥 미끄덩!
              </div>
            )}

            {/* Stacked Blocks */}
            <div className={`flex flex-col items-center gap-1 ${isFail ? 'animate-game-shake' : ''}`}>
              {Array.from({ length: visibleBlocks }, (_, idx) => {
                const floorNum = towerFloors - idx;
                const isNewest = idx === 0 && isSuccess;
                const colorIdx = ((floorNum - 1) % 3) + 1;
                return (
                  <div
                    key={`floor-${floorNum}-${isNewest ? actionSeq : 0}`}
                    className={`flex h-6 w-32 items-center justify-between rounded-lg border bg-gradient-to-r px-3 text-[10px] font-black text-white shadow-sm sm:w-40 ${
                      UNIT_BLOCK_COLORS[colorIdx]
                    } ${isNewest ? 'animate-arcade-drop ring-2 ring-amber-300' : ''}`}
                  >
                    <span>{floorNum}F</span>
                    <span>{floorNum === towerFloors && isSuccess ? '✨ STACK!' : 'SCIENCE LAB'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- 4. LAB ROCKET BOOSTER ----------------
  const altitudeKm = Math.max(0, correctCount * 12 - wrongCount * 6);
  const altitudePct = Math.min(100, Math.round((altitudeKm / 200) * 100));

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border-2 shadow-lg transition-all ${
        isFail
          ? 'border-rose-400'
          : isFever
            ? 'border-amber-400 shadow-amber-200/60'
            : 'border-orange-200'
      }`}
    >
      <div className="relative h-52 w-full overflow-hidden bg-slate-950 sm:h-56">
        <img
          src={altitudeKm >= 80 ? 'images/textbook/u2_sat_mixed.webp' : 'images/game/bg_unit3_fire.webp'}
          alt="열에너지 우주 발사 배경"
          className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ${
            isFail ? 'opacity-25 grayscale' : 'opacity-45'
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-indigo-950/50 to-orange-950/85" />

        {/* Falling Star Streaks */}
        {!isFail &&
          Array.from({ length: 10 }, (_, idx) => (
            <span
              key={idx}
              className="animate-arcade-star pointer-events-none absolute top-0 h-5 w-0.5 rounded-full bg-amber-200/75"
              style={{
                left: `${8 + idx * 9}%`,
                animationDelay: `${(idx % 5) * 0.32}s`,
                animationDuration: isSuccess ? '0.65s' : '1.7s',
              }}
            />
          ))}

        {/* Top HUD */}
        <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-extrabold text-amber-200 backdrop-blur-xs">
            <Rocket className="h-3.5 w-3.5" />
            고도 {altitudeKm} km / 200 km 우주정거장
          </span>
          <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${actionStatusBadge.cls}`}>
            {actionStatusBadge.text}
          </span>
        </div>

        {/* Side Textbook Props: Thermometer & Stove Kid */}
        <div className="absolute bottom-4 left-4 z-10 flex flex-col items-center sm:left-8">
          <img
            src="images/game/prop_thermometer.webp"
            alt="교과서 온도계"
            className={`h-16 w-auto object-contain drop-shadow-md sm:h-18 ${
              isSuccess ? 'scale-110 transition-transform' : ''
            }`}
          />
          <span className="mt-1 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-bold text-amber-200">
            열에너지 {isFail ? '급락!' : isFever ? 'MAX 🔥' : '충전 중'}
          </span>
        </div>

        <img
          key={`fuel-kid-${actionSeq}`}
          src="images/game/char_stove_kid.webp"
          alt="열에너지 연구원"
          className={`absolute right-4 bottom-3 z-10 hidden h-22 w-auto object-contain drop-shadow-md sm:right-8 sm:block ${
            isSuccess ? 'animate-arcade-dance' : isFail ? 'animate-arcade-bonk opacity-60' : 'animate-arcade-bob'
          }`}
        />

        {/* Center Rocket with Textbook Pilot Characters inside! */}
        <div className="relative z-10 flex h-36 flex-col items-center justify-center">
          <div
            key={`rocket-${actionSeq}`}
            className={`relative flex flex-col items-center ${
              isFail
                ? 'animate-arcade-stall'
                : isSuccess
                  ? 'animate-arcade-blast'
                  : 'animate-arcade-bob'
            }`}
          >
            {/* Rocket Capsule Body */}
            <div
              className={`relative flex items-center gap-1 rounded-t-[2.4rem] rounded-b-2xl border-2 px-4 pt-3 pb-2 shadow-xl ${
                isFail
                  ? 'border-rose-400 bg-gradient-to-b from-slate-700 to-slate-800'
                  : 'border-amber-300 bg-gradient-to-b from-white via-slate-100 to-slate-200'
              }`}
            >
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-sky-400 bg-sky-100 shadow-inner">
                <img
                  src="images/game/char_boy.webp"
                  alt="로켓 파일럿 소년"
                  className="h-12 w-auto object-contain"
                />
              </div>
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-amber-400 bg-amber-100 shadow-inner">
                <img
                  src="images/game/char_girl.webp"
                  alt="로켓 파일럿 소녀"
                  className="h-12 w-auto object-contain"
                />
              </div>
            </div>

            {/* Thruster Flame OR Smoke Stall */}
            {isFail ? (
              <div className="mt-1 flex items-center gap-1 rounded-full bg-slate-700/90 px-3 py-0.5 text-xs font-black text-slate-200">
                <span>💨 푸식... 엔진 불발!</span>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <Flame
                  className={`animate-arcade-flame ${
                    isSuccess
                      ? 'h-9 w-9 fill-amber-400 text-orange-500 drop-shadow-[0_0_12px_#f59e0b]'
                      : 'h-6 w-6 fill-amber-300 text-orange-400'
                  }`}
                />
                <Flame
                  className={`animate-arcade-flame ${
                    isSuccess
                      ? 'h-9 w-9 fill-cyan-300 text-amber-400 drop-shadow-[0_0_12px_#38bdf8]'
                      : 'h-6 w-6 fill-orange-400 text-rose-500'
                  }`}
                  style={{ animationDelay: '0.1s' }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Bottom Altitude Bar */}
        <div className="absolute right-0 bottom-0 left-0 z-10 border-t border-white/15 bg-black/55 px-4 py-1.5">
          <div className="flex items-center gap-2 text-[10px] font-bold text-amber-200">
            <span>발사대 0km</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-cyan-300 transition-all duration-500"
                style={{ width: `${Math.max(4, altitudePct)}%` }}
              />
            </div>
            <span>🛰️ 200km</span>
          </div>
        </div>
      </div>
    </div>
  );
}
