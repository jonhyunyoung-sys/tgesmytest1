import { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  BookOpen,
  CheckCircle2,
  CloudRain,
  Compass,
  Crown,
  Droplets,
  Flame,
  Hammer,
  Heart,
  Radio,
  Send,
  Shield,
  Sun,
  Thermometer,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import {
  addResources,
  calculateIslandRank,
  canAfford,
  evaluateIslandQuizAnswer,
  FACILITY_LIST,
  getIslandThreatTier,
  ISLAND_BASE_SLOTS,
  ISLAND_EVENTS,
  ISLAND_FACILITIES,
  ISLAND_WEATHERS,
  rollWeatherForDay,
  subtractCost,
  SUPPLY_CRATE_OPTIONS,
  type BuiltFacility,
  type FacilityId,
  type IslandDailyEvent,
  type IslandQuizResult,
  type IslandResources,
  type IslandWeatherId,
  type SupplyCrateOption,
} from '../lib/islandSurvivalEngine';
import { getDifficultyLabel } from '../lib/personalizedExam';
import { gameSound } from '../lib/soundEffects';
import type { DifficultyMode, ExamConfig, Question, Submission } from '../types';
import { GameLeaderboardModal, GameLeaderboardPanel } from './GameLeaderboardModal';
import { OrnateFrameOverlay } from './GameUiChrome';
import { LiveRankTicker } from './LiveRankTicker';
import { WrongAnswerReviewPanel } from './WrongAnswerReviewPanel';

export interface IslandSurvivalCompletionPayload {
  score: number;
  daysSurvived: number;
  facilityCount: number;
  totalFacilityLevels: number;
  rescued: boolean;
  maxStreak: number;
  focusRate: number;
  rankGrade: 'S' | 'A' | 'B' | 'C';
}

interface IslandSurvivalGameProps {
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
  onComplete: (summary: IslandSurvivalCompletionPayload) => void;
}

function isQuestionAnswered(val: string | number | undefined): boolean {
  if (typeof val === 'number') return true;
  return typeof val === 'string' && val.trim().length > 0;
}

function quickEvaluateQuiz(q: Question, response: string | number | undefined): boolean {
  if (!isQuestionAnswered(response)) return false;
  if (q.type === 'multiple_choice' || q.type === 'true_false') {
    return Number(response) === q.answer;
  }
  const text = String(response ?? '').trim();
  if (q.type === 'short_answer') {
    const norm = text.replace(/\s+/g, '').toLowerCase();
    return (q.acceptedAnswers ?? []).some((a) => a.replace(/\s+/g, '').toLowerCase() === norm);
  }
  const keywords = q.rubric?.keywords ?? [];
  if (keywords.length === 0) return text.length >= 12;
  const hitCount = keywords.filter((kw) => text.includes(kw)).length;
  return hitCount >= Math.max(1, Math.ceil(keywords.length * 0.45));
}

function clampVital(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function formatCostTags(cost: IslandResources): string[] {
  const parts: string[] = [];
  if (cost.water > 0) parts.push(`식수 ${cost.water}`);
  if (cost.material > 0) parts.push(`자재 ${cost.material}`);
  if (cost.energy > 0) parts.push(`에너지 ${cost.energy}`);
  if (cost.blueprint > 0) parts.push(`설계도 ${cost.blueprint}`);
  return parts;
}

export function IslandSurvivalGame({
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
  onComplete,
}: IslandSurvivalGameProps) {
  const [muted, setMuted] = useState(() => gameSound.isMuted());
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  // Island Survival State
  const [day, setDay] = useState(1);
  const [weatherId, setWeatherId] = useState<IslandWeatherId>('sunny_breeze');
  const [nextWeatherId, setNextWeatherId] = useState<IslandWeatherId>(() => rollWeatherForDay(2));
  const [hp, setHp] = useState(95);
  const [waterVital, setWaterVital] = useState(85);
  const [warmthVital, setWarmthVital] = useState(85);
  const [stormShieldCharges, setStormShieldCharges] = useState(0);
  const [resources, setResources] = useState<IslandResources>({
    water: 28,
    material: 38,
    energy: 24,
    blueprint: 12,
  });
  const [facilities, setFacilities] = useState<BuiltFacility[]>([
    { slotIndex: 1, facilityId: 'campfire_hearth', level: 1 },
  ]);
  const [selectedSlot, setSelectedSlot] = useState<number>(0);
  const [rescued, setRescued] = useState(false);
  const [statusLog, setStatusLog] = useState<string>(
    '무인도에 표류했습니다! 빈 구역을 눌러 과학 시설을 짓고 [문제 풀기]로 보급품을 확보하세요.'
  );

  // Interactive Modals
  const [crateModalOpen, setCrateModalOpen] = useState(false);
  const [dailyEvent, setDailyEvent] = useState<IslandDailyEvent | null>(null);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizFeedback, setQuizFeedback] = useState<IslandQuizResult | null>(null);
  const [draftAnswer, setDraftAnswer] = useState<string | number | undefined>(undefined);

  // Quiz Progress
  const [answeredCount, setAnsweredCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);

  const totalQuestions = questions.length;
  const remainingQuestions = Math.max(0, totalQuestions - answeredCount);
  const currentQuestion = questions[answeredCount] ?? null;
  const allQuestionsDone = answeredCount >= totalQuestions;

  const weather = ISLAND_WEATHERS[weatherId];
  const nextWeather = ISLAND_WEATHERS[nextWeatherId];
  const threatTier = getIslandThreatTier(day);

  const hasWeatherStation = useMemo(
    () => facilities.some((f) => f.facilityId === 'weather_station'),
    [facilities]
  );

  const rescueBeaconLevel = useMemo(
    () => facilities.find((f) => f.facilityId === 'rescue_beacon')?.level ?? 0,
    [facilities]
  );

  const totalFacilityLevels = useMemo(
    () => facilities.reduce((sum, f) => sum + f.level, 0),
    [facilities]
  );

  const totalDisasterReduction = useMemo(() => {
    const sum = facilities.reduce((acc, f) => {
      const def = ISLAND_FACILITIES[f.facilityId];
      return acc + (def.disasterReduction ? def.disasterReduction(f.level) : 0);
    }, 0);
    return Math.min(0.75, sum);
  }, [facilities]);

  const dailyProjectedYield = useMemo(() => {
    let water = 0;
    let material = 0;
    let energy = 0;
    let blueprint = 0;
    for (const f of facilities) {
      const def = ISLAND_FACILITIES[f.facilityId];
      const y = def.dailyYield(f.level);
      const dewMult = f.facilityId === 'dew_harvester' ? weather.dewBonus : 1;
      const solarMult =
        f.facilityId === 'saltern_depot' || f.facilityId === 'campfire_hearth'
          ? weather.solarBonus
          : 1;
      water += Math.round((y.water ?? 0) * dewMult);
      material += Math.round((y.material ?? 0) * solarMult);
      energy += Math.round((y.energy ?? 0) * solarMult);
      blueprint += Math.round(y.blueprint ?? 0);
    }
    return { water, material, energy, blueprint };
  }, [facilities, weather]);

  const selectedFacility = useMemo(
    () => facilities.find((f) => f.slotIndex === selectedSlot) ?? null,
    [facilities, selectedSlot]
  );

  const liveScore = useMemo(() => {
    return (
      day * 150 +
      totalFacilityLevels * 145 +
      (rescued ? 1200 : 0) +
      Math.round((resources.water + resources.material + resources.energy + resources.blueprint) * 1.4) +
      maxStreak * 80 +
      correctCount * 45
    );
  }, [day, totalFacilityLevels, rescued, resources, maxStreak, correctCount]);

  const handleBuildFacility = (facilityId: FacilityId) => {
    if (selectedFacility) return;
    if (
      facilityId === 'rescue_beacon' &&
      facilities.some((f) => f.facilityId === 'rescue_beacon')
    ) {
      setStatusLog('구조 신호 송신탑은 기지에 1개만 건설할 수 있습니다!');
      return;
    }
    const def = ISLAND_FACILITIES[facilityId];
    if (!canAfford(resources, def.buildCost)) {
      gameSound.playRushWarning();
      setStatusLog(`자원이 부족합니다! [문제 풀기]로 탐사 보급품을 모아 보세요.`);
      return;
    }

    gameSound.playBadge();
    setResources((prev) => subtractCost(prev, def.buildCost));
    setFacilities((prev) => [...prev, { slotIndex: selectedSlot, facilityId, level: 1 }]);
    setStatusLog(`[${def.name}] 건설 완료! 매일 자동으로 기지를 지원합니다.`);
  };

  const handleUpgradeFacility = () => {
    if (!selectedFacility) return;
    const def = ISLAND_FACILITIES[selectedFacility.facilityId];
    if (selectedFacility.level >= def.maxLevel) return;
    const cost = def.upgradeCost(selectedFacility.level);
    if (!canAfford(resources, cost)) {
      gameSound.playRushWarning();
      setStatusLog(`업그레이드 자원이 부족합니다! 문제를 풀거나 다음 날 수확을 진행하세요.`);
      return;
    }

    const nextLevel = selectedFacility.level + 1;
    setResources((prev) => subtractCost(prev, cost));
    setFacilities((prev) =>
      prev.map((f) =>
        f.slotIndex === selectedFacility.slotIndex ? { ...f, level: nextLevel } : f
      )
    );

    if (def.isRescueGoal && nextLevel >= def.maxLevel) {
      gameSound.playBossDefeat();
      setRescued(true);
      setStatusLog('대성공! 구조 신호 송신탑 Lv.3 완성! 무인도 탈출 구조선 호출 완료 (+1,200점)!');
    } else {
      gameSound.playFeverIgnite(1);
      setStatusLog(`[${def.name}] Lv.${nextLevel} 강화 완료! 생산량과 생존 효율이 높아졌습니다.`);
    }
  };

  const handleDemolishFacility = () => {
    if (!selectedFacility) return;
    const def = ISLAND_FACILITIES[selectedFacility.facilityId];
    const refund: Partial<IslandResources> = {
      material: Math.round(def.buildCost.material * 0.5),
      energy: Math.round(def.buildCost.energy * 0.5),
    };
    gameSound.playSelect();
    setFacilities((prev) => prev.filter((f) => f.slotIndex !== selectedFacility.slotIndex));
    setResources((prev) => addResources(prev, refund));
    setStatusLog(`[${def.name}] 철거 완료 (자재 +${refund.material}, 에너지 +${refund.energy} 회수)`);
  };

  const handleDrinkWater = () => {
    if (resources.water < 12) {
      gameSound.playRushWarning();
      setStatusLog('식수가 12 이상 필요합니다! 간이 정수기를 짓거나 문제를 풀어 식수를 얻으세요.');
      return;
    }
    gameSound.playFocusReady();
    setResources((prev) => ({ ...prev, water: prev.water - 12 }));
    setWaterVital((v) => clampVital(v + 24));
    setHp((v) => clampVital(v + 8));
    setStatusLog('깨끗한 식수를 마셨습니다! (수분 +24, 체력 +8)');
  };

  const handleWarmUp = () => {
    if (resources.energy < 12) {
      gameSound.playRushWarning();
      setStatusLog('열에너지가 12 이상 필요합니다! 모닥불 화로를 강화하거나 문제를 풀어 보세요.');
      return;
    }
    gameSound.playFocusReady();
    setResources((prev) => ({ ...prev, energy: prev.energy - 12 }));
    setWarmthVital((v) => clampVital(v + 24));
    setHp((v) => clampVital(v + 6));
    setStatusLog('모닥불과 단열팩으로 체온을 회복했습니다! (체온 +24, 체력 +6)');
  };

  const handleAdvanceDay = () => {
    if (dailyEvent || crateModalOpen || quizOpen) return;
    gameSound.playThemeActionSuccess('rocket', 2);

    const nextDay = day + 1;
    const nextTier = getIslandThreatTier(day);

    // 1) Collect passive yields & facility vital restorations
    let nextRes = addResources(resources, dailyProjectedYield);
    let nextHp = hp;
    let nextWater = waterVital;
    let nextWarmth = warmthVital;

    for (const f of facilities) {
      const def = ISLAND_FACILITIES[f.facilityId];
      if (def.vitalRestore) {
        const r = def.vitalRestore(f.level);
        nextHp += r.hp ?? 0;
        nextWater += r.water ?? 0;
        nextWarmth += r.warmth ?? 0;
      }
    }

    // 2) Apply today's weather drain & storm damage
    const wDrain = Math.round(weather.waterDrain * nextTier.drainMultiplier);
    const tDrain = Math.round(weather.warmthDrain * nextTier.drainMultiplier);
    nextWater = clampVital(nextWater - wDrain);
    nextWarmth = clampVital(nextWarmth - tDrain);

    const logs: string[] = [
      `DAY ${nextDay} 아침! 생산: 식수+${dailyProjectedYield.water} 자재+${dailyProjectedYield.material} 에너지+${dailyProjectedYield.energy} 설계도+${dailyProjectedYield.blueprint}`,
    ];

    if (weather.stormDamage > 0) {
      if (stormShieldCharges > 0) {
        setStormShieldCharges((c) => Math.max(0, c - 1));
        logs.push(`방풍 보호막으로 [${weather.name}] 재난 피해 100% 차단!`);
      } else {
        const reducedDmg = Math.max(
          2,
          Math.round(weather.stormDamage * (1 - totalDisasterReduction))
        );
        nextHp = clampVital(nextHp - reducedDmg);
        logs.push(
          `[${weather.name}] 피해 -${reducedDmg} HP (방어율 ${Math.round(totalDisasterReduction * 100)}%)`
        );
      }
    }

    if (nextWater === 0) {
      nextHp = clampVital(nextHp - 12);
      logs.push('수분 부족으로 체력 -12!');
    }
    if (nextWarmth === 0) {
      nextHp = clampVital(nextHp - 12);
      logs.push('저체온으로 체력 -12!');
    }

    // Safe educational rescue drone if HP hits 0
    if (nextHp <= 0) {
      const lostMat = Math.round(nextRes.material * 0.25);
      nextRes = { ...nextRes, material: Math.max(0, nextRes.material - lostMat) };
      nextHp = 65;
      nextWater = Math.max(60, nextWater);
      nextWarmth = Math.max(60, nextWarmth);
      logs.push(`긴급 구조 드론 지원! (자재 -${lostMat}, 생존 게이지 65% 안전 복구)`);
    } else {
      nextHp = clampVital(nextHp);
    }

    setDay(nextDay);
    setResources(nextRes);
    setHp(nextHp);
    setWaterVital(nextWater);
    setWarmthVital(nextWarmth);
    setWeatherId(nextWeatherId);
    setNextWeatherId(rollWeatherForDay(nextDay + 1));
    setStatusLog(logs.join(' · '));

    // Trigger scientific survival event every 2 days
    if (nextDay % 2 === 0) {
      const ev = ISLAND_EVENTS[(nextDay / 2 - 1) % ISLAND_EVENTS.length];
      setDailyEvent(ev);
    }
  };

  const handleChooseEvent = (choiceIdx: 0 | 1) => {
    if (!dailyEvent) return;
    gameSound.playBadge();
    const res = dailyEvent.choices[choiceIdx].effect(resources);
    setResources((prev) => addResources(prev, res.resourceDelta));
    if (res.vitalDelta.hp) setHp((v) => clampVital(v + res.vitalDelta.hp!));
    if (res.vitalDelta.water) setWaterVital((v) => clampVital(v + res.vitalDelta.water!));
    if (res.vitalDelta.warmth) setWarmthVital((v) => clampVital(v + res.vitalDelta.warmth!));
    setStatusLog(res.log);
    setDailyEvent(null);
  };

  const handlePickSupplyCrate = (option: SupplyCrateOption) => {
    gameSound.playFeverIgnite(2);
    if (option.kind === 'free_upgrade') {
      const upgradeable = facilities.find(
        (f) => f.level < ISLAND_FACILITIES[f.facilityId].maxLevel
      );
      if (upgradeable) {
        const nextLvl = upgradeable.level + 1;
        const def = ISLAND_FACILITIES[upgradeable.facilityId];
        setFacilities((prev) =>
          prev.map((f) => (f.slotIndex === upgradeable.slotIndex ? { ...f, level: nextLvl } : f))
        );
        if (def.isRescueGoal && nextLvl >= def.maxLevel) {
          setRescued(true);
        }
        setStatusLog(`항공 보급 대성공! [${def.name}] 무료 Lv.${nextLvl} 업그레이드!`);
      } else {
        setResources((prev) =>
          addResources(prev, { water: 30, material: 40, energy: 30, blueprint: 30 })
        );
        setStatusLog('모든 시설이 최고 레벨이라 황금 자원으로 대체 지급되었습니다!');
      }
    } else if (option.kind === 'mega_resources') {
      setResources((prev) =>
        addResources(prev, { water: 45, material: 55, energy: 45, blueprint: 35 })
      );
      setStatusLog('항공 보급 완료! 식수+45, 자재+55, 에너지+45, 설계도+35 확보!');
    } else {
      setHp(100);
      setWaterVital(100);
      setWarmthVital(100);
      setStormShieldCharges((c) => c + 1);
      setStatusLog('완벽 생존 회복! 체력·수분·체온 100% 완충 + 태풍 방어막 +1!');
    }
    setCrateModalOpen(false);
  };

  const handleOpenQuiz = () => {
    if (allQuestionsDone) {
      finishExam();
      return;
    }
    gameSound.playSelect();
    setDraftAnswer(responses[currentQuestion!.id]);
    setQuizFeedback(null);
    setQuizOpen(true);
  };

  const handleSubmitQuizAnswer = () => {
    if (!currentQuestion || !isQuestionAnswered(draftAnswer)) return;
    const isCorrect = quickEvaluateQuiz(currentQuestion, draftAnswer);

    setResponses((prev) => ({
      ...prev,
      [currentQuestion.id]: draftAnswer!,
    }));

    const result = evaluateIslandQuizAnswer({
      isCorrect,
      currentStreak: streak,
      day,
    });

    setAnsweredCount((c) => c + 1);
    setResources((prev) => addResources(prev, result.resourceDelta));
    if (result.vitalDelta.hp) setHp((v) => clampVital(v + result.vitalDelta.hp!));
    if (result.vitalDelta.water) setWaterVital((v) => clampVital(v + result.vitalDelta.water!));
    if (result.vitalDelta.warmth) setWarmthVital((v) => clampVital(v + result.vitalDelta.warmth!));

    if (isCorrect) {
      setCorrectCount((c) => c + 1);
      setStreak(result.nextStreak);
      setMaxStreak((m) => Math.max(m, result.nextStreak));
      if (result.triggerCrateModal) gameSound.playFeverIgnite(2);
      else gameSound.playCorrect(result.nextStreak);
    } else {
      setStreak(0);
      gameSound.playCriticalLoss(true);
    }

    setStatusLog(result.headline);
    setQuizFeedback(result);
  };

  const handleCloseQuizModal = () => {
    const openCrate = Boolean(quizFeedback?.triggerCrateModal);
    setQuizOpen(false);
    setQuizFeedback(null);
    setDraftAnswer(undefined);
    if (openCrate) {
      setCrateModalOpen(true);
    }
  };

  const finishExam = () => {
    gameSound.playVictory();
    const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
    onComplete({
      score: liveScore,
      daysSurvived: day,
      facilityCount: facilities.length,
      totalFacilityLevels,
      rescued,
      maxStreak,
      focusRate: accuracy,
      rankGrade: calculateIslandRank(liveScore, accuracy, rescued),
    });
  };

  return (
    <div
      className={`flex h-screen max-h-screen flex-col overflow-hidden bg-slate-950 text-white select-none ${
        streak >= 3 ? 'ring-4 ring-inset ring-amber-400/70' : ''
      }`}
    >
      {/* === TOP HUD BAR === */}
      <header className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-slate-900/95 px-3 py-2 shadow-lg">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-300/60 bg-gradient-to-br from-emerald-500 to-teal-600 shadow-md">
            <Compass className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-arcade text-sm text-emerald-300 sm:text-base">
                무인도 과학 생존
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${threatTier.badgeClass}`}
              >
                DAY {day} · {threatTier.shortLabel}
              </span>
              {rescued && (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                  구조 성공!
                </span>
              )}
              <span className="hidden rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200 lg:inline">
                {className} {studentNumber}번 {studentName} · {currentSetIndex + 1}/
                {examConfig.totalSets}세트
              </span>
            </div>

            {/* 4 Science Resources Strip */}
            <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] font-black">
              <span className="inline-flex items-center gap-1 text-sky-300" title="식수">
                <img src="images/kenney/gem_blue.png" alt="" className="h-3.5 w-3.5 object-contain" />
                식수 {resources.water}
              </span>
              <span className="inline-flex items-center gap-1 text-amber-200" title="정제 자재">
                <img src="images/kenney/icon_gear.png" alt="" className="h-3.5 w-3.5 object-contain" />
                자재 {resources.material}
              </span>
              <span className="inline-flex items-center gap-1 text-orange-300" title="열에너지">
                <img src="images/kenney/rpg_fire.png" alt="" className="h-3.5 w-3.5 object-contain" />
                에너지 {resources.energy}
              </span>
              <span className="inline-flex items-center gap-1 text-violet-300" title="과학 설계도">
                <img src="images/kenney/icon_flask.png" alt="" className="h-3.5 w-3.5 object-contain" />
                설계도 {resources.blueprint}
              </span>
              <span className="hidden items-center gap-1 text-amber-300 sm:inline-flex">
                <Flame className="h-3.5 w-3.5" />
                {streak}연속
              </span>
            </div>
          </div>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2">
          <LiveRankTicker
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCode}
            className={className}
            studentNumber={studentNumber}
            studentName={studentName}
            themeId="island_survival"
            rp={liveScore}
            maxCombo={maxStreak}
            bossesDefeated={day}
            progressCurrent={answeredCount}
            progressTotal={totalQuestions}
            onOpenLeaderboard={() => setShowLeaderboard(true)}
          />

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              gameSound.setMuted(next);
              setMuted(next);
            }}
            className="rounded-xl border border-white/15 bg-slate-800 p-2 text-slate-300 hover:text-white"
            aria-label="소리 켜기/끄기"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={handleOpenQuiz}
            className={`arcade-btn-3d inline-flex items-center gap-2 rounded-2xl border-b-4 px-4 py-2 text-xs font-black shadow-lg transition sm:text-sm ${
              allQuestionsDone
                ? 'border-emerald-700 bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 animate-pulse'
                : 'border-amber-700 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 hover:brightness-110'
            }`}
          >
            {allQuestionsDone ? (
              <>
                <Send className="h-4 w-4" />
                <span>{submitting ? '제출 중...' : '평가 완료 · 제출'}</span>
              </>
            ) : (
              <>
                <BookOpen className="h-4 w-4" />
                <span>문제 풀기 · 보급 ({remainingQuestions}남음)</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* === MAIN 2-COLUMN ISLAND COCKPIT === */}
      <main className="grid flex-1 min-h-0 grid-cols-1 gap-3 overflow-hidden p-3 md:grid-cols-12">
        {/* LEFT COLUMN (8/12): Weather Backdrop + Vitals + 6-Slot Island Map */}
        <section className="relative flex min-h-0 flex-col justify-between overflow-hidden rounded-3xl border-2 border-white/15 bg-slate-900 p-3 shadow-2xl md:col-span-8">
          <img
            src="images/kenney/v2/bg_grass.png"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-28 transition-all duration-700"
            style={{ backgroundImage: `url(${weather.backdropImage})` }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/55 to-slate-950/90" />
          <OrnateFrameOverlay opacityClass="opacity-25" />

          {/* Weather & Rescue Progress Header */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-slate-950/70 px-3 py-2 backdrop-blur-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-black ${weather.badgeClass}`}
              >
                {weather.stormDamage > 0 ? (
                  <CloudRain className="h-3.5 w-3.5" />
                ) : (
                  <Sun className="h-3.5 w-3.5" />
                )}
                오늘 날씨: {weather.name}
              </span>
              <span className="text-[11px] font-semibold text-slate-300">
                내일 예보:{' '}
                <strong className="text-amber-200">
                  {hasWeatherStation ? nextWeather.name : '기상 관측소 건설 시 확인'}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-black">
              <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2 py-0.5 text-cyan-200">
                <Shield className="h-3.5 w-3.5" />
                재난 방어 {Math.round(totalDisasterReduction * 100)}%
                {stormShieldCharges > 0 ? ` (+방어막 ${stormShieldCharges})` : ''}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2 py-0.5 text-amber-200">
                <Radio className="h-3.5 w-3.5" />
                구조탑 Lv.{rescueBeaconLevel}/3
              </span>
            </div>
          </div>

          {/* 3 Survival Vital Bars + Quick Care Buttons */}
          <div className="relative z-10 mt-2 grid grid-cols-12 items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/65 px-3 py-2">
            <div className="col-span-8 grid grid-cols-3 gap-2.5">
              {/* HP */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-black">
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <Heart className="h-3 w-3 fill-rose-500" /> 체력
                  </span>
                  <span className="font-mono">{hp}%</span>
                </div>
                <div className="game-hp-track mt-1 h-2 rounded-full">
                  <div
                    className="game-hp-fill h-full rounded-full bg-gradient-to-r from-rose-500 to-emerald-400 transition-all"
                    style={{ width: `${hp}%` }}
                  />
                </div>
              </div>

              {/* Water */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-black">
                  <span className="inline-flex items-center gap-1 text-sky-300">
                    <Droplets className="h-3 w-3" /> 수분
                  </span>
                  <span className="font-mono">{waterVital}%</span>
                </div>
                <div className="game-hp-track mt-1 h-2 rounded-full">
                  <div
                    className="game-hp-fill h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-300 transition-all"
                    style={{ width: `${waterVital}%` }}
                  />
                </div>
              </div>

              {/* Warmth */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-black">
                  <span className="inline-flex items-center gap-1 text-orange-300">
                    <Thermometer className="h-3 w-3" /> 체온
                  </span>
                  <span className="font-mono">{warmthVital}%</span>
                </div>
                <div className="game-hp-track mt-1 h-2 rounded-full">
                  <div
                    className="game-hp-fill h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all"
                    style={{ width: `${warmthVital}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="col-span-4 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={handleDrinkWater}
                className="rounded-xl border border-sky-400/50 bg-sky-500/20 px-2.5 py-1.5 text-[10px] font-black text-sky-100 hover:bg-sky-500/35"
              >
                식수 -12 → 수분↑
              </button>
              <button
                type="button"
                onClick={handleWarmUp}
                className="rounded-xl border border-orange-400/50 bg-orange-500/20 px-2.5 py-1.5 text-[10px] font-black text-orange-100 hover:bg-orange-500/35"
              >
                에너지 -12 → 체온↑
              </button>
            </div>
          </div>

          {/* 6-Slot Interactive Island Base Grid */}
          <div className="relative z-10 my-2 grid flex-1 min-h-0 grid-cols-2 gap-2.5 sm:grid-cols-3">
            {ISLAND_BASE_SLOTS.map((slot) => {
              const built = facilities.find((f) => f.slotIndex === slot.index);
              const def = built ? ISLAND_FACILITIES[built.facilityId] : null;
              const isSelected = selectedSlot === slot.index;

              return (
                <button
                  key={slot.index}
                  type="button"
                  onClick={() => {
                    gameSound.playSelect();
                    setSelectedSlot(slot.index);
                  }}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 p-2.5 text-left transition ${
                    isSelected
                      ? 'border-amber-300 bg-slate-900/90 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                      : built
                        ? 'border-emerald-400/45 bg-slate-900/80 hover:border-emerald-300'
                        : 'border-dashed border-white/25 bg-slate-950/60 hover:border-cyan-300/70'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-black">
                    <span className="text-slate-300">
                      #{slot.index + 1} {slot.zoneName}
                    </span>
                    {built && def && (
                      <span className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[9px] text-slate-950">
                        Lv.{built.level}/{def.maxLevel}
                      </span>
                    )}
                  </div>

                  {built && def ? (
                    <div className="my-1.5 flex items-center gap-2.5">
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-slate-950">
                        {built.facilityId === 'rescue_beacon' && (
                          <img
                            src="images/kenney/v2/vfx_light.png"
                            alt=""
                            className="vfx-screen animate-vfx-spin-glow pointer-events-none absolute inset-0 h-full w-full object-contain opacity-75"
                          />
                        )}
                        <img
                          src={def.image}
                          alt={def.name}
                          className="h-full w-full object-cover"
                        />
                        <img
                          src={def.badgeIcon}
                          alt=""
                          className="absolute right-0.5 bottom-0.5 h-4 w-4 rounded-full bg-slate-950/90 p-0.5 object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-white">{def.name}</p>
                        <p className="mt-0.5 text-[10px] font-bold text-emerald-300">
                          {def.roleTag}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="my-auto flex flex-col items-center justify-center py-3 text-center">
                      <Hammer className="h-6 w-6 text-cyan-300/75 group-hover:scale-110 transition" />
                      <p className="mt-1 text-xs font-black text-cyan-200">+ 과학 시설 건설</p>
                      <p className="text-[10px] text-slate-400">{slot.hint}</p>
                    </div>
                  )}

                  {built && def && (
                    <div className="flex flex-wrap gap-1 text-[9px] font-bold text-slate-200">
                      {Object.entries(def.dailyYield(built.level)).map(([k, v]) => (
                        <span key={k} className="rounded-md bg-white/10 px-1.5 py-0.5">
                          {k === 'water'
                            ? `식수+${v}`
                            : k === 'material'
                              ? `자재+${v}`
                              : k === 'energy'
                                ? `에너지+${v}`
                                : `설계도+${v}`}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Bottom Log Strip & Advance Day CTA */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/80 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-amber-200">{statusLog}</p>
              <p className="text-[10px] text-slate-400">
                내일 자동 생산 예상: 식수+{dailyProjectedYield.water} · 자재+
                {dailyProjectedYield.material} · 에너지+{dailyProjectedYield.energy} · 설계도+
                {dailyProjectedYield.blueprint} ({getDifficultyLabel(currentDifficulty)})
              </p>
            </div>
            <button
              type="button"
              onClick={handleAdvanceDay}
              className="arcade-btn-3d inline-flex shrink-0 items-center gap-1.5 rounded-2xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:brightness-110 sm:text-sm"
            >
              <Sun className="h-4 w-4" />
              <span>다음 날로 (DAY {day + 1}) →</span>
            </button>
          </div>
        </section>

        {/* RIGHT COLUMN (4/12): Build / Upgrade Workshop Console */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-3xl border-2 border-white/15 bg-slate-900/90 p-3.5 shadow-2xl md:col-span-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <p className="text-[10px] font-bold text-cyan-300">
                구역 #{selectedSlot + 1} · {ISLAND_BASE_SLOTS[selectedSlot].zoneName}
              </p>
              <h2 className="font-arcade text-base text-amber-300">
                {selectedFacility ? '시설 강화 · 관리' : '과학 시설 설계도 선택'}
              </h2>
            </div>
            <span className="rounded-lg bg-white/10 px-2 py-1 font-mono text-[11px] font-black text-amber-200">
              점수 {liveScore.toLocaleString()}
            </span>
          </div>

          <div className="mt-2.5 flex-1 overflow-y-auto pr-1">
            {selectedFacility ? (
              (() => {
                const def = ISLAND_FACILITIES[selectedFacility.facilityId];
                const isMax = selectedFacility.level >= def.maxLevel;
                const upgCost = def.upgradeCost(selectedFacility.level);
                const affordable = canAfford(resources, upgCost);
                return (
                  <div className="space-y-3">
                    <div className="overflow-hidden rounded-2xl border border-white/15 bg-slate-950/80">
                      <img
                        src={def.image}
                        alt={def.name}
                        className="h-36 w-full object-cover"
                      />
                      <div className="p-3">
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                            Lv.{selectedFacility.level} / {def.maxLevel}
                          </span>
                          <span className="text-[11px] font-bold text-emerald-300">
                            {def.unit}단원 · {def.roleTag}
                          </span>
                        </div>
                        <h3 className="font-arcade mt-1 text-lg text-white">{def.name}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          {def.description}
                        </p>
                      </div>
                    </div>

                    {!isMax ? (
                      <div className="rounded-2xl border border-amber-300/35 bg-amber-500/10 p-3">
                        <p className="text-[11px] font-black text-amber-200">
                          Lv.{selectedFacility.level + 1} 업그레이드 비용
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                          {formatCostTags(upgCost).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-lg bg-slate-950/80 px-2 py-0.5 text-slate-200"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={!affordable}
                          onClick={handleUpgradeFacility}
                          className="arcade-btn-3d mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-b-4 border-amber-700 bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-40"
                        >
                          <ArrowUpCircle className="h-4 w-4" />
                          Lv.{selectedFacility.level + 1} 업그레이드
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-emerald-400/50 bg-emerald-500/20 p-3 text-center text-xs font-black text-emerald-200">
                        최고 레벨(MAX) 완성!
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleDemolishFacility}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      시설 철거 (자재·에너지 50% 회수)
                    </button>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-2">
                {FACILITY_LIST.map((def) => {
                  const affordable = canAfford(resources, def.buildCost);
                  const alreadyHasBeacon =
                    def.isRescueGoal &&
                    facilities.some((f) => f.facilityId === 'rescue_beacon');

                  return (
                    <div
                      key={def.id}
                      className={`rounded-2xl border p-2.5 transition ${
                        def.isRescueGoal
                          ? 'border-amber-400/70 bg-amber-500/10'
                          : 'border-white/10 bg-slate-950/75'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <img
                          src={def.image}
                          alt={def.name}
                          className="h-12 w-12 shrink-0 rounded-xl border border-white/15 object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="truncate text-xs font-black text-white">{def.name}</p>
                            <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                              {def.roleTag}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-300">
                            {def.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1 text-[9px] font-bold text-slate-300">
                          {formatCostTags(def.buildCost).map((tag) => (
                            <span key={tag} className="rounded bg-white/10 px-1.5 py-0.5">
                              {tag}
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={!affordable || alreadyHasBeacon}
                          onClick={() => handleBuildFacility(def.id)}
                          className="shrink-0 rounded-lg bg-emerald-400 px-3 py-1 text-[11px] font-black text-slate-950 hover:bg-emerald-300 disabled:opacity-35"
                        >
                          {alreadyHasBeacon ? '건설됨' : '건설'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* === 3-STREAK AIR-DROP SUPPLY CRATE MODAL === */}
      {crateModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-3xl border-2 border-amber-300/75 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="text-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-black text-amber-300">
                <Crown className="h-3.5 w-3.5" />
                3연속 정답 피버 보너스
              </span>
              <h2 className="font-arcade mt-2 text-2xl text-amber-300">
                긴급 항공 보급 상자 3택1!
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                우리 무인도 기지에 가장 필요한 보급 상자 1개를 선택하세요.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {SUPPLY_CRATE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handlePickSupplyCrate(opt)}
                  className="group flex flex-col items-center justify-between rounded-2xl border-2 border-amber-300/40 bg-slate-950/80 p-4 text-center transition hover:-translate-y-1.5 hover:border-amber-300 hover:shadow-[0_0_24px_rgba(251,191,36,0.35)]"
                >
                  <img
                    src={opt.icon}
                    alt={opt.title}
                    className="h-16 w-16 object-contain transition group-hover:scale-110"
                  />
                  <div className="mt-3">
                    <h3 className="font-arcade text-base text-amber-200">{opt.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">{opt.subtitle}</p>
                  </div>
                  <span className="mt-3 w-full rounded-xl bg-amber-400 py-1.5 text-xs font-black text-slate-950">
                    이 상자 열기
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* === ISLAND DAILY EXPLORATION EVENT MODAL === */}
      {dailyEvent && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl overflow-hidden rounded-3xl border-2 border-cyan-400/60 bg-slate-900 text-white shadow-2xl">
            <img
              src={dailyEvent.image}
              alt={dailyEvent.title}
              className="h-44 w-full object-cover"
            />
            <div className="p-5">
              <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[11px] font-black text-cyan-200">
                DAY {day} · 무인도 과학 탐험 이벤트
              </span>
              <h3 className="font-arcade mt-2 text-xl text-amber-300">{dailyEvent.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {dailyEvent.description}
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {dailyEvent.choices.map((ch, idx) => (
                  <button
                    key={ch.label}
                    type="button"
                    onClick={() => handleChooseEvent(idx as 0 | 1)}
                    className="rounded-2xl border-2 border-white/15 bg-slate-950/80 p-3 text-left transition hover:border-amber-300 hover:bg-slate-800"
                  >
                    <p className="text-xs font-black text-white">{ch.label}</p>
                    <p className="mt-1 text-[11px] font-bold text-emerald-300">{ch.hint}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === QUIZ MODAL (NO TIME RUSH) === */}
      {quizOpen && currentQuestion && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-emerald-400/60 bg-white text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 px-5 py-3 text-white">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-amber-400 px-2.5 py-0.5 font-mono text-xs font-black text-slate-950">
                  Q{answeredCount + (quizFeedback ? 0 : 1)} / {totalQuestions}
                </span>
                <span className="text-xs font-bold text-emerald-200">
                  {getUnitTitle(currentQuestion.unitNumber)} · {presetTitle}
                </span>
                {retryQuestionIds.includes(currentQuestion.id) && (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white">
                    오답 재도전
                  </span>
                )}
              </div>
              {!quizFeedback && (
                <button
                  type="button"
                  onClick={() => setQuizOpen(false)}
                  className="rounded-lg bg-white/10 p-1 text-slate-200 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <p className="text-base font-extrabold leading-relaxed text-slate-900 sm:text-lg">
                {currentQuestion.prompt}
              </p>

              {currentQuestion.image && (
                <div className="mt-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() =>
                      onZoomImage({
                        src: currentQuestion.image!,
                        caption: currentQuestion.imageCaption || currentQuestion.prompt,
                      })
                    }
                    className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
                  >
                    <img
                      src={currentQuestion.image}
                      alt={currentQuestion.imageCaption || '문제 자료'}
                      className="max-h-52 w-auto object-contain"
                    />
                    <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">
                      <ZoomIn className="h-3 w-3" /> 확대
                    </span>
                  </button>
                </div>
              )}

              <div className="mt-4">
                {(currentQuestion.type === 'multiple_choice' ||
                  currentQuestion.type === 'true_false') && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(currentQuestion.choices ?? ['O', 'X']).map((choice, idx) => {
                      const selected = Number(draftAnswer) === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={Boolean(quizFeedback)}
                          onClick={() => {
                            gameSound.playSelect();
                            setDraftAnswer(idx);
                          }}
                          className={`flex items-center gap-2.5 rounded-2xl border-2 px-4 py-3 text-left text-sm font-bold transition ${
                            selected
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-sm'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-300'
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                              selected
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span>{choice}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentQuestion.type === 'short_answer' && (
                  <input
                    type="text"
                    disabled={Boolean(quizFeedback)}
                    value={typeof draftAnswer === 'string' ? draftAnswer : ''}
                    onChange={(e) => setDraftAnswer(e.target.value)}
                    onPaste={onBlockedPaste}
                    placeholder="정답을 입력하세요..."
                    className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-base font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                )}

                {currentQuestion.type === 'descriptive' && (
                  <textarea
                    rows={4}
                    disabled={Boolean(quizFeedback)}
                    value={typeof draftAnswer === 'string' ? draftAnswer : ''}
                    onChange={(e) => setDraftAnswer(e.target.value)}
                    onPaste={onBlockedPaste}
                    placeholder="핵심 과학 용어를 포함해 이유와 원리를 자세히 적어 주세요..."
                    className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                )}
              </div>

              {quizFeedback && (
                <div
                  className={`mt-4 rounded-2xl border-2 p-4 ${
                    quizFeedback.correct
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : 'border-rose-400 bg-rose-50 text-rose-950'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-black">
                    {quizFeedback.correct ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600" />
                    )}
                    <span>{quizFeedback.headline}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium opacity-90">{quizFeedback.detail}</p>
                  {examConfig.showWrongExplanations &&
                    !quizFeedback.correct &&
                    currentQuestion.explanation && (
                      <p className="mt-2 rounded-xl bg-white/80 p-2.5 text-xs text-slate-700">
                        <strong>해설:</strong> {currentQuestion.explanation}
                      </p>
                    )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              {!quizFeedback ? (
                <button
                  type="button"
                  disabled={!isQuestionAnswered(draftAnswer)}
                  onClick={handleSubmitQuizAnswer}
                  className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-black text-white shadow-md hover:bg-emerald-700 disabled:opacity-40"
                >
                  정답 확인 · 보급품 받기
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCloseQuizModal}
                  className="rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-black text-slate-950 shadow-md hover:bg-amber-300"
                >
                  기지로 돌아가기 →
                </button>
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
          currentLiveRp={liveScore}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
    </div>
  );
}

interface IslandSurvivalCompletionViewProps {
  submission: Submission;
  summary: IslandSurvivalCompletionPayload;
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

export function IslandSurvivalCompletionView({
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
}: IslandSurvivalCompletionViewProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-teal-950 to-slate-900 p-4 text-white">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="rounded-3xl border-2 border-emerald-400/60 bg-slate-900/90 p-6 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 font-arcade text-3xl text-slate-950 shadow-lg">
                {summary.rankGrade}
              </div>
              <div>
                <p className="text-xs font-bold text-emerald-300">
                  {submission.className} {submission.studentNumber}번 {submission.studentName} ·{' '}
                  {summary.rescued ? '구조 신호 송신 성공!' : '무인도 생존 탐사 완료'}
                </p>
                <h1 className="font-arcade text-2xl text-amber-300 sm:text-3xl">
                  무인도 과학 생존 · 기지 보고서
                </h1>
                <p className="mt-0.5 text-xs text-slate-300">
                  {currentSetIndex + 1} / {examConfig.totalSets}세트 ·{' '}
                  {getDifficultyLabel(currentDifficulty)}
                  {retryIds.length > 0 ? ` · 오답 재도전 ${retryIds.length}문항 포함` : ''}
                </p>
              </div>
            </div>

            {examConfig.showScoreToStudent && (
              <div className="rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-5 py-3 text-right">
                <p className="text-[11px] font-bold text-emerald-200">최종 평가 점수</p>
                <p className="font-mono text-3xl font-black text-emerald-300">
                  {submission.totalScore}
                  <span className="text-sm text-emerald-200"> / {submission.maxScore}점</span>
                </p>
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">생존 점수</p>
              <p className="mt-1 font-mono text-xl font-black text-amber-300">
                {summary.score.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">생존 일수</p>
              <p className="mt-1 font-mono text-xl font-black text-cyan-300">
                DAY {summary.daysSurvived}
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">건설 시설 / 총 Lv</p>
              <p className="mt-1 font-mono text-xl font-black text-emerald-300">
                {summary.facilityCount}개 (Lv.{summary.totalFacilityLevels})
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">구조 탑 완성</p>
              <p className="mt-1 font-mono text-xl font-black text-amber-200">
                {summary.rescued ? '탈출 성공!' : '생존 유지'}
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">최고 연속 정답</p>
              <p className="mt-1 font-mono text-xl font-black text-orange-300">
                {summary.maxStreak}연속
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="mt-4 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-200">
              {errorMessage}
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-2.5">
            {onStartNextSet && (
              <button
                type="button"
                onClick={onStartNextSet}
                className="rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg hover:brightness-110"
              >
                다음 세트 ({currentSetIndex + 2}/{examConfig.totalSets}세트) 도전하기 →
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className="rounded-xl border border-white/20 bg-slate-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
            >
              창 닫기 / 처음으로
            </button>
          </div>
        </div>

        {examConfig.showWrongExplanations && (
          <WrongAnswerReviewPanel
            submission={submission}
            questions={questions}
            examConfig={examConfig}
            currentSetIndex={currentSetIndex}
            currentDifficulty={currentDifficulty}
            retryIds={retryIds}
            onStartNextSet={onStartNextSet}
          />
        )}

        <div className="rounded-3xl border border-white/15 bg-white p-5 text-slate-900 shadow-xl">
          <h2 className="mb-3 flex items-center gap-2 text-base font-black text-slate-900">
            <Trophy className="h-5 w-5 text-amber-500" />
            우리 반 · 전체 명예의 전당
          </h2>
          <GameLeaderboardPanel
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCode}
            currentClassName={submission.className}
            currentStudentNumber={submission.studentNumber}
            currentLiveRp={summary.score}
            compact
          />
        </div>
      </div>
    </div>
  );
}
