import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Lock,
  Send,
  Shield,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import {
  applyIntegrityGamePenalty,
  BADGE_CATALOG,
  createInitialGameState,
  evaluateGameAnswer,
  GAME_THEMES,
  getComboMultiplier,
  getComboTierLabel,
  getFocusTimingRules,
  getScientistRank,
  MAX_SHIELD_CORES,
  UNIT_THEMES,
  type GameBadge,
  type GameSessionState,
  type GameThemeId,
  type QuestionOutcome,
} from '../lib/gamificationEngine';
import { detectNonsenseSubjective } from '../lib/integrityMonitor';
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
    return Array.from({ length: 24 }, (_, idx) => {
      const spreadX = ((idx % 12) - 5.5) * 28 + (idx % 2 === 0 ? 8 : -8);
      return {
        id: `${burstKey}-${idx}`,
        left: `${12 + ((idx * 37) % 76)}%`,
        delay: `${(idx % 6) * 0.04}s`,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
        spreadX: `${spreadX}px`,
        size: idx % 3 === 0 ? 10 : 7,
      };
    });
  }, [burstKey]);

  if (particles.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 h-56 overflow-hidden">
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
  integrityWarning: string;
  integrityPenaltySignal: number;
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
  integrityWarning,
  integrityPenaltySignal,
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
  const [floatingPopup, setFloatingPopup] = useState<{
    key: number;
    text: string;
    subtext?: string;
    positive: boolean;
  } | null>(null);
  const [badgeToast, setBadgeToast] = useState<GameBadge | null>(null);

  const questionStartRef = useRef<number>(Date.now());
  const focusChimePlayedRef = useRef<boolean>(false);
  const lastIntegritySignalRef = useRef<number>(integrityPenaltySignal);

  const currentQuestion = questions[currentIndex];
  const animatedRp = useAnimatedNumber(gameState.rp);

  const timingRules = useMemo(
    () =>
      currentQuestion
        ? getFocusTimingRules(currentQuestion.type)
        : { rushSeconds: 4, focusSeconds: 6 },
    [currentQuestion]
  );

  // Reset per-question timer on index change
  useEffect(() => {
    questionStartRef.current = Date.now();
    focusChimePlayedRef.current = false;
    setElapsedMs(0);
    setCurrentOutcome(null);
  }, [currentIndex]);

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

  // React to tab switch or paste attempt with immediate RP penalty
  useEffect(() => {
    if (integrityPenaltySignal <= lastIntegritySignalRef.current) return;
    lastIntegritySignalRef.current = integrityPenaltySignal;

    setGameState((prev) => {
      const { nextState, penaltyRp } = applyIntegrityGamePenalty(prev);
      gameSound.playCriticalLoss(true);
      setShakeKey((k) => k + 1);
      setDangerFlashKey((k) => k + 1);
      setFloatingPopup({
        key: Date.now(),
        text: `-${penaltyRp} RP`,
        subtext: '화면 이탈/붙여넣기 패널티 · 콤보 초기화!',
        positive: false,
      });
      return nextState;
    });
  }, [integrityPenaltySignal]);

  // Auto-hide badge toast
  useEffect(() => {
    if (!badgeToast) return;
    const timer = window.setTimeout(() => setBadgeToast(null), 3600);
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
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const focusPercent = Math.min(100, Math.round((elapsedMs / (timingRules.focusSeconds * 1000)) * 100));
  const isFocusedReady = elapsedMs >= timingRules.focusSeconds * 1000;
  const isStillRushing = elapsedMs < timingRules.rushSeconds * 1000;

  const currentVal = responses[currentQuestion.id];
  const hasAnswer =
    typeof currentVal === 'number' ||
    (typeof currentVal === 'string' && currentVal.trim().length > 0);

  const liveNonsenseReason =
    !currentOutcome &&
    (currentQuestion.type === 'descriptive' || currentQuestion.type === 'short_answer') &&
    typeof currentVal === 'string' &&
    currentVal.trim().length > 0
      ? detectNonsenseSubjective(currentVal, currentQuestion.type, currentQuestion.prompt)
      : null;

  // Preview risk/reward numbers to create healthy tension before lock-in!
  const nextPotentialMultiplier = getComboMultiplier(gameState.combo + 1);
  const previewGain =
    currentQuestion.type === 'descriptive'
      ? Math.round(180 * nextPotentialMultiplier) + (isFocusedReady ? 60 : 0)
      : isStillRushing
        ? 40
        : Math.round(150 * nextPotentialMultiplier) + (isFocusedReady ? 50 : 0);
  const previewLoss = Math.min(
    gameState.rp,
    Math.max(
      isStillRushing ? 450 : 350,
      Math.round(gameState.rp * (isStillRushing ? 0.45 : 0.35))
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
    });

    setGameState(nextState);
    setCurrentOutcome(outcome);
    setActionSeq((s) => s + 1);

    if (outcome.isCriticalLoss) {
      const severe = outcome.kind === 'wrong_rushed' || outcome.kind === 'nonsense_penalty';
      gameSound.playThemeActionFail(gameTheme, severe);
      setShakeKey((k) => k + 1);
      setDangerFlashKey((k) => k + 1);
      setFloatingPopup({
        key: Date.now(),
        text: `${outcome.rpDelta} RP`,
        subtext: outcome.prevCombo >= 2 ? `${outcome.prevCombo}연속 콤보 붕괴!` : '치명적 점수 손실!',
        positive: false,
      });
    } else if (outcome.kind === 'correct_rushed') {
      gameSound.playRushWarning();
      setFloatingPopup({
        key: Date.now(),
        text: `+${outcome.rpDelta} RP`,
        subtext: '정독하면 3배 이상 획득!',
        positive: true,
      });
    } else {
      gameSound.playThemeActionSuccess(gameTheme, outcome.newCombo);
      if (outcome.newCombo >= 3 || outcome.unitCleared) {
        setConfettiKey((k) => k + 1);
      }
      if (outcome.unitCleared) {
        window.setTimeout(() => gameSound.playUnitClear(), 260);
      }
      setFloatingPopup({
        key: Date.now(),
        text: `+${outcome.rpDelta} RP`,
        subtext:
          outcome.newCombo >= 3
            ? `${outcome.newCombo}연속 콤보 (×${outcome.multiplier})`
            : outcome.wasFocused
              ? '정독 집중 보너스 적용!'
              : '정확한 탐구!',
        positive: true,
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
      className="relative mx-auto max-w-3xl space-y-5 pb-12"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Red danger flash overlay on critical miss */}
      {dangerFlashKey > 0 && (
        <div
          key={dangerFlashKey}
          className="animate-game-danger-flash pointer-events-none fixed inset-0 z-40 bg-radial from-transparent via-rose-500/20 to-rose-600/55"
        />
      )}

      {/* Confetti overlay on streak / unit clear */}
      <ConfettiBurst burstKey={confettiKey} />

      {/* Badge unlocked floating toast */}
      {badgeToast && (
        <div className="animate-game-pop fixed top-20 right-4 z-50 flex max-w-xs items-center gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-3 shadow-xl">
          <span className="text-2xl">{badgeToast.icon}</span>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold tracking-wide text-amber-700">
              🏅 새 업적 배지 획득!
            </p>
            <p className="text-sm font-black text-slate-900">{badgeToast.title}</p>
            <p className="text-[11px] leading-snug text-slate-600">{badgeToast.description}</p>
          </div>
        </div>
      )}

      {/* Top Mission HUD */}
      <div
        className={`sticky top-16 z-20 overflow-hidden rounded-2xl border bg-white/95 shadow-md backdrop-blur-xs transition-all ${
          isFever ? 'animate-game-fever border-amber-400' : 'border-slate-200'
        }`}
      >
        {/* Unit stage ribbon */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r ${theme.gradient} px-4 py-2 text-white`}
        >
          <div className="flex items-center gap-2 text-xs font-bold sm:text-sm">
            <span>{theme.emoji}</span>
            <span>{theme.labName}</span>
            <span className="hidden rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium sm:inline">
              {className} {studentNumber}번 {studentName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-black/20 px-2.5 py-0.5 text-xs font-extrabold">
              STAGE {currentIndex + 1} / {questions.length}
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

        {/* Metrics row */}
        <div className="grid grid-cols-3 items-center gap-2 px-4 py-3">
          {/* Research Points (RP) */}
          <div className="flex flex-col">
            <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              탐구 점수 (RP)
            </span>
            <div className="flex items-baseline gap-1">
              <span
                className={`font-mono text-xl font-black tracking-tight sm:text-2xl ${
                  currentOutcome?.isCriticalLoss
                    ? 'text-rose-600'
                    : isFever
                      ? 'text-amber-600'
                      : 'text-slate-900'
                }`}
              >
                {animatedRp.toLocaleString()}
              </span>
              <span className="text-xs font-bold text-slate-400">RP</span>
            </div>
          </div>

          {/* Combo & Multiplier */}
          <div className="flex flex-col items-center">
            <span className="text-[10px] font-bold text-slate-400">연속 집중 콤보</span>
            <div
              className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-black transition-all sm:text-sm ${
                gameState.combo >= 5
                  ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-sm'
                  : gameState.combo >= 3
                    ? 'bg-amber-100 text-amber-800'
                    : gameState.combo >= 1
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Flame className={`h-3.5 w-3.5 ${gameState.combo >= 3 ? 'animate-bounce' : ''}`} />
              <span>{gameState.combo}연속</span>
              <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]">
                ×{getComboMultiplier(Math.max(1, gameState.combo))}
              </span>
            </div>
          </div>

          {/* Shield Cores */}
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-bold text-slate-400">집중 코어</span>
            <div className="mt-1 flex items-center gap-1">
              {Array.from({ length: MAX_SHIELD_CORES }, (_, i) => {
                const intact = i < gameState.shields;
                return intact ? (
                  <Shield
                    key={i}
                    className="h-5 w-5 fill-emerald-500 text-emerald-600 drop-shadow-2xs transition-transform"
                  />
                ) : (
                  <ShieldOff key={i} className="h-5 w-5 text-slate-300" />
                );
              })}
            </div>
            <span className="mt-0.5 text-[10px] font-medium text-slate-400">
              {getComboTierLabel(gameState.combo)}
            </span>
          </div>
        </div>

        {/* 20-dot mission stepper */}
        <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-2">
          <div className="flex items-center gap-1">
            {questions.map((q, idx) => {
              const out = gameState.outcomes[q.id];
              const isCurrent = idx === currentIndex;
              let colorClass = 'bg-slate-200';
              if (out) {
                if (out.isCriticalLoss) colorClass = 'bg-rose-500';
                else if (out.kind === 'correct_rushed') colorClass = 'bg-amber-400';
                else colorClass = 'bg-emerald-500';
              } else if (isCurrent) {
                colorClass = 'bg-blue-600 ring-2 ring-blue-300';
              }
              return (
                <div
                  key={q.id}
                  title={`문항 ${idx + 1} (${getUnitTitle(q.unitNumber)})`}
                  className={`h-2 flex-1 rounded-full transition-all ${colorClass}`}
                />
              );
            })}
          </div>
        </div>

        {integrityWarning && (
          <div className="flex items-center gap-2 border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{integrityWarning} (탐구 점수 -200 RP 패널티 적용)</span>
          </div>
        )}
      </div>

      {/* Interactive One-Button Textbook Arcade Arena */}
      <OneButtonGameArena
        themeId={gameTheme}
        unitNumber={currentQuestion.unitNumber}
        stageIndex={currentIndex}
        totalStages={questions.length}
        combo={gameState.combo}
        correctCount={gameState.correctCount}
        wrongCount={gameState.wrongCount}
        isFocusedReady={isFocusedReady}
        isStillRushing={isStillRushing}
        currentOutcome={currentOutcome}
        actionSeq={actionSeq}
      />

      {/* Main Question Stage Card */}
      <div className="relative">
        {/* Floating RP Delta Popup */}
        {floatingPopup && (
          <div
            key={floatingPopup.key}
            className={`animate-game-float pointer-events-none absolute top-4 left-1/2 z-30 flex flex-col items-center rounded-2xl px-5 py-2.5 text-center shadow-xl ${
              floatingPopup.positive
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white'
                : 'bg-gradient-to-r from-rose-600 to-red-600 text-white'
            }`}
          >
            <span className="font-mono text-2xl font-black tracking-tight">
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
          className={`select-none rounded-3xl border-2 bg-white p-5 shadow-md transition-colors sm:p-7 ${
            shakeKey > 0 && currentOutcome?.isCriticalLoss
              ? 'animate-game-shake border-rose-400'
              : currentOutcome?.isPositive
                ? 'border-emerald-400'
                : isFever
                  ? 'border-amber-300'
                  : 'border-slate-200'
          }`}
        >
          {/* Focus Reading Gauge (No speed bonus! Rewards careful reading!) */}
          {!currentOutcome && (
            <div
              className={`mb-5 rounded-2xl border px-4 py-3 transition-colors ${
                isFocusedReady
                  ? 'border-emerald-200 bg-emerald-50/80'
                  : isStillRushing
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-blue-200 bg-blue-50/70'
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
                    ? '✨ 정독 집중 완료! (+50 RP 보너스 준비됨 · 천천히 풀어도 감점 없음)'
                    : isStillRushing
                      ? `📖 문제를 끝까지 정독하세요! (성급히 찍으면 최대 -45% 치명타!)`
                      : `🔍 핵심 단서 확인 중... (${Math.max(1, timingRules.focusSeconds - elapsedSeconds)}초 뒤 정독 보너스 활성화)`}
                </span>
                <span className="shrink-0 font-mono text-[11px] font-extrabold text-slate-500">
                  {focusPercent}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/90">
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

          {/* Question Metadata */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-slate-900 px-3 py-1 text-xs font-extrabold text-white">
              Q{currentIndex + 1}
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
              공식 평가 배점 {currentQuestion.points}점
            </span>
          </div>

          {/* Prompt */}
          <h3 className="mb-5 text-lg leading-relaxed font-bold text-slate-900 sm:text-xl">
            {currentQuestion.prompt}
          </h3>

          {/* Textbook visual */}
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
                  className="max-h-64 rounded-xl bg-white object-contain shadow-2xs transition group-hover:scale-[1.01]"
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

          {/* Answer Input Area */}
          {currentQuestion.type === 'multiple_choice' && currentQuestion.choices && (
            <div className="space-y-3">
              {currentQuestion.choices.map((choice, cIdx) => {
                const selected = currentVal === cIdx;
                const isCorrectChoice = currentOutcome && currentQuestion.answer === cIdx;
                const isWrongSelected =
                  currentOutcome && selected && currentQuestion.answer !== cIdx;

                let btnStyle =
                  'border-slate-200 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50/40';
                if (isCorrectChoice) {
                  btnStyle =
                    'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 ring-2 ring-emerald-200';
                } else if (isWrongSelected) {
                  btnStyle =
                    'border-rose-500 bg-rose-50 font-bold text-rose-950 ring-2 ring-rose-200';
                } else if (selected) {
                  btnStyle =
                    'border-blue-600 bg-blue-50 font-bold text-blue-950 shadow-sm ring-2 ring-blue-200';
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
                    className={`flex w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3.5 text-left text-sm transition active:scale-[0.99] disabled:cursor-default sm:text-base ${btnStyle}`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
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
                    <span className="flex-1">{choice}</span>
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

                let btnStyle = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
                if (isCorrectChoice) {
                  btnStyle =
                    'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200';
                } else if (isWrongSelected) {
                  btnStyle = 'border-rose-500 bg-rose-50 text-rose-800 ring-2 ring-rose-200';
                } else if (selected) {
                  btnStyle =
                    cIdx === 0
                      ? 'border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-200'
                      : 'border-rose-600 bg-rose-50 text-rose-800 ring-2 ring-rose-200';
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
                    className={`rounded-2xl border-2 px-4 py-6 text-center text-xl font-black transition active:scale-[0.98] disabled:cursor-default ${btnStyle}`}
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
                placeholder="정답을 직접 입력하세요 (붙여넣기 불가)"
                className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3.5 text-base font-semibold focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
              />
              {currentOutcome && !currentOutcome.isPositive && currentQuestion.acceptedAnswers?.[0] && (
                <p className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
                  정답 예시: {currentQuestion.acceptedAnswers[0]}
                </p>
              )}
            </div>
          )}

          {currentQuestion.type === 'descriptive' && (
            <div className="space-y-2.5">
              <textarea
                rows={4}
                disabled={Boolean(currentOutcome)}
                value={String(currentVal ?? '')}
                onPaste={onBlockedPaste}
                onDrop={(e) => e.preventDefault()}
                onChange={(e) =>
                  setResponses((prev) => ({ ...prev, [currentQuestion.id]: e.target.value }))
                }
                placeholder="배운 과학 원리와 이유를 넣어 자신의 생각을 자세히 써 보세요. (복사·붙여넣기 불가)"
                className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3.5 text-sm leading-relaxed focus:border-blue-500 focus:outline-none disabled:bg-slate-50 sm:text-base"
              />
              {!currentOutcome && (
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    현재{' '}
                    <strong className="text-slate-800">
                      {String(currentVal ?? '').replace(/\s+/g, '').length}자
                    </strong>{' '}
                    작성 (과학 원리를 담아 15자 이상 작성하면 큰 탐구 보너스!)
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Live Nonsense Warning before lock-in */}
          {liveNonsenseReason && (
            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>
                무성의·찍기 응답({liveNonsenseReason})이 감지되었습니다! 이대로 확정하면{' '}
                <strong>-500 RP 치명타 및 콤보 초기화</strong>가 발생합니다. 배운 과학 개념으로 다시
                적어 보세요!
              </span>
            </div>
          )}

          {/* Action Area: Lock-in OR Outcome Feedback */}
          {!currentOutcome ? (
            <div className="mt-6 space-y-3 border-t border-slate-100 pt-5">
              {/* Stakes indicator: shows exact gain vs catastrophic loss! */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>정답 시 +{previewGain} RP</span>
                </div>
                <div className="flex items-center gap-1.5 font-bold text-rose-600">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>
                    오답·찍기 시 -{previewLoss} RP
                    {gameState.combo >= 1 ? ` & ${gameState.combo}콤보 초기화` : ''}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={!hasAnswer}
                onClick={handleLockAnswer}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-black text-white shadow-md transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 ${
                  !hasAnswer
                    ? 'bg-slate-400'
                    : isStillRushing
                      ? 'bg-amber-500 hover:bg-amber-600'
                      : `bg-gradient-to-r ${arcadeTheme.accentGradient} hover:brightness-110`
                }`}
              >
                <Lock className="h-4 w-4" />
                {!hasAnswer
                  ? '답을 선택하거나 입력해 주세요'
                  : isStillRushing
                    ? `조금만 더 읽어볼까요? 그래도 ${arcadeTheme.actionVerb}`
                    : `정답 확정 · ${arcadeTheme.actionVerb}`}
              </button>
              <p className="text-center text-[11px] text-slate-400">
                ※ 확정 후에는 이 문항의 답을 바꿀 수 없으니 한 번 더 확인하세요. ({presetTitle})
              </p>
            </div>
          ) : (
            <div className="animate-game-pop mt-6 space-y-4 border-t border-slate-100 pt-5">
              {/* Outcome Banner */}
              <div
                className={`rounded-2xl border-2 p-4 ${
                  currentOutcome.isCriticalLoss
                    ? 'border-rose-300 bg-rose-50'
                    : currentOutcome.kind === 'correct_rushed'
                      ? 'border-amber-300 bg-amber-50'
                      : 'border-emerald-300 bg-emerald-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4
                    className={`text-base font-black ${
                      currentOutcome.isCriticalLoss
                        ? 'text-rose-800'
                        : currentOutcome.kind === 'correct_rushed'
                          ? 'text-amber-900'
                          : 'text-emerald-900'
                    }`}
                  >
                    {currentOutcome.headline}
                  </h4>
                  <span
                    className={`rounded-full px-3 py-1 font-mono text-sm font-black ${
                      currentOutcome.rpDelta >= 0
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {currentOutcome.rpDelta >= 0
                      ? `+${currentOutcome.rpDelta} RP`
                      : `${currentOutcome.rpDelta} RP`}
                  </span>
                </div>
                <p
                  className={`mt-1.5 text-xs leading-relaxed font-medium sm:text-sm ${
                    currentOutcome.isCriticalLoss
                      ? 'text-rose-800'
                      : currentOutcome.kind === 'correct_rushed'
                        ? 'text-amber-900'
                        : 'text-emerald-800'
                  }`}
                >
                  {currentOutcome.detail}
                </p>

                {/* Breakdown chips */}
                {currentOutcome.isPositive && currentOutcome.kind !== 'correct_rushed' && (
                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
                    <span className="rounded-lg bg-white/80 px-2.5 py-1 text-emerald-800">
                      기본 {currentOutcome.baseRp} × {currentOutcome.multiplier}
                    </span>
                    {currentOutcome.focusBonus > 0 && (
                      <span className="rounded-lg bg-white/80 px-2.5 py-1 text-blue-700">
                        ✨ 정독 보너스 +{currentOutcome.focusBonus}
                      </span>
                    )}
                    {currentOutcome.shieldDelta > 0 && (
                      <span className="rounded-lg bg-white/80 px-2.5 py-1 text-teal-700">
                        🛡️ 집중 코어 +1 회복!
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Unit Clear Bonus Banner */}
              {currentOutcome.unitCleared && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="h-6 w-6 shrink-0 text-amber-500" />
                    <div>
                      <p className="text-xs font-black text-amber-900">
                        🎉 {currentOutcome.unitCleared.unitNumber}단원 연구 미션 클리어!
                        {currentOutcome.unitCleared.perfect ? ' (💎 무결점 완벽 달성!)' : ''}
                      </p>
                      <p className="text-[11px] text-amber-800">
                        단원 완수 보너스 +{currentOutcome.unitCleared.bonusRp} RP가 추가되었습니다!
                      </p>
                    </div>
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
                className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-black text-white shadow-md transition active:scale-[0.99] disabled:opacity-60 ${
                  isLastQuestion
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {isLastQuestion ? (
                  <>
                    <Send className="h-5 w-5" />
                    {submitting ? '제출하는 중...' : '최종 제출하고 탐험 결과 보기 🏆'}
                  </>
                ) : (
                  <>
                    <span>다음 문항으로 ({currentIndex + 2} / {questions.length})</span>
                    <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </button>
            </div>
          )}
        </article>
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
  const animatedFinalRp = useAnimatedNumber(gameState.rp, 900);
  const focusRate =
    totalQuestions > 0 ? Math.round((gameState.focusedCount / totalQuestions) * 100) : 0;
  const unlockedBadges = gameState.unlockedBadgeIds
    .map((id) => BADGE_CATALOG[id])
    .filter((b): b is GameBadge => Boolean(b));

  return (
    <div className="relative mx-auto max-w-xl">
      <ConfettiBurst burstKey={999} />

      <div className="animate-game-pop overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        {/* Hero Rank Banner */}
        <div
          className={`relative overflow-hidden bg-gradient-to-br ${rank.gradient} px-6 py-8 text-center text-white`}
        >
          <img
            src={arcadeTheme.previewBg}
            alt="테마 배경"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 mix-blend-overlay"
          />
          <div className="relative z-10 flex items-center justify-center gap-4">
            <img
              src={arcadeTheme.heroImage}
              alt="교과서 캐릭터"
              className="animate-arcade-bob h-20 w-auto object-contain drop-shadow-lg"
            />
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/25 text-5xl shadow-inner backdrop-blur-xs">
              {rank.emoji}
            </div>
            <img
              src={arcadeTheme.partnerImage}
              alt="교과서 동료 캐릭터"
              className="animate-arcade-bob h-20 w-auto object-contain drop-shadow-lg"
              style={{ animationDelay: '0.3s' }}
            />
          </div>
          <span className="relative z-10 mt-3 inline-block rounded-full bg-black/25 px-3 py-1 text-xs font-black tracking-wider">
            {arcadeTheme.badgeEmoji} {arcadeTheme.name} · RANK {rank.grade}
          </span>
          <h2 className="relative z-10 mt-2 text-2xl font-black sm:text-3xl">{rank.title}</h2>
          <p className="relative z-10 mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-white/95 sm:text-sm">
            {rank.subtitle}
          </p>

          <div className="relative z-10 mt-5 inline-flex items-baseline gap-1.5 rounded-2xl bg-black/25 px-6 py-3 backdrop-blur-xs">
            <span className="text-xs font-bold opacity-85">최종 탐구 점수</span>
            <span className="font-mono text-3xl font-black tracking-tight sm:text-4xl">
              {animatedFinalRp.toLocaleString()}
            </span>
            <span className="text-sm font-bold opacity-90">RP</span>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-bold text-slate-500">최고 연속 콤보</p>
              <p className="mt-1 font-mono text-xl font-black text-amber-600">
                🔥 {gameState.maxCombo}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-bold text-slate-500">정독 집중률</p>
              <p className="mt-1 font-mono text-xl font-black text-blue-600">{focusRate}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-bold text-slate-500">성공한 탐구</p>
              <p className="mt-1 font-mono text-xl font-black text-emerald-600">
                {gameState.correctCount}/{totalQuestions}
              </p>
            </div>
          </div>

          {/* Unlocked Badges */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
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
                끝까지 모든 문항을 완주했습니다! 다음엔 정독 보너스와 3연속 콤보 배지에도 도전해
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
            className="w-full rounded-2xl border border-slate-300 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            처음 화면으로
          </button>
        </div>
      </div>
    </div>
  );
}
