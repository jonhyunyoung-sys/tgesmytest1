import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Backpack,
  BookOpen,
  Building2,
  CheckCircle2,
  Crown,
  Dices,
  Flame,
  Send,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import {
  BOARD_ITEMS,
  BOARD_TILES,
  BOARD_TOKEN_OPTIONS,
  computeTotalAssets,
  createInitialDiceBoardState,
  evaluateBoardQuizAnswer,
  getBoardDangerTier,
  getBoardRankGrade,
  getBoardTileCoords,
  resolveBoardTileLanding,
  type BoardItemId,
  type BoardTile,
  type DiceBoardState,
  type QuizBoardRewardResult,
  type TileLandingEvent,
} from '../lib/diceBoardEngine';
import { getDifficultyLabel } from '../lib/personalizedExam';
import { gameSound } from '../lib/soundEffects';
import type { DifficultyMode, ExamConfig, Question, Submission } from '../types';
import { GameLeaderboardModal, GameLeaderboardPanel } from './GameLeaderboardModal';
import { OrnateFrameOverlay } from './GameUiChrome';
import { LiveRankTicker } from './LiveRankTicker';
import { WrongAnswerReviewPanel } from './WrongAnswerReviewPanel';

function DieFace({
  value,
  rolling,
  accent = 'white',
}: {
  value: number;
  rolling: boolean;
  accent?: 'white' | 'gold' | 'cursed';
}) {
  const safeVal = Math.max(1, Math.min(6, Math.round(value)));
  const ringClass =
    accent === 'gold'
      ? 'ring-2 ring-amber-300 bg-amber-300/20 shadow-[0_8px_24px_rgba(251,191,36,0.5)]'
      : accent === 'cursed'
        ? 'ring-2 ring-purple-400 bg-purple-500/25 shadow-[0_8px_24px_rgba(168,85,247,0.5)]'
        : 'bg-white/10 shadow-[0_10px_24px_rgba(0,0,0,0.45)]';

  return (
    <div
      className={`relative flex h-16 w-16 items-center justify-center rounded-2xl p-1 transition-transform duration-150 sm:h-20 sm:w-20 ${ringClass} ${
        rolling ? 'animate-dice-tumble scale-110' : 'hover:scale-105'
      }`}
    >
      <img
        src={`images/kenney/v2/die_${safeVal}.png`}
        alt={`주사위 ${safeVal}`}
        className={`h-full w-full object-contain drop-shadow-lg ${
          accent === 'gold'
            ? 'sepia-[.35] saturate-150'
            : accent === 'cursed'
              ? 'hue-rotate-[245deg] saturate-150'
              : ''
        }`}
      />
    </div>
  );
}

export interface DiceBoardCompletionPayload {
  totalAssets: number;
  gold: number;
  maxStreak: number;
  bossVisits: number;
  focusRate: number;
  laps: number;
  ownedLabCount: number;
  correctCount: number;
  wrongCount: number;
  rankGrade: 'S' | 'A' | 'B' | 'C';
}

interface DiceBoardGameProps {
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
  onComplete: (summary: DiceBoardCompletionPayload) => void;
}

export function DiceBoardGame({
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
}: DiceBoardGameProps) {
  const [board, setBoard] = useState<DiceBoardState>(() => createInitialDiceBoardState());
  const [tokenIdx, setTokenIdx] = useState<number>(0);
  const [nextQuestionIdx, setNextQuestionIdx] = useState<number>(0);
  const [muted, setMuted] = useState(false);

  // Overlays & modals
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizOutcome, setQuizOutcome] = useState<QuizBoardRewardResult | null>(null);
  const [itemBagOpen, setItemBagOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopNotice, setShopNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [loopDraftAnswer, setLoopDraftAnswer] = useState<string | number | undefined>(undefined);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [precisionPickOpen, setPrecisionPickOpen] = useState<string | null>(null); // item uid

  // Dice & movement animation state
  const [isMoving, setIsMoving] = useState(false);
  const [dieFace1, setDieFace1] = useState(6);
  const [dieFace2, setDieFace2] = useState<number | null>(null);
  const [lastRollTotal, setLastRollTotal] = useState<number | null>(null);
  const [landingEvent, setLandingEvent] = useState<TileLandingEvent | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: 'gold' | 'danger' | 'info' } | null>(
    null
  );

  const quizStartMsRef = useRef<number>(Date.now());
  const boardRef = useRef<DiceBoardState>(board);
  boardRef.current = board;

  const totalAssets = useMemo(() => computeTotalAssets(board), [board]);
  const ownedLabCount = Object.keys(board.ownedLabs).length;
  const remainingQuestions = Math.max(0, questions.length - nextQuestionIdx);
  const allQuestionsSolved = remainingQuestions === 0;
  const isLoopingExtra = questions.length > 0 && nextQuestionIdx >= questions.length;
  const activeQuestionIdx = questions.length > 0 ? nextQuestionIdx % questions.length : 0;
  const activeQuestion = questions[activeQuestionIdx] ?? null;
  const progressRatio = questions.length > 0 ? Math.min(1, nextQuestionIdx / questions.length) : 0;
  const dangerTier = getBoardDangerTier(progressRatio, board.laps);

  const currentQuizValue = isLoopingExtra
    ? loopDraftAnswer
    : activeQuestion
      ? responses[activeQuestion.id]
      : undefined;

  const setCurrentQuizValue = (val: number | string) => {
    if (!activeQuestion) return;
    if (isLoopingExtra) {
      setLoopDraftAnswer(val);
    } else {
      setResponses((prev) => ({ ...prev, [activeQuestion.id]: val }));
    }
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const showToast = (text: string, tone: 'gold' | 'danger' | 'info' = 'info') => {
    setToastMsg({ text, tone });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameSound.setMuted(next);
  };

  const openQuizModal = () => {
    if (questions.length === 0 || isMoving) return;
    setQuizOutcome(null);
    if (isLoopingExtra) {
      setLoopDraftAnswer(undefined);
    }
    quizStartMsRef.current = Date.now();
    setQuizOpen(true);
  };

  const handleLockQuizAnswer = () => {
    if (!activeQuestion || quizOutcome) return;
    const val = currentQuizValue;
    const hasAnswer =
      typeof val === 'number' || (typeof val === 'string' && val.trim().length > 0);
    if (!hasAnswer) return;

    const elapsedSeconds = Math.max(1, Math.round((Date.now() - quizStartMsRef.current) / 1000));
    const result = evaluateBoardQuizAnswer({
      state: board,
      question: activeQuestion,
      response: val ?? null,
      elapsedSeconds,
      progressRatio,
    });

    setBoard(result.nextState);
    setQuizOutcome(result);

    if (result.isCorrect) {
      if (result.newStreak >= 3) {
        gameSound.playFeverIgnite(result.newStreak >= 5 ? 3 : 2);
      } else {
        gameSound.playCoinPickup();
      }
    } else if (result.shieldBlockedPenalty) {
      gameSound.playShieldBlock();
    } else {
      gameSound.playCurseHit();
    }
  };

  const handleContinueNextQuiz = () => {
    const nextIdx = nextQuestionIdx + 1;
    setNextQuestionIdx(nextIdx);
    setQuizOutcome(null);
    setLoopDraftAnswer(undefined);
    quizStartMsRef.current = Date.now();
    if (nextIdx === questions.length) {
      showToast(
        '모든 공식 문제를 1회차 완료했습니다! [최종 제출하기]가 활성화되었으며, 계속 풀며 주사위를 모을 수 있습니다!',
        'gold'
      );
    }
  };

  const handleReturnToBoardFromQuiz = () => {
    if (quizOutcome) {
      const nextIdx = nextQuestionIdx + 1;
      setNextQuestionIdx(nextIdx);
      if (nextIdx === questions.length) {
        showToast('모든 공식 문제를 완료했습니다! 주사위를 굴린 뒤 [최종 제출]할 수 있습니다!', 'gold');
      }
    }
    setQuizOutcome(null);
    setLoopDraftAnswer(undefined);
    setQuizOpen(false);
  };

  const executeTokenMovement = (steps: number, direction: 1 | -1) => {
    setIsMoving(true);
    setLandingEvent(null);
    let moved = 0;
    let cursor = boardRef.current.position;
    let passedStart = false;

    const hop = () => {
      moved += 1;
      const prevCursor = cursor;
      cursor = (cursor + direction + 24) % 24;
      if (direction === 1 && prevCursor === 23 && cursor === 0) {
        passedStart = true;
      }
      gameSound.playTokenHop(moved);
      setBoard((prev) => ({ ...prev, position: cursor }));

      if (moved < steps) {
        window.setTimeout(hop, 155);
      } else {
        window.setTimeout(() => {
          const event = resolveBoardTileLanding(
            boardRef.current,
            cursor,
            passedStart,
            questions.length > 0 ? nextQuestionIdx / questions.length : 0
          );
          setBoard(event.nextState);
          setLandingEvent(event);
          setIsMoving(false);

          if (event.tone === 'gold') gameSound.playCoinPickup();
          else if (event.tone === 'item') gameSound.playCrateReveal('rare');
          else if (event.tone === 'danger') gameSound.playCurseHit();
          else if (event.tone === 'lab') gameSound.playFocusReady();

          if (event.openShop) {
            setShopOpen(true);
          }
        }, 220);
      }
    };

    window.setTimeout(hop, 120);
  };

  const handleRollDice = (forcedSteps?: number) => {
    if (isMoving) return;
    if (forcedSteps === undefined && board.dice <= 0) {
      openQuizModal();
      return;
    }

    const isDouble = forcedSteps === undefined && board.doubleDiceArmed;
    const isTurtle = board.curse?.kind === 'turtle';
    const isReverse = board.curse?.kind === 'reverse';

    // Consume 1 die (unless forcedSteps came from Precision Dice item)
    setBoard((prev) => ({
      ...prev,
      dice: forcedSteps === undefined ? Math.max(0, prev.dice - 1) : prev.dice,
      doubleDiceArmed: forcedSteps === undefined ? false : prev.doubleDiceArmed,
    }));

    setIsMoving(true);
    setLandingEvent(null);
    gameSound.playDiceRoll();

    const maxDie = isTurtle && forcedSteps === undefined ? 3 : 6;
    const final1 = forcedSteps ?? 1 + Math.floor(Math.random() * maxDie);
    const final2 = isDouble ? 1 + Math.floor(Math.random() * maxDie) : null;
    const totalSteps = final1 + (final2 ?? 0);

    let ticks = 0;
    const rollTimer = window.setInterval(() => {
      ticks += 1;
      setDieFace1(1 + Math.floor(Math.random() * 6));
      if (isDouble) setDieFace2(1 + Math.floor(Math.random() * 6));
      else setDieFace2(null);

      if (ticks >= 9) {
        window.clearInterval(rollTimer);
        setDieFace1(final1);
        setDieFace2(final2);
        setLastRollTotal(totalSteps);
        executeTokenMovement(totalSteps, isReverse ? -1 : 1);
      }
    }, 65);
  };

  const handleBuyOrUpgradeLab = (tile: BoardTile) => {
    const currentLv = board.ownedLabs[tile.index] ?? 0;
    if (currentLv >= 3) return;
    const cost = Math.round((tile.price ?? 150) * (currentLv === 0 ? 1 : 0.9));
    if (board.gold < cost) {
      showToast(`골드가 부족합니다! (필요: ${cost}G)`, 'danger');
      return;
    }
    gameSound.playLabBuild();
    const nextLv = currentLv + 1;
    setBoard((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      ownedLabs: { ...prev.ownedLabs, [tile.index]: nextLv },
      eventLogs: [
        `${tile.name} Lv.${nextLv} ${currentLv === 0 ? '건설' : '증축'} 완료! (-${cost}G)`,
        ...prev.eventLogs,
      ].slice(0, 8),
    }));
    setLandingEvent(null);
    showToast(`${tile.name} Lv.${nextLv} 완공!`, 'gold');
  };

  const handleUseItem = (uid: string, itemId: BoardItemId) => {
    if (isMoving) return;

    if (itemId === 'precision_dice') {
      setItemBagOpen(false);
      setPrecisionPickOpen(uid);
      return;
    }

    const consume = (updater: (prev: DiceBoardState) => DiceBoardState, msg: string) => {
      setBoard((prev) => {
        const filtered = prev.inventory.filter((it) => it.uid !== uid);
        const updated = updater({ ...prev, inventory: filtered });
        return {
          ...updated,
          eventLogs: [msg, ...updated.eventLogs].slice(0, 8),
        };
      });
      setItemBagOpen(false);
      showToast(msg, 'gold');
    };

    if (itemId === 'extra_dice') {
      gameSound.playCoinPickup();
      consume((p) => ({ ...p, dice: p.dice + 1 }), '보너스 주사위 사용! 주사위 +1개!');
      return;
    }
    if (itemId === 'gold_pouch') {
      gameSound.playCoinPickup();
      consume((p) => ({ ...p, gold: p.gold + 150 }), '탐구 골드 주머니 개봉! +150G!');
      return;
    }
    if (itemId === 'cleanse_potion') {
      gameSound.playShieldActivate();
      consume((p) => ({ ...p, curse: null }), '정화 해독 물약 사용! 모든 저주가 해제되었습니다!');
      return;
    }
    if (itemId === 'double_dice') {
      gameSound.playBoostToggle(true);
      consume(
        (p) => ({ ...p, doubleDiceArmed: true }),
        '더블 주사위 장전! 다음 굴림에서 주사위 2개를 굴립니다!'
      );
      return;
    }
    if (itemId === 'curse_shield') {
      gameSound.playShieldActivate();
      consume(
        (p) => ({ ...p, shieldArmed: true }),
        '플라즈마 수호 방패 가동! 함정/저주 페널티 1회 완벽 방어!'
      );
      return;
    }
    if (itemId === 'gold_blessing') {
      gameSound.playFeverIgnite(2);
      consume(
        (p) => ({ ...p, goldDoubleTurns: p.goldDoubleTurns + 3 }),
        '황금 2배 축복 발동! 앞으로 3턴간 모든 골드 2배!'
      );
      return;
    }
    if (itemId === 'warp_ticket') {
      gameSound.playFeverIgnite(3);
      const treasureTiles = [2, 9, 17, 23];
      const nextTreasure =
        treasureTiles.find((idx) => idx > board.position) ?? treasureTiles[0];
      consume(
        (p) => ({ ...p, position: nextTreasure, gold: p.gold + 180 }),
        `보물섬 워프! ${BOARD_TILES[nextTreasure].name}로 순간이동 + 180G!`
      );
      return;
    }
    if (itemId === 'royal_jackpot') {
      gameSound.playBossDefeat();
      consume(
        (p) => ({ ...p, gold: p.gold + 400, dice: p.dice + 2, curse: null }),
        '전설의 황금 왕관 발동! +400G · 주사위 +2개 · 저주 완전 해제!'
      );
    }
  };

  const handlePrecisionDicePick = (steps: number) => {
    if (!precisionPickOpen) return;
    const uid = precisionPickOpen;
    setPrecisionPickOpen(null);
    setBoard((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((it) => it.uid !== uid),
      eventLogs: [`황금 지정 주사위 사용! 정확히 ${steps}칸 이동!`, ...prev.eventLogs].slice(0, 8),
    }));
    handleRollDice(steps);
  };

  const handleBuyShopItem = (itemId: BoardItemId) => {
    const def = BOARD_ITEMS[itemId];
    let insufficient = false;
    setBoard((prev) => {
      if (prev.gold < def.shopPrice) {
        insufficient = true;
        return prev;
      }
      return {
        ...prev,
        gold: prev.gold - def.shopPrice,
        inventory: [
          ...prev.inventory,
          { uid: `shop-${Date.now()}-${Math.floor(Math.random() * 999)}`, itemId },
        ],
        eventLogs: [`비밀 상점에서 [${def.name}] 구입! (-${def.shopPrice}G)`, ...prev.eventLogs].slice(
          0,
          8
        ),
      };
    });
    if (insufficient) {
      setShopNotice({ tone: 'err', text: `골드가 부족합니다! (필요: ${def.shopPrice}G)` });
      showToast(`골드가 부족합니다! (필요: ${def.shopPrice}G)`, 'danger');
      return;
    }
    gameSound.playUpgradeBuy();
    setShopNotice({
      tone: 'ok',
      text: `[${def.name}] 구입 완료! 아이템 가방에 추가되었습니다.`,
    });
    showToast(`[${def.name}] 아이템을 구입했습니다!`, 'gold');
  };

  const handleFinishAndSubmit = () => {
    if (!allQuestionsSolved || submitting) return;
    gameSound.playVictory();
    const assets = computeTotalAssets(board);
    const rank = getBoardRankGrade(assets);
    onComplete({
      totalAssets: assets,
      gold: board.gold,
      maxStreak: board.maxStreak,
      bossVisits: board.bossVisits,
      focusRate:
        questions.length > 0 ? Math.round((board.focusedCount / questions.length) * 100) : 100,
      laps: board.laps,
      ownedLabCount: Object.keys(board.ownedLabs).length,
      correctCount: board.correctCount,
      wrongCount: board.wrongCount,
      rankGrade: rank.grade,
    });
  };

  const isFever = board.streak >= 3;

  return (
    <div
      className="fixed inset-0 z-30 flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Atmospheric Board Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="images/game/bg_unit2_dew.webp"
          alt=""
          className="h-full w-full scale-105 object-cover opacity-30 blur-[2px]"
        />
        <div
          className={`absolute inset-0 transition-colors duration-700 ${
            board.curse
              ? 'bg-gradient-to-br from-purple-950/90 via-slate-950/85 to-rose-950/90'
              : isFever
                ? 'bg-gradient-to-br from-indigo-950/80 via-slate-900/75 to-amber-950/80'
                : 'bg-gradient-to-br from-slate-950/85 via-indigo-950/80 to-emerald-950/85'
          }`}
        />
      </div>

      {/* Floating Toast */}
      {toastMsg && (
        <div
          className={`animate-game-pop fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-2xl border-2 px-5 py-2.5 text-sm font-black shadow-2xl backdrop-blur-md ${
            toastMsg.tone === 'gold'
              ? 'border-amber-300 bg-amber-950/95 text-amber-200'
              : toastMsg.tone === 'danger'
                ? 'border-rose-400 bg-rose-950/95 text-rose-200'
                : 'border-cyan-300 bg-slate-900/95 text-cyan-200'
          }`}
        >
          {toastMsg.text}
        </div>
      )}

      {/* TOP UI BAR: 아이템 · 돈(골드) · 주사위 · 문제 풀기 버튼 */}
      <header className="relative z-20 shrink-0 border-b border-white/15 bg-slate-950/85 px-3 py-2 backdrop-blur-md md:px-5">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2">
          {/* Left Identity */}
          <div className="flex items-center gap-2">
            <div
              onClick={onSecretLogoTap}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 px-3 py-1.5 shadow-md"
            >
              <Dices className="h-5 w-5 text-amber-300" />
              <span className="font-arcade text-sm tracking-wide text-white lg:text-base">
                사이언스 마블
              </span>
            </div>
            <span className="hidden rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-100 lg:inline-block">
              {className} {studentNumber}번 {studentName}
            </span>
            <span className="rounded-lg bg-black/50 px-2.5 py-1 font-mono text-xs font-black text-sky-200">
              {examConfig.totalSets > 1 ? `SET ${currentSetIndex + 1}/${examConfig.totalSets} · ` : ''}
              문제 {nextQuestionIdx}/{questions.length}
            </span>
            <span className="hidden rounded-lg bg-violet-500/25 px-2 py-1 text-[11px] font-bold text-violet-200 md:inline-block">
              {getDifficultyLabel(currentDifficulty)}
            </span>
          </div>

          {/* Right Core Controls: 아이템 | 돈(골드) | 주사위 | [문제 풀기] | 순위표 | 음소거 */}
          <div className="flex flex-wrap items-center gap-2 lg:gap-2.5">
            {/* 1. 아이템 버튼 */}
            <button
              type="button"
              onClick={() => setItemBagOpen(true)}
              className="arcade-btn-3d relative inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/60 border-b-2 border-b-cyan-700 bg-cyan-500/20 px-3 py-1.5 text-xs font-black text-cyan-100 transition hover:bg-cyan-500/30"
            >
              <Backpack className="h-4 w-4 text-cyan-300" />
              <span>아이템</span>
              <span className="rounded-full bg-cyan-400 px-1.5 py-0.5 font-mono text-[11px] font-black text-slate-950">
                {board.inventory.length}
              </span>
            </button>

            {/* 2. 돈 (골드) 표시 */}
            <div
              title={`보유 골드 ${board.gold.toLocaleString()}G + 연구소 가치 = 총 자산 ${totalAssets.toLocaleString()}G`}
              className="flex items-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-500/15 px-3 py-1.5"
            >
              <img
                src="images/kenney/coin_gold.png"
                alt="골드"
                className="h-5 w-5 object-contain"
              />
              <span className="font-mono text-sm font-black text-amber-300 lg:text-base">
                {board.gold.toLocaleString()}G
              </span>
              <span className="hidden rounded-md bg-black/35 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-100/80 xl:inline">
                총자산 {totalAssets.toLocaleString()}G
              </span>
            </div>

            {/* 3. 주사위 보유 수 */}
            <div className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-black">
              <Dices className="h-4 w-4 text-emerald-300" />
              <span className="font-mono text-sm text-emerald-300">{board.dice}</span>
              <span className="hidden text-[11px] text-slate-300 sm:inline">주사위</span>
            </div>

            {/* 4. 핵심 [문제 풀기] 버튼 (1회차 이후에도 무한 순환 문제 풀이 + [최종 제출하기]) */}
            {!allQuestionsSolved ? (
              <button
                type="button"
                disabled={isMoving}
                onClick={openQuizModal}
                className={`arcade-btn-3d font-arcade inline-flex items-center gap-1.5 rounded-xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-4 py-2 text-sm text-white shadow-[0_0_20px_rgba(249,115,22,0.55)] transition hover:brightness-110 disabled:opacity-50 lg:text-base ${
                  board.dice === 0 ? 'animate-pulse ring-2 ring-amber-200' : ''
                }`}
              >
                <BookOpen className="h-4 w-4" />
                <span>문제 풀기 ({remainingQuestions})</span>
              </button>
            ) : (
              <>
                {questions.length > 0 && (
                  <button
                    type="button"
                    disabled={isMoving}
                    onClick={openQuizModal}
                    className="arcade-btn-3d font-arcade inline-flex items-center gap-1.5 rounded-xl border-b-4 border-amber-700 bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-2 text-xs text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.45)] hover:brightness-110 disabled:opacity-50 lg:text-sm"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>추가 문제 ({Math.floor(nextQuestionIdx / questions.length) + 1}회차)</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={submitting || isMoving}
                  onClick={handleFinishAndSubmit}
                  className="arcade-btn-3d font-arcade inline-flex items-center gap-1.5 rounded-xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-sm text-white shadow-[0_0_22px_rgba(16,185,129,0.6)] hover:brightness-110 disabled:opacity-50 lg:text-base"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? '제출 중...' : '최종 제출하기'}</span>
                </button>
              </>
            )}

            {/* 실시간 순위표 & 음소거 */}
            <LiveRankTicker
              googleScriptUrl={googleScriptUrl}
              accessCode={accessCode}
              className={className}
              studentNumber={studentNumber}
              studentName={studentName}
              themeId="dice_board"
              rp={totalAssets}
              maxCombo={board.maxStreak}
              bossesDefeated={board.bossVisits}
              progressCurrent={nextQuestionIdx}
              progressTotal={questions.length}
              onOpenLeaderboard={() => setShowLeaderboard(true)}
            />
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
      </header>

      {/* MAIN FULL-SCREEN 24-TILE BOARD (8 cols × 6 rows) */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 p-2 sm:p-3">
        <div className="grid h-full w-full grid-cols-8 grid-rows-6 gap-1.5 sm:gap-2">
          {/* 24 Perimeter Board Tiles */}
          {BOARD_TILES.map((tile) => {
            const { col, row } = getBoardTileCoords(tile.index);
            const isHere = board.position === tile.index;
            const ownedLv = board.ownedLabs[tile.index] ?? 0;

            return (
              <div
                key={tile.index}
                style={{ gridColumn: col, gridRow: row }}
                className={`relative flex flex-col justify-between overflow-hidden rounded-xl border-2 p-1.5 transition-all duration-200 sm:rounded-2xl sm:p-2 ${
                  isHere
                    ? 'z-20 scale-[1.04] border-amber-300 bg-slate-800/95 shadow-[0_0_24px_rgba(251,191,36,0.75)] ring-2 ring-amber-200/70'
                    : ownedLv > 0
                      ? 'border-emerald-400/80 bg-emerald-950/75 shadow-md'
                      : `${tile.accentBorder}/50 bg-slate-900/85 hover:border-white/50`
                }`}
              >
                {/* Top Colored Header Strip */}
                <div
                  className={`flex items-center justify-between gap-1 rounded-md bg-gradient-to-r px-1.5 py-0.5 text-[9px] font-black text-white sm:text-[10px] ${tile.accentBg}`}
                >
                  <span className="truncate">{tile.shortLabel}</span>
                  {tile.kind === 'lab' && ownedLv > 0 && (
                    <span className="shrink-0 rounded bg-black/40 px-1 text-[9px] text-amber-200">
                      Lv.{ownedLv}
                    </span>
                  )}
                  {tile.kind === 'lab' && ownedLv === 0 && tile.price && (
                    <span className="hidden shrink-0 font-mono text-[9px] opacity-90 sm:inline">
                      {tile.price}G
                    </span>
                  )}
                </div>

                {/* Center Art (Textbook Photo Backdrop + Kenney CC0 Emblem) */}
                <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-lg py-0.5">
                  {tile.bgImage && (
                    <img
                      src={tile.bgImage}
                      alt=""
                      className="pointer-events-none absolute inset-0 h-full w-full rounded-lg object-cover opacity-40"
                    />
                  )}
                  <img
                    src={tile.image}
                    alt={tile.name}
                    className={`relative z-10 h-8 w-8 rounded-lg object-cover sm:h-11 sm:w-11 ${
                      tile.kind === 'lab' || tile.kind === 'trap'
                        ? 'border border-white/30 bg-white shadow'
                        : 'object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]'
                    }`}
                  />

                  {/* Animated Textbook Character Token standing on this tile! */}
                  {isHere && (
                    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                      <div className="animate-arcade-bob relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-300 bg-gradient-to-b from-amber-200 to-amber-500 p-0.5 shadow-[0_6px_16px_rgba(0,0,0,0.65)] sm:h-14 sm:w-14">
                        <img
                          src={BOARD_TOKEN_OPTIONS[tokenIdx].image}
                          alt="내 말"
                          className="h-full w-full rounded-full bg-white object-contain"
                        />
                        <span className="absolute -bottom-1 rounded-full bg-slate-950 px-1.5 text-[8px] font-black text-amber-300">
                          ME
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Owned Flag Indicator */}
                {ownedLv > 0 && (
                  <div className="flex items-center justify-center gap-0.5 text-[9px] font-black text-emerald-300">
                    <Building2 className="h-2.5 w-2.5" />
                    <span className="hidden sm:inline">
                      +{(tile.baseDividend ?? 80) * ownedLv}G
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {/* CENTER BOARD PLAZA (cols 2..7, rows 2..5) */}
          <div className="relative col-span-6 col-start-2 row-span-4 row-start-2 flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-amber-300/35 bg-slate-900/85 p-3 shadow-2xl backdrop-blur-md sm:p-4">
            <img
              src="images/kenney/v2/bg_grass.png"
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"
            />
            <OrnateFrameOverlay opacityClass="opacity-30" />
            {/* Plaza Top: Streak + Token Picker + Active Buffs + Curse Banner */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-black ${
                    board.streak >= 5
                      ? 'bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500 text-slate-950 shadow-md'
                      : board.streak >= 3
                        ? 'bg-amber-400/25 text-amber-200 ring-1 ring-amber-400/70'
                        : 'bg-white/10 text-slate-200'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  연속 정답 {board.streak}회
                  {board.streak >= 2 && (
                    <span className="ml-1 text-[10px] opacity-90">
                      (다음 정답: {board.streak >= 4 ? '전설 아이템!' : '레어 아이템!'})
                    </span>
                  )}
                </span>

                <span className="rounded-full bg-white/10 px-2.5 py-1 font-bold text-slate-200">
                  완주 {board.laps}바퀴 · 연구소 {ownedLabCount}/9
                </span>

                <span
                  title="게임 진행도와 완주 횟수가 높아질수록 함정/페널티 난이도와 보상이 함께 상승합니다!"
                  className={`rounded-full px-2.5 py-1 text-[11px] font-black ${dangerTier.badgeStyle}`}
                >
                  {dangerTier.label}
                </span>

                {/* 1-Tap Official Textbook Character Token Selector */}
                <button
                  type="button"
                  onClick={() => {
                    gameSound.playSelect();
                    setTokenIdx((prev) => (prev + 1) % BOARD_TOKEN_OPTIONS.length);
                  }}
                  title="교과서 캐릭터 말 변경"
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-100 hover:bg-white/20"
                >
                  <img
                    src={BOARD_TOKEN_OPTIONS[tokenIdx].image}
                    alt=""
                    className="h-4 w-4 rounded-full bg-white object-contain"
                  />
                  <span className="hidden sm:inline">{BOARD_TOKEN_OPTIONS[tokenIdx].name}</span>
                </button>
              </div>

              {/* Active Buffs & Curse */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
                {board.doubleDiceArmed && (
                  <span className="rounded-full bg-cyan-400/25 px-2.5 py-1 text-cyan-200 ring-1 ring-cyan-300">
                    더블 주사위 ON
                  </span>
                )}
                {board.shieldArmed && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/25 px-2.5 py-1 text-sky-200 ring-1 ring-sky-300">
                    <Shield className="h-3 w-3" />
                    수호 방패 ON
                  </span>
                )}
                {board.goldDoubleTurns > 0 && (
                  <span className="rounded-full bg-amber-400/25 px-2.5 py-1 text-amber-200 ring-1 ring-amber-300">
                    골드 ×2 ({board.goldDoubleTurns}턴)
                  </span>
                )}
                {board.curse && (
                  <span className="inline-flex animate-pulse items-center gap-1 rounded-full bg-purple-600/80 px-2.5 py-1 text-white ring-1 ring-purple-300">
                    <Skull className="h-3.5 w-3.5" />
                    {board.curse.name} ({board.curse.turnsLeft}턴)
                  </span>
                )}
              </div>
            </div>

            {/* Plaza Middle: 3D Dice Roller OR Precision 1~6 Picker */}
            <div className="my-2 flex flex-1 flex-col items-center justify-center gap-3">
              {precisionPickOpen ? (
                <div className="animate-game-pop w-full max-w-md rounded-2xl border-2 border-cyan-300 bg-cyan-950/80 p-4 text-center">
                  <p className="font-arcade text-lg text-cyan-200">
                    황금 지정 주사위 — 원하는 숫자를 선택하세요!
                  </p>
                  <div className="mt-3 grid grid-cols-6 gap-2">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => handlePrecisionDicePick(n)}
                        className="arcade-btn-3d font-arcade rounded-xl border-b-4 border-cyan-700 bg-cyan-400 py-3 text-2xl text-slate-950 hover:brightness-110"
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative flex items-center justify-center gap-4">
                    <img
                      src="images/kenney/v2/vfx_light.png"
                      alt=""
                      className="vfx-screen animate-vfx-spin-glow pointer-events-none absolute top-1/2 left-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 object-contain opacity-55"
                    />
                    <img
                      src="images/kenney/v2/vfx_star.png"
                      alt=""
                      className="vfx-screen pointer-events-none absolute -top-4 -right-6 h-12 w-12 object-contain opacity-70"
                    />
                    <DieFace
                      value={dieFace1}
                      rolling={isMoving && lastRollTotal === null}
                      accent={
                        board.curse
                          ? 'cursed'
                          : board.doubleDiceArmed || board.goldDoubleTurns > 0
                            ? 'gold'
                            : 'white'
                      }
                    />
                    {(board.doubleDiceArmed || dieFace2 !== null) && (
                      <DieFace
                        value={dieFace2 ?? 6}
                        rolling={isMoving && lastRollTotal === null}
                        accent="gold"
                      />
                    )}
                  </div>

                  {/* Primary Roll Button */}
                  {board.dice > 0 ? (
                    <button
                      type="button"
                      disabled={isMoving}
                      onClick={() => handleRollDice()}
                      className="arcade-btn-3d font-arcade inline-flex items-center gap-2.5 rounded-2xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-8 py-3 text-lg text-slate-950 shadow-[0_0_28px_rgba(52,211,153,0.45)] transition hover:brightness-110 disabled:opacity-50 sm:text-xl"
                    >
                      <Dices className="h-6 w-6" />
                      <span>
                        {isMoving
                          ? '말이 이동하는 중...'
                          : board.doubleDiceArmed
                            ? `더블 주사위 굴리기! (보유 ${board.dice})`
                            : `주사위 굴리기! (보유 ${board.dice})`}
                      </span>
                    </button>
                  ) : !allQuestionsSolved ? (
                    <button
                      type="button"
                      disabled={isMoving}
                      onClick={openQuizModal}
                      className="arcade-btn-3d font-arcade inline-flex items-center gap-2 rounded-2xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-400 to-orange-500 px-7 py-3 text-base text-slate-950 shadow-[0_0_24px_rgba(251,146,60,0.45)] hover:brightness-110 sm:text-lg"
                    >
                      <BookOpen className="h-5 w-5" />
                      <span>주사위가 0개! 문제 풀고 주사위 얻기</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleFinishAndSubmit}
                      className="arcade-btn-3d font-arcade inline-flex items-center gap-2 rounded-2xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-400 to-teal-500 px-8 py-3 text-lg text-slate-950 shadow-lg hover:brightness-110"
                    >
                      <Send className="h-5 w-5" />
                      <span>모든 탐험 완료! 최종 결과 제출하기</span>
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Plaza Bottom: Tile Action / Event Banner + Live Activity Feed */}
            <div className="rounded-2xl border border-white/15 bg-black/45 p-3">
              {landingEvent ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-arcade text-sm sm:text-base ${
                        landingEvent.tone === 'gold'
                          ? 'text-amber-300'
                          : landingEvent.tone === 'danger'
                            ? 'text-rose-300'
                            : landingEvent.tone === 'item'
                              ? 'text-fuchsia-300'
                              : 'text-cyan-200'
                      }`}
                    >
                      {landingEvent.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-200">{landingEvent.description}</p>
                  </div>

                  {landingEvent.canBuyLabTile && (
                    <button
                      type="button"
                      onClick={() => handleBuyOrUpgradeLab(landingEvent.canBuyLabTile!)}
                      className="arcade-btn-3d inline-flex shrink-0 items-center gap-1.5 rounded-xl border-b-4 border-amber-700 bg-gradient-to-r from-amber-400 to-yellow-400 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110"
                    >
                      <Building2 className="h-4 w-4" />
                      건설 ({landingEvent.canBuyLabTile.price}G)
                    </button>
                  )}

                  {landingEvent.canUpgradeLabTile && (
                    <button
                      type="button"
                      onClick={() => handleBuyOrUpgradeLab(landingEvent.canUpgradeLabTile!)}
                      className="arcade-btn-3d inline-flex shrink-0 items-center gap-1.5 rounded-xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-400 to-teal-400 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110"
                    >
                      <Sparkles className="h-4 w-4" />
                      증축 ({Math.round((landingEvent.canUpgradeLabTile.price ?? 150) * 0.9)}G)
                    </button>
                  )}

                  {landingEvent.openShop && (
                    <button
                      type="button"
                      onClick={() => {
                        setShopNotice(null);
                        setShopOpen(true);
                      }}
                      className="arcade-btn-3d inline-flex shrink-0 items-center gap-1.5 rounded-xl border-b-4 border-cyan-700 bg-cyan-400 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      상점 열기
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                  <span className="truncate font-semibold">{board.eventLogs[0]}</span>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    현재 칸: {BOARD_TILES[board.position].name}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* QUIZ CHALLENGE MODAL ([문제 풀기]) */}
      {quizOpen && activeQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-5">
          <div className="animate-game-pop flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-amber-300/80 bg-white text-slate-900 shadow-2xl">
            {/* Quiz Header with Streak Reward Ladder */}
            <div className="shrink-0 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-3.5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-amber-400 px-2.5 py-0.5 font-mono text-xs font-black text-slate-950">
                    {isLoopingExtra
                      ? `무한 순환 ${Math.floor(nextQuestionIdx / questions.length) + 1}회차 · Q${activeQuestionIdx + 1}/${questions.length}`
                      : `Q${nextQuestionIdx + 1} / ${questions.length}`}
                  </span>
                  <span className="rounded-lg bg-white/15 px-2.5 py-0.5 text-xs font-bold">
                    {getUnitTitle(activeQuestion.unitNumber)}
                  </span>
                  <span className="rounded-lg bg-violet-500/35 px-2 py-0.5 text-[11px] font-bold text-violet-100">
                    난이도 {activeQuestion.difficulty}
                  </span>
                  {retryQuestionIds.includes(activeQuestion.id) && (
                    <span className="rounded-lg bg-amber-500 px-2 py-0.5 text-[11px] font-black text-slate-950">
                      복습 재도전
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-black text-amber-300">
                    <Flame className="h-3.5 w-3.5" />
                    현재 {board.streak}연속
                  </span>
                  {!quizOutcome && (
                    <button
                      type="button"
                      onClick={() => setQuizOpen(false)}
                      className="rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
                      title="말판으로 돌아가기"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Risk/Reward Preview Strip */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/35 px-3 py-1.5 text-[11px]">
                <span className="font-bold text-emerald-300">
                  정답 시: 주사위 +{board.streak + 1 >= 4 ? 2 : 1} · 골드 +
                  {board.streak === 0
                    ? '50G'
                    : board.streak === 1
                      ? '110G + 랜덤 일반 아이템'
                      : board.streak === 2
                        ? '190G + 레어 아이템!'
                        : board.streak === 3
                          ? '280G + 레어 아이템!'
                          : '400G + 전설 아이템!'}
                </span>
                <span className="font-bold text-rose-300">
                  {board.shieldArmed
                    ? '수호 방패 가동 중 (오답 페널티 1회 방어!)'
                    : '오답 시: 주사위 감소 / 아이템 삭제 / 저주 중 랜덤 발동!'}
                </span>
              </div>
            </div>

            {/* Question Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className={activeQuestion.image ? 'grid grid-cols-1 items-center gap-3 md:grid-cols-12' : ''}>
                <h3
                  className={`text-lg leading-snug font-extrabold text-slate-900 ${
                    activeQuestion.image ? 'md:col-span-7' : ''
                  }`}
                >
                  {activeQuestion.prompt}
                </h3>
                {activeQuestion.image && (
                  <button
                    type="button"
                    onClick={() =>
                      onZoomImage({
                        src: activeQuestion.image!,
                        caption: activeQuestion.imageCaption || '교과서 참고 자료',
                      })
                    }
                    className="group flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-2 md:col-span-5"
                  >
                    <img
                      src={activeQuestion.image}
                      alt={activeQuestion.imageCaption || '참고 자료'}
                      className="max-h-36 w-full rounded-xl bg-white object-contain"
                    />
                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-blue-600">
                      <ZoomIn className="h-3 w-3" />
                      크게 보기
                    </span>
                  </button>
                )}
              </div>

              {/* Multiple Choice */}
              {activeQuestion.type === 'multiple_choice' && activeQuestion.choices && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeQuestion.choices.map((choice, cIdx) => {
                    const selected = currentQuizValue === cIdx;
                    const isRight = quizOutcome && activeQuestion.answer === cIdx;
                    const isWrongPick = quizOutcome && selected && activeQuestion.answer !== cIdx;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        disabled={Boolean(quizOutcome)}
                        onClick={() => {
                          gameSound.playSelect();
                          setCurrentQuizValue(cIdx);
                        }}
                        className={`arcade-btn-3d flex min-h-[60px] items-center gap-3 rounded-2xl border-2 border-b-4 px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                          isRight
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                            : isWrongPick
                              ? 'border-rose-500 bg-rose-50 text-rose-950'
                              : selected
                                ? 'border-blue-600 bg-blue-50 text-blue-950'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                            isRight
                              ? 'bg-emerald-600 text-white'
                              : isWrongPick
                                ? 'bg-rose-600 text-white'
                                : selected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {cIdx + 1}
                        </span>
                        <span className="flex-1">{choice}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* True / False */}
              {activeQuestion.type === 'true_false' && activeQuestion.choices && (
                <div className="grid grid-cols-2 gap-3">
                  {activeQuestion.choices.map((choice, cIdx) => {
                    const selected = currentQuizValue === cIdx;
                    const isRight = quizOutcome && activeQuestion.answer === cIdx;
                    const isWrongPick = quizOutcome && selected && activeQuestion.answer !== cIdx;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        disabled={Boolean(quizOutcome)}
                        onClick={() => {
                          gameSound.playSelect();
                          setCurrentQuizValue(cIdx);
                        }}
                        className={`arcade-btn-3d font-arcade rounded-2xl border-2 border-b-4 py-7 text-3xl transition ${
                          isRight
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                            : isWrongPick
                              ? 'border-rose-500 bg-rose-50 text-rose-800'
                              : selected
                                ? 'border-blue-600 bg-blue-50 text-blue-800'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Short Answer */}
              {activeQuestion.type === 'short_answer' && (
                <input
                  type="text"
                  disabled={Boolean(quizOutcome)}
                  value={String(currentQuizValue ?? '')}
                  onPaste={onBlockedPaste}
                  onDrop={(e) => e.preventDefault()}
                  onChange={(e) => setCurrentQuizValue(e.target.value)}
                  placeholder="정답을 직접 입력하세요"
                  className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3.5 text-base font-bold focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
              )}

              {/* Descriptive */}
              {activeQuestion.type === 'descriptive' && (
                <div className="space-y-1.5">
                  <textarea
                    rows={4}
                    disabled={Boolean(quizOutcome)}
                    value={String(currentQuizValue ?? '')}
                    onPaste={onBlockedPaste}
                    onDrop={(e) => e.preventDefault()}
                    onChange={(e) => setCurrentQuizValue(e.target.value)}
                    placeholder="배운 과학 원리와 핵심 용어를 넣어 자세히 써 보세요."
                    className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-sm leading-relaxed focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                  />
                  <p className="text-[11px] text-slate-500">
                    핵심 과학 키워드 중심으로 자동 채점되어 즉시 주사위와 보상이 지급됩니다!
                  </p>
                </div>
              )}

              {/* Result Reward / Penalty Card */}
              {quizOutcome && (
                <div
                  className={`animate-game-pop rounded-2xl border-2 p-4 ${
                    quizOutcome.isCorrect
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : quizOutcome.shieldBlockedPenalty
                        ? 'border-cyan-400 bg-cyan-50 text-cyan-950'
                        : 'border-rose-400 bg-rose-50 text-rose-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-arcade flex items-center gap-1.5 text-lg">
                      {quizOutcome.isCorrect ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : quizOutcome.shieldBlockedPenalty ? (
                        <Shield className="h-5 w-5 text-cyan-600" />
                      ) : (
                        <XCircle className="h-5 w-5 text-rose-600" />
                      )}
                      {quizOutcome.headline}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-black">
                      {quizOutcome.diceDelta !== 0 && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${
                            quizOutcome.diceDelta > 0
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          주사위 {quizOutcome.diceDelta > 0 ? `+${quizOutcome.diceDelta}` : quizOutcome.diceDelta}
                        </span>
                      )}
                      {quizOutcome.goldDelta !== 0 && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${
                            quizOutcome.goldDelta > 0
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {quizOutcome.goldDelta > 0
                            ? `+${quizOutcome.goldDelta}G`
                            : `${quizOutcome.goldDelta}G`}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="mt-1 text-xs leading-relaxed font-semibold">{quizOutcome.detail}</p>

                  {quizOutcome.grantedItem && (
                    <div className="mt-2.5 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-white p-2.5 shadow-xs">
                      <div className="relative shrink-0">
                        <img
                          src={quizOutcome.grantedItem.textbookImage}
                          alt={quizOutcome.grantedItem.name}
                          className="h-11 w-11 rounded-xl border border-amber-300 object-cover"
                        />
                        <img
                          src={quizOutcome.grantedItem.image}
                          alt=""
                          className="absolute -right-1 -bottom-1 h-5 w-5 rounded-full bg-slate-900 p-0.5 object-contain"
                        />
                      </div>
                      <div>
                        <p className="text-xs font-black text-amber-800">
                          [{quizOutcome.grantedItem.rarityLabel}] {quizOutcome.grantedItem.name} 획득!
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {quizOutcome.grantedItem.description}
                        </p>
                      </div>
                    </div>
                  )}

                  {quizOutcome.appliedCurse && (
                    <div className="mt-2 flex items-center gap-2 rounded-xl bg-purple-100 px-3 py-2 text-xs font-bold text-purple-900">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-purple-700" />
                      <span>
                        {quizOutcome.appliedCurse.name}: {quizOutcome.appliedCurse.description} (
                        {quizOutcome.appliedCurse.turnsLeft}턴)
                      </span>
                    </div>
                  )}

                  {examConfig.showWrongExplanations && activeQuestion.explanation && (
                    <p className="mt-2 rounded-xl bg-blue-50 px-3 py-2 text-xs leading-relaxed text-slate-700">
                      <strong className="text-blue-700">과학 해설: </strong>
                      {activeQuestion.explanation}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Quiz Footer Actions */}
            <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              {!quizOutcome ? (
                <button
                  type="button"
                  disabled={
                    typeof currentQuizValue !== 'number' &&
                    String(currentQuizValue ?? '').trim().length === 0
                  }
                  onClick={handleLockQuizAnswer}
                  className="arcade-btn-3d font-arcade w-full rounded-2xl border-b-4 border-blue-800 bg-gradient-to-r from-blue-600 to-indigo-600 py-3.5 text-lg text-white shadow-md hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  정답 확인하고 보상 받기!
                </button>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleReturnToBoardFromQuiz}
                    className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-emerald-800 bg-emerald-500 py-3 text-base text-white hover:brightness-105"
                  >
                    <Dices className="h-5 w-5" />
                    말판으로 (주사위 {board.dice}개)
                  </button>
                  {questions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleContinueNextQuiz}
                      className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-base text-white hover:brightness-105"
                    >
                      <Flame className="h-5 w-5" />
                      {quizOutcome.isCorrect
                        ? `연속 도전! (${board.streak + 1}연속 노리기)`
                        : '다음 문제 바로 도전'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ITEM BAG MODAL */}
      {itemBagOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setItemBagOpen(false)}
        >
          <div
            className="animate-game-pop w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-cyan-400/70 bg-slate-900 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 bg-slate-950/80 px-5 py-4">
              <div className="flex items-center gap-2">
                <Backpack className="h-5 w-5 text-cyan-300" />
                <h3 className="font-arcade text-lg">내 아이템 가방 ({board.inventory.length}개)</h3>
              </div>
              <button
                type="button"
                onClick={() => setItemBagOpen(false)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[65dvh] space-y-2.5 overflow-y-auto p-5">
              {board.inventory.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-sm text-slate-300">
                  보유한 아이템이 없습니다. <strong className="text-amber-300">연속 정답</strong>을
                  달성하거나 <strong className="text-cyan-300">비밀 상점·황금 열쇠</strong>에서
                  레어·전설 아이템을 모아보세요!
                </div>
              ) : (
                board.inventory.map((entry) => {
                  const def = BOARD_ITEMS[entry.itemId];
                  return (
                    <div
                      key={entry.uid}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-slate-800/80 p-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative shrink-0">
                          <img
                            src={def.textbookImage}
                            alt={def.name}
                            className="h-12 w-12 rounded-xl border border-white/25 bg-white object-cover shadow"
                          />
                          <img
                            src={def.image}
                            alt=""
                            className="absolute -right-1.5 -bottom-1.5 h-6 w-6 rounded-full border border-white/30 bg-slate-950 p-1 object-contain"
                          />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                def.rarity === 'legendary'
                                  ? 'bg-amber-400 text-slate-950'
                                  : def.rarity === 'rare'
                                    ? 'bg-cyan-400 text-slate-950'
                                    : 'bg-slate-600 text-white'
                              }`}
                            >
                              {def.rarityLabel}
                            </span>
                            <p className="font-arcade text-base text-white">{def.name}</p>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-300">{def.description}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUseItem(entry.uid, entry.itemId)}
                        className="arcade-btn-3d shrink-0 rounded-xl border-b-4 border-cyan-700 bg-cyan-400 px-4 py-2 text-xs font-black text-slate-950 hover:brightness-110"
                      >
                        사용하기
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECRET ITEM SHOP MODAL */}
      {shopOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShopOpen(false);
          }}
        >
          <div
            className="animate-game-pop w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-slate-900 text-white shadow-2xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 bg-slate-950/80 px-5 py-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-amber-300" />
                <h3 className="font-arcade text-lg">비밀 아이템 상점</h3>
                <span className="rounded-full bg-amber-400/20 px-3 py-0.5 font-mono text-xs font-black text-amber-300">
                  보유 {board.gold.toLocaleString()}G
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShopOpen(false)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {shopNotice && (
              <div
                className={`border-b px-5 py-2 text-xs font-bold ${
                  shopNotice.tone === 'ok'
                    ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-950/80 text-rose-200'
                }`}
              >
                {shopNotice.text}
              </div>
            )}

            <div className="grid max-h-[65dvh] grid-cols-1 gap-2.5 overflow-y-auto p-5 sm:grid-cols-2">
              {(
                [
                  'cleanse_potion',
                  'extra_dice',
                  'double_dice',
                  'precision_dice',
                  'curse_shield',
                  'gold_blessing',
                ] as BoardItemId[]
              ).map((id) => {
                const def = BOARD_ITEMS[id];
                const canBuy = board.gold >= def.shopPrice;
                return (
                  <div
                    key={id}
                    className="flex flex-col justify-between rounded-2xl border border-white/15 bg-slate-800/80 p-3.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="relative shrink-0">
                        <img
                          src={def.textbookImage}
                          alt={def.name}
                          className="h-12 w-12 rounded-xl border border-white/25 bg-white object-cover shadow"
                        />
                        <img
                          src={def.image}
                          alt=""
                          className="absolute -right-1.5 -bottom-1.5 h-5 w-5 rounded-full border border-white/30 bg-slate-950 p-0.5 object-contain"
                        />
                      </div>
                      <div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                            def.rarity === 'legendary'
                              ? 'bg-amber-400 text-slate-950'
                              : def.rarity === 'rare'
                                ? 'bg-cyan-400 text-slate-950'
                                : 'bg-slate-600 text-white'
                          }`}
                        >
                          {def.rarityLabel}
                        </span>
                        <p className="font-arcade mt-0.5 text-sm text-white">{def.name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-300">{def.description}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleBuyShopItem(id);
                      }}
                      className={`arcade-btn-3d mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-b-4 border-amber-700 bg-amber-400 py-2 text-xs font-black text-slate-950 hover:brightness-110 ${
                        canBuy ? '' : 'opacity-45'
                      }`}
                    >
                      <img src="images/kenney/coin_gold.png" alt="" className="h-4 w-4 object-contain" />
                      {def.shopPrice}G 구입 {!canBuy && '(골드 부족)'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* LEADERBOARD MODAL */}
      {showLeaderboard && (
        <GameLeaderboardModal
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCode}
          currentClassName={className}
          currentStudentNumber={studentNumber}
          currentLiveRp={totalAssets}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {/* Preset title hidden meta */}
      <span className="sr-only">{presetTitle}</span>
    </div>
  );
}

interface DiceBoardCompletionViewProps {
  submission: Submission;
  summary: DiceBoardCompletionPayload;
  questions: Question[];
  examConfig: ExamConfig;
  currentSetIndex: number;
  currentDifficulty: DifficultyMode;
  retryIds: string[];
  googleScriptUrl: string;
  accessCode: string;
  errorMessage: string;
  onStartNextSet?: () => void;
  onRestart: () => void;
}

export function DiceBoardCompletionView({
  submission,
  summary,
  questions,
  examConfig,
  currentSetIndex,
  currentDifficulty,
  retryIds,
  googleScriptUrl,
  accessCode,
  errorMessage,
  onStartNextSet,
  onRestart,
}: DiceBoardCompletionViewProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'review' | 'leaderboard'>('summary');
  const rank = getBoardRankGrade(summary.totalAssets);
  const wrongCount = submission.answers.filter((ans) =>
    ans.type === 'descriptive' ? ans.earnedPoints < ans.maxPoints : ans.isCorrect === false
  ).length;
  const hasNextSet = currentSetIndex + 1 < examConfig.totalSets;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950 p-4 md:p-6">
      <div className="relative z-10 w-full max-w-5xl rounded-[2rem] bg-gradient-to-r from-amber-300 via-cyan-300 to-fuchsia-400 p-1.5 shadow-2xl">
        <div className="grid grid-cols-1 overflow-hidden rounded-[1.75rem] bg-white md:grid-cols-12">
          {/* Left Hero Column */}
          <div
            className={`relative flex flex-col items-center justify-center bg-gradient-to-br ${rank.gradient} px-6 py-8 text-center text-white md:col-span-5`}
          >
            <img
              src={rank.medalImage}
              alt={rank.title}
              className="h-24 w-24 object-contain drop-shadow-xl"
            />
            <span className="mt-3 rounded-full bg-black/30 px-4 py-1 text-xs font-black">
              사이언스 마블 · RANK {rank.grade}
            </span>
            <h2 className="font-arcade mt-2 text-2xl lg:text-3xl">{rank.title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-white/95">{rank.subtitle}</p>

            <div className="mt-5 inline-flex items-baseline gap-2 rounded-2xl border border-white/30 bg-black/30 px-6 py-3">
              <span className="text-xs font-bold opacity-85">최종 총 자산</span>
              <span className="font-mono text-3xl font-black">
                {summary.totalAssets.toLocaleString()}
              </span>
              <span className="text-sm font-bold">G</span>
            </div>
          </div>

          {/* Right Tabs Column */}
          <div className="flex flex-col justify-between space-y-4 p-5 md:col-span-7 lg:p-6">
            <div
              className={`grid gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1 ${
                examConfig.showWrongExplanations ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTab('summary')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ${
                  activeTab === 'summary' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Crown className="h-4 w-4 text-amber-500" />
                탐험 결과
              </button>
              {examConfig.showWrongExplanations && (
                <button
                  type="button"
                  onClick={() => setActiveTab('review')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ${
                    activeTab === 'review' ? 'bg-white text-indigo-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <BookOpen className="h-4 w-4 text-indigo-600" />
                  오답 해설 ({wrongCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('leaderboard')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ${
                  activeTab === 'leaderboard'
                    ? 'bg-white text-amber-800 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Trophy className="h-4 w-4 text-amber-500" />
                명예의 전당
              </button>
            </div>

            {activeTab === 'summary' ? (
              <div className="max-h-[60dvh] space-y-3 overflow-y-auto pr-1">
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

                <div className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">최고 연속 정답</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-amber-600">
                      {summary.maxStreak}연속
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">건설 연구소</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-indigo-600">
                      {summary.ownedLabCount}/9개
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">말판 완주</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-emerald-600">
                      {summary.laps}바퀴
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">보유 골드</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-amber-600">
                      {summary.gold.toLocaleString()}G
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                  <p className="font-bold">
                    {submission.className} {submission.studentNumber}번 {submission.studentName}{' '}
                    학생의 평가 답안이 안전하게 제출되었습니다!
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-800">
                    제출 시각: {submission.submittedAt}
                  </p>
                </div>

                {errorMessage && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    {errorMessage}
                  </div>
                )}
              </div>
            ) : activeTab === 'review' ? (
              <div className="max-h-[60dvh] overflow-y-auto pr-1">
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
                />
              </div>
            )}

            <button
              type="button"
              onClick={onRestart}
              className="arcade-btn-3d w-full rounded-2xl border-2 border-slate-200 border-b-4 border-b-slate-300 bg-white py-3 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
            >
              {window.opener ? '게임 창 닫기' : '처음 화면으로'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
