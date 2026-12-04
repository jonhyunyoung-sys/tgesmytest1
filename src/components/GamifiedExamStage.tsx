import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Send,
  Shield,
  ShieldOff,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import {
  BADGE_CATALOG,
  createInitialGameState,
  evaluateGameAnswer,
  GAME_THEMES,
  getComboMultiplier,
  getComboTierLabel,
  getFocusTimingRules,
  getScientistRank,
  isUnitBossQuestion,
  MAX_SHIELD_CORES,
  UNIT_BOSSES,
  UNIT_THEMES,
  type GameBadge,
  type GameSessionState,
  type GameThemeId,
  type QuestionOutcome,
} from '../lib/gamificationEngine';
import { gameSound } from '../lib/soundEffects';
import type { Question, Submission } from '../types';
import { OneButtonGameArena } from './OneButtonGameArena';

function useAnimatedNumber(target: number, durationMs = 460): number {
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === target) return;

    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startVal + (target - startVal) * eased);
      setDisplay(current);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameId);
      fromRef.current = target;
    };
  }, [target, durationMs]);

  return display;
}

const CONFETTI_COLORS = [
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#ec4899',
  '#8b5cf6',
  '#06b6d4',
];

function ConfettiBurst({ burstKey }: { burstKey: number }) {
  const particles = useMemo(() => {
    if (burstKey === 0) return [];
    return Array.from({ length: 28 }, (_, idx) => {
      const spreadX = ((idx % 14) - 6.5) * 26 + (idx % 2 === 0 ? 8 : -8);
      return {
        id: `${burstKey}-${idx}`,
        left: `${8 + ((idx * 37) % 84)}%`,
        delay: `${(idx % 7) * 0.035}s`,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
        spreadX: `${spreadX}px`,
        size: idx % 3 === 0 ? 11 : 7,
      };
    });
  }, [burstKey]);

  if (particles.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 h-60 overflow-hidden">
      {particles.map((p) => (
        <span
          key={p.id}
          className="animate-game-confetti absolute top-0 rounded-xs"
          style={
            {
              left: p.left,
              width: p.size,
              height: p.size * 1.4,
              backgroundColor: p.color,
              animationDelay: p.delay,
              '--confetti-x': p.spreadX,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

interface GamifiedExamStageProps {
  gameTheme: GameThemeId;
  className: string;
  studentNumber: string;
  studentName: string;
  presetTitle: string;
  questions: Question[];
  responses: Record<string, string | number>;
  setResponses: React.Dispatch<React.SetStateAction<Record<string, string | number>>>;
  submitting: boolean;
  onBlockedPaste: (e: React.ClipboardEvent) => void;
  onZoomImage: (img: { src: string; caption: string }) => void;
  onComplete: (finalGameState: GameSessionState) => void;
}

export function GamifiedExamStage({
  gameTheme,
  className,
  studentNumber,
  studentName,
  presetTitle,
  questions,
  responses,
  setResponses,
  submitting,
  onBlockedPaste,
  onZoomImage,
  onComplete,
}: GamifiedExamStageProps) {
  const [gameState, setGameState] = useState<GameSessionState>(() => createInitialGameState());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [currentOutcome, setCurrentOutcome] = useState<QuestionOutcome | null>(null);
  const [actionSeq, setActionSeq] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [dangerFlashKey, setDangerFlashKey] = useState(0);
  const [confettiKey, setConfettiKey] = useState(0);
  const [confidenceBoost, setConfidenceBoost] = useState(false);
  const [useShieldGuard, setUseShieldGuard] = useState(false);
  const [useDoubleSurge, setUseDoubleSurge] = useState(false);
  const [floatingPopup, setFloatingPopup] = useState<{
    key: number;
    text: string;
    subtext?: string;
    tone: 'positive' | 'negative' | 'shield';
  } | null>(null);
  const [badgeToast, setBadgeToast] = useState<GameBadge | null>(null);

  const questionStartRef = useRef<number>(Date.now());
  const focusChimePlayedRef = useRef<boolean>(false);

  const currentQuestion = questions[currentIndex];
  const isBossStage = useMemo(
    () => isUnitBossQuestion(questions, currentIndex),
    [questions, currentIndex]
  );
  const animatedRp = useAnimatedNumber(gameState.rp);

  const timingRules = useMemo(
    () =>
      currentQuestion
        ? getFocusTimingRules(currentQuestion.type)
        : { rushSeconds: 4, focusSeconds: 6 },
    [currentQuestion]
  );

  // Reset per-question timer & armed power-ups on index change
  useEffect(() => {
    questionStartRef.current = Date.now();
    focusChimePlayedRef.current = false;
    setElapsedMs(0);
    setCurrentOutcome(null);
    setConfidenceBoost(false);
    setUseShieldGuard(false);
    setUseDoubleSurge(false);
    if (isUnitBossQuestion(questions, currentIndex)) {
      gameSound.playBossIntro();
    }
  }, [currentIndex, questions]);

  // Smooth focus meter tick while question is unlocked
  useEffect(() => {
    if (currentOutcome) return;
    const id = window.setInterval(() => {
      const nextMs = Date.now() - questionStartRef.current;
      setElapsedMs(nextMs);
      if (!focusChimePlayedRef.current && nextMs >= timingRules.focusSeconds * 1000) {
        focusChimePlayedRef.current = true;
        gameSound.playFocusReady();
      }
    }, 150);
    return () => window.clearInterval(id);
  }, [currentOutcome, timingRules.focusSeconds]);

  // Auto-hide badge toast
  useEffect(() => {
    if (!badgeToast) return;
    const timer = window.setTimeout(() => setBadgeToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [badgeToast]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameSound.setMuted(next);
  };

  if (!currentQuestion) return null;

  const theme = UNIT_THEMES[currentQuestion.unitNumber] ?? UNIT_THEMES[1];
  const arcadeTheme = GAME_THEMES[gameTheme];
  const bossInfo = isBossStage
    ? (UNIT_BOSSES[currentQuestion.unitNumber] ?? UNIT_BOSSES[1])
    : null;

  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const focusPercent = Math.min(
    100,
    Math.round((elapsedMs / (timingRules.focusSeconds * 1000)) * 100)
  );
  const isFocusedReady = elapsedMs >= timingRules.focusSeconds * 1000;
  const isStillRushing = elapsedMs < timingRules.rushSeconds * 1000;

  const currentVal = responses[currentQuestion.id];
  const hasAnswer =
    typeof currentVal === 'number' ||
    (typeof currentVal === 'string' && currentVal.trim().length > 0);

  // Live risk/reward preview including Confidence Boost, Double Surge, Boss Bonus, and Shield Guard!
  const nextPotentialMultiplier = getComboMultiplier(gameState.combo + 1);
  const basePreviewGain =
    currentQuestion.type === 'descriptive'
      ? Math.round(180 * nextPotentialMultiplier) + (isFocusedReady ? 60 : 0)
      : isStillRushing
        ? 40
        : Math.round(150 * nextPotentialMultiplier) + (isFocusedReady ? 50 : 0);

  const boostedPreviewGain =
    !isStillRushing
      ? Math.round(
          basePreviewGain *
            (confidenceBoost && isFocusedReady ? 1.6 : 1) *
            (useDoubleSurge ? 2 : 1)
        ) + (bossInfo ? bossInfo.rewardRp : 0)
      : 40;

  const previewLoss = useShieldGuard
    ? 0
    : Math.min(
        gameState.rp,
        Math.max(
          confidenceBoost && isFocusedReady ? 550 : isStillRushing ? 450 : 350,
          Math.round(
            gameState.rp *
              (confidenceBoost && isFocusedReady ? 0.55 : isStillRushing ? 0.45 : 0.35)
          )
        )
      );

  const handleLockAnswer = () => {
    if (!hasAnswer || currentOutcome) return;

    const exactSeconds = Math.max(1, Math.round((Date.now() - questionStartRef.current) / 1000));
    const answeredIdsAfterThis = new Set<string>(Object.keys(gameState.outcomes));
    answeredIdsAfterThis.add(currentQuestion.id);

    const { nextState, outcome } = evaluateGameAnswer({
      state: gameState,
      question: currentQuestion,
      response: currentVal ?? null,
      elapsedSeconds: exactSeconds,
      allQuestions: questions,
      answeredIdsAfterThis,
      isBossStage,
      confidenceBoost: confidenceBoost && isFocusedReady,
      useShieldGuard,
      useDoubleSurge,
    });

    setGameState(nextState);
    setCurrentOutcome(outcome);
    setActionSeq((s) => s + 1);

    if (outcome.shieldBlocked) {
      gameSound.playShieldBlock();
      setFloatingPopup({
        key: Date.now(),
        text: '🛡️ 방패 방어!',
        subtext: '점수 손실 0 · 콤보 보호 완료',
        tone: 'shield',
      });
    } else if (outcome.isCriticalLoss) {
      const severe =
        outcome.kind === 'wrong_rushed' ||
        outcome.kind === 'nonsense_penalty' ||
        Boolean(outcome.usedConfidenceBoost);
      gameSound.playThemeActionFail(gameTheme, severe);
      setShakeKey((k) => k + 1);
      setDangerFlashKey((k) => k + 1);
      setFloatingPopup({
        key: Date.now(),
        text: `${outcome.rpDelta} RP`,
        subtext: outcome.usedConfidenceBoost
          ? '확신 부스트 역풍 (-55%)'
          : outcome.prevCombo >= 2
            ? `${outcome.prevCombo}연속 콤보 붕괴!`
            : '치명적 점수 손실!',
        tone: 'negative',
      });
    } else if (outcome.kind === 'correct_rushed') {
      gameSound.playRushWarning();
      setFloatingPopup({
        key: Date.now(),
        text: `+${outcome.rpDelta} RP`,
        subtext: '정독하면 3배 이상 획득!',
        tone: 'positive',
      });
    } else {
      if (outcome.bossDefeated) {
        gameSound.playBossDefeat();
        setConfettiKey((k) => k + 1);
      } else {
        gameSound.playThemeActionSuccess(gameTheme, outcome.newCombo);
        if (outcome.newCombo >= 3 || outcome.unitCleared || outcome.usedConfidenceBoost) {
          setConfettiKey((k) => k + 1);
        }
      }
      if (outcome.unitCleared && !outcome.bossDefeated) {
        window.setTimeout(() => gameSound.playUnitClear(), 260);
      }
      setFloatingPopup({
        key: Date.now(),
        text: `+${outcome.rpDelta} RP`,
        subtext: outcome.bossDefeated
          ? '👑 단원 보스 격파 보너스!'
          : outcome.usedDoubleSurge
            ? '⚡ 2배 피버 폭발!'
            : outcome.usedConfidenceBoost
              ? '🔥 확신 부스트 ×1.6 대성공!'
              : outcome.newCombo >= 3
                ? `${outcome.newCombo}연속 콤보 (×${outcome.multiplier})`
                : outcome.wasFocused
                  ? '정독 집중 보너스 적용!'
                  : '정확한 탐구!',
        tone: 'positive',
      });
    }

    if (outcome.newlyUnlockedBadges.length > 0) {
      window.setTimeout(() => gameSound.playBadge(), 420);
      setBadgeToast(outcome.newlyUnlockedBadges[0]);
    }
  };

  const isLastQuestion = currentIndex === questions.length - 1;

  const handleNextOrFinish = () => {
    if (isLastQuestion) {
      gameSound.playVictory();
      onComplete(gameState);
    } else {
      setCurrentIndex((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const isFever = gameState.combo >= 3;

  return (
    <div
      className="relative mx-auto max-w-3xl overflow-hidden rounded-[2rem] bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 p-3 shadow-2xl sm:p-5"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Subtle Studio Ambient Glows */}
      <div className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-12 h-72 w-72 rounded-full bg-amber-500/15 blur-3xl" />

      {/* Red danger flash overlay on critical miss */}
      {dangerFlashKey > 0 && (
        <div
          key={dangerFlashKey}
          className="animate-game-danger-flash pointer-events-none fixed inset-0 z-40 bg-radial from-transparent via-rose-500/20 to-rose-600/55"
        />
      )}

      {/* Confetti overlay */}
      <ConfettiBurst burstKey={confettiKey} />

      {/* Badge unlocked floating toast */}
      {badgeToast && (
        <div className="animate-game-pop fixed top-20 right-4 z-50 flex max-w-xs items-center gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-3 shadow-2xl">
          <span className="text-3xl">{badgeToast.icon}</span>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold tracking-wide text-amber-700">
              🏅 새 업적 배지 획득!
            </p>
            <p className="font-arcade text-base text-slate-900">{badgeToast.title}</p>
            <p className="text-[11px] leading-snug text-slate-600">{badgeToast.description}</p>
          </div>
        </div>
      )}

      <div className="relative z-10 space-y-4">
        {/* Top Glass Studio HUD */}
        <div
          className={`sticky top-16 z-20 overflow-hidden rounded-2xl border bg-slate-900/90 text-white shadow-xl backdrop-blur-md transition-all ${
            isBossStage && !currentOutcome
              ? 'border-rose-400/80'
              : isFever
                ? 'animate-game-fever border-amber-400'
                : 'border-white/15'
          }`}
        >
          {/* Unit ribbon */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r ${
              isBossStage && bossInfo ? bossInfo.gradient : theme.gradient
            } px-4 py-2 text-white`}
          >
            <div className="flex items-center gap-2 text-xs font-extrabold sm:text-sm">
              <span>{isBossStage ? '👑' : theme.emoji}</span>
              <span className="font-arcade tracking-wide">
                {isBossStage && bossInfo ? `BOSS · ${bossInfo.name}` : theme.labName}
              </span>
              <span className="hidden rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-semibold sm:inline">
                {className} {studentNumber}번 {studentName}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-black/30 px-2.5 py-0.5 font-mono text-xs font-black">
                STAGE {currentIndex + 1}/{questions.length}
              </span>
              <button
                type="button"
                onClick={toggleMute}
                title={muted ? '효과음 켜기' : '효과음 끄기'}
                className="rounded-lg bg-white/20 p-1.5 text-white transition hover:bg-white/30"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Metrics Row */}
          <div className="grid grid-cols-3 items-center gap-2 px-4 py-3">
            {/* RP Odometer */}
            <div className="flex flex-col">
              <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                탐구 에너지 (RP)
              </span>
              <div className="flex items-baseline gap-1">
                <span
                  className={`font-mono text-2xl font-black tracking-tight sm:text-3xl ${
                    currentOutcome?.isCriticalLoss
                      ? 'text-rose-400'
                      : isFever
                        ? 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                        : 'text-white'
                  }`}
                >
                  {animatedRp.toLocaleString()}
                </span>
                <span className="text-xs font-bold text-slate-400">RP</span>
              </div>
            </div>

            {/* Combo Pill */}
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-bold text-slate-400">연속 집중 콤보</span>
              <div
                className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-black transition-all sm:text-sm ${
                  gameState.combo >= 5
                    ? 'bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 shadow-[0_0_14px_rgba(245,158,11,0.6)]'
                    : gameState.combo >= 3
                      ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/60'
                      : gameState.combo >= 1
                        ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/40'
                        : 'bg-white/10 text-slate-400'
                }`}
              >
                <Flame className={`h-3.5 w-3.5 ${gameState.combo >= 3 ? 'animate-bounce' : ''}`} />
                <span>{gameState.combo}연속</span>
                <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">
                  ×{getComboMultiplier(Math.max(1, gameState.combo))}
                </span>
              </div>
            </div>

            {/* Energy Cores */}
            <div className="flex flex-col items-end">
              <span className="text-[10px] font-bold text-slate-400">집중 코어</span>
              <div className="mt-1 flex items-center gap-1">
                {Array.from({ length: MAX_SHIELD_CORES }, (_, i) => {
                  const intact = i < gameState.shields;
                  return intact ? (
                    <Shield
                      key={i}
                      className="h-5 w-5 fill-emerald-400 text-emerald-300 drop-shadow-[0_0_6px_rgba(52,211,153,0.6)]"
                    />
                  ) : (
                    <ShieldOff key={i} className="h-5 w-5 text-slate-600" />
                  );
                })}
              </div>
              <span className="mt-0.5 text-[10px] font-semibold text-slate-400">
                {getComboTierLabel(gameState.combo)}
              </span>
            </div>
          </div>

          {/* 20-dot Mission Map with Boss Crown markers */}
          <div className="border-t border-white/10 bg-black/35 px-4 py-2">
            <div className="flex items-center gap-1">
              {questions.map((q, idx) => {
                const out = gameState.outcomes[q.id];
                const isCurrent = idx === currentIndex;
                const isBoss = isUnitBossQuestion(questions, idx);
                let colorClass = isBoss ? 'bg-rose-400/40 ring-1 ring-amber-300/60' : 'bg-white/15';
                if (out) {
                  if (out.shieldBlocked) colorClass = 'bg-cyan-400';
                  else if (out.isCriticalLoss) colorClass = 'bg-rose-500';
                  else if (out.kind === 'correct_rushed') colorClass = 'bg-amber-400';
                  else colorClass = isBoss ? 'bg-amber-300' : 'bg-emerald-400';
                } else if (isCurrent) {
                  colorClass = isBoss
                    ? 'bg-amber-400 ring-2 ring-rose-400'
                    : 'bg-sky-400 ring-2 ring-sky-200';
                }
                return (
                  <div
                    key={q.id}
                    title={`문항 ${idx + 1} (${getUnitTitle(q.unitNumber)})${isBoss ? ' · 보스전' : ''}`}
                    className={`h-2 flex-1 rounded-full transition-all ${colorClass}`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* 60fps Canvas + Textbook Character Interactive Arena */}
        <OneButtonGameArena
          themeId={gameTheme}
          unitNumber={currentQuestion.unitNumber}
          stageIndex={currentIndex}
          totalStages={questions.length}
          combo={gameState.combo}
          correctCount={gameState.correctCount}
          wrongCount={gameState.wrongCount}
          isBossStage={isBossStage}
          confidenceBoost={confidenceBoost && isFocusedReady}
          useShieldGuard={useShieldGuard}
          useDoubleSurge={useDoubleSurge}
          isFocusedReady={isFocusedReady}
          isStillRushing={isStillRushing}
          currentOutcome={currentOutcome}
          actionSeq={actionSeq}
        />

        {/* Glossy High-Contrast Question Card */}
        <div className="relative">
          {floatingPopup && (
            <div
              key={floatingPopup.key}
              className={`animate-game-float pointer-events-none absolute top-4 left-1/2 z-30 flex flex-col items-center rounded-2xl px-6 py-3 text-center shadow-2xl ${
                floatingPopup.tone === 'shield'
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                  : floatingPopup.tone === 'positive'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white'
                    : 'bg-gradient-to-r from-rose-600 to-red-600 text-white'
              }`}
            >
              <span className="font-arcade text-2xl tracking-tight sm:text-3xl">
                {floatingPopup.text}
              </span>
              {floatingPopup.subtext && (
                <span className="text-[11px] font-bold opacity-95">{floatingPopup.subtext}</span>
              )}
            </div>
          )}

          <article
            key={`${currentQuestion.id}-${shakeKey}`}
            onCopy={(e) => e.preventDefault()}
            className={`select-none rounded-3xl border-2 bg-white p-5 shadow-2xl transition-colors sm:p-7 ${
              shakeKey > 0 && currentOutcome?.isCriticalLoss
                ? 'animate-game-shake border-rose-500'
                : currentOutcome?.shieldBlocked
                  ? 'border-cyan-400'
                  : currentOutcome?.isPositive
                    ? 'border-emerald-400'
                    : isBossStage
                      ? 'border-rose-300'
                      : isFever
                        ? 'border-amber-300'
                        : 'border-white/80'
            }`}
          >
            {/* Focus Reading Meter */}
            {!currentOutcome && (
              <div
                className={`mb-4 rounded-2xl border px-4 py-2.5 transition-colors ${
                  isFocusedReady
                    ? 'border-emerald-200 bg-emerald-50/90'
                    : isStillRushing
                      ? 'border-amber-200 bg-amber-50/80'
                      : 'border-blue-200 bg-blue-50/80'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold">
                  <span
                    className={
                      isFocusedReady
                        ? 'text-emerald-800'
                        : isStillRushing
                          ? 'text-amber-900'
                          : 'text-blue-800'
                    }
                  >
                    {isFocusedReady
                      ? '✨ 정독 집중 완료! (+50 RP · 확신 부스트 해금됨!)'
                      : isStillRushing
                        ? '📖 문제를 끝까지 정독하세요! (성급히 찍으면 치명적 점수 손실!)'
                        : `🔍 핵심 단서 확인 중... (${Math.max(1, timingRules.focusSeconds - elapsedSeconds)}초 뒤 정독 보너스)`}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] font-black text-slate-500">
                    {focusPercent}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      isFocusedReady
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                        : isStillRushing
                          ? 'bg-gradient-to-r from-amber-400 to-orange-400'
                          : 'bg-gradient-to-r from-blue-500 to-cyan-400'
                    }`}
                    style={{ width: `${focusPercent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Question Header */}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span
                className={`rounded-xl px-3 py-1 font-mono text-xs font-black text-white ${
                  isBossStage
                    ? 'bg-gradient-to-r from-rose-600 to-amber-500'
                    : 'bg-slate-900'
                }`}
              >
                {isBossStage ? `👑 BOSS Q${currentIndex + 1}` : `Q${currentIndex + 1}`}
              </span>
              <span
                className={`rounded-xl px-2.5 py-1 text-xs font-bold ${theme.badgeBg} ${theme.badgeText}`}
              >
                {getUnitTitle(currentQuestion.unitNumber)}
              </span>
              <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {currentQuestion.type === 'multiple_choice'
                  ? '객관식'
                  : currentQuestion.type === 'true_false'
                    ? 'O/X 퀴즈'
                    : currentQuestion.type === 'short_answer'
                      ? '단답형'
                      : '서술형 탐구'}
              </span>
              <span className="ml-auto text-xs font-medium text-slate-400">
                배점 {currentQuestion.points}점
              </span>
            </div>

            {/* Prompt */}
            <h3 className="mb-5 text-lg leading-relaxed font-extrabold text-slate-900 sm:text-xl">
              {currentQuestion.prompt}
            </h3>

            {/* Textbook Illustration */}
            {currentQuestion.image && (
              <div className="mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80">
                <button
                  type="button"
                  onClick={() =>
                    onZoomImage({
                      src: currentQuestion.image!,
                      caption:
                        currentQuestion.imageCaption ||
                        `문항 ${currentIndex + 1} 교과서 참고 자료`,
                    })
                  }
                  className="group relative flex w-full flex-col items-center p-3 text-left transition hover:bg-slate-100/70"
                >
                  <img
                    src={currentQuestion.image}
                    alt={currentQuestion.imageCaption || `문항 ${currentIndex + 1} 참고 자료`}
                    className="max-h-60 rounded-xl bg-white object-contain shadow-2xs transition group-hover:scale-[1.01]"
                  />
                  <div className="mt-2 flex w-full items-center justify-between px-1 text-[11px] text-slate-500">
                    <span className="font-medium text-slate-600">
                      {currentQuestion.imageCaption || '교과서 참고 자료'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-semibold text-blue-600 shadow-2xs">
                      <ZoomIn className="h-3 w-3" />
                      크게 보기
                    </span>
                  </div>
                </button>
              </div>
            )}

            {/* 3D Tactile Answer Choices */}
            {currentQuestion.type === 'multiple_choice' && currentQuestion.choices && (
              <div className="space-y-3">
                {currentQuestion.choices.map((choice, cIdx) => {
                  const selected = currentVal === cIdx;
                  const isCorrectChoice = currentOutcome && currentQuestion.answer === cIdx;
                  const isWrongSelected =
                    currentOutcome && selected && currentQuestion.answer !== cIdx;

                  let btnStyle =
                    'border-slate-200 border-b-slate-300 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50/40';
                  if (isCorrectChoice) {
                    btnStyle =
                      'border-emerald-500 border-b-emerald-600 bg-emerald-50 font-bold text-emerald-950 ring-2 ring-emerald-200';
                  } else if (isWrongSelected) {
                    btnStyle =
                      'border-rose-500 border-b-rose-600 bg-rose-50 font-bold text-rose-950 ring-2 ring-rose-200';
                  } else if (selected) {
                    btnStyle =
                      'border-blue-600 border-b-blue-800 bg-blue-50 font-bold text-blue-950 ring-2 ring-blue-200';
                  }

                  return (
                    <button
                      key={cIdx}
                      type="button"
                      disabled={Boolean(currentOutcome)}
                      onClick={() => {
                        gameSound.playSelect();
                        setResponses((prev) => ({ ...prev, [currentQuestion.id]: cIdx }));
                      }}
                      className={`arcade-btn-3d flex w-full items-center gap-3.5 rounded-2xl border-2 border-b-4 px-4 py-3.5 text-left text-sm disabled:cursor-default sm:text-base ${btnStyle}`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black shadow-2xs ${
                          isCorrectChoice
                            ? 'bg-emerald-600 text-white'
                            : isWrongSelected
                              ? 'bg-rose-600 text-white'
                              : selected
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {cIdx + 1}
                      </span>
                      <span className="flex-1 leading-snug">{choice}</span>
                      {isCorrectChoice && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      )}
                      {isWrongSelected && <XCircle className="h-5 w-5 shrink-0 text-rose-600" />}
                    </button>
                  );
                })}
              </div>
            )}

            {currentQuestion.type === 'true_false' && currentQuestion.choices && (
              <div className="grid grid-cols-2 gap-4">
                {currentQuestion.choices.map((choice, cIdx) => {
                  const selected = currentVal === cIdx;
                  const isCorrectChoice = currentOutcome && currentQuestion.answer === cIdx;
                  const isWrongSelected =
                    currentOutcome && selected && currentQuestion.answer !== cIdx;

                  let btnStyle =
                    'border-slate-200 border-b-slate-300 bg-white text-slate-700 hover:bg-slate-50';
                  if (isCorrectChoice) {
                    btnStyle =
                      'border-emerald-500 border-b-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200';
                  } else if (isWrongSelected) {
                    btnStyle =
                      'border-rose-500 border-b-rose-600 bg-rose-50 text-rose-800 ring-2 ring-rose-200';
                  } else if (selected) {
                    btnStyle =
                      cIdx === 0
                        ? 'border-blue-600 border-b-blue-800 bg-blue-50 text-blue-800 ring-2 ring-blue-200'
                        : 'border-rose-600 border-b-rose-800 bg-rose-50 text-rose-800 ring-2 ring-rose-200';
                  }

                  return (
                    <button
                      key={cIdx}
                      type="button"
                      disabled={Boolean(currentOutcome)}
                      onClick={() => {
                        gameSound.playSelect();
                        setResponses((prev) => ({ ...prev, [currentQuestion.id]: cIdx }));
                      }}
                      className={`arcade-btn-3d font-arcade rounded-2xl border-2 border-b-4 px-4 py-6 text-center text-2xl disabled:cursor-default ${btnStyle}`}
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
            )}

            {currentQuestion.type === 'short_answer' && (
              <div className="space-y-2">
                <input
                  type="text"
                  disabled={Boolean(currentOutcome)}
                  value={String(currentVal ?? '')}
                  onPaste={onBlockedPaste}
                  onDrop={(e) => e.preventDefault()}
                  onChange={(e) =>
                    setResponses((prev) => ({ ...prev, [currentQuestion.id]: e.target.value }))
                  }
                  placeholder="정답을 직접 입력하세요"
                  className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3.5 text-base font-bold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-50"
                />
                {currentOutcome &&
                  !currentOutcome.isPositive &&
                  currentQuestion.acceptedAnswers?.[0] && (
                    <p className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
                      정답 예시: {currentQuestion.acceptedAnswers[0]}
                    </p>
                  )}
              </div>
            )}

            {currentQuestion.type === 'descriptive' && (
              <div className="space-y-2">
                <textarea
                  rows={4}
                  disabled={Boolean(currentOutcome)}
                  value={String(currentVal ?? '')}
                  onPaste={onBlockedPaste}
                  onDrop={(e) => e.preventDefault()}
                  onChange={(e) =>
                    setResponses((prev) => ({ ...prev, [currentQuestion.id]: e.target.value }))
                  }
                  placeholder="배운 과학 원리와 이유를 넣어 자신의 생각을 자세히 써 보세요."
                  className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3.5 text-sm leading-relaxed focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-50 sm:text-base"
                />
                {!currentOutcome && (
                  <p className="text-xs text-slate-500">
                    현재{' '}
                    <strong className="text-slate-800">
                      {String(currentVal ?? '').replace(/\s+/g, '').length}자
                    </strong>{' '}
                    작성 (과학 원리를 담아 15자 이상 작성하면 큰 탐구 보너스!)
                  </p>
                )}
              </div>
            )}

            {/* Strategic Power-Ups + Confidence Bet + One-Button Commit */}
            {!currentOutcome ? (
              <div className="mt-6 space-y-3 border-t border-slate-100 pt-5">
                {/* Strategic Power-Up Console (100% fair: only game RP/combo!) */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={!isFocusedReady}
                    onClick={() => {
                      const next = !confidenceBoost;
                      setConfidenceBoost(next);
                      gameSound.playBoostToggle(next);
                    }}
                    className={`arcade-btn-3d flex items-center justify-between gap-2 rounded-xl border-2 border-b-4 px-3 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      confidenceBoost && isFocusedReady
                        ? 'border-amber-500 border-b-orange-600 bg-gradient-to-r from-amber-50 to-orange-50 text-orange-900'
                        : 'border-slate-200 border-b-slate-300 bg-slate-50 text-slate-700 hover:bg-amber-50/50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Flame className="h-4 w-4 text-orange-500" />
                      확신 부스트
                    </span>
                    <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-black text-orange-700">
                      {!isFocusedReady ? '정독후' : confidenceBoost ? 'ON ×1.6' : '×1.6/-55%'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={gameState.shieldGuardCharges <= 0}
                    onClick={() => {
                      const next = !useShieldGuard;
                      setUseShieldGuard(next);
                      if (next) gameSound.playShieldActivate();
                      else gameSound.playBoostToggle(false);
                    }}
                    className={`arcade-btn-3d flex items-center justify-between gap-2 rounded-xl border-2 border-b-4 px-3 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      useShieldGuard
                        ? 'border-cyan-500 border-b-blue-600 bg-cyan-50 text-cyan-950'
                        : 'border-slate-200 border-b-slate-300 bg-slate-50 text-slate-700 hover:bg-cyan-50/50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Shield className="h-4 w-4 text-cyan-600" />
                      에너지 방패
                    </span>
                    <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-black text-cyan-800">
                      {useShieldGuard ? '가동 중' : `보유 ${gameState.shieldGuardCharges}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={gameState.doubleSurgeCharges <= 0 || isStillRushing}
                    onClick={() => {
                      const next = !useDoubleSurge;
                      setUseDoubleSurge(next);
                      gameSound.playBoostToggle(next);
                    }}
                    className={`arcade-btn-3d flex items-center justify-between gap-2 rounded-xl border-2 border-b-4 px-3 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      useDoubleSurge
                        ? 'border-violet-500 border-b-purple-700 bg-violet-50 text-violet-950'
                        : 'border-slate-200 border-b-slate-300 bg-slate-50 text-slate-700 hover:bg-violet-50/50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Zap className="h-4 w-4 text-violet-600" />
                      2배 피버권
                    </span>
                    <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-black text-violet-800">
                      {useDoubleSurge ? 'ON ×2' : `보유 ${gameState.doubleSurgeCharges}`}
                    </span>
                  </button>
                </div>

                {/* Live Stakes Summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-100/90 px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-1.5 font-extrabold text-emerald-700">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      성공 시 +{boostedPreviewGain.toLocaleString()} RP
                      {bossInfo ? ' (보스 보너스 포함!)' : ''}
                    </span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 font-extrabold ${
                      useShieldGuard ? 'text-cyan-700' : 'text-rose-600'
                    }`}
                  >
                    {useShieldGuard ? (
                      <>
                        <Shield className="h-3.5 w-3.5" />
                        <span>오답 시 방패 방어 (0 RP 손실)</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>
                          실패 시 -{previewLoss.toLocaleString()} RP
                          {gameState.combo >= 1 ? ` & ${gameState.combo}콤보 초기화` : ''}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Chunky 3D One-Button Arcade Trigger */}
                <button
                  type="button"
                  disabled={!hasAnswer}
                  onClick={handleLockAnswer}
                  className={`arcade-btn-3d font-arcade inline-flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 py-4 text-lg tracking-wide text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-45 ${
                    !hasAnswer
                      ? 'border-slate-500 bg-slate-400'
                      : isStillRushing
                        ? 'border-amber-700 bg-amber-500 hover:bg-amber-600'
                        : isBossStage
                          ? 'border-rose-800 bg-gradient-to-r from-rose-600 via-orange-500 to-amber-500 hover:brightness-110'
                          : `border-black/30 bg-gradient-to-r ${arcadeTheme.accentGradient} hover:brightness-110`
                  }`}
                >
                  {isBossStage ? <Crown className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                  {!hasAnswer
                    ? '답을 선택하거나 입력해 주세요'
                    : isStillRushing
                      ? `조금만 더 읽어볼까요? 그래도 ${arcadeTheme.actionVerb}`
                      : isBossStage
                        ? `👑 보스 격파 · ${arcadeTheme.actionVerb}`
                        : `정답 확정 · ${arcadeTheme.actionVerb}`}
                </button>
                <p className="text-center text-[11px] text-slate-400">
                  ※ 확정 후에는 답을 바꿀 수 없습니다 · 3연속 시 ⚡2배 피버권, 5연속 시 🛡️방패 충전 ({presetTitle})
                </p>
              </div>
            ) : (
              <div className="animate-game-pop mt-6 space-y-4 border-t border-slate-100 pt-5">
                {/* Result Card */}
                <div
                  className={`rounded-2xl border-2 p-4 ${
                    currentOutcome.shieldBlocked
                      ? 'border-cyan-300 bg-cyan-50'
                      : currentOutcome.isCriticalLoss
                        ? 'border-rose-300 bg-rose-50'
                        : currentOutcome.kind === 'correct_rushed'
                          ? 'border-amber-300 bg-amber-50'
                          : 'border-emerald-300 bg-emerald-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4
                      className={`font-arcade text-lg ${
                        currentOutcome.shieldBlocked
                          ? 'text-cyan-900'
                          : currentOutcome.isCriticalLoss
                            ? 'text-rose-800'
                            : currentOutcome.kind === 'correct_rushed'
                              ? 'text-amber-900'
                              : 'text-emerald-900'
                      }`}
                    >
                      {currentOutcome.headline}
                    </h4>
                    <span
                      className={`rounded-full px-3.5 py-1 font-mono text-sm font-black ${
                        currentOutcome.shieldBlocked
                          ? 'bg-cyan-600 text-white'
                          : currentOutcome.rpDelta >= 0
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-600 text-white'
                      }`}
                    >
                      {currentOutcome.shieldBlocked
                        ? '🛡️ 0 RP'
                        : currentOutcome.rpDelta >= 0
                          ? `+${currentOutcome.rpDelta.toLocaleString()} RP`
                          : `${currentOutcome.rpDelta.toLocaleString()} RP`}
                    </span>
                  </div>
                  <p
                    className={`mt-1.5 text-xs leading-relaxed font-medium sm:text-sm ${
                      currentOutcome.shieldBlocked
                        ? 'text-cyan-900'
                        : currentOutcome.isCriticalLoss
                          ? 'text-rose-800'
                          : currentOutcome.kind === 'correct_rushed'
                            ? 'text-amber-900'
                            : 'text-emerald-800'
                    }`}
                  >
                    {currentOutcome.detail}
                  </p>

                  {currentOutcome.isPositive && currentOutcome.kind !== 'correct_rushed' && (
                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
                      <span className="rounded-lg bg-white/90 px-2.5 py-1 text-emerald-800">
                        기본 {currentOutcome.baseRp} × {currentOutcome.multiplier}
                      </span>
                      {currentOutcome.focusBonus > 0 && (
                        <span className="rounded-lg bg-white/90 px-2.5 py-1 text-blue-700">
                          ✨ 정독 +{currentOutcome.focusBonus}
                        </span>
                      )}
                      {currentOutcome.usedConfidenceBoost && (
                        <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-orange-800">
                          🔥 확신 부스트 ×1.6
                        </span>
                      )}
                      {currentOutcome.usedDoubleSurge && (
                        <span className="rounded-lg bg-violet-100 px-2.5 py-1 text-violet-800">
                          ⚡ 2배 피버 ×2
                        </span>
                      )}
                      {currentOutcome.bossBonus ? (
                        <span className="rounded-lg bg-rose-100 px-2.5 py-1 text-rose-800">
                          👑 보스 격파 +{currentOutcome.bossBonus}
                        </span>
                      ) : null}
                      {currentOutcome.shieldDelta > 0 && (
                        <span className="rounded-lg bg-white/90 px-2.5 py-1 text-teal-700">
                          🛡️ 코어 +1 회복!
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Unit Clear Celebration */}
                {currentOutcome.unitCleared && (
                  <div className="flex items-center gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 px-4 py-3">
                    <Trophy className="h-7 w-7 shrink-0 text-amber-500" />
                    <div>
                      <p className="font-arcade text-sm text-amber-900">
                        🎉 {currentOutcome.unitCleared.unitNumber}단원 연구 미션 클리어!
                        {currentOutcome.unitCleared.perfect ? ' (💎 무결점 완벽 달성!)' : ''}
                      </p>
                      <p className="text-[11px] font-semibold text-amber-800">
                        단원 완수 보너스 +{currentOutcome.unitCleared.bonusRp} RP가 추가되었습니다!
                      </p>
                    </div>
                  </div>
                )}

                {/* Concise Science Learning Note */}
                {currentQuestion.explanation && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-700">
                    <span className="font-extrabold text-blue-700">🔬 과학 핵심 노트: </span>
                    {currentQuestion.explanation}
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleNextOrFinish}
                  className={`arcade-btn-3d font-arcade inline-flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 py-4 text-lg text-white shadow-lg disabled:opacity-60 ${
                    isLastQuestion
                      ? 'border-emerald-800 bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110'
                      : 'border-slate-950 bg-slate-900 hover:bg-slate-800'
                  }`}
                >
                  {isLastQuestion ? (
                    <>
                      <Send className="h-5 w-5" />
                      {submitting ? '제출하는 중...' : '최종 제출하고 탐험 카드 받기 🏆'}
                    </>
                  ) : (
                    <>
                      <span>
                        다음 스테이지로 ({currentIndex + 2} / {questions.length})
                      </span>
                      <ArrowRight className="h-5 w-5" />
                    </>
                  )}
                </button>
              </div>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}

interface GamifiedCompletionViewProps {
  gameTheme: GameThemeId;
  submission: Submission;
  gameState: GameSessionState;
  totalQuestions: number;
  googleScriptUrl: string;
  errorMessage: string;
  onRestart: () => void;
}

export function GamifiedCompletionView({
  gameTheme,
  submission,
  gameState,
  totalQuestions,
  googleScriptUrl,
  errorMessage,
  onRestart,
}: GamifiedCompletionViewProps) {
  const arcadeTheme = GAME_THEMES[gameTheme];
  const rank = useMemo(
    () => getScientistRank(gameState, totalQuestions),
    [gameState, totalQuestions]
  );
  const animatedFinalRp = useAnimatedNumber(gameState.rp, 950);
  const focusRate =
    totalQuestions > 0 ? Math.round((gameState.focusedCount / totalQuestions) * 100) : 0;
  const unlockedBadges = gameState.unlockedBadgeIds
    .map((id) => BADGE_CATALOG[id])
    .filter((b): b is GameBadge => Boolean(b));

  return (
    <div className="relative mx-auto max-w-xl">
      <ConfettiBurst burstKey={999} />

      {/* Holographic Collectible Frame */}
      <div className="animate-holo-shimmer rounded-[2rem] bg-gradient-to-r from-amber-300 via-fuchsia-400 via-cyan-300 to-amber-300 p-1 shadow-2xl">
        <div className="animate-game-pop overflow-hidden rounded-[1.8rem] bg-white">
          {/* Hero Rank Banner */}
          <div
            className={`relative overflow-hidden bg-gradient-to-br ${rank.gradient} px-6 py-8 text-center text-white`}
          >
            <img
              src={arcadeTheme.previewBg}
              alt="테마 배경"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-overlay"
            />
            <div className="relative z-10 flex items-center justify-center gap-4">
              <img
                src={arcadeTheme.heroImage}
                alt="교과서 캐릭터"
                className="animate-arcade-bob h-20 w-auto object-contain drop-shadow-xl"
              />
              <div className="flex h-22 w-22 items-center justify-center rounded-3xl border-2 border-white/50 bg-white/25 text-5xl shadow-inner backdrop-blur-xs">
                {rank.emoji}
              </div>
              <img
                src={arcadeTheme.partnerImage}
                alt="교과서 동료 캐릭터"
                className="animate-arcade-bob h-20 w-auto object-contain drop-shadow-xl"
                style={{ animationDelay: '0.3s' }}
              />
            </div>
            <span className="relative z-10 mt-3 inline-block rounded-full bg-black/30 px-3.5 py-1 text-xs font-black tracking-wider">
              {arcadeTheme.badgeEmoji} {arcadeTheme.name} · RANK {rank.grade}
            </span>
            <h2 className="font-arcade relative z-10 mt-2 text-3xl sm:text-4xl">{rank.title}</h2>
            <p className="relative z-10 mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-white/95 sm:text-sm">
              {rank.subtitle}
            </p>

            <div className="relative z-10 mt-5 inline-flex items-baseline gap-2 rounded-2xl border border-white/30 bg-black/30 px-7 py-3 shadow-lg backdrop-blur-xs">
              <span className="text-xs font-bold opacity-85">최종 탐구 에너지</span>
              <span className="font-mono text-4xl font-black tracking-tight">
                {animatedFinalRp.toLocaleString()}
              </span>
              <span className="text-sm font-bold opacity-90">RP</span>
            </div>
          </div>

          <div className="space-y-5 p-6">
            {/* 4-Card Stats Grid */}
            <div className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-bold text-slate-500">최고 콤보</p>
                <p className="mt-1 font-mono text-xl font-black text-amber-600">
                  🔥 {gameState.maxCombo}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-bold text-slate-500">정독 집중률</p>
                <p className="mt-1 font-mono text-xl font-black text-blue-600">{focusRate}%</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-bold text-slate-500">보스 격파</p>
                <p className="mt-1 font-mono text-xl font-black text-rose-600">
                  👑 {gameState.bossesDefeated}/3
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-bold text-slate-500">성공한 탐구</p>
                <p className="mt-1 font-mono text-xl font-black text-emerald-600">
                  {gameState.correctCount}/{totalQuestions}
                </p>
              </div>
            </div>

            {/* Unlocked Badges */}
            <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-yellow-50/40 p-4">
              <p className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
                <Award className="h-4 w-4 text-amber-600" />
                획득한 과학 탐험 배지 ({unlockedBadges.length}개)
              </p>
              {unlockedBadges.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {unlockedBadges.map((b) => (
                    <div
                      key={b.id}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs"
                    >
                      <span>{b.icon}</span>
                      <span>{b.title}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  끝까지 모든 문항을 완주했습니다! 다음엔 보스 격파와 연속 콤보 배지에도 도전해
                  보세요.
                </p>
              )}
            </div>

            {/* Official Submission Confirmation */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
              <p className="flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {submission.className} {submission.studentNumber}번 {submission.studentName} 학생의
                공식 평가 답안이 안전하게 제출되었습니다!
              </p>
              <p className="mt-1 text-[11px] text-emerald-800">
                제출 시각: {submission.submittedAt} ·{' '}
                {googleScriptUrl ? 'Google Sheets 자동 제출 완료' : '로컬 저장소에 저장됨'}
              </p>
              <p className="mt-1 text-[11px] text-slate-600">
                ※ 위 탐구 점수(RP)는 집중 탐험 게임 점수이며, 실제 성취도 평가는 선생님이 서술형까지
                공정하게 확인합니다.
              </p>
            </div>

            {errorMessage && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                {errorMessage}
              </div>
            )}

            <button
              type="button"
              onClick={onRestart}
              className="arcade-btn-3d w-full rounded-2xl border-2 border-slate-200 border-b-4 border-b-slate-300 bg-white py-3 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
            >
              처음 화면으로
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
