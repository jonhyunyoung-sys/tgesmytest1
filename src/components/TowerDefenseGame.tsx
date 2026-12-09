import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  BookOpen,
  CheckCircle2,
  Crown,
  FastForward,
  Flame,
  Heart,
  Play,
  Send,
  Shield,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import { getDifficultyLabel } from '../lib/personalizedExam';
import { gameSound } from '../lib/soundEffects';
import {
  buildWaveEnemyQueue,
  computeTdScore,
  createInitialTdState,
  evaluateTdQuizAnswer,
  getTdRankGrade,
  getTdThreatTier,
  SCIENCE_TOWERS,
  TD_PATH_POINTS,
  TD_TOWER_SLOTS,
  TOWER_LIST,
  type PlacedTower,
  type TdGameState,
  type TdQuizResult,
  type TowerTypeId,
  type WaveEnemySpec,
} from '../lib/towerDefenseEngine';
import type { DifficultyMode, ExamConfig, Question, Submission } from '../types';
import { GameLeaderboardModal, GameLeaderboardPanel } from './GameLeaderboardModal';
import { GameVfxBurst, OrnateFrameOverlay } from './GameUiChrome';
import { LiveRankTicker } from './LiveRankTicker';
import { WrongAnswerReviewPanel } from './WrongAnswerReviewPanel';

interface LiveEnemy extends WaveEnemySpec {
  x: number;
  y: number;
  hp: number;
  segmentIdx: number;
  slowUntil: number;
  hitFlashUntil: number;
}

interface LaserBeamFx {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  splashRadius?: number;
  expiresAt: number;
}

export interface TdCompletionPayload {
  score: number;
  wavesCleared: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  baseHp: number;
  gold: number;
  maxStreak: number;
  focusRate: number;
  towerCount: number;
  rankGrade: 'S' | 'A' | 'B' | 'C';
}

interface TowerDefenseGameProps {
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
  onComplete: (summary: TdCompletionPayload) => void;
}

const MAP_W = 1000;
const MAP_H = 520;

export function TowerDefenseGame({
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
}: TowerDefenseGameProps) {
  const [td, setTd] = useState<TdGameState>(() => createInitialTdState());
  const [selectedSlotId, setSelectedSlotId] = useState<number>(0);
  const [nextQuestionIdx, setNextQuestionIdx] = useState<number>(0);
  const [muted, setMuted] = useState(false);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);

  // Wave simulation state (driven at 60fps by rAF, rendered cleanly)
  const [waveActive, setWaveActive] = useState(false);
  const [liveEnemies, setLiveEnemies] = useState<LiveEnemy[]>([]);
  const [beams, setBeams] = useState<LaserBeamFx[]>([]);
  const [purifyFlashKey, setPurifyFlashKey] = useState(0);

  // Modals & banners
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizOutcome, setQuizOutcome] = useState<TdQuizResult | null>(null);
  const [loopDraftAnswer, setLoopDraftAnswer] = useState<string | number | undefined>(undefined);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [banner, setBanner] = useState<{
    key: number;
    text: string;
    tone: 'gold' | 'danger' | 'info';
  } | null>(null);

  const quizStartMsRef = useRef<number>(Date.now());
  const tdRef = useRef<TdGameState>(td);
  tdRef.current = td;
  const speedRef = useRef<1 | 2>(speedMult);
  speedRef.current = speedMult;

  // Mutable simulation refs for buttery-smooth 60fps loop
  const simEnemiesRef = useRef<LiveEnemy[]>([]);
  const spawnQueueRef = useRef<WaveEnemySpec[]>([]);
  const lastSpawnAtRef = useRef<number>(0);
  const beamsRef = useRef<LaserBeamFx[]>([]);
  const beamIdRef = useRef<number>(1);
  const towersRuntimeRef = useRef<Record<number, PlacedTower>>({});
  towersRuntimeRef.current = td.towers;

  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 2600);
    return () => window.clearTimeout(t);
  }, [banner]);

  const showBanner = (text: string, tone: 'gold' | 'danger' | 'info' = 'info') => {
    setBanner({ key: Date.now(), text, tone });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameSound.setMuted(next);
  };

  const remainingQuestions = Math.max(0, questions.length - nextQuestionIdx);
  const allQuestionsSolved = remainingQuestions === 0;
  const isLoopingExtra = nextQuestionIdx >= questions.length;
  const activeQuestion = isLoopingExtra
    ? questions.length > 0
      ? questions[nextQuestionIdx % questions.length]
      : null
    : (questions[nextQuestionIdx] ?? null);
  const currentQuizValue = isLoopingExtra
    ? loopDraftAnswer
    : activeQuestion
      ? responses[activeQuestion.id]
      : undefined;
  const setCurrentQuizValue = (val: string | number) => {
    if (!activeQuestion) return;
    if (isLoopingExtra) {
      setLoopDraftAnswer(val);
    } else {
      setResponses((prev) => ({ ...prev, [activeQuestion.id]: val }));
    }
  };
  const progressRatio = questions.length > 0 ? Math.min(1, nextQuestionIdx / questions.length) : 0;
  const threatTier = getTdThreatTier(td.wave, progressRatio);
  const tdScore = useMemo(() => computeTdScore(td), [td]);
  const selectedTower = td.towers[selectedSlotId] ?? null;
  const placedTowerCount = Object.keys(td.towers).length;

  // 60FPS WAVE COMBAT LOOP
  useEffect(() => {
    if (!waveActive) return;

    let frameId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const step = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const dt = rawDt * speedRef.current;

      // 1) Spawn enemies from queue every ~1.05s (scaled by speed)
      const spawnInterval = 1050 / speedRef.current;
      if (spawnQueueRef.current.length > 0 && now - lastSpawnAtRef.current >= spawnInterval) {
        const nextSpec = spawnQueueRef.current.shift()!;
        lastSpawnAtRef.current = now;
        simEnemiesRef.current.push({
          ...nextSpec,
          x: TD_PATH_POINTS[0].x,
          y: TD_PATH_POINTS[0].y,
          hp: nextSpec.maxHp,
          segmentIdx: 0,
          slowUntil: 0,
          hitFlashUntil: 0,
        });
      }

      // 2) Move active enemies along S-curve path
      let baseDamageAccum = 0;
      const survivors: LiveEnemy[] = [];

      for (const e of simEnemiesRef.current) {
        if (e.hp <= 0) continue;
        const slowFactor = now < e.slowUntil ? 0.55 : 1;
        let moveDist = e.speed * slowFactor * dt;
        let seg = e.segmentIdx;
        let ex = e.x;
        let ey = e.y;
        let reachedBase = false;

        while (moveDist > 0 && seg < TD_PATH_POINTS.length - 1) {
          const target = TD_PATH_POINTS[seg + 1];
          const dx = target.x - ex;
          const dy = target.y - ey;
          const dist = Math.hypot(dx, dy);
          if (dist <= moveDist) {
            ex = target.x;
            ey = target.y;
            moveDist -= dist;
            seg += 1;
            if (seg >= TD_PATH_POINTS.length - 1) {
              reachedBase = true;
              break;
            }
          } else {
            ex += (dx / dist) * moveDist;
            ey += (dy / dist) * moveDist;
            moveDist = 0;
          }
        }

        if (reachedBase) {
          baseDamageAccum += e.baseDamage;
        } else {
          e.x = ex;
          e.y = ey;
          e.segmentIdx = seg;
          survivors.push(e);
        }
      }

      simEnemiesRef.current = survivors;

      // 3) Fire towers at furthest-along enemy in range
      let goldGained = 0;
      let coresGained = 0;
      let killsGained = 0;
      let bossKillsGained = 0;

      const towers = Object.values(towersRuntimeRef.current);
      for (const tower of towers) {
        const def = SCIENCE_TOWERS[tower.typeId];
        const slot = TD_TOWER_SLOTS[tower.slotId];
        if (!slot) continue;
        const cooldown = def.fireIntervalMs(tower.level) / speedRef.current;
        if (now - tower.lastFireAt < cooldown) continue;

        const range = def.range(tower.level);
        // Find enemy closest to base (highest segmentIdx, then closest to next waypoint)
        let bestTarget: LiveEnemy | null = null;
        let bestProgress = -1;
        for (const enemy of simEnemiesRef.current) {
          if (enemy.hp <= 0) continue;
          const d = Math.hypot(enemy.x - slot.x, enemy.y - slot.y);
          if (d <= range) {
            const prog = enemy.segmentIdx * 1000 - Math.hypot(
              (TD_PATH_POINTS[enemy.segmentIdx + 1]?.x ?? enemy.x) - enemy.x,
              (TD_PATH_POINTS[enemy.segmentIdx + 1]?.y ?? enemy.y) - enemy.y
            );
            if (prog > bestProgress) {
              bestProgress = prog;
              bestTarget = enemy;
            }
          }
        }

        if (bestTarget) {
          tower.lastFireAt = now;
          const dmg = def.damage(tower.level);
          beamsRef.current.push({
            id: beamIdRef.current++,
            x1: slot.x,
            y1: slot.y,
            x2: bestTarget.x,
            y2: bestTarget.y,
            color: def.beamColor,
            splashRadius: def.splashRadius,
            expiresAt: now + 170,
          });

          const hitTargets = def.splashRadius
            ? simEnemiesRef.current.filter(
                (en) =>
                  en.hp > 0 &&
                  Math.hypot(en.x - bestTarget!.x, en.y - bestTarget!.y) <= def.splashRadius!
              )
            : [bestTarget];

          for (const target of hitTargets) {
            const armorMult =
              target.isArmored && tower.typeId !== 'thermal' && tower.typeId !== 'fusion'
                ? 0.72
                : 1;
            const actualDmg = Math.max(4, Math.round(dmg * armorMult));
            target.hp -= actualDmg;
            target.hitFlashUntil = now + 120;
            if (def.slowFactor) {
              target.slowUntil = Math.max(target.slowUntil, now + 2200);
            }
            if (target.hp <= 0) {
              killsGained += 1;
              if (target.isBoss) bossKillsGained += 1;
              goldGained += target.rewardGold + (tower.typeId === 'fusion' ? 12 : 0);
              coresGained += target.rewardCores;
            }
          }
        }
      }

      simEnemiesRef.current = simEnemiesRef.current.filter((e) => e.hp > 0);
      beamsRef.current = beamsRef.current.filter((b) => b.expiresAt > now);

      // Apply state deltas cleanly
      if (baseDamageAccum > 0 || killsGained > 0) {
        if (baseDamageAccum > 0) gameSound.playCurseHit();
        setTd((prev) => {
          let nextHp = prev.baseHp - baseDamageAccum;
          let nextGold = prev.gold + goldGained;
          const logs = [...prev.logs];

          if (nextHp <= 0) {
            // Safe educational emergency base repair (never terminates student's exam!)
            const lostGold = Math.round(nextGold * 0.25);
            nextGold = Math.max(0, nextGold - lostGold);
            nextHp = Math.round(prev.maxBaseHp * 0.55);
            logs.unshift(`기지 긴급 수리 발동! (-${lostGold}G · 방어막 55% 복구)`);
          }

          return {
            ...prev,
            baseHp: nextHp,
            gold: nextGold,
            cores: prev.cores + coresGained,
            enemiesDefeated: prev.enemiesDefeated + killsGained,
            bossesDefeated: prev.bossesDefeated + bossKillsGained,
            logs: logs.slice(0, 8),
          };
        });
      }

      // Sync React rendering at ~30fps for silky smooth SVG/DOM without choking iPad
      if (now - lastUiSync >= 33) {
        lastUiSync = now;
        setLiveEnemies([...simEnemiesRef.current]);
        setBeams([...beamsRef.current]);
      }

      // 4) Check wave completion!
      if (spawnQueueRef.current.length === 0 && simEnemiesRef.current.length === 0) {
        setLiveEnemies([]);
        setBeams([]);
        setWaveActive(false);
        const clearedWave = tdRef.current.wave;
        const clearBonusGold = 90 + clearedWave * 35;
        const clearBonusCores = 40 + clearedWave * 10;
        gameSound.playUnitClear();
        setTd((prev) => ({
          ...prev,
          wave: prev.wave + 1,
          wavesCleared: prev.wavesCleared + 1,
          gold: prev.gold + clearBonusGold,
          cores: prev.cores + clearBonusCores,
          nextWaveEnraged: false,
          logs: [
            `WAVE ${clearedWave} 완벽 방어! 보상 +${clearBonusGold}G · +${clearBonusCores} 코어!`,
            ...prev.logs,
          ].slice(0, 8),
        }));
        showBanner(
          `WAVE ${clearedWave} 클리어! (+${clearBonusGold}G · +${clearBonusCores} 코어)`,
          'gold'
        );
        return;
      }

      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [waveActive]);

  const handleStartWave = () => {
    if (waveActive) return;
    if (placedTowerCount === 0) {
      showBanner('먼저 빈 슬롯을 눌러 과학 타워를 1개 이상 건설해 주세요!', 'danger');
      gameSound.playRushWarning();
      return;
    }
    const queue = buildWaveEnemyQueue(td.wave, progressRatio, td.nextWaveEnraged);
    spawnQueueRef.current = queue;
    simEnemiesRef.current = [];
    beamsRef.current = [];
    lastSpawnAtRef.current = 0;
    // Reset tower fire timers cleanly
    Object.values(towersRuntimeRef.current).forEach((t) => {
      t.lastFireAt = 0;
    });
    gameSound.playBossIntro();
    setWaveActive(true);
    showBanner(
      `WAVE ${td.wave} 출격!${td.nextWaveEnraged ? ' (적 폭주 강화!)' : ''} 총 ${queue.length}기 접근 중!`,
      td.nextWaveEnraged ? 'danger' : 'info'
    );
  };

  const handleTriggerPurifyWave = () => {
    if (!waveActive || td.purifyCharges <= 0) return;
    gameSound.playBossDefeat();
    setPurifyFlashKey((k) => k + 1);
    const now = performance.now();
    let kills = 0;
    let bossKills = 0;
    let goldEarned = 0;
    let coresEarned = 0;

    for (const enemy of simEnemiesRef.current) {
      enemy.hp -= enemy.isBoss ? 140 : 120;
      enemy.slowUntil = now + 3500;
      if (enemy.hp <= 0) {
        kills += 1;
        if (enemy.isBoss) bossKills += 1;
        goldEarned += enemy.rewardGold;
        coresEarned += enemy.rewardCores;
      }
    }
    simEnemiesRef.current = simEnemiesRef.current.filter((e) => e.hp > 0);
    setLiveEnemies([...simEnemiesRef.current]);

    setTd((prev) => ({
      ...prev,
      purifyCharges: Math.max(0, prev.purifyCharges - 1),
      gold: prev.gold + goldEarned,
      cores: prev.cores + coresEarned,
      enemiesDefeated: prev.enemiesDefeated + kills,
      bossesDefeated: prev.bossesDefeated + bossKills,
      logs: [`필살기 [초강력 정화파] 발동! 전체 적 대폭발 (${kills}기 즉시 격파!)`, ...prev.logs].slice(
        0,
        8
      ),
    }));
    showBanner(`초강력 정화파 폭발! (${kills}기 즉시 처치!)`, 'gold');
  };

  const handleBuildTower = (typeId: TowerTypeId) => {
    const def = SCIENCE_TOWERS[typeId];
    if (def.legendary && !td.fusionUnlocked) {
      showBanner('3연속 정답을 달성하면 전설 타워 [융합 단열 프리즘]이 해금됩니다!', 'danger');
      return;
    }
    if (td.towers[selectedSlotId]) return;
    if (td.cores < def.cost) {
      showBanner(`과학 코어가 부족합니다! (필요 ${def.cost}) [문제 풀기]로 충전하세요!`, 'danger');
      gameSound.playRushWarning();
      return;
    }
    gameSound.playLabBuild();
    setTd((prev) => ({
      ...prev,
      cores: prev.cores - def.cost,
      towers: {
        ...prev.towers,
        [selectedSlotId]: {
          slotId: selectedSlotId,
          typeId,
          level: 1,
          lastFireAt: 0,
        },
      },
      logs: [`슬롯 ${selectedSlotId + 1}에 [${def.name}] 건설 완료!`, ...prev.logs].slice(0, 8),
    }));
    showBanner(`[${def.name}] 배치 완료!`, 'gold');
  };

  const handleUpgradeTower = () => {
    const tower = td.towers[selectedSlotId];
    if (!tower || tower.level >= 3) return;
    const def = SCIENCE_TOWERS[tower.typeId];
    const cost = def.upgradeCost(tower.level);
    if (td.cores < cost) {
      showBanner(`업그레이드 코어 부족! (필요 ${cost})`, 'danger');
      return;
    }
    gameSound.playUpgradeBuy();
    const nextLv = (tower.level + 1) as 2 | 3;
    setTd((prev) => ({
      ...prev,
      cores: prev.cores - cost,
      towers: {
        ...prev.towers,
        [selectedSlotId]: { ...tower, level: nextLv },
      },
      logs: [`[${def.name}] Lv.${nextLv} 업그레이드 완료! (-${cost} 코어)`, ...prev.logs].slice(
        0,
        8
      ),
    }));
    showBanner(`[${def.name}] Lv.${nextLv} 강화 완료!`, 'gold');
  };

  const handleSellTower = () => {
    const tower = td.towers[selectedSlotId];
    if (!tower) return;
    const def = SCIENCE_TOWERS[tower.typeId];
    const refund = Math.round(def.cost * 0.7 * tower.level);
    gameSound.playCoinPickup();
    setTd((prev) => {
      const nextTowers = { ...prev.towers };
      delete nextTowers[selectedSlotId];
      return {
        ...prev,
        cores: prev.cores + refund,
        towers: nextTowers,
        logs: [`[${def.name}] 철거 (+${refund} 코어 환급)`, ...prev.logs].slice(0, 8),
      };
    });
    showBanner(`타워 철거 · +${refund} 코어 환급`, 'info');
  };

  // QUIZ HANDLERS
  const openQuizModal = () => {
    if (!activeQuestion || waveActive) return;
    setQuizOutcome(null);
    setLoopDraftAnswer(undefined);
    quizStartMsRef.current = Date.now();
    setQuizOpen(true);
  };

  const handleLockQuizAnswer = () => {
    if (!activeQuestion || quizOutcome) return;
    const val = currentQuizValue;
    if (typeof val !== 'number' && String(val ?? '').trim().length === 0) return;

    const elapsedSeconds = Math.max(1, Math.round((Date.now() - quizStartMsRef.current) / 1000));
    const res = evaluateTdQuizAnswer({
      state: td,
      question: activeQuestion,
      response: val ?? null,
      elapsedSeconds,
      progressRatio,
    });
    setTd(res.nextState);
    setQuizOutcome(res);

    if (res.isCorrect) {
      if (res.newStreak >= 3) gameSound.playFeverIgnite(res.newStreak >= 5 ? 3 : 2);
      else gameSound.playCoinPickup();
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
      showBanner('1회전 완료! [최종 제출하기]가 열렸으며, 계속 무한 충전도 가능합니다!', 'gold');
    }
  };

  const handleCloseQuiz = () => {
    if (quizOutcome) setNextQuestionIdx((prev) => prev + 1);
    setQuizOutcome(null);
    setLoopDraftAnswer(undefined);
    setQuizOpen(false);
  };

  const handleFinishTd = () => {
    if (!allQuestionsSolved || submitting || waveActive) return;
    gameSound.playVictory();
    const score = computeTdScore(td);
    const rank = getTdRankGrade(score);
    onComplete({
      score,
      wavesCleared: td.wavesCleared,
      enemiesDefeated: td.enemiesDefeated,
      bossesDefeated: td.bossesDefeated,
      baseHp: td.baseHp,
      gold: td.gold,
      maxStreak: td.maxStreak,
      focusRate:
        questions.length > 0 ? Math.round((td.focusedCount / questions.length) * 100) : 100,
      towerCount: Object.keys(td.towers).length,
      rankGrade: rank.grade,
    });
  };

  const pathPolylinePoints = TD_PATH_POINTS.map((p) => `${p.x},${p.y}`).join(' ');
  const mapBackdrop =
    td.wave % 3 === 1
      ? 'images/textbook/u1_saltern.webp'
      : td.wave % 3 === 2
        ? 'images/game/bg_unit2_dew.webp'
        : 'images/game/bg_unit3_fire.webp';

  return (
    <div
      className="fixed inset-0 z-30 flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Atmosphere Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={mapBackdrop}
          alt=""
          className="h-full w-full scale-105 object-cover opacity-25 blur-[2px] transition-all duration-700"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-indigo-950/85 to-slate-950/90" />
      </div>

      {/* Full-Screen Purify Ultimate Flash + Kenney Particle Burst */}
      {purifyFlashKey > 0 && (
        <div
          key={purifyFlashKey}
          className="animate-hit-flash pointer-events-none fixed inset-0 z-40 flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(165,243,252,0.72), rgba(251,191,36,0.35) 55%, transparent 100%)',
          }}
        >
          <GameVfxBurst kind="ultimate" className="scale-150" />
        </div>
      )}

      {/* Floating Banner */}
      {banner && (
        <div
          key={banner.key}
          className={`animate-game-pop fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-2xl border-2 px-5 py-2 text-sm font-black shadow-2xl backdrop-blur-md ${
            banner.tone === 'gold'
              ? 'border-amber-300 bg-amber-950/95 text-amber-200'
              : banner.tone === 'danger'
                ? 'border-rose-400 bg-rose-950/95 text-rose-200'
                : 'border-cyan-300 bg-slate-900/95 text-cyan-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* TOP DEFENSE HUD BAR */}
      <header className="relative z-20 shrink-0 border-b border-white/15 bg-slate-950/85 px-3 py-2 backdrop-blur-md md:px-5">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              onClick={onSecretLogoTap}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 px-3 py-1.5 shadow-md"
            >
              <img src="images/kenney/rpg_tower.png" alt="" className="h-5 w-5 object-contain" />
              <span className="font-arcade text-sm text-white lg:text-base">사이언스 디펜스</span>
            </div>
            <span className="hidden rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-xs font-bold text-slate-100 xl:inline-block">
              {className} {studentNumber}번 {studentName}
            </span>
            <span className="rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1 font-mono text-xs font-black text-amber-200">
              WAVE {td.wave}
            </span>
            <span className={`hidden rounded-lg px-2 py-1 text-[11px] font-black lg:inline-block ${threatTier.badgeStyle}`}>
              {threatTier.label}
            </span>
            <span className="rounded-lg bg-black/50 px-2.5 py-1 font-mono text-xs font-black text-sky-200">
              {examConfig.totalSets > 1 ? `SET ${currentSetIndex + 1}/${examConfig.totalSets} · ` : ''}
              문제 {nextQuestionIdx}/{questions.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Base HP */}
            <div className="flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-950/50 px-2.5 py-1">
              <Heart className="h-4 w-4 fill-rose-500 text-rose-400" />
              <div className="w-16 sm:w-20">
                <div className="flex justify-between font-mono text-[10px] font-black text-rose-200">
                  <span>기지</span>
                  <span>{td.baseHp}%</span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-black/50">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-500 to-emerald-400 transition-all"
                    style={{ width: `${Math.max(0, Math.min(100, td.baseHp))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Science Cores (Build Currency) */}
            <div className="flex items-center gap-1.5 rounded-xl border border-cyan-300/60 bg-cyan-500/20 px-2.5 py-1.5 text-xs font-black text-cyan-200">
              <img src="images/kenney/diamond_cyan.png" alt="코어" className="h-4 w-4 object-contain" />
              <span className="font-mono text-sm">{td.cores}</span>
              <span className="hidden text-[10px] sm:inline">코어</span>
            </div>

            {/* Gold */}
            <div className="flex items-center gap-1 rounded-xl border border-amber-300/50 bg-amber-500/15 px-2.5 py-1.5 text-xs font-black text-amber-300">
              <img src="images/kenney/coin_gold.png" alt="골드" className="h-4 w-4 object-contain" />
              <span className="font-mono text-sm">{td.gold}G</span>
            </div>

            {/* [문제 풀기] (무한 순환) + 1회전 완료 시 [최종 제출] */}
            <button
              type="button"
              disabled={waveActive}
              onClick={openQuizModal}
              className={`arcade-btn-3d font-arcade inline-flex items-center gap-1.5 rounded-xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-3.5 py-2 text-xs text-white shadow-[0_0_18px_rgba(249,115,22,0.5)] hover:brightness-110 disabled:opacity-45 sm:text-sm ${
                td.cores < 60 && !waveActive ? 'animate-pulse ring-2 ring-amber-200' : ''
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span>
                {!allQuestionsSolved ? `문제 풀기 (${remainingQuestions})` : '무한 코어 충전'}
              </span>
            </button>
            {allQuestionsSolved && (
              <button
                type="button"
                disabled={submitting || waveActive}
                onClick={handleFinishTd}
                className="arcade-btn-3d font-arcade inline-flex items-center gap-1.5 rounded-xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 py-2 text-xs text-white shadow-lg hover:brightness-110 disabled:opacity-45 sm:text-sm"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? '제출 중...' : '최종 제출하기'}</span>
              </button>
            )}

            <LiveRankTicker
              googleScriptUrl={googleScriptUrl}
              accessCode={accessCode}
              className={className}
              studentNumber={studentNumber}
              studentName={studentName}
              themeId="tower_defense"
              rp={tdScore}
              maxCombo={td.maxStreak}
              bossesDefeated={td.bossesDefeated}
              progressCurrent={nextQuestionIdx}
              progressTotal={questions.length}
              onOpenLeaderboard={() => setShowLeaderboard(true)}
            />
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-xl border border-white/15 bg-white/10 p-2 text-white hover:bg-white/20"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN 2-COLUMN BATTLEFIELD (8/12) + BUILD & WAVE CONSOLE (4/12) */}
      <main className="relative z-10 mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-1 gap-3 p-3 md:grid-cols-12 md:gap-4 md:p-4">
        {/* LEFT BATTLEFIELD (8/12) */}
        <section className="relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-cyan-400/35 bg-slate-900/85 p-3 shadow-2xl backdrop-blur-md md:col-span-8">
          {/* Top Battlefield Status Strip */}
          <div className="relative z-10 mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 font-black text-amber-200">
                <Flame className="h-3.5 w-3.5" />
                연속 정답 {td.streak}회
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-bold text-slate-200">
                건설 타워 {placedTowerCount}/8 · 격파 {td.enemiesDefeated}기
              </span>
              {td.nextWaveEnraged && (
                <span className="animate-pulse rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-black text-white">
                  적 폭주 경보 (+20% 강화)
                </span>
              )}
            </div>
            <span className="font-mono text-xs font-black text-cyan-300">
              방어 점수 {tdScore.toLocaleString()} RP
            </span>
          </div>

          {/* Interactive 1000×520 S-Curve Map Arena */}
          <div className="relative flex-1 overflow-hidden rounded-2xl border-2 border-white/15 bg-slate-950/90">
            <img
              src="images/kenney/v2/bg_forest.png"
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
            />
            <img
              src={mapBackdrop}
              alt="방어전 배경"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-22"
            />
            <OrnateFrameOverlay opacityClass="opacity-30" />

            {/* SVG S-Curve Path + Range Ring + Live Beams */}
            <svg
              viewBox={`0 0 ${MAP_W} ${MAP_H}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {/* Outer road border */}
              <polyline
                points={pathPolylinePoints}
                fill="none"
                stroke="rgba(15,23,42,0.85)"
                strokeWidth="52"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Inner glowing science track */}
              <polyline
                points={pathPolylinePoints}
                fill="none"
                stroke="rgba(56,189,248,0.28)"
                strokeWidth="38"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={pathPolylinePoints}
                fill="none"
                stroke="rgba(186,230,253,0.45)"
                strokeWidth="4"
                strokeDasharray="14 14"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Selected Slot Range Indicator */}
              {(() => {
                const slot = TD_TOWER_SLOTS[selectedSlotId];
                if (!slot) return null;
                const tower = td.towers[selectedSlotId];
                const r = tower ? SCIENCE_TOWERS[tower.typeId].range(tower.level) : 195;
                return (
                  <circle
                    cx={slot.x}
                    cy={slot.y}
                    r={r}
                    fill="rgba(56,189,248,0.08)"
                    stroke="rgba(56,189,248,0.55)"
                    strokeWidth="2"
                    strokeDasharray="8 6"
                  />
                );
              })()}

              {/* Active Tower Laser Beams & Splash Explosions */}
              {beams.map((b) => (
                <g key={b.id}>
                  <line
                    x1={b.x1}
                    y1={b.y1}
                    x2={b.x2}
                    y2={b.y2}
                    stroke={b.color}
                    strokeWidth="6"
                    strokeLinecap="round"
                    opacity="0.9"
                  />
                  <line
                    x1={b.x1}
                    y1={b.y1}
                    x2={b.x2}
                    y2={b.y2}
                    stroke="#ffffff"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {b.splashRadius && (
                    <circle
                      cx={b.x2}
                      cy={b.y2}
                      r={b.splashRadius * 0.65}
                      fill={b.color}
                      opacity="0.28"
                    />
                  )}
                </g>
              ))}
            </svg>

            {/* Enemy Spawn Portal (Start) */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-xl border border-rose-400/70 bg-rose-950/90 px-2 py-1 text-center shadow-lg"
              style={{
                left: `${(TD_PATH_POINTS[0].x / MAP_W) * 100}%`,
                top: `${(TD_PATH_POINTS[0].y / MAP_H) * 100}%`,
              }}
            >
              <p className="font-mono text-[9px] font-black text-rose-300">PORTAL</p>
              <p className="text-[10px] font-black text-white">적 출현</p>
            </div>

            {/* Science Central Base (Goal) */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              style={{
                left: `${(TD_PATH_POINTS[TD_PATH_POINTS.length - 1].x / MAP_W) * 100}%`,
                top: `${(TD_PATH_POINTS[TD_PATH_POINTS.length - 1].y / MAP_H) * 100}%`,
              }}
            >
              <div className="relative h-12 w-12 overflow-hidden rounded-2xl border-2 border-emerald-300 bg-slate-900 shadow-[0_0_20px_rgba(52,211,153,0.65)] sm:h-14 sm:w-14">
                <img
                  src="images/textbook/u3_living_home.webp"
                  alt="과학 기지"
                  className="h-full w-full object-cover"
                />
                <img
                  src="images/kenney/icon_shield.png"
                  alt=""
                  className="absolute right-0.5 bottom-0.5 h-5 w-5 rounded-full bg-slate-950/80 p-0.5 object-contain"
                />
              </div>
              <span className="mt-0.5 rounded-full bg-emerald-500 px-1.5 text-[9px] font-black text-slate-950">
                기지 {td.baseHp}%
              </span>
            </div>

            {/* 8 Interactive Tower Slots */}
            {TD_TOWER_SLOTS.map((slot) => {
              const placed = td.towers[slot.id];
              const isSelected = selectedSlotId === slot.id;
              const def = placed ? SCIENCE_TOWERS[placed.typeId] : null;

              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    gameSound.playSelect();
                    setSelectedSlotId(slot.id);
                  }}
                  style={{
                    left: `${(slot.x / MAP_W) * 100}%`,
                    top: `${(slot.y / MAP_H) * 100}%`,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition-transform ${
                    isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                  }`}
                >
                  {placed && def ? (
                    <div
                      className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border-2 bg-slate-900 shadow-lg sm:h-14 sm:w-14 ${
                        isSelected
                          ? 'border-amber-300 ring-2 ring-amber-200/70'
                          : 'border-cyan-300/80'
                      }`}
                    >
                      <img
                        src={def.textbookImage}
                        alt={def.name}
                        className="h-full w-full rounded-xl object-cover"
                      />
                      <img
                        src={def.kenneyBadge}
                        alt=""
                        className="absolute -top-2 -right-2 h-5 w-5 rounded-full border border-white/40 bg-slate-950 p-0.5 object-contain"
                      />
                      <span className="absolute -bottom-1.5 rounded-full bg-amber-400 px-1.5 font-mono text-[9px] font-black text-slate-950">
                        Lv.{placed.level}
                      </span>
                    </div>
                  ) : (
                    <div
                      className={`flex h-11 w-11 flex-col items-center justify-center rounded-2xl border-2 border-dashed text-[10px] font-black transition sm:h-12 sm:w-12 ${
                        isSelected
                          ? 'border-amber-300 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                          : 'border-cyan-300/50 bg-slate-900/75 text-cyan-200 hover:border-cyan-300'
                      }`}
                    >
                      <span>+</span>
                      <span className="text-[8px]">건설</span>
                    </div>
                  )}
                </button>
              );
            })}

            {/* Live Marching Enemies */}
            {liveEnemies.map((enemy) => {
              const hpPct = Math.max(0, Math.min(100, Math.round((enemy.hp / enemy.maxHp) * 100)));
              const isSlowed = performance.now() < enemy.slowUntil;
              return (
                <div
                  key={enemy.id}
                  style={{
                    left: `${(enemy.x / MAP_W) * 100}%`,
                    top: `${(enemy.y / MAP_H) * 100}%`,
                  }}
                  className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <div className="mb-0.5 h-1.5 w-10 overflow-hidden rounded-full bg-black/75">
                    <div
                      className={`h-full rounded-full ${
                        enemy.isBoss ? 'bg-amber-400' : 'bg-rose-500'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                  <div
                    className={`relative overflow-hidden rounded-full border-2 shadow-lg ${
                      enemy.isBoss
                        ? 'h-12 w-12 border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                        : 'h-9 w-9 border-rose-400'
                    } ${isSlowed ? 'ring-2 ring-cyan-300' : ''}`}
                  >
                    <img
                      src={enemy.image}
                      alt={enemy.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Log Strip */}
          <div className="relative z-10 mt-2 flex items-center justify-between gap-2 rounded-xl bg-black/45 px-3 py-1.5 text-xs text-slate-200">
            <span className="truncate font-bold text-amber-200">{td.logs[0]}</span>
            <span className="shrink-0 text-[11px] text-slate-400">
              {getDifficultyLabel(currentDifficulty)}
            </span>
          </div>
        </section>

        {/* RIGHT COMMAND & BUILD CONSOLE (4/12) */}
        <section className="flex flex-col justify-between gap-2.5 overflow-hidden rounded-3xl border-2 border-white/15 bg-slate-900/85 p-3.5 shadow-2xl backdrop-blur-md md:col-span-4">
          {/* Wave Launch / Speed / Ultimate Bar */}
          <div className="space-y-2">
            {!waveActive ? (
              <button
                type="button"
                onClick={handleStartWave}
                className="arcade-btn-3d font-arcade flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 py-3.5 text-lg text-slate-950 shadow-[0_0_24px_rgba(52,211,153,0.45)] hover:brightness-110"
              >
                <Play className="h-5 w-5 fill-slate-950" />
                <span>
                  WAVE {td.wave} 출격! {td.wave % 2 === 0 ? '(보스전)' : ''}
                </span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSpeedMult((s) => (s === 1 ? 2 : 1))}
                  className={`arcade-btn-3d inline-flex items-center justify-center gap-1.5 rounded-xl border-b-4 py-2.5 text-xs font-black ${
                    speedMult === 2
                      ? 'border-amber-700 bg-amber-400 text-slate-950'
                      : 'border-slate-950 bg-slate-700 text-white'
                  }`}
                >
                  <FastForward className="h-4 w-4" />
                  {speedMult}배속 진행 중
                </button>
                <button
                  type="button"
                  disabled={td.purifyCharges <= 0}
                  onClick={handleTriggerPurifyWave}
                  className="arcade-btn-3d inline-flex items-center justify-center gap-1.5 rounded-xl border-b-4 border-purple-800 bg-gradient-to-r from-fuchsia-500 to-amber-400 py-2.5 text-xs font-black text-slate-950 shadow-md hover:brightness-110 disabled:opacity-40"
                >
                  <Zap className="h-4 w-4 fill-slate-950" />
                  정화파 ({td.purifyCharges})
                </button>
              </div>
            )}
          </div>

          {/* Selected Slot Build / Upgrade Workshop */}
          <div className="flex-1 overflow-y-auto rounded-2xl border border-white/10 bg-black/35 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-arcade text-amber-200">
                슬롯 #{selectedSlotId + 1} · {selectedTower ? '타워 강화' : '새 타워 건설'}
              </span>
              <span className="font-mono font-black text-cyan-300">보유 코어 {td.cores}</span>
            </div>

            {selectedTower ? (
              (() => {
                const def = SCIENCE_TOWERS[selectedTower.typeId];
                const isMax = selectedTower.level >= 3;
                const upgCost = def.upgradeCost(selectedTower.level);
                return (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-slate-800/80 p-3">
                      <img
                        src={def.textbookImage}
                        alt={def.name}
                        className="h-14 w-14 rounded-xl border border-cyan-300/60 object-cover"
                      />
                      <div>
                        <span className="rounded-full bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                          Lv.{selectedTower.level} / 3
                        </span>
                        <h4 className="font-arcade mt-0.5 text-base text-white">{def.name}</h4>
                        <p className="text-[11px] text-slate-300">{def.description}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                      <div className="rounded-lg bg-white/5 py-1.5">
                        <p className="text-[10px] text-slate-400">공격력</p>
                        <p className="font-mono font-black text-amber-300">
                          {def.damage(selectedTower.level)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white/5 py-1.5">
                        <p className="text-[10px] text-slate-400">사거리</p>
                        <p className="font-mono font-black text-cyan-300">
                          {def.range(selectedTower.level)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white/5 py-1.5">
                        <p className="text-[10px] text-slate-400">역할</p>
                        <p className="font-bold text-emerald-300">{def.roleTag}</p>
                      </div>
                    </div>

                    {!isMax ? (
                      <button
                        type="button"
                        disabled={td.cores < upgCost}
                        onClick={handleUpgradeTower}
                        className="arcade-btn-3d inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-b-4 border-amber-700 bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-40"
                      >
                        <ArrowUpCircle className="h-4 w-4" />
                        Lv.{selectedTower.level + 1} 업그레이드 ({upgCost} 코어)
                      </button>
                    ) : (
                      <div className="rounded-xl bg-emerald-500/20 py-2 text-center text-xs font-black text-emerald-300">
                        최고 레벨(MAX) 달성!
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSellTower}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      타워 철거 (70% 코어 환급)
                    </button>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-2">
                {TOWER_LIST.map((def) => {
                  const locked = Boolean(def.legendary && !td.fusionUnlocked);
                  const canAfford = !locked && td.cores >= def.cost;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      disabled={locked}
                      onClick={() => handleBuildTower(def.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border p-2 text-left transition ${
                        locked
                          ? 'border-white/10 bg-white/5 opacity-55'
                          : canAfford
                            ? 'border-cyan-400/50 bg-slate-800/90 hover:border-amber-300 hover:bg-slate-800'
                            : 'border-white/10 bg-slate-900/70 opacity-75'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="relative shrink-0">
                          <img
                            src={def.textbookImage}
                            alt={def.name}
                            className="h-10 w-10 rounded-lg border border-white/25 object-cover"
                          />
                          <img
                            src={def.kenneyBadge}
                            alt=""
                            className="absolute -right-1 -bottom-1 h-4 w-4 rounded-full bg-slate-950 p-0.5 object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-white">
                            {def.name}{' '}
                            <span className="text-[10px] font-bold text-cyan-300">
                              · {def.roleTag}
                            </span>
                          </p>
                          <p className="truncate text-[10px] text-slate-300">
                            {locked ? '3연속 정답 달성 시 해금!' : def.description}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2 py-1 font-mono text-xs font-black ${
                          canAfford
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {locked ? '잠김' : `${def.cost}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Quiz Recharge Tip */}
          {!waveActive && (
            <button
              type="button"
              onClick={openQuizModal}
              className="w-full rounded-xl border border-amber-300/50 bg-amber-400/15 py-2 text-xs font-black text-amber-200 hover:bg-amber-400/25"
            >
              {!allQuestionsSolved
                ? `문제 풀고 과학 코어 충전하기 (남은 ${remainingQuestions}문항)`
                : '무한 문제 풀고 과학 코어 추가 충전하기 (순환 모드)'}
            </button>
          )}
        </section>
      </main>

      {/* QUIZ MODAL ([문제 풀기 · 과학 코어 충전]) */}
      {quizOpen && activeQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-5">
          <div className="animate-game-pop flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-cyan-300/80 bg-white text-slate-900 shadow-2xl">
            <div className="shrink-0 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 px-5 py-3.5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-cyan-400 px-2.5 py-0.5 font-mono text-xs font-black text-slate-950">
                    {isLoopingExtra
                      ? `순환 보너스 #${nextQuestionIdx + 1}`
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
                    연속 {td.streak}회
                  </span>
                  {!quizOutcome && (
                    <button
                      type="button"
                      onClick={() => setQuizOpen(false)}
                      className="rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/35 px-3 py-1.5 text-[11px]">
                <span className="font-bold text-cyan-300">
                  정답 시: 과학 코어 +{Math.round((td.streak >= 2 ? 130 : td.streak === 1 ? 95 : 65) * threatTier.rewardMult)}
                  {td.streak >= 2 ? ' + 전설 타워/정화파 필살기!' : '!'}
                </span>
                <span className="font-bold text-rose-300">
                  오답 시: 기지 방어막 손상 또는 다음 웨이브 적 폭주 경보!
                </span>
              </div>
            </div>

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
                        className={`arcade-btn-3d flex min-h-[60px] items-center gap-3 rounded-2xl border-2 border-b-4 px-3.5 py-2.5 text-left text-sm font-semibold ${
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
                        className={`arcade-btn-3d font-arcade rounded-2xl border-2 border-b-4 py-7 text-3xl ${
                          isRight
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                            : isWrongPick
                              ? 'border-rose-500 bg-rose-50 text-rose-800'
                              : selected
                                ? 'border-blue-600 bg-blue-50 text-blue-800'
                                : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              )}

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

              {activeQuestion.type === 'descriptive' && (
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
              )}

              {quizOutcome && (
                <div
                  className={`animate-game-pop rounded-2xl border-2 p-4 ${
                    quizOutcome.isCorrect
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : 'border-rose-400 bg-rose-50 text-rose-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-arcade flex items-center gap-1.5 text-lg">
                      {quizOutcome.isCorrect ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <XCircle className="h-5 w-5 text-rose-600" />
                      )}
                      {quizOutcome.headline}
                    </p>
                    <div className="flex flex-wrap gap-1.5 text-xs font-black">
                      {quizOutcome.coresGain > 0 && (
                        <span className="rounded-full bg-cyan-500 px-2.5 py-0.5 text-slate-950">
                          코어 +{quizOutcome.coresGain}
                        </span>
                      )}
                      {quizOutcome.goldGain > 0 && (
                        <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-slate-950">
                          +{quizOutcome.goldGain}G
                        </span>
                      )}
                      {quizOutcome.baseHpDelta < 0 && (
                        <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-white">
                          기지 {quizOutcome.baseHpDelta}%
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-xs font-semibold">{quizOutcome.detail}</p>
                  {quizOutcome.enragedTriggered && (
                    <p className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-800">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      다음 웨이브 적이 +20% 더 강해집니다! 타워를 꼭 업그레이드하세요!
                    </p>
                  )}
                  {examConfig.showWrongExplanations && activeQuestion.explanation && (
                    <p className="mt-2 rounded-xl bg-blue-50 px-3 py-2 text-xs text-slate-700">
                      <strong className="text-blue-700">과학 해설: </strong>
                      {activeQuestion.explanation}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              {!quizOutcome ? (
                <button
                  type="button"
                  disabled={
                    typeof currentQuizValue !== 'number' &&
                    String(currentQuizValue ?? '').trim().length === 0
                  }
                  onClick={handleLockQuizAnswer}
                  className="arcade-btn-3d font-arcade w-full rounded-2xl border-b-4 border-blue-800 bg-gradient-to-r from-blue-600 to-indigo-600 py-3.5 text-lg text-white shadow-md hover:brightness-110 disabled:opacity-45"
                >
                  정답 확인하고 과학 코어 충전!
                </button>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleCloseQuiz}
                    className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-emerald-800 bg-emerald-500 py-3 text-base text-white hover:brightness-105"
                  >
                    <Shield className="h-5 w-5" />
                    방어 기지로 (코어 {td.cores})
                  </button>
                  <button
                    type="button"
                    onClick={handleContinueNextQuiz}
                    className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-base text-white hover:brightness-105"
                  >
                    <Flame className="h-5 w-5" />
                    {quizOutcome.isCorrect
                      ? `연속 도전! (${td.streak + 1}연속 보너스)`
                      : '다음 문제 바로 풀기'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showLeaderboard && (
        <GameLeaderboardModal
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCode}
          currentClassName={className}
          currentStudentNumber={studentNumber}
          currentLiveRp={tdScore}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      <span className="sr-only">{presetTitle}</span>
    </div>
  );
}

interface TdCompletionViewProps {
  submission: Submission;
  summary: TdCompletionPayload;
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

export function TowerDefenseCompletionView({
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
}: TdCompletionViewProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'review' | 'leaderboard'>('summary');
  const rank = getTdRankGrade(summary.score);
  const wrongCount = submission.answers.filter((ans) =>
    ans.type === 'descriptive' ? ans.earnedPoints < ans.maxPoints : ans.isCorrect === false
  ).length;
  const hasNextSet = currentSetIndex + 1 < examConfig.totalSets;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950 p-4 md:p-6">
      <div className="relative z-10 w-full max-w-5xl rounded-[2rem] bg-gradient-to-r from-emerald-400 via-cyan-300 to-amber-300 p-1.5 shadow-2xl">
        <div className="grid grid-cols-1 overflow-hidden rounded-[1.75rem] bg-white md:grid-cols-12">
          <div
            className={`relative flex flex-col items-center justify-center bg-gradient-to-br ${rank.gradient} px-6 py-8 text-center text-white md:col-span-5`}
          >
            <img
              src={rank.medalImage}
              alt={rank.title}
              className="h-24 w-24 object-contain drop-shadow-xl"
            />
            <span className="mt-3 rounded-full bg-black/30 px-4 py-1 text-xs font-black">
              사이언스 디펜스 · RANK {rank.grade}
            </span>
            <h2 className="font-arcade mt-2 text-2xl lg:text-3xl">{rank.title}</h2>
            <p className="mt-1.5 text-xs text-white/95">{rank.subtitle}</p>
            <div className="mt-5 inline-flex items-baseline gap-2 rounded-2xl border border-white/30 bg-black/30 px-6 py-3">
              <span className="text-xs font-bold opacity-85">최종 방어 점수</span>
              <span className="font-mono text-3xl font-black">
                {summary.score.toLocaleString()}
              </span>
              <span className="text-sm font-bold">RP</span>
            </div>
          </div>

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
                방어 기록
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
                    <p className="text-[11px] font-bold text-slate-500">클리어 웨이브</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-emerald-600">
                      {summary.wavesCleared}W
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">격파 적 수</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-rose-600">
                      {summary.enemiesDefeated}기
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">남은 기지 체력</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-blue-600">
                      {summary.baseHp}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">최고 연속</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-amber-600">
                      {summary.maxStreak}연속
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                  <p className="font-bold">
                    {submission.className} {submission.studentNumber}번 {submission.studentName}{' '}
                    학생의 평가 답안이 안전하게 제출되었습니다!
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
