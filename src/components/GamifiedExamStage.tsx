import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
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
import {
  createInitialIdleState,
  generateSupplyCrateChoices,
  getActiveQuest,
  getCoinMultiplier,
  getCritChance,
  getIdleRpPerSecond,
  getLabEvolutionTier,
  getLossReductionRatio,
  getUpgradeCost,
  hasAffordableUpgrade,
  IDLE_UPGRADES,
  type IdleLabState,
  type IdleUpgradeId,
  type SupplyCrateOption,
} from '../lib/idleLabEngine';
import { gameSound } from '../lib/soundEffects';
import { getDifficultyLabel } from '../lib/personalizedExam';
import type { DifficultyMode, ExamConfig, Question, Submission } from '../types';
import { GameLeaderboardModal, GameLeaderboardPanel } from './GameLeaderboardModal';
import { IdleLabWorkshopModal } from './IdleLabPanel';
import { MysteryCrateModal } from './MysteryCrateModal';
import { getImmersiveBackdropImage, OneButtonGameArena } from './OneButtonGameArena';
import { WrongAnswerReviewPanel } from './WrongAnswerReviewPanel';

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
    return Array.from({ length: 32 }, (_, idx) => {
      const spreadX = ((idx % 16) - 7.5) * 28 + (idx % 2 === 0 ? 8 : -8);
      return {
        id: `${burstKey}-${idx}`,
        left: `${6 + ((idx * 37) % 88)}%`,
        delay: `${(idx % 7) * 0.035}s`,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
        spreadX: `${spreadX}px`,
        size: idx % 3 === 0 ? 11 : 7,
      };
    });
  }, [burstKey]);

  if (particles.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-40 h-64 overflow-hidden">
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
  googleScriptUrl: string;
  accessCode: string;
  className: string;
  studentNumber: string;
  studentName: string;
  presetTitle: string;
  questions: Question[];
  examConfig: ExamConfig;
  currentSetIndex: number;
  currentDifficulty: DifficultyMode;
  retryQuestionIds: string[];
  responses: Record<string, string | number>;
  setResponses: React.Dispatch<React.SetStateAction<Record<string, string | number>>>;
  submitting: boolean;
  onBlockedPaste: (e: React.ClipboardEvent) => void;
  onZoomImage: (img: { src: string; caption: string }) => void;
  onSecretLogoTap?: () => void;
  onComplete: (finalGameState: GameSessionState) => void;
}

export function GamifiedExamStage({
  gameTheme,
  googleScriptUrl,
  accessCode,
  className,
  studentNumber,
  studentName,
  presetTitle,
  questions,
  examConfig,
  currentSetIndex,
  currentDifficulty,
  retryQuestionIds,
  responses,
  setResponses,
  submitting,
  onBlockedPaste,
  onZoomImage,
  onSecretLogoTap,
  onComplete,
}: GamifiedExamStageProps) {
  const [gameState, setGameState] = useState<GameSessionState>(() => createInitialGameState());
  const [idleState, setIdleState] = useState<IdleLabState>(() => createInitialIdleState());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showWorkshop, setShowWorkshop] = useState(false);
  const [pendingCrate, setPendingCrate] = useState<{
    stageLabel: string;
    choices: SupplyCrateOption[];
  } | null>(null);
  const [capsuleClaimedForQ, setCapsuleClaimedForQ] = useState(false);
  const [questToast, setQuestToast] = useState<{
    title: string;
    coins: number;
    rp: number;
  } | null>(null);
  const [evolutionToast, setEvolutionToast] = useState<{
    name: string;
    medalImage: string;
    multiplier: number;
  } | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [currentOutcome, setCurrentOutcome] = useState<QuestionOutcome | null>(null);
  const [actionSeq, setActionSeq] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [dangerFlashKey, setDangerFlashKey] = useState(0);
  const [hitFlashKey, setHitFlashKey] = useState(0);
  const [hitFlashTone, setHitFlashTone] = useState<'gold' | 'cyan'>('gold');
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
  const rightScrollRef = useRef<HTMLDivElement | null>(null);
  const idleTickedSecRef = useRef<number>(0);
  const idleStateRef = useRef<IdleLabState>(idleState);
  const comboRef = useRef<number>(gameState.combo);
  const crateTriggeredStagesRef = useRef<Set<number>>(new Set());

  idleStateRef.current = idleState;
  comboRef.current = gameState.combo;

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

  useEffect(() => {
    questionStartRef.current = Date.now();
    focusChimePlayedRef.current = false;
    idleTickedSecRef.current = 0;
    setElapsedMs(0);
    setCurrentOutcome(null);
    setConfidenceBoost(false);
    setUseShieldGuard(false);
    setUseDoubleSurge(false);
    setCapsuleClaimedForQ(false);
    if (rightScrollRef.current) {
      rightScrollRef.current.scrollTop = 0;
    }
    if (isUnitBossQuestion(questions, currentIndex)) {
      gameSound.playBossIntro();
    }
  }, [currentIndex, questions]);

  // Passive Idle Research Lab Engine: ticks live RP/s while reading & solving (capped 45s/question)
  useEffect(() => {
    if (currentOutcome || showWorkshop || pendingCrate) return;
    const id = window.setInterval(() => {
      if (idleTickedSecRef.current >= 45) return;
      idleTickedSecRef.current += 1;
      const gain = getIdleRpPerSecond(idleStateRef.current, comboRef.current);
      if (gain <= 0) return;
      setGameState((prev) => ({
        ...prev,
        rp: prev.rp + gain,
        peakRp: Math.max(prev.peakRp, prev.rp + gain),
      }));
      setIdleState((prev) => ({
        ...prev,
        idleRpEarned: prev.idleRpEarned + gain,
      }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [currentOutcome, showWorkshop, pendingCrate]);

  // Auto-chaining Duolingo-style Mini Quest checker
  useEffect(() => {
    const activeQuest = getActiveQuest(idleState);
    if (!activeQuest) return;
    const progress = activeQuest.getProgress(gameState, idleState);
    if (progress < activeQuest.target) return;

    gameSound.playQuestClear();
    setIdleState((prev) => {
      if (prev.completedQuestIds.includes(activeQuest.id)) return prev;
      return {
        ...prev,
        coins: prev.coins + activeQuest.rewardCoins,
        totalCoinsEarned: prev.totalCoinsEarned + activeQuest.rewardCoins,
        completedQuestIds: [...prev.completedQuestIds, activeQuest.id],
      };
    });
    if (activeQuest.rewardRp > 0) {
      setGameState((prev) => ({
        ...prev,
        rp: prev.rp + activeQuest.rewardRp,
        peakRp: Math.max(prev.peakRp, prev.rp + activeQuest.rewardRp),
      }));
    }
    setQuestToast({
      title: activeQuest.title,
      coins: activeQuest.rewardCoins,
      rp: activeQuest.rewardRp,
    });
  }, [gameState, idleState]);

  useEffect(() => {
    if (!questToast) return;
    const t = window.setTimeout(() => setQuestToast(null), 3400);
    return () => window.clearTimeout(t);
  }, [questToast]);

  useEffect(() => {
    if (!evolutionToast) return;
    const t = window.setTimeout(() => setEvolutionToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [evolutionToast]);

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
  const fullBackdrop = getImmersiveBackdropImage(
    gameTheme,
    currentQuestion.unitNumber,
    gameState.correctCount,
    gameState.wrongCount
  );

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

  const nextPotentialMultiplier = getComboMultiplier(gameState.combo + 1);
  const basePreviewGain =
    currentQuestion.type === 'descriptive'
      ? Math.round(180 * nextPotentialMultiplier) + (isFocusedReady ? 60 : 0)
      : isStillRushing
        ? 40
        : Math.round(150 * nextPotentialMultiplier) + (isFocusedReady ? 50 : 0);

  const boostedPreviewGain = !isStillRushing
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

    const { nextState: rawNextState, outcome: rawOutcome } = evaluateGameAnswer({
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

    const nextState: GameSessionState = { ...rawNextState };
    const outcome: QuestionOutcome = { ...rawOutcome };
    const coinMult = getCoinMultiplier(idleState.upgrades);
    let earnedCoins = 0;
    let isCriticalHit = false;

    if (outcome.shieldBlocked) {
      earnedCoins = Math.round(15 * coinMult);
      gameSound.playShieldBlock();
      setHitFlashTone('cyan');
      setHitFlashKey((k) => k + 1);
      setFloatingPopup({
        key: Date.now(),
        text: '방패 방어 성공!',
        subtext: `손실 0 · 콤보 보호 · +${earnedCoins} 코인`,
        tone: 'shield',
      });
    } else if (outcome.isCriticalLoss) {
      const reduction = getLossReductionRatio(idleState.upgrades);
      if (reduction > 0 && outcome.rpDelta < 0) {
        const savedRp = Math.round(Math.abs(outcome.rpDelta) * reduction);
        outcome.rpDelta += savedRp;
        nextState.rp += savedRp;
        outcome.newRp = nextState.rp;
      }
      earnedCoins = 8;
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
          : reduction > 0
            ? `단열 코어 ${Math.round(reduction * 100)}% 경감 적용!`
            : outcome.prevCombo >= 2
              ? `${outcome.prevCombo}연속 콤보 붕괴!`
              : '치명적 점수 손실!',
        tone: 'negative',
      });
    } else if (outcome.kind === 'correct_rushed') {
      earnedCoins = Math.round(12 * coinMult);
      gameSound.playRushWarning();
      setFloatingPopup({
        key: Date.now(),
        text: `+${outcome.rpDelta} RP`,
        subtext: `정독하면 3배 이상! (+${earnedCoins} 코인)`,
        tone: 'positive',
      });
    } else {
      // Roll Idle Critical Hit (boosted by Thermal Amp!)
      const critChance = getCritChance(idleState.upgrades);
      isCriticalHit = Math.random() < critChance;
      if (isCriticalHit) {
        const critBonusRp = Math.round(outcome.rpDelta * 0.65);
        outcome.rpDelta += critBonusRp;
        nextState.rp += critBonusRp;
        nextState.peakRp = Math.max(nextState.peakRp, nextState.rp);
        outcome.newRp = nextState.rp;
      }

      const rawCoins =
        28 +
        Math.min(40, outcome.newCombo * 5) +
        (outcome.wasFocused ? 12 : 0) +
        (outcome.bossDefeated ? 50 : 0) +
        (isCriticalHit ? 22 : 0);
      earnedCoins = Math.round(rawCoins * coinMult);

      setHitFlashTone('gold');
      setHitFlashKey((k) => k + 1);
      if (outcome.bossDefeated) {
        gameSound.playBossDefeat();
        setConfettiKey((k) => k + 1);
      } else if (isCriticalHit) {
        gameSound.playCriticalHit();
        setConfettiKey((k) => k + 1);
      } else {
        gameSound.playThemeActionSuccess(gameTheme, outcome.newCombo);
        if (outcome.newCombo >= 3 || outcome.unitCleared || outcome.usedConfidenceBoost) {
          setConfettiKey((k) => k + 1);
        }
      }
      if (outcome.newCombo === 3 || outcome.newCombo === 5 || outcome.newCombo === 8) {
        const feverTier = outcome.newCombo >= 8 ? 3 : outcome.newCombo >= 5 ? 2 : 1;
        window.setTimeout(() => gameSound.playFeverIgnite(feverTier), 180);
      }
      if (outcome.unitCleared && !outcome.bossDefeated) {
        window.setTimeout(() => gameSound.playUnitClear(), 260);
      }
      setFloatingPopup({
        key: Date.now(),
        text: isCriticalHit
          ? `CRITICAL! +${outcome.rpDelta} RP`
          : `+${outcome.rpDelta} RP`,
        subtext: isCriticalHit
          ? `황금 크리티컬 ×1.65 대박! · +${earnedCoins} 코인`
          : outcome.bossDefeated
            ? `단원 보스 격파! · +${earnedCoins} 코인`
            : outcome.usedDoubleSurge
              ? `2배 피버 폭발! · +${earnedCoins} 코인`
              : outcome.usedConfidenceBoost
                ? `확신 부스트 ×1.6 대성공! · +${earnedCoins} 코인`
                : outcome.newCombo >= 3
                  ? `${outcome.newCombo}연속 피버 (×${outcome.multiplier}) · +${earnedCoins} 코인`
                  : outcome.wasFocused
                    ? `정독 집중 보너스! · +${earnedCoins} 코인`
                    : `정확한 탐구! · +${earnedCoins} 코인`,
        tone: 'positive',
      });
    }

    setGameState(nextState);
    setCurrentOutcome(outcome);
    setActionSeq((s) => s + 1);
    if (earnedCoins > 0 || isCriticalHit) {
      setIdleState((prev) => ({
        ...prev,
        coins: prev.coins + earnedCoins,
        totalCoinsEarned: prev.totalCoinsEarned + earnedCoins,
        criticalHits: prev.criticalHits + (isCriticalHit ? 1 : 0),
      }));
    }

    if (outcome.newlyUnlockedBadges.length > 0) {
      window.setTimeout(() => gameSound.playBadge(), 420);
      setBadgeToast(outcome.newlyUnlockedBadges[0]);
    }
  };

  const handleBuyUpgrade = (upgradeId: IdleUpgradeId) => {
    const def = IDLE_UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return;
    const currLevel = idleState.upgrades[upgradeId];
    const cost = getUpgradeCost(def, currLevel);
    if (cost === null || idleState.coins < cost) return;

    const prevTier = getLabEvolutionTier(idleState.upgrades);
    const nextUpgrades = {
      ...idleState.upgrades,
      [upgradeId]: currLevel + 1,
    };
    const nextTier = getLabEvolutionTier(nextUpgrades);

    gameSound.playUpgradeBuy();
    setIdleState((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      upgrades: nextUpgrades,
    }));

    // Plasma Core Lv.2 / Lv.4 bonus Shield Guard charge
    if (upgradeId === 'plasma_core' && (currLevel + 1 === 2 || currLevel + 1 === 4)) {
      setGameState((prev) => ({
        ...prev,
        shieldGuardCharges: prev.shieldGuardCharges + 1,
      }));
    }

    if (nextTier.level > prevTier.level) {
      setConfettiKey((k) => k + 1);
      setEvolutionToast({
        name: nextTier.name,
        medalImage: nextTier.medalImage,
        multiplier: nextTier.idleMultiplier,
      });
    }
  };

  const handleClaimFocusCapsule = () => {
    if (!isFocusedReady || currentOutcome || capsuleClaimedForQ) return;
    const reward = Math.round(25 * getCoinMultiplier(idleState.upgrades));
    setCapsuleClaimedForQ(true);
    gameSound.playCoinPickup();
    setIdleState((prev) => ({
      ...prev,
      coins: prev.coins + reward,
      totalCoinsEarned: prev.totalCoinsEarned + reward,
      capsulesCollected: prev.capsulesCollected + 1,
    }));
    setFloatingPopup({
      key: Date.now(),
      text: `+${reward} 코인`,
      subtext: '정독 보급 캡슐 수집 완료!',
      tone: 'positive',
    });
  };

  const handleClaimCrate = (selected: SupplyCrateOption) => {
    gameSound.playCoinPickup();
    setIdleState((prev) => ({
      ...prev,
      coins: prev.coins + selected.coins,
      totalCoinsEarned: prev.totalCoinsEarned + selected.coins,
      cratesOpened: prev.cratesOpened + 1,
      overdriveUntil:
        selected.overdriveSeconds > 0
          ? Math.max(Date.now(), prev.overdriveUntil) + selected.overdriveSeconds * 1000
          : prev.overdriveUntil,
      overdriveMultiplier:
        selected.overdriveSeconds > 0 ? selected.overdriveMult : prev.overdriveMultiplier,
    }));
    setGameState((prev) => ({
      ...prev,
      rp: prev.rp + selected.bonusRp,
      peakRp: Math.max(prev.peakRp, prev.rp + selected.bonusRp),
      shieldGuardCharges: prev.shieldGuardCharges + selected.shieldGuards,
      doubleSurgeCharges: prev.doubleSurgeCharges + selected.doubleSurges,
    }));
    setConfettiKey((k) => k + 1);
    setPendingCrate(null);
    setCurrentIndex((prev) => prev + 1);
  };

  const isLastQuestion = currentIndex === questions.length - 1;

  const handleNextOrFinish = () => {
    if (isLastQuestion) {
      gameSound.playVictory();
      onComplete(gameState);
      return;
    }
    const stageNum = currentIndex + 1;
    const shouldOfferCrate =
      !crateTriggeredStagesRef.current.has(stageNum) &&
      (stageNum % 5 === 0 || Boolean(currentOutcome?.bossDefeated));
    if (shouldOfferCrate) {
      crateTriggeredStagesRef.current.add(stageNum);
      setPendingCrate({
        stageLabel: currentOutcome?.bossDefeated
          ? `보스 격파 보상`
          : `STAGE ${stageNum} 돌파`,
        choices: generateSupplyCrateChoices(stageNum + idleState.cratesOpened),
      });
      return;
    }
    setCurrentIndex((prev) => prev + 1);
  };

  const labTier = getLabEvolutionTier(idleState.upgrades);
  const idleRpPerSec = getIdleRpPerSecond(idleState, gameState.combo);
  const canAffordUpgrade = hasAffordableUpgrade(idleState);
  const activeQuest = getActiveQuest(idleState);
  const activeQuestProgress = activeQuest ? activeQuest.getProgress(gameState, idleState) : 0;
  const isOverdrive = Date.now() < idleState.overdriveUntil;

  const isFever = gameState.combo >= 3;
  const isSuperFever = gameState.combo >= 5;
  const isHyperFever = gameState.combo >= 8;
  const isFailState = Boolean(currentOutcome?.isCriticalLoss);
  const hasAmbientFire = !isFailState && (isFever || (confidenceBoost && isFocusedReady));

  return (
    <div
      className="fixed inset-0 z-30 flex h-dvh w-screen flex-col overflow-y-auto bg-slate-950 text-white select-none md:overflow-hidden"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Full-Viewport Immersive World Background + Fever Fire Stage Lighting */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={fullBackdrop}
          alt=""
          className={`h-full w-full scale-105 object-cover transition-all duration-700 ${
            isFailState
              ? 'opacity-25 grayscale blur-xs'
              : isHyperFever
                ? 'opacity-72 saturate-150 brightness-110 blur-[1px]'
                : isSuperFever
                  ? 'opacity-65 saturate-140 brightness-105 blur-[1.5px]'
                  : isFever
                    ? 'opacity-62 saturate-125 blur-[1.5px]'
                    : 'opacity-55 blur-[2px]'
          }`}
        />
        <div
          className={`absolute inset-0 bg-gradient-to-br transition-colors duration-500 ${
            isFailState
              ? 'from-rose-950/85 via-slate-950/80 to-slate-950/90'
              : isBossStage && !currentOutcome
                ? 'from-rose-950/75 via-indigo-950/70 to-slate-950/85'
                : isHyperFever
                  ? 'from-indigo-950/50 via-fuchsia-950/45 to-orange-950/55'
                  : isSuperFever
                    ? 'from-slate-950/50 via-rose-950/50 to-amber-900/55'
                    : isFever
                      ? 'from-indigo-950/60 via-purple-950/55 to-amber-950/65'
                      : 'from-slate-950/70 via-indigo-950/60 to-slate-900/75'
          }`}
        />

        {/* Ambient Corner Blooms (ignite into blazing firelight during Fever) */}
        <div
          className={`absolute -top-28 -left-28 h-96 w-96 rounded-full blur-3xl transition-all duration-700 ${
            hasAmbientFire
              ? isHyperFever
                ? 'scale-125 bg-cyan-400/35'
                : 'scale-115 bg-orange-500/30'
              : 'bg-cyan-400/15'
          }`}
        />
        <div
          className={`absolute -right-24 -bottom-24 h-96 w-96 rounded-full blur-3xl transition-all duration-700 ${
            hasAmbientFire
              ? isSuperFever
                ? 'scale-135 bg-orange-500/45'
                : 'scale-120 bg-amber-400/35'
              : 'bg-amber-400/15'
          }`}
        />

        {/* Full-Screen Rising Fever Fire Backdrop */}
        {hasAmbientFire && (
          <>
            <div
              className="animate-fever-blaze absolute inset-x-0 bottom-0 h-[62%]"
              style={{
                background: isHyperFever
                  ? 'radial-gradient(ellipse 85% 70% at 50% 100%, rgba(251,146,60,0.68) 0%, rgba(244,63,94,0.42) 38%, rgba(56,189,248,0.22) 68%, transparent 100%)'
                  : isSuperFever
                    ? 'radial-gradient(ellipse 85% 68% at 50% 100%, rgba(249,115,22,0.65) 0%, rgba(239,68,68,0.4) 40%, rgba(245,158,11,0.18) 70%, transparent 100%)'
                    : 'radial-gradient(ellipse 80% 60% at 50% 100%, rgba(251,191,36,0.48) 0%, rgba(249,115,22,0.26) 45%, transparent 82%)',
              }}
            />
            <div
              className="animate-fever-blaze absolute -bottom-16 left-[8%] h-72 w-72 rounded-full blur-3xl"
              style={{
                background: isSuperFever
                  ? 'rgba(239,68,68,0.45)'
                  : 'rgba(251,146,60,0.34)',
                animationDelay: '0.35s',
              }}
            />
            <div
              className="animate-fever-blaze absolute right-[8%] -bottom-16 h-72 w-72 rounded-full blur-3xl"
              style={{
                background: isHyperFever
                  ? 'rgba(244,114,182,0.42)'
                  : 'rgba(251,191,36,0.38)',
                animationDelay: '0.7s',
              }}
            />
          </>
        )}

        {/* Sweeping Full-Screen Concert Spotlights during Fever */}
        {!isFailState && isFever && (
          <>
            <div
              className="animate-spotlight-left absolute -top-12 left-[14%] h-[135%] w-56 blur-2xl"
              style={{
                background: isHyperFever
                  ? 'linear-gradient(180deg, rgba(56,189,248,0.5) 0%, rgba(244,114,182,0.22) 55%, transparent 100%)'
                  : 'linear-gradient(180deg, rgba(251,191,36,0.46) 0%, rgba(249,115,22,0.2) 55%, transparent 100%)',
                clipPath: 'polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)',
              }}
            />
            <div
              className="animate-spotlight-right absolute -top-12 right-[14%] h-[135%] w-56 blur-2xl"
              style={{
                background: isSuperFever
                  ? 'linear-gradient(180deg, rgba(249,115,22,0.48) 0%, rgba(250,204,21,0.2) 55%, transparent 100%)'
                  : 'linear-gradient(180deg, rgba(251,191,36,0.4) 0%, rgba(245,158,11,0.16) 55%, transparent 100%)',
                clipPath: 'polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)',
              }}
            />
          </>
        )}
      </div>

      {/* Full-Screen Pulsing Fever Fire Edge Rim */}
      {!isFailState && isFever && (
        <div
          className={`pointer-events-none fixed inset-0 z-20 ${
            isHyperFever ? 'animate-hyper-rim' : 'animate-fever-rim'
          }`}
        />
      )}

      {/* Golden / Cyan Dopamine Hit-Flash Overlay on Correct Hit or Shield Block */}
      {hitFlashKey > 0 && (
        <div
          key={hitFlashKey}
          className="animate-hit-flash pointer-events-none fixed inset-0 z-40"
          style={{
            background:
              hitFlashTone === 'cyan'
                ? 'radial-gradient(circle at 50% 50%, rgba(165,243,252,0.34), rgba(6,182,212,0.18) 55%, transparent 100%)'
                : isSuperFever
                  ? 'radial-gradient(circle at 50% 50%, rgba(254,240,138,0.45), rgba(249,115,22,0.22) 58%, transparent 100%)'
                  : 'radial-gradient(circle at 50% 50%, rgba(254,240,138,0.34), rgba(16,185,129,0.16) 58%, transparent 100%)',
          }}
        />
      )}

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
        <div className="animate-game-pop fixed top-20 right-4 z-50 flex max-w-xs items-center gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-3 text-slate-900 shadow-2xl">
          <img
            src={badgeToast.iconImage}
            alt={badgeToast.title}
            className="h-12 w-12 shrink-0 rounded-full border-2 border-amber-400 bg-white object-cover shadow-md"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold tracking-wide text-amber-700">
              새 업적 배지 획득!
            </p>
            <p className="font-arcade text-base text-slate-900">{badgeToast.title}</p>
            <p className="text-[11px] leading-snug text-slate-600">{badgeToast.description}</p>
          </div>
        </div>
      )}

      {/* Duolingo-style Mini-Quest Clear Toast */}
      {questToast && (
        <div className="animate-game-pop fixed top-20 left-4 z-50 flex max-w-xs items-center gap-3 rounded-2xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-950/95 to-teal-950/95 px-4 py-2.5 text-white shadow-2xl backdrop-blur-md">
          <img
            src="images/kenney/coin_gold.png"
            alt="퀘스트 보상"
            className="h-10 w-10 shrink-0 object-contain drop-shadow"
          />
          <div className="min-w-0">
            <p className="text-[10px] font-black tracking-wider text-emerald-300">
              미션 클리어!
            </p>
            <p className="truncate text-xs font-extrabold text-white">{questToast.title}</p>
            <p className="text-[11px] font-black text-amber-300">
              +{questToast.coins} 코인 {questToast.rp > 0 ? `· +${questToast.rp} RP` : ''}
            </p>
          </div>
        </div>
      )}

      {/* Lab Evolution Tier-Up Toast */}
      {evolutionToast && (
        <div className="animate-game-pop fixed top-36 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-indigo-950/95 via-purple-950/95 to-amber-950/95 px-5 py-3 text-white shadow-[0_0_36px_rgba(251,191,36,0.5)] backdrop-blur-md">
          <img
            src={evolutionToast.medalImage}
            alt={evolutionToast.name}
            className="h-12 w-12 shrink-0 object-contain drop-shadow-lg"
          />
          <div>
            <p className="text-[10px] font-black tracking-widest text-amber-300">
              LAB EVOLUTION!
            </p>
            <p className="font-arcade text-lg text-white">{evolutionToast.name} 진화!</p>
            <p className="text-xs font-bold text-cyan-200">
              자동 연구 속도 ×{evolutionToast.multiplier.toFixed(2)} 영구 적용!
            </p>
          </div>
        </div>
      )}

      {/* ROW 1: Compact Full-Width Top Studio HUD Bar */}
      <header
        className={`relative z-20 shrink-0 border-b bg-slate-950/75 backdrop-blur-md transition-all duration-500 ${
          isBossStage && !currentOutcome
            ? 'border-rose-400/75 shadow-[0_4px_20px_rgba(244,63,94,0.22)]'
            : isHyperFever && !isFailState
              ? 'border-amber-300/90 shadow-[0_4px_26px_rgba(249,115,22,0.38)]'
              : isSuperFever && !isFailState
                ? 'border-orange-400/85 shadow-[0_4px_22px_rgba(249,115,22,0.28)]'
                : isFever && !isFailState
                  ? 'border-amber-400/70 shadow-[0_4px_16px_rgba(251,191,36,0.2)]'
                  : 'border-white/15'
        }`}
      >
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 md:flex-nowrap md:px-5">
          {/* Left: Lab Evolution Medal + Unit/Boss Identity + Stage */}
          <div className="flex min-w-0 items-center gap-2">
            <div
              onClick={onSecretLogoTap}
              className={`flex items-center gap-2 rounded-xl bg-gradient-to-r px-2.5 py-1.5 text-xs font-black text-white shadow-md lg:text-sm ${
                isBossStage && bossInfo ? bossInfo.gradient : theme.gradient
              }`}
            >
              <img
                src={isBossStage && bossInfo ? bossInfo.iconImage : labTier.medalImage}
                alt={isBossStage && bossInfo ? bossInfo.name : labTier.name}
                className="h-6 w-6 shrink-0 object-contain drop-shadow-xs"
              />
              <span className="font-arcade truncate tracking-wide">
                {isBossStage && bossInfo ? `BOSS · ${bossInfo.name}` : labTier.name}
              </span>
            </div>
            <span className="hidden rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-xs font-bold text-slate-100 xl:inline-block">
              {className} {studentNumber}번 {studentName}
            </span>
            <span className="rounded-lg bg-black/45 px-2.5 py-1 font-mono text-xs font-black text-sky-200">
              {examConfig.totalSets > 1 ? `SET ${currentSetIndex + 1}/${examConfig.totalSets} · ` : ''}
              STAGE {currentIndex + 1}/{questions.length}
            </span>
            <span className="hidden rounded-lg border border-violet-300/35 bg-violet-500/20 px-2 py-1 text-[11px] font-bold text-violet-200 md:inline-block">
              {getDifficultyLabel(currentDifficulty)}
            </span>
          </div>

          {/* Right: RP Odometer (+Idle/s) + Coins/Workshop + Combo + Shield + Rank + Mute */}
          <div className="flex items-center gap-2 lg:gap-3">
            {/* RP Odometer with Live Idle RP/s Rate */}
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/45 px-2.5 py-1">
              <div className="flex items-baseline gap-1">
                <span
                  className={`font-mono text-lg font-black tracking-tight lg:text-2xl ${
                    currentOutcome?.isCriticalLoss
                      ? 'text-rose-400'
                      : isFever
                        ? 'text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.6)]'
                        : 'text-white'
                  }`}
                >
                  {animatedRp.toLocaleString()}
                </span>
                <span className="text-[10px] font-bold text-slate-400">RP</span>
              </div>
              <span
                title="문제를 읽는 동안 자동 생산되는 초당 연구 에너지"
                className={`hidden rounded-md px-1.5 py-0.5 font-mono text-[10px] font-black sm:inline-block ${
                  isOverdrive
                    ? 'animate-pulse bg-amber-400/25 text-amber-200 ring-1 ring-amber-300/60'
                    : 'bg-cyan-400/15 text-cyan-300'
                }`}
              >
                +{idleRpPerSec}/초
              </span>
            </div>

            {/* Coin Wallet & Idle Lab Upgrade Workshop Button */}
            <button
              type="button"
              onClick={() => setShowWorkshop(true)}
              title="탐구 코인으로 연구실 장비 업그레이드"
              className={`relative inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-black transition ${
                canAffordUpgrade
                  ? 'border-amber-300 bg-gradient-to-r from-amber-400/25 to-orange-500/25 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.4)] hover:brightness-110'
                  : 'border-white/20 bg-white/10 text-slate-100 hover:bg-white/20'
              }`}
            >
              <img
                src="images/kenney/coin_gold.png"
                alt="탐구 코인"
                className="h-4 w-4 object-contain"
              />
              <span className="font-mono text-amber-300">{idleState.coins}</span>
              <span className="hidden rounded-md bg-black/35 px-1.5 py-0.5 text-[10px] text-white sm:inline">
                연구실 강화
              </span>
              {canAffordUpgrade && (
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-400 ring-2 ring-slate-950" />
                </span>
              )}
            </button>

            {/* Combo & Fever Tier Pill */}
            <div
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-black transition-all lg:text-sm ${
                gameState.combo >= 8
                  ? 'bg-gradient-to-r from-amber-300 via-orange-400 to-fuchsia-500 text-slate-950 shadow-[0_0_20px_rgba(249,115,22,0.85)] ring-2 ring-amber-200/80'
                  : gameState.combo >= 5
                    ? 'bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.75)] ring-1 ring-amber-200/70'
                    : gameState.combo >= 3
                      ? 'bg-gradient-to-r from-amber-500/30 to-orange-500/30 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.45)] ring-1 ring-amber-400/80'
                      : gameState.combo >= 1
                        ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                        : 'bg-white/10 text-slate-300'
              }`}
            >
              <Flame className={`h-3.5 w-3.5 ${gameState.combo >= 3 ? 'animate-bounce' : ''}`} />
              {gameState.combo >= 3 && (
                <span className="hidden text-[10px] tracking-wider uppercase sm:inline">
                  {gameState.combo >= 8 ? 'HYPER' : gameState.combo >= 5 ? 'SUPER' : 'FEVER'}
                </span>
              )}
              <span>{gameState.combo}연속</span>
              <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">
                ×{getComboMultiplier(Math.max(1, gameState.combo))}
              </span>
            </div>

            {/* Shield Cores */}
            <div className="hidden items-center gap-1 sm:flex" title={getComboTierLabel(gameState.combo)}>
              {Array.from({ length: MAX_SHIELD_CORES }, (_, i) => {
                const intact = i < gameState.shields;
                return intact ? (
                  <Shield
                    key={i}
                    className="h-5 w-5 fill-emerald-400 text-emerald-300 drop-shadow-[0_0_6px_rgba(52,211,153,0.65)]"
                  />
                ) : (
                  <ShieldOff key={i} className="h-5 w-5 text-slate-600" />
                );
              })}
            </div>

            {/* Leaderboard Button */}
            <button
              type="button"
              onClick={() => setShowLeaderboard(true)}
              title="명예의 전당 순위표"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 px-2.5 py-1.5 text-xs font-extrabold text-amber-200 transition hover:bg-amber-400/25"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden sm:inline">순위표</span>
            </button>

            {/* Sound Mute Toggle */}
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? '효과음 켜기' : '효과음 끄기'}
              className="rounded-xl border border-white/15 bg-white/10 p-2 text-white transition hover:bg-white/20"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Integrated Slim 20-Stage Mission Progress Strip */}
        <div className="mx-auto w-full max-w-[1440px] px-3 pb-2 md:px-5">
          <div className="flex items-center gap-1">
            {questions.map((q, idx) => {
              const out = gameState.outcomes[q.id];
              const isCurrent = idx === currentIndex;
              const isBoss = isUnitBossQuestion(questions, idx);
              let colorClass = isBoss
                ? 'bg-rose-400/45 ring-1 ring-amber-300/70'
                : 'bg-white/15';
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
      </header>

      {/* ROW 2: 2-Column iPad Landscape Cockpit (fits in 1 glance!) */}
      <main className="relative z-10 mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-3 p-3 md:min-h-0 md:grid-cols-12 md:gap-4 md:p-4">
        {/* LEFT COLUMN (5/12): Giant Game Arena + Strategic Power-Up / Outcome Console */}
        <section className="flex flex-col gap-2.5 md:col-span-5 md:min-h-0">
          <div className="flex-1 md:min-h-0">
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
          </div>

          {/* Live Mini-Quest & Focus Energy Capsule Strip (Duolingo + Idle Clicker Micro-Loop) */}
          <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/15 bg-slate-950/80 px-3 py-2 text-xs backdrop-blur-md">
            {activeQuest ? (
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <img
                  src="images/kenney/icon_trophy.png"
                  alt="미션"
                  className="h-4 w-4 shrink-0 object-contain opacity-90"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-extrabold text-slate-100">
                      미션: {activeQuest.title}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] font-black text-amber-300">
                      <img
                        src="images/kenney/coin_gold.png"
                        alt=""
                        className="h-3.5 w-3.5 object-contain"
                      />
                      +{activeQuest.rewardCoins}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((activeQuestProgress / activeQuest.target) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="font-mono text-[10px] font-bold text-slate-300">
                      {Math.min(activeQuestProgress, activeQuest.target)}/{activeQuest.target}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-amber-200">
                <img
                  src="images/kenney/medal_1.png"
                  alt="올클리어"
                  className="h-5 w-5 object-contain"
                />
                <span className="font-extrabold">모든 연구 미션 마스터 완료!</span>
              </div>
            )}

            {/* Tactile Focus-Ready Energy Capsule Tap Button */}
            {isFocusedReady && !currentOutcome && !capsuleClaimedForQ && (
              <button
                type="button"
                onClick={handleClaimFocusCapsule}
                className="arcade-btn-3d inline-flex shrink-0 animate-bounce items-center gap-1 rounded-xl border border-amber-300 border-b-2 border-b-amber-600 bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1.5 text-[11px] font-black text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.6)] hover:brightness-110"
              >
                <img
                  src="images/kenney/star_cartoon.png"
                  alt=""
                  className="h-3.5 w-3.5 object-contain"
                />
                <span>캡슐 +{Math.round(25 * getCoinMultiplier(idleState.upgrades))}</span>
              </button>
            )}
          </div>

          {/* Left Bottom Console: Power-Ups + Stakes OR Outcome Breakdown */}
          {!currentOutcome ? (
            <div className="shrink-0 space-y-2 rounded-2xl border border-white/15 bg-slate-950/80 p-3 backdrop-blur-md">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!isFocusedReady}
                  onClick={() => {
                    const next = !confidenceBoost;
                    setConfidenceBoost(next);
                    gameSound.playBoostToggle(next);
                  }}
                  className={`arcade-btn-3d flex items-center gap-2 rounded-xl border-2 border-b-4 px-2.5 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    confidenceBoost && isFocusedReady
                      ? 'border-amber-400 border-b-orange-600 bg-gradient-to-b from-amber-400/25 to-orange-500/25 text-amber-200'
                      : 'border-white/15 border-b-black/50 bg-white/10 text-slate-100 hover:bg-white/15'
                  }`}
                >
                  <img
                    src="images/textbook/u3_fusion_insulator.webp"
                    alt="확신 부스트"
                    className="h-8 w-8 shrink-0 rounded-full border border-amber-300/70 object-cover shadow-xs"
                  />
                  <div className="min-w-0">
                    <p className="truncate leading-tight">확신 부스트</p>
                    <p className="text-[10px] font-black text-amber-300">
                      {!isFocusedReady ? '정독후 해금' : confidenceBoost ? 'ON ×1.6' : '×1.6 / -55%'}
                    </p>
                  </div>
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
                  className={`arcade-btn-3d flex items-center gap-2 rounded-xl border-2 border-b-4 px-2.5 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    useShieldGuard
                      ? 'border-cyan-400 border-b-blue-600 bg-cyan-500/25 text-cyan-100'
                      : 'border-white/15 border-b-black/50 bg-white/10 text-slate-100 hover:bg-white/15'
                  }`}
                >
                  <img
                    src="images/textbook/u3_diy_insulator.webp"
                    alt="에너지 방패"
                    className="h-8 w-8 shrink-0 rounded-full border border-cyan-300/70 object-cover shadow-xs"
                  />
                  <div className="min-w-0">
                    <p className="truncate leading-tight">에너지 방패</p>
                    <p className="text-[10px] font-black text-cyan-200">
                      {useShieldGuard ? '가동 중' : `보유 ${gameState.shieldGuardCharges}개`}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={gameState.doubleSurgeCharges <= 0 || isStillRushing}
                  onClick={() => {
                    const next = !useDoubleSurge;
                    setUseDoubleSurge(next);
                    gameSound.playBoostToggle(next);
                  }}
                  className={`arcade-btn-3d flex items-center gap-2 rounded-xl border-2 border-b-4 px-2.5 py-2 text-left text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    useDoubleSurge
                      ? 'border-violet-400 border-b-purple-700 bg-violet-500/30 text-violet-100'
                      : 'border-white/15 border-b-black/50 bg-white/10 text-slate-100 hover:bg-white/15'
                  }`}
                >
                  <img
                    src="images/textbook/u3_thermal_camera.webp"
                    alt="2배 피버권"
                    className="h-8 w-8 shrink-0 rounded-full border border-violet-300/70 object-cover shadow-xs"
                  />
                  <div className="min-w-0">
                    <p className="truncate leading-tight">2배 피버권</p>
                    <p className="text-[10px] font-black text-violet-200">
                      {useDoubleSurge ? 'ON ×2' : `보유 ${gameState.doubleSurgeCharges}개`}
                    </p>
                  </div>
                </button>
              </div>

              {/* Live Stakes Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/45 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1 font-extrabold text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  성공 +{boostedPreviewGain.toLocaleString()} RP
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-extrabold ${
                    useShieldGuard ? 'text-cyan-300' : 'text-rose-300'
                  }`}
                >
                  {useShieldGuard ? (
                    <>
                      <Shield className="h-3.5 w-3.5" />
                      방패 보호 (손실 0)
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      실패 -{previewLoss.toLocaleString()} RP
                      {gameState.combo >= 1 ? ` · 콤보 0` : ''}
                    </>
                  )}
                </span>
              </div>
            </div>
          ) : (
            <div className="animate-game-pop shrink-0 space-y-2 rounded-2xl border border-white/20 bg-slate-950/85 p-3.5 backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <h4
                  className={`font-arcade text-base lg:text-lg ${
                    currentOutcome.shieldBlocked
                      ? 'text-cyan-300'
                      : currentOutcome.isCriticalLoss
                        ? 'text-rose-300'
                        : currentOutcome.kind === 'correct_rushed'
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                  }`}
                >
                  {currentOutcome.headline}
                </h4>
                <span
                  className={`shrink-0 rounded-full px-3 py-0.5 font-mono text-sm font-black ${
                    currentOutcome.shieldBlocked
                      ? 'bg-cyan-500 text-slate-950'
                      : currentOutcome.rpDelta >= 0
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-rose-600 text-white'
                  }`}
                >
                  {currentOutcome.shieldBlocked
                    ? '방어 · 0 RP'
                    : currentOutcome.rpDelta >= 0
                      ? `+${currentOutcome.rpDelta.toLocaleString()} RP`
                      : `${currentOutcome.rpDelta.toLocaleString()} RP`}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-200">{currentOutcome.detail}</p>

              {currentOutcome.isPositive && currentOutcome.kind !== 'correct_rushed' && (
                <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                  <span className="rounded-lg bg-white/10 px-2 py-0.5 text-emerald-200">
                    기본 {currentOutcome.baseRp} × {currentOutcome.multiplier}
                  </span>
                  {currentOutcome.focusBonus > 0 && (
                    <span className="rounded-lg bg-sky-500/20 px-2 py-0.5 text-sky-200">
                      정독 +{currentOutcome.focusBonus}
                    </span>
                  )}
                  {currentOutcome.usedConfidenceBoost && (
                    <span className="rounded-lg bg-amber-500/25 px-2 py-0.5 text-amber-200">
                      확신 ×1.6
                    </span>
                  )}
                  {currentOutcome.usedDoubleSurge && (
                    <span className="rounded-lg bg-violet-500/25 px-2 py-0.5 text-violet-200">
                      2배 피버
                    </span>
                  )}
                  {currentOutcome.bossBonus ? (
                    <span className="rounded-lg bg-rose-500/25 px-2 py-0.5 text-rose-200">
                      보스 +{currentOutcome.bossBonus}
                    </span>
                  ) : null}
                  {currentOutcome.shieldDelta > 0 && (
                    <span className="rounded-lg bg-teal-500/25 px-2 py-0.5 text-teal-200">
                      코어 +1
                    </span>
                  )}
                </div>
              )}

              {currentOutcome.unitCleared && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-100">
                  <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    {currentOutcome.unitCleared.unitNumber}단원 연구 미션 클리어! (+
                    {currentOutcome.unitCleared.bonusRp} RP
                    {currentOutcome.unitCleared.perfect ? ' · 무결점' : ''})
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN (7/12): High-Contrast Glossy Question & Big Touch Choices */}
        <section className="relative flex flex-col md:col-span-7 md:min-h-0">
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
            className={`flex h-full flex-col overflow-hidden rounded-3xl border-2 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-md transition-all duration-300 md:min-h-0 ${
              shakeKey > 0 && currentOutcome?.isCriticalLoss
                ? 'animate-game-shake border-rose-500'
                : currentOutcome?.shieldBlocked
                  ? 'border-cyan-400 shadow-[0_0_28px_rgba(34,211,238,0.3)]'
                  : currentOutcome?.isPositive
                    ? 'border-emerald-400 shadow-[0_0_28px_rgba(52,211,153,0.3)]'
                    : isBossStage
                      ? 'border-rose-400 shadow-[0_0_28px_rgba(244,63,94,0.28)]'
                      : isSuperFever
                        ? 'border-orange-400 shadow-[0_0_34px_rgba(249,115,22,0.38)]'
                        : isFever
                          ? 'border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.28)]'
                          : 'border-white/75'
            }`}
          >
            {/* Compact Top Strip: Question Metadata + Inline Focus Meter */}
            <div className="shrink-0 border-b border-slate-100 bg-slate-50/90 px-4 py-2.5 lg:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-xl px-2.5 py-1 font-mono text-xs font-black text-white ${
                      isBossStage
                        ? 'bg-gradient-to-r from-rose-600 to-amber-500'
                        : 'bg-slate-900'
                    }`}
                  >
                    {isBossStage ? `BOSS Q${currentIndex + 1}` : `Q${currentIndex + 1}`}
                  </span>
                  <span
                    className={`rounded-xl px-2.5 py-1 text-xs font-bold ${theme.badgeBg} ${theme.badgeText}`}
                  >
                    {getUnitTitle(currentQuestion.unitNumber)}
                  </span>
                  <span className="rounded-xl bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs">
                    {currentQuestion.type === 'multiple_choice'
                      ? '객관식'
                      : currentQuestion.type === 'true_false'
                        ? 'O/X 퀴즈'
                        : currentQuestion.type === 'short_answer'
                          ? '단답형'
                          : '서술형 탐구'}
                  </span>
                  <span
                    className={`rounded-xl px-2 py-1 text-[11px] font-extrabold ${
                      currentQuestion.difficulty === '상'
                        ? 'bg-rose-100 text-rose-700'
                        : currentQuestion.difficulty === '하'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    난이도 {currentQuestion.difficulty}
                  </span>
                  {retryQuestionIds.includes(currentQuestion.id) && (
                    <span className="rounded-xl bg-amber-100 px-2 py-1 text-[11px] font-black text-amber-800 ring-1 ring-amber-300">
                      복습 재도전
                    </span>
                  )}
                </div>

                {!currentOutcome ? (
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-extrabold ${
                        isFocusedReady
                          ? 'text-emerald-700'
                          : isStillRushing
                            ? 'text-amber-700'
                            : 'text-blue-700'
                      }`}
                    >
                      {isFocusedReady
                        ? '정독 완료 (+50 RP)'
                        : isStillRushing
                          ? '문제를 끝까지 정독하세요'
                          : `정독 ${Math.max(1, timingRules.focusSeconds - elapsedSeconds)}초 전`}
                    </span>
                    <span className="font-mono text-[11px] font-black text-slate-500">
                      {focusPercent}%
                    </span>
                  </div>
                ) : (
                  <span className="text-xs font-bold text-slate-500">
                    배점 {currentQuestion.points}점 · {presetTitle}
                  </span>
                )}
              </div>

              {!currentOutcome && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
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
              )}
            </div>

            {/* Middle Body: Prompt + Optional Image + Big Landscape Choices */}
            <div
              ref={rightScrollRef}
              className="flex flex-1 flex-col justify-center gap-3.5 overflow-y-auto px-4 py-3.5 md:min-h-0 lg:px-6 lg:py-4"
            >
              {/* Prompt + Optional Side-Friendly Compact Image */}
              <div
                className={
                  currentQuestion.image
                    ? 'grid grid-cols-1 items-center gap-3 lg:grid-cols-12'
                    : ''
                }
              >
                <h3
                  className={`text-lg leading-snug font-extrabold text-slate-900 lg:text-[21px] ${
                    currentQuestion.image ? 'lg:col-span-7' : ''
                  }`}
                >
                  {currentQuestion.prompt}
                </h3>

                {currentQuestion.image && (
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
                    className="group relative flex flex-col items-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2 text-left transition hover:border-blue-300 hover:bg-blue-50/40 lg:col-span-5"
                  >
                    <img
                      src={currentQuestion.image}
                      alt={currentQuestion.imageCaption || `문항 ${currentIndex + 1} 참고 자료`}
                      className="max-h-32 w-full rounded-xl bg-white object-contain shadow-2xs transition group-hover:scale-[1.02] lg:max-h-36"
                    />
                    <div className="mt-1.5 flex w-full items-center justify-between gap-1 px-1 text-[10px] text-slate-500">
                      <span className="truncate font-medium text-slate-600">
                        {currentQuestion.imageCaption || '교과서 참고 자료'}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-white px-1.5 py-0.5 font-bold text-blue-600 shadow-2xs">
                        <ZoomIn className="h-3 w-3" />
                        확대
                      </span>
                    </div>
                  </button>
                )}
              </div>

              {/* 2x2 Landscape Grid for Multiple Choice (Huge iPad Touch Targets!) */}
              {currentQuestion.type === 'multiple_choice' && currentQuestion.choices && (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:gap-3">
                  {currentQuestion.choices.map((choice, cIdx) => {
                    const selected = currentVal === cIdx;
                    const isCorrectChoice = currentOutcome && currentQuestion.answer === cIdx;
                    const isWrongSelected =
                      currentOutcome && selected && currentQuestion.answer !== cIdx;

                    let btnStyle =
                      'border-slate-200 border-b-slate-300 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50/50';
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
                        className={`arcade-btn-3d flex min-h-[64px] w-full items-center gap-3 rounded-2xl border-2 border-b-4 px-3.5 py-3 text-left text-sm disabled:cursor-default lg:min-h-[76px] lg:text-base ${btnStyle}`}
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black shadow-2xs ${
                            isCorrectChoice
                              ? 'bg-emerald-600 text-white'
                              : isWrongSelected
                                ? 'bg-rose-600 text-white'
                                : selected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {cIdx + 1}
                        </span>
                        <span className="flex-1 leading-snug">{choice}</span>
                        {isCorrectChoice && (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                        )}
                        {isWrongSelected && (
                          <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Huge Split O/X Arcade Pads */}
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
                        className={`arcade-btn-3d font-arcade rounded-2xl border-2 border-b-4 px-4 py-8 text-center text-3xl disabled:cursor-default lg:py-10 lg:text-4xl ${btnStyle}`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Short Answer */}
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
                    className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-4 text-lg font-bold focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-50"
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

              {/* Descriptive */}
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
                    className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-base leading-relaxed focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none disabled:bg-slate-50"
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

              {/* Post-Answer Science Learning Note (respects showWrongExplanations toggle) */}
              {currentOutcome &&
                currentQuestion.explanation &&
                examConfig.showWrongExplanations && (
                  <div className="animate-game-pop flex items-start gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/75 px-4 py-3 text-xs leading-relaxed text-slate-800 lg:text-sm">
                    <img
                      src={theme.iconImage}
                      alt="과학 핵심 노트"
                      className="mt-0.5 h-6 w-6 shrink-0 rounded-full border border-blue-200 bg-white object-cover"
                    />
                    <p>
                      <span className="font-extrabold text-blue-700">과학 핵심 노트: </span>
                      {currentQuestion.explanation}
                    </p>
                  </div>
                )}
            </div>

            {/* Pinned Bottom Action Button (Right-Thumb iPad Zone!) */}
            <div className="shrink-0 border-t border-slate-100 bg-slate-50/90 px-4 py-3 lg:px-6">
              {!currentOutcome ? (
                <button
                  type="button"
                  disabled={!hasAnswer}
                  onClick={handleLockAnswer}
                  className={`arcade-btn-3d font-arcade inline-flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 py-3.5 text-lg tracking-wide text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-45 lg:py-4 lg:text-xl ${
                    !hasAnswer
                      ? 'border-slate-500 bg-slate-400'
                      : isStillRushing
                        ? 'border-amber-700 bg-amber-500 hover:bg-amber-600'
                        : isBossStage
                          ? 'border-rose-800 bg-gradient-to-r from-rose-600 via-orange-500 to-amber-500 shadow-[0_0_24px_rgba(244,63,94,0.45)] hover:brightness-110'
                          : isFever
                            ? `border-orange-900/60 bg-gradient-to-r ${arcadeTheme.accentGradient} shadow-[0_0_24px_rgba(251,146,60,0.5)] ring-2 ring-amber-300/60 hover:brightness-110`
                            : `border-black/30 bg-gradient-to-r ${arcadeTheme.accentGradient} hover:brightness-110`
                  }`}
                >
                  {isBossStage ? <Crown className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                  {!hasAnswer
                    ? '답을 선택하거나 입력해 주세요'
                    : isStillRushing
                      ? `조금만 더 읽어볼까요? 그래도 ${arcadeTheme.actionVerb}`
                      : isBossStage
                        ? `보스 격파 · ${arcadeTheme.actionVerb}`
                        : `정답 확정 · ${arcadeTheme.actionVerb}`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleNextOrFinish}
                  className={`arcade-btn-3d font-arcade inline-flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 py-3.5 text-lg text-white shadow-lg disabled:opacity-60 lg:py-4 lg:text-xl ${
                    isLastQuestion
                      ? 'border-emerald-800 bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110'
                      : 'border-slate-950 bg-slate-900 hover:bg-slate-800'
                  }`}
                >
                  {isLastQuestion ? (
                    <>
                      <Send className="h-5 w-5" />
                      {submitting ? '제출하는 중...' : '최종 제출하고 탐험 카드 받기'}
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
              )}
            </div>
          </article>
        </section>
      </main>

      {showLeaderboard && (
        <GameLeaderboardModal
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCode}
          currentClassName={className}
          currentStudentNumber={studentNumber}
          currentLiveRp={gameState.rp}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {showWorkshop && (
        <IdleLabWorkshopModal
          idleState={idleState}
          combo={gameState.combo}
          onBuyUpgrade={handleBuyUpgrade}
          onClose={() => setShowWorkshop(false)}
        />
      )}

      {pendingCrate && (
        <MysteryCrateModal
          stageLabel={pendingCrate.stageLabel}
          choices={pendingCrate.choices}
          onClaim={handleClaimCrate}
        />
      )}
    </div>
  );
}

interface GamifiedCompletionViewProps {
  gameTheme: GameThemeId;
  submission: Submission;
  questions: Question[];
  examConfig: ExamConfig;
  currentSetIndex: number;
  currentDifficulty: DifficultyMode;
  retryIds: string[];
  gameState: GameSessionState;
  totalQuestions: number;
  googleScriptUrl: string;
  accessCode: string;
  errorMessage: string;
  onStartNextSet?: () => void;
  onRestart: () => void;
}

export function GamifiedCompletionView({
  gameTheme,
  submission,
  questions,
  examConfig,
  currentSetIndex,
  currentDifficulty,
  retryIds,
  gameState,
  totalQuestions,
  googleScriptUrl,
  accessCode,
  errorMessage,
  onStartNextSet,
  onRestart,
}: GamifiedCompletionViewProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'review' | 'leaderboard'>('summary');
  const [rankSnapshot, setRankSnapshot] = useState<{
    classRank: number | null;
    classTotal: number;
    overallRank: number | null;
    overallTotal: number;
  } | null>(null);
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
  const wrongCount = submission.answers.filter((ans) =>
    ans.type === 'descriptive' ? ans.earnedPoints < ans.maxPoints : ans.isCorrect === false
  ).length;
  const hasNextSet = currentSetIndex + 1 < examConfig.totalSets;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950 p-4 md:p-6">
      {/* Full-bleed Celebration World Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={arcadeTheme.previewBg}
          alt=""
          className="h-full w-full scale-105 object-cover opacity-45 blur-xs"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/75 via-indigo-950/70 to-amber-950/70" />
      </div>

      <ConfettiBurst burstKey={999} />

      {/* Landscape 2-Column Holographic Collector Card */}
      <div className="animate-holo-shimmer relative z-10 w-full max-w-5xl rounded-[2rem] bg-gradient-to-r from-amber-300 via-fuchsia-400 via-cyan-300 to-amber-300 p-1.5 shadow-2xl">
        <div className="animate-game-pop grid grid-cols-1 overflow-hidden rounded-[1.75rem] bg-white md:grid-cols-12">
          {/* Left Hero Rank Column */}
          <div
            className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${rank.gradient} px-6 py-8 text-center text-white md:col-span-5`}
          >
            <img
              src={arcadeTheme.previewBg}
              alt="테마 배경"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-overlay"
            />
            <div className="relative z-10 flex items-center justify-center gap-3">
              <img
                src={arcadeTheme.heroImage}
                alt="교과서 캐릭터"
                className="animate-arcade-bob h-20 w-auto object-contain drop-shadow-xl lg:h-24"
              />
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl border-2 border-white/70 bg-white/90 p-1.5 shadow-xl">
                <img
                  src={rank.iconImage}
                  alt={rank.title}
                  className="h-full w-full object-contain drop-shadow-sm"
                />
              </div>
              <img
                src={arcadeTheme.partnerImage}
                alt="교과서 동료 캐릭터"
                className="animate-arcade-bob h-20 w-auto object-contain drop-shadow-xl lg:h-24"
                style={{ animationDelay: '0.3s' }}
              />
            </div>
            <span className="relative z-10 mt-4 inline-flex items-center gap-1.5 rounded-full bg-black/30 px-4 py-1 text-xs font-black tracking-wider">
              <img
                src={arcadeTheme.iconImage}
                alt={arcadeTheme.name}
                className="h-4 w-4 rounded-full bg-white/80 object-contain"
              />
              {arcadeTheme.name} · RANK {rank.grade}
            </span>
            <h2 className="font-arcade relative z-10 mt-2 text-3xl lg:text-4xl">{rank.title}</h2>
            <p className="relative z-10 mt-1.5 max-w-sm text-xs leading-relaxed text-white/95 lg:text-sm">
              {rank.subtitle}
            </p>

            <div className="relative z-10 mt-5 inline-flex items-baseline gap-2 rounded-2xl border border-white/30 bg-black/30 px-6 py-3 shadow-lg backdrop-blur-xs">
              <span className="text-xs font-bold opacity-85">최종 탐구 에너지</span>
              <span className="font-mono text-4xl font-black tracking-tight">
                {animatedFinalRp.toLocaleString()}
              </span>
              <span className="text-sm font-bold opacity-90">RP</span>
            </div>

            {rankSnapshot && rankSnapshot.classRank && (
              <button
                type="button"
                onClick={() => setActiveTab('leaderboard')}
                className="relative z-10 mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/20 px-4 py-1 text-xs font-black text-white backdrop-blur-xs transition hover:bg-white/30"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-200" />
                우리 반 현재 {rankSnapshot.classRank}위 / {rankSnapshot.classTotal}명
              </button>
            )}
          </div>

          {/* Right Stats, Badges, Leaderboard Tabs & Confirmation Column */}
          <div className="flex flex-col justify-between space-y-4 p-5 md:col-span-7 lg:p-6">
            {/* Tab Switcher: 내 탐험 결과 | (오답 해설) | 명예의 전당 */}
            <div
              className={`grid gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1 ${
                examConfig.showWrongExplanations ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTab('summary')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                  activeTab === 'summary'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Award className="h-4 w-4 text-blue-600" />
                탐험 결과
              </button>
              {examConfig.showWrongExplanations && (
                <button
                  type="button"
                  onClick={() => setActiveTab('review')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                    activeTab === 'review'
                      ? 'bg-white text-indigo-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className="h-4 w-4 text-indigo-600" />
                  오답 해설 ({wrongCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('leaderboard')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                  activeTab === 'leaderboard'
                    ? 'bg-white text-amber-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Trophy className="h-4 w-4 text-amber-500" />
                명예의 전당
              </button>
            </div>

            {activeTab === 'summary' ? (
              <div className="max-h-[62dvh] space-y-3 overflow-y-auto pr-1">
                {/* Official Score Card & Next-Set Transition (when configured) */}
                {(examConfig.showScoreToStudent || hasNextSet) && (
                  <WrongAnswerReviewPanel
                    submission={submission}
                    questions={questions}
                    examConfig={{ ...examConfig, showWrongExplanations: false }}
                    currentSetIndex={currentSetIndex}
                    currentDifficulty={currentDifficulty}
                    retryIds={retryIds}
                    onStartNextSet={onStartNextSet}
                    compact
                  />
                )}

                <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] font-bold text-slate-500">최고 콤보</p>
                    <p className="mt-1 inline-flex items-center justify-center gap-1 font-mono text-2xl font-black text-amber-600">
                      <Flame className="h-5 w-5 text-amber-500" />
                      {gameState.maxCombo}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] font-bold text-slate-500">정독 집중률</p>
                    <p className="mt-1 font-mono text-2xl font-black text-blue-600">{focusRate}%</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] font-bold text-slate-500">보스 격파</p>
                    <p className="mt-1 inline-flex items-center justify-center gap-1 font-mono text-2xl font-black text-rose-600">
                      <Crown className="h-5 w-5 text-rose-500" />
                      {gameState.bossesDefeated}/3
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] font-bold text-slate-500">성공한 탐구</p>
                    <p className="mt-1 font-mono text-2xl font-black text-emerald-600">
                      {gameState.correctCount}/{totalQuestions}
                    </p>
                  </div>
                </div>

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
                          className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 shadow-2xs"
                        >
                          <img
                            src={b.iconImage}
                            alt={b.title}
                            className="h-6 w-6 rounded-full border border-amber-300 object-cover"
                          />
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

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
                  <p className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    {submission.className} {submission.studentNumber}번 {submission.studentName}{' '}
                    학생의 공식 평가 답안이 안전하게 제출되었습니다!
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
              </div>
            ) : activeTab === 'review' ? (
              <div className="max-h-[62dvh] overflow-y-auto pr-1">
                <WrongAnswerReviewPanel
                  submission={submission}
                  questions={questions}
                  examConfig={{ ...examConfig, showScoreToStudent: false }}
                  currentSetIndex={currentSetIndex}
                  currentDifficulty={currentDifficulty}
                  retryIds={retryIds}
                  onStartNextSet={onStartNextSet}
                  compact
                />
              </div>
            ) : (
              <div className="min-h-0 flex-1">
                <GameLeaderboardPanel
                  googleScriptUrl={googleScriptUrl}
                  accessCode={accessCode}
                  currentClassName={submission.className}
                  currentStudentNumber={submission.studentNumber}
                  compact
                  onRankResolved={setRankSnapshot}
                />
              </div>
            )}

            {/* Background pre-fetch so rank pill shows immediately on Summary tab too */}
            {activeTab === 'summary' && !rankSnapshot && (
              <div className="hidden">
                <GameLeaderboardPanel
                  googleScriptUrl={googleScriptUrl}
                  accessCode={accessCode}
                  currentClassName={submission.className}
                  currentStudentNumber={submission.studentNumber}
                  compact
                  onRankResolved={setRankSnapshot}
                />
              </div>
            )}

            <button
              type="button"
              onClick={onRestart}
              className="arcade-btn-3d w-full rounded-2xl border-2 border-slate-200 border-b-4 border-b-slate-300 bg-white py-3.5 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
            >
              처음 화면으로
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
