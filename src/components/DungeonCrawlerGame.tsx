import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowRight,
  Backpack,
  BookOpen,
  CheckCircle2,
  Crown,
  Flame,
  Heart,
  Send,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Unlock,
  Volume2,
  VolumeX,
  X,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import {
  applyAwakeningToState,
  applyBoonToState,
  applyDungeonEventChoice,
  applyExpAndLevelUp,
  applyPromotionToState,
  CLASS_AWAKENING_LIST,
  CLASS_AWAKENINGS,
  CLASS_PROMOTIONS,
  computeCombatPreview,
  computeDungeonScore,
  computeDynamicDifficultyScale,
  createDungeonStateFromSavedHero,
  createInitialDungeonState,
  DEBUFF_CATALOG,
  DUNGEON_BOONS,
  DUNGEON_EVENTS,
  DUNGEON_ITEMS,
  evaluateDungeonQuizAnswer,
  generateFloorRooms,
  generateNextRoomChoices,
  getDungeonFloorBiome,
  getDungeonRankGrade,
  getDungeonThreatTier,
  getEffectiveClassName,
  getHeroPowerSnapshot,
  getPendingPromotionTier,
  getPromotionsForClass,
  getRoomMonsters,
  HERO_CLASS_LIST,
  HERO_CLASSES,
  rollBoonDraft,
  SHOP_ITEM_IDS,
  type AwakeningId,
  type DungeonBoonDef,
  type DungeonBoonId,
  type DungeonDoorOption,
  type DungeonItemId,
  type DungeonQuizResult,
  type DungeonState,
  type HeroClassId,
  type PromotionId,
} from '../lib/dungeonEngine';
import { getDifficultyLabel } from '../lib/personalizedExam';
import { gameSound } from '../lib/soundEffects';
import type {
  DifficultyMode,
  ExamConfig,
  Question,
  SavedHeroProfile,
  Submission,
} from '../types';
import { GameLeaderboardModal, GameLeaderboardPanel } from './GameLeaderboardModal';
import { GameVfxBurst, OrnateDivider, OrnateFrameOverlay } from './GameUiChrome';
import { LoadHeroModal, SaveHeroCard } from './HeroVaultModals';
import { LiveRankTicker } from './LiveRankTicker';
import { WrongAnswerReviewPanel } from './WrongAnswerReviewPanel';

export interface DungeonCompletionPayload {
  score: number;
  floor: number;
  level: number;
  gold: number;
  monstersDefeated: number;
  bossesDefeated: number;
  chestsOpened: number;
  maxStreak: number;
  focusRate: number;
  heroClass: HeroClassId;
  rankGrade: 'S' | 'A' | 'B' | 'C';
  atk?: number;
  def?: number;
  maxHp?: number;
  boons?: DungeonBoonId[];
  nickname?: string;
  clearCount?: number;
  promotionId?: PromotionId;
  awakeningId?: AwakeningId;
}

interface DungeonCrawlerGameProps {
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
  onComplete: (summary: DungeonCompletionPayload) => void;
}

interface FloatingNumber {
  id: number;
  target: 'hero' | 'monster';
  text: string;
  tone: 'dmg' | 'crit' | 'heal' | 'gold' | 'debuff' | 'level';
}

const RARITY_BORDER: Record<'common' | 'rare' | 'legendary', string> = {
  common: 'border-slate-500/50 bg-slate-800/85',
  rare: 'border-cyan-400/70 bg-cyan-950/35 shadow-[0_0_14px_rgba(34,211,238,0.14)]',
  legendary: 'border-amber-400/85 bg-amber-950/35 shadow-[0_0_18px_rgba(251,191,36,0.22)]',
};

const RARITY_BADGE: Record<'common' | 'rare' | 'legendary', string> = {
  common: 'bg-slate-600/70 text-slate-100',
  rare: 'bg-cyan-400/25 text-cyan-200 ring-1 ring-cyan-400/50',
  legendary: 'bg-amber-400/25 text-amber-200 ring-1 ring-amber-400/60',
};

export function DungeonCrawlerGame({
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
}: DungeonCrawlerGameProps) {
  // === ALL HOOKS DECLARED UNCONDITIONALLY AT TOP ===
  const [selectedClass, setSelectedClass] = useState<HeroClassId | null>(null);
  const [previewClass, setPreviewClass] = useState<HeroClassId>('knight');
  const [dungeon, setDungeon] = useState<DungeonState>(() => createInitialDungeonState('knight'));
  const [nextQuestionIdx, setNextQuestionIdx] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(() => gameSound.isMuted());

  // Overlays
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizOutcome, setQuizOutcome] = useState<DungeonQuizResult | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [loadHeroOpen, setLoadHeroOpen] = useState(false);
  const [doorChoices, setDoorChoices] = useState<DungeonDoorOption[] | null>(null);
  const [boonDraft, setBoonDraft] = useState<DungeonBoonDef[] | null>(null);
  const [targetIdx, setTargetIdx] = useState(0);
  const [inspectedAction, setInspectedAction] = useState<
    'attack' | 'skill' | 'skill2' | 'bag' | 'overwhelm' | 'flee' | null
  >(null);

  // Combat & RPG Visual Juice
  const [heroAnim, setHeroAnim] = useState<'idle' | 'lunge' | 'hit'>('idle');
  const [heroAnimKey, setHeroAnimKey] = useState(0);
  const [monsterAnim, setMonsterAnim] = useState<'idle' | 'hit' | 'lunge'>('idle');
  const [monsterAnimKey, setMonsterAnimKey] = useState(0);
  const [slashVfx, setSlashVfx] = useState<{
    key: number;
    style: 'slash' | 'skill' | 'bomb' | 'heal';
  } | null>(null);
  const [floatingNums, setFloatingNums] = useState<FloatingNumber[]>([]);
  const [levelUpFlash, setLevelUpFlash] = useState(0);
  const [battleBanner, setBattleBanner] = useState<{
    key: number;
    text: string;
    tone: 'hit' | 'skill' | 'heal' | 'danger' | 'loot';
  } | null>(null);

  const quizStartMsRef = useRef<number>(Date.now());
  const floatSeqRef = useRef<number>(1);
  const timeoutsRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timeoutsRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  useEffect(() => {
    if (!battleBanner) return;
    const t = window.setTimeout(() => setBattleBanner(null), 2400);
    return () => window.clearTimeout(t);
  }, [battleBanner]);

  useEffect(() => {
    if (heroAnim === 'idle') return;
    const t = window.setTimeout(() => setHeroAnim('idle'), 420);
    return () => window.clearTimeout(t);
  }, [heroAnim, heroAnimKey]);

  useEffect(() => {
    if (monsterAnim === 'idle') return;
    const t = window.setTimeout(() => setMonsterAnim('idle'), 420);
    return () => window.clearTimeout(t);
  }, [monsterAnim, monsterAnimKey]);

  useEffect(() => {
    if (!slashVfx) return;
    const t = window.setTimeout(() => setSlashVfx(null), 480);
    return () => window.clearTimeout(t);
  }, [slashVfx]);

  const progressRatio = questions.length > 0 ? nextQuestionIdx / questions.length : 0;
  const dungeonScore = useMemo(() => computeDungeonScore(dungeon), [dungeon]);
  const combatPreview = useMemo(() => computeCombatPreview(dungeon, targetIdx), [dungeon, targetIdx]);
  const quickSlots = useMemo(() => {
    const seen = new Map<
      DungeonItemId,
      { itemId: DungeonItemId; firstUid: string; count: number }
    >();
    for (const entry of dungeon.inventory) {
      const existing = seen.get(entry.itemId);
      if (existing) {
        existing.count += 1;
      } else {
        seen.set(entry.itemId, { itemId: entry.itemId, firstUid: entry.uid, count: 1 });
      }
    }
    return Array.from(seen.values()).slice(0, 3);
  }, [dungeon.inventory]);

  const scheduleTimeout = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((x) => x !== id);
      fn();
    }, ms);
    timeoutsRef.current.push(id);
  };

  const spawnFloat = (
    target: 'hero' | 'monster',
    text: string,
    tone: FloatingNumber['tone'],
    delayMs = 0
  ) => {
    const push = () => {
      const id = floatSeqRef.current++;
      setFloatingNums((prev) => [...prev.slice(-7), { id, target, text, tone }]);
      scheduleTimeout(() => {
        setFloatingNums((prev) => prev.filter((item) => item.id !== id));
      }, 1050);
    };
    if (delayMs > 0) scheduleTimeout(push, delayMs);
    else push();
  };

  const triggerHeroAnim = (kind: 'lunge' | 'hit') => {
    setHeroAnim(kind);
    setHeroAnimKey((k) => k + 1);
  };

  const triggerMonsterAnim = (kind: 'hit' | 'lunge') => {
    setMonsterAnim(kind);
    setMonsterAnimKey((k) => k + 1);
  };

  const triggerSlash = (style: 'slash' | 'skill' | 'bomb' | 'heal') => {
    setSlashVfx({ key: Date.now() + Math.random(), style });
  };

  const showBanner = (
    text: string,
    tone: 'hit' | 'skill' | 'heal' | 'danger' | 'loot' = 'hit'
  ) => {
    setBattleBanner({ key: Date.now(), text, tone });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameSound.setMuted(next);
  };

  const handleChooseClass = (clsId: HeroClassId) => {
    gameSound.playUpgradeBuy();
    setSelectedClass(clsId);
    setDungeon(createInitialDungeonState(clsId));
  };

  // === CLASS SELECTION HALL (EARLY RETURN AFTER ALL HOOKS) ===
  if (!selectedClass) {
    const spotlight = HERO_CLASSES[previewClass];
    return (
      <div className="fixed inset-0 z-30 flex flex-col overflow-y-auto bg-slate-950 p-3 text-white select-none sm:p-5">
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src="images/game/bg_unit3_fire.webp"
            alt=""
            className="h-full w-full scale-105 object-cover opacity-28 blur-[2px]"
          />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_68%_45%,rgba(245,158,11,0.18),transparent_48%),linear-gradient(135deg,rgba(2,6,23,0.95),rgba(30,27,75,0.88),rgba(69,10,10,0.88))]" />
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center">
          {/* Top Banner */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/15 px-3 py-0.5 text-[11px] font-black text-amber-200">
                <Swords className="h-3.5 w-3.5" />
                GAME #2 · 사이언스 던전크롤 RPG
              </span>
              <h1 className="font-arcade mt-1 text-2xl tracking-wide text-white sm:text-3xl">
                영웅의 전당 — 던전에 입장할 직업을 고르세요
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  gameSound.playSelect();
                  setLoadHeroOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-400/15 px-3 py-1.5 text-xs font-black text-amber-200 shadow-sm hover:bg-amber-400/25"
              >
                <Unlock className="h-3.5 w-3.5" />
                저장한 캐릭터 불러오기
              </button>
              <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-200">
                {className} {studentNumber}번 {studentName} · {questions.length}문항
              </span>
              <button
                type="button"
                onClick={toggleMute}
                className="rounded-xl border border-white/15 bg-white/10 p-2 text-white hover:bg-white/20"
                aria-label="소리 켜기/끄기"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch">
            {/* LEFT: 4-Hero Roster */}
            <div className="grid grid-cols-2 gap-2.5 lg:col-span-5 lg:grid-cols-1">
              {HERO_CLASS_LIST.map((cls) => {
                const isSelected = previewClass === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => {
                      gameSound.playSelect();
                      setPreviewClass(cls.id);
                    }}
                    className={`arcade-btn-3d group relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 p-2.5 text-left transition sm:p-3 ${
                      isSelected
                        ? 'border-amber-300 bg-slate-900/95 shadow-[0_0_24px_rgba(251,191,36,0.3)] ring-2 ring-amber-400/50'
                        : 'border-white/15 bg-slate-900/70 opacity-80 hover:border-white/35 hover:opacity-100'
                    }`}
                  >
                    <div
                      className={`relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-300/35 bg-[#0b1020] shadow-inner`}
                    >
                      <img
                        src={cls.image}
                        alt={cls.name}
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                      <img
                        src={cls.badgeIcon}
                        alt=""
                        className="absolute right-0.5 bottom-0.5 h-5 w-5 rounded-full bg-slate-950/90 p-0.5 object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                          {cls.roleTag}
                        </span>
                        {isSelected && (
                          <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                            선택됨
                          </span>
                        )}
                      </div>
                      <h2 className="font-arcade mt-0.5 truncate text-lg text-white">
                        {cls.name}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-2 font-mono text-[11px] font-bold text-slate-300">
                        <span className="text-rose-300">HP {cls.maxHp}</span>
                        <span className="text-amber-300">ATK {cls.baseAtk}</span>
                        <span className="text-sky-300">DEF {cls.baseDef}</span>
                        <span className="text-cyan-300">⚡{cls.startEnergy}</span>
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* RIGHT: Live Hero Spotlight Card */}
            <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-amber-300/45 bg-slate-900/90 p-5 shadow-2xl backdrop-blur-md lg:col-span-7">
              <OrnateFrameOverlay opacityClass="opacity-35" />

              <div className="relative z-10 grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                {/* Pedestal Illustration */}
                <div
                  className={`relative flex h-56 flex-col items-center justify-center overflow-hidden rounded-2xl border border-amber-300/40 bg-[#0b1020] p-3 shadow-xl sm:col-span-5 sm:h-64`}
                >
                  <div
                    className={`pointer-events-none absolute inset-0 bg-gradient-to-br opacity-25 ${spotlight.accentGradient}`}
                  />
                  <img
                    src={spotlight.badgeIcon}
                    alt=""
                    className="absolute top-3 left-3 z-20 h-9 w-9 rounded-xl border border-white/20 bg-slate-950/85 p-1 object-contain shadow"
                  />
                  <img
                    src={spotlight.image}
                    alt={spotlight.name}
                    className="animate-arcade-bob relative z-10 h-44 w-44 rounded-2xl object-cover drop-shadow-[0_18px_22px_rgba(0,0,0,0.75)] sm:h-48 sm:w-48"
                  />
                </div>

                {/* Stat Bars & Abilities */}
                <div className="space-y-3 sm:col-span-7">
                  <div>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-black text-cyan-200">
                      {spotlight.roleTag}
                    </span>
                    <h2 className="font-arcade mt-1 text-2xl text-white sm:text-3xl">
                      {spotlight.name}
                    </h2>
                    <OrnateDivider className="mt-1 justify-start" />
                  </div>

                  {/* Visual Stat Bars */}
                  <div className="space-y-1.5 rounded-2xl border border-white/10 bg-black/35 p-3 text-xs">
                    {[
                      {
                        label: '체력 (HP)',
                        val: spotlight.maxHp,
                        max: 135,
                        color: 'from-rose-500 to-pink-400',
                        text: 'text-rose-300',
                      },
                      {
                        label: '공격력 (ATK)',
                        val: spotlight.baseAtk,
                        max: 28,
                        color: 'from-amber-500 to-yellow-400',
                        text: 'text-amber-300',
                      },
                      {
                        label: '방어력 (DEF)',
                        val: spotlight.baseDef,
                        max: 8,
                        color: 'from-sky-500 to-cyan-400',
                        text: 'text-sky-300',
                      },
                      {
                        label: '시작 에너지 (⚡)',
                        val: spotlight.startEnergy,
                        max: 6,
                        color: 'from-cyan-400 to-emerald-400',
                        text: 'text-cyan-300',
                      },
                    ].map((st) => (
                      <div key={st.label}>
                        <div className="flex justify-between text-[11px] font-bold">
                          <span className="text-slate-300">{st.label}</span>
                          <span className={`font-mono font-black ${st.text}`}>{st.val}</span>
                        </div>
                        <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${st.color} transition-all duration-300`}
                            style={{ width: `${Math.min(100, Math.round((st.val / st.max) * 100))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Passive + Skill */}
                  <div className="space-y-2 text-xs">
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/45 px-3 py-2 text-emerald-100">
                      <p className="text-[10px] font-black text-emerald-300">고유 패시브</p>
                      <p className="mt-0.5 font-semibold">{spotlight.passiveDesc}</p>
                    </div>
                    <div className="rounded-xl border border-indigo-400/40 bg-indigo-950/65 px-3.5 py-3 text-indigo-100">
                      <div className="flex items-start gap-3">
                        <img
                          src={spotlight.skillIcon}
                          alt={spotlight.skillName}
                          className="h-14 w-14 shrink-0 rounded-xl border-2 border-amber-300/75 object-cover shadow-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-black text-amber-300 sm:text-sm">
                                [{spotlight.skillName}]
                              </p>
                              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                                {spotlight.skillTag}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-black/40 px-2 py-0.5 font-mono text-[11px] font-black text-cyan-200">
                              ⚡{spotlight.skillCost}
                            </span>
                          </div>
                          <ul className="mt-1.5 space-y-1 text-[11px] font-semibold text-slate-100 sm:text-xs">
                            {spotlight.skillEffects.map((eff) => (
                              <li key={eff} className="leading-snug">
                                {eff}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* 2nd Skill & Level Promotion Route Preview */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/45 px-3 py-2 text-cyan-100">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <img
                              src={spotlight.secondarySkill.icon}
                              alt={spotlight.secondarySkill.name}
                              className="h-6 w-6 rounded-md object-contain"
                            />
                            <p className="text-[11px] font-black text-cyan-200">
                              2스킬 · {spotlight.secondarySkill.name}
                            </p>
                          </div>
                          <span className="rounded-full bg-black/40 px-1.5 py-0.5 font-mono text-[10px] font-black text-cyan-300">
                            ⚡{spotlight.secondarySkill.cost}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] leading-snug text-slate-200">
                          {spotlight.secondarySkill.desc}
                        </p>
                      </div>

                      <div className="rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/45 px-3 py-2 text-fuchsia-100">
                        <p className="text-[10px] font-black text-fuchsia-300">
                          레벨별 전직 루트 (Lv.3 → Lv.6)
                        </p>
                        <p className="mt-1 text-[10px] font-semibold leading-snug text-slate-100">
                          Lv.3 전직:{' '}
                          {getPromotionsForClass(spotlight.id)
                            .map((p) => p.name)
                            .join(' / ')}
                        </p>
                        <p className="mt-0.5 text-[10px] font-bold text-amber-200">
                          Lv.6 2차 각성: 초전도 열역학 패왕 / 오로라 대현자 군주
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Starter Gear + Enter CTA */}
              <div className="relative z-10 mt-4 flex flex-col gap-3 border-t border-white/10 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-bold text-slate-400">초기 지급 장비:</span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 font-bold text-rose-200">
                    <img
                      src={DUNGEON_ITEMS.hp_potion.textbookImage}
                      alt=""
                      className="h-4 w-4 rounded object-cover"
                    />
                    따뜻한 회복 팩
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 font-bold text-cyan-200">
                    <img
                      src={DUNGEON_ITEMS.antidote.textbookImage}
                      alt=""
                      className="h-4 w-4 rounded object-cover"
                    />
                    간이 정수 해독제
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300/30 bg-amber-500/15 px-2 py-1 font-mono font-black text-amber-300">
                    <img src="images/kenney/coin_gold.png" alt="" className="h-3.5 w-3.5" />
                    80G
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleChooseClass(previewClass)}
                  className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-6 py-3 text-base text-slate-950 shadow-[0_0_24px_rgba(249,115,22,0.45)] hover:brightness-110"
                >
                  <Swords className="h-5 w-5" />
                  <span>{spotlight.name}(으)로 지하 1층 던전 입장!</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {loadHeroOpen && (
          <LoadHeroModal
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCode}
            defaultClassName={className}
            defaultStudentNumber={studentNumber}
            onLoaded={(hero: SavedHeroProfile) => {
              gameSound.playVictory();
              setSelectedClass(hero.heroClass);
              setTargetIdx(0);
              setDungeon(createDungeonStateFromSavedHero(hero));
              setLoadHeroOpen(false);
            }}
            onClose={() => setLoadHeroOpen(false)}
          />
        )}
      </div>
    );
  }

  // === ACTIVE DUNGEON DATA ===
  const cls = HERO_CLASSES[dungeon.heroClass];
  const promoDef = dungeon.promotionId ? CLASS_PROMOTIONS[dungeon.promotionId] : undefined;
  const awakDef = dungeon.awakeningId ? CLASS_AWAKENINGS[dungeon.awakeningId] : undefined;
  const effectiveClassTitle = getEffectiveClassName(
    dungeon.heroClass,
    dungeon.promotionId,
    dungeon.awakeningId
  );
  const pendingPromoTier = getPendingPromotionTier(dungeon);
  const currentRoom = dungeon.rooms[dungeon.roomIndex] ?? dungeon.rooms[0];
  const roomMonsters = getRoomMonsters(currentRoom);
  const aliveMonsters = roomMonsters.filter((m) => m.hp > 0);
  const activeTargetIdx =
    roomMonsters[targetIdx] && roomMonsters[targetIdx].hp > 0
      ? targetIdx
      : Math.max(
          0,
          roomMonsters.findIndex((m) => m.hp > 0)
        );
  const monster = roomMonsters[activeTargetIdx] ?? currentRoom?.monster;
  const inActiveCombat = aliveMonsters.length > 0 && !currentRoom.cleared;
  const remainingQuestions = Math.max(0, questions.length - nextQuestionIdx);
  const allQuestionsSolved = remainingQuestions === 0;
  const activeQuestion = questions[nextQuestionIdx] ?? null;
  const threatTier = getDungeonThreatTier(dungeon.floor, progressRatio);
  const difficultyScale = computeDynamicDifficultyScale(
    dungeon.floor,
    progressRatio,
    getHeroPowerSnapshot(dungeon)
  );

  // Helper: consume energy & tick poison/buffs & handle emergency revive if HP <= 0
  const applyTurnTick = (draft: DungeonState, energySpent: number): DungeonState => {
    let hp = draft.hp;
    let gold = draft.gold;
    let debuff = draft.debuff;
    const logs = [...draft.logs];

    if (debuff?.kind === 'poison') {
      hp -= 7;
      logs.unshift('중독 디버프로 HP -7 피해!');
      spawnFloat('hero', '-7 중독', 'debuff', 220);
    }
    if (debuff) {
      const left = debuff.turnsLeft - 1;
      debuff = left > 0 ? { ...debuff, turnsLeft: left } : null;
    }

    const shieldBuffTurns = Math.max(0, draft.shieldBuffTurns - 1);
    const atkBuffTurns = Math.max(0, draft.atkBuffTurns - 1);

    if (hp <= 0) {
      const lostGold = Math.round(gold * 0.25);
      gold = Math.max(0, gold - lostGold);
      hp = Math.round(draft.maxHp * 0.65);
      debuff = null;
      logs.unshift(`체력 0! 긴급 귀환 부활! (-${lostGold}G · 체력 65% 회복)`);
      showBanner('긴급 귀환 부활! 체력 65% 회복!', 'danger');
      spawnFloat('hero', '부활! 65%', 'heal', 320);
    }

    return {
      ...draft,
      hp,
      gold,
      energy: Math.max(0, draft.energy - energySpent),
      debuff,
      shieldBuffTurns,
      atkBuffTurns,
      logs: logs.slice(0, 8),
    };
  };

  const requireEnergy = (cost: number): boolean => {
    if (dungeon.energy < cost) {
      showBanner(`에너지가 부족합니다! (필요 ⚡${cost}) [문제 풀기]로 충전하세요!`, 'danger');
      gameSound.playRushWarning();
      return false;
    }
    return true;
  };

  // Shared combat helper: finalize hit results, partial kills, room clears & enemy counterattack
  const finalizeCombatExchange = (
    nextMonsters: typeof roomMonsters,
    cost: number,
    actionLabel: string,
    totalDmg: number,
    isCrit: boolean,
    opts?: {
      hpHeal?: number;
      clearDebuff?: boolean;
      shieldTurns?: number;
      atkBuffTurns?: number;
      bannerTone?: 'hit' | 'skill' | 'heal';
    }
  ) => {
    const justDefeated = roomMonsters.filter((orig, idx) => orig.hp > 0 && nextMonsters[idx].hp === 0);
    const remainingAlive = nextMonsters.filter((m) => m.hp > 0);
    const allCleared = remainingAlive.length === 0;
    const nextRep = remainingAlive[0] ?? nextMonsters[0];

    const updatedRooms = dungeon.rooms.map((r, idx) =>
      idx === dungeon.roomIndex
        ? {
            ...r,
            cleared: allCleared,
            monster: nextRep,
            monsters: nextMonsters,
          }
        : r
    );

    if (allCleared) {
      resolveMonstersDefeated(
        justDefeated.length > 0 ? justDefeated : [monster!],
        updatedRooms,
        cost,
        Boolean(opts?.shieldTurns && opts.shieldTurns >= 2)
      );
      return;
    }

    let nextGold = dungeon.gold;
    let nextHp = Math.min(dungeon.maxHp, dungeon.hp + (opts?.hpHeal ?? 0));
    let killCount = 0;
    let expFromKills = 0;
    if (justDefeated.length > 0) {
      const gMult =
        (cls.id === 'ranger' ? 1.3 : 1) * (dungeon.boons.includes('magnet_looter') ? 1.25 : 1);
      for (const defM of justDefeated) {
        nextGold += Math.round(defM.goldReward * gMult);
        expFromKills += defM.expReward;
        killCount++;
      }
      if (dungeon.boons.includes('auto_filter')) {
        nextHp = Math.min(dungeon.maxHp, nextHp + 14 * justDefeated.length);
      }
      spawnFloat('hero', `+${nextGold - dungeon.gold}G`, 'gold', 220);
      setTargetIdx(nextMonsters.findIndex((m) => m.hp > 0));
    }

    let nextDebuff = opts?.clearDebuff ? null : dungeon.debuff;
    const nextShieldTurns = Math.max(dungeon.shieldBuffTurns, opts?.shieldTurns ?? 0);
    const nextAtkTurns = Math.max(dungeon.atkBuffTurns, opts?.atkBuffTurns ?? 0);
    const fragileMult = nextDebuff?.kind === 'fragile' ? 1.4 : 1;
    const shieldMult = nextShieldTurns > 0 ? 0.5 : 1;
    const packCoordMult = remainingAlive.length >= 2 ? 0.72 : 1.0;

    let totalCounterDmg = 0;
    let stunnedSkipCount = 0;
    let poisonedThisTurn = false;
    for (const surv of remainingAlive) {
      if (surv.stunnedTurns > 0) {
        stunnedSkipCount++;
        continue;
      }
      const enrageMult = surv.trait === 'enrage' && surv.hp <= surv.maxHp * 0.5 ? 1.35 : 1;
      const overwhelmDefMult = surv.masteryMode === 'conquered_overwhelm' ? 0.65 : 1;
      const hitDmg = Math.max(
        surv.masteryMode === 'conquered_overwhelm' ? 2 : 3,
        Math.round(
          (surv.atk * enrageMult * packCoordMult - dungeon.def) *
            fragileMult *
            shieldMult *
            overwhelmDefMult
        )
      );
      totalCounterDmg += hitDmg;
      if (surv.trait === 'venom' && Math.random() < 0.35) {
        nextDebuff = { ...DEBUFF_CATALOG.poison, turnsLeft: 2 };
        poisonedThisTurn = true;
      }
    }

    let counterLog = '';
    if (totalCounterDmg === 0 && stunnedSkipCount > 0) {
      counterLog = '모든 적이 기절해 반격하지 못했습니다!';
      spawnFloat('monster', '전원 기절!', 'gold', 220);
    } else {
      nextHp -= totalCounterDmg;
      scheduleTimeout(() => {
        triggerMonsterAnim('lunge');
        triggerHeroAnim('hit');
        spawnFloat('hero', `-${totalCounterDmg}`, 'dmg');
      }, 220);
      counterLog = `${remainingAlive.length > 1 ? `생존 적 ${remainingAlive.length}체 협공 반격` : `${remainingAlive[0].name} 반격`}! HP -${totalCounterDmg}`;
      if (poisonedThisTurn) {
        counterLog += ' + [중독]!';
        spawnFloat('hero', '중독!', 'debuff', 380);
      }
    }

    let draftState: DungeonState = {
      ...dungeon,
      hp: nextHp,
      gold: nextGold,
      monstersDefeated: dungeon.monstersDefeated + killCount,
      debuff: nextDebuff,
      rooms: updatedRooms,
      shieldBuffTurns: nextShieldTurns,
      atkBuffTurns: nextAtkTurns,
      logs: [
        `${actionLabel} 총 ${totalDmg} 피해${isCrit ? '(치명타!)' : ''}${
          killCount > 0 ? ` · ${killCount}체 격파!` : ''
        } · ${counterLog}`,
        ...dungeon.logs,
      ],
    };
    if (expFromKills > 0) {
      const lvlRes = applyExpAndLevelUp(draftState, expFromKills);
      draftState = lvlRes.next;
      if (lvlRes.leveledUp) {
        setLevelUpFlash((k) => k + 1);
        spawnFloat('hero', 'LEVEL UP!', 'level', 380);
        setBoonDraft(rollBoonDraft(draftState.boons));
      }
    }

    setDungeon(applyTurnTick(draftState, cost));
    showBanner(
      `${actionLabel} -${totalDmg} 피해!${killCount > 0 ? ` (${killCount}체 격파!)` : ''}`,
      opts?.bannerTone ?? 'hit'
    );
  };

  // ACTION 1: Normal Attack (⚡1) or Class Primary Skill (⚡2~3)
  const handleCombatAttack = (useSkill: boolean) => {
    if (!inActiveCombat || !monster) return;
    const cost = useSkill ? cls.skillCost : 1;
    if (!requireEnergy(cost)) return;

    // Alchemist skill: heal + cleanse + atk buff
    if (useSkill && cls.id === 'alchemist') {
      gameSound.playShieldActivate();
      triggerSlash('heal');
      const alchHeal = 38 + (promoDef?.healBonus ?? 0);
      const healedHp = Math.min(dungeon.maxHp, dungeon.hp + alchHeal);
      const next = applyTurnTick(
        {
          ...dungeon,
          hp: healedHp,
          debuff: null,
          atkBuffTurns: 2,
          logs: [`[정화의 영약] HP +${alchHeal} 회복 · 디버프 해제 · 공격력 강화!`, ...dungeon.logs],
        },
        cost
      );
      setDungeon(next);
      spawnFloat('hero', `+${alchHeal} HP`, 'heal');
      showBanner(`정화의 영약! HP +${alchHeal} & 디버프 해제!`, 'heal');
      return;
    }

    triggerHeroAnim('lunge');
    triggerMonsterAnim('hit');
    triggerSlash(useSkill ? 'skill' : 'slash');

    const weakMult = dungeon.debuff?.kind === 'weak' ? 0.7 : 1;
    const buffMult = dungeon.atkBuffTurns > 0 ? 1.35 : 1;
    const hasThermal = dungeon.boons.includes('thermal_overdrive');
    const hasOptical = dungeon.boons.includes('optical_crit_lens');
    const hasTyphoon = dungeon.boons.includes('typhoon_mastery');
    const promoSkillMult = (promoDef?.skillDamageMult ?? 1) * (awakDef?.skillDamageMult ?? 1);
    const critMultVal = hasOptical ? 1.85 : 1.55;
    const critBonus = (hasThermal ? 0.08 : 0) + (awakDef?.critBonus ?? 0);

    const nextMonsters = roomMonsters.map((m) => ({ ...m }));
    const calcDamage = (
      targetMon: (typeof nextMonsters)[number],
      mult: number,
      critChanceVal: number,
      applyArmorTrait: boolean
    ) => {
      const crit = Math.random() < critChanceVal;
      const armorMult = applyArmorTrait && targetMon.trait === 'armored' ? 0.75 : 1;
      const overwhelmMult =
        targetMon.masteryMode === 'conquered_overwhelm'
          ? 1.35
          : targetMon.masteryMode === 'hero_advantage'
            ? 1.15
            : 1;
      const val = Math.max(
        6,
        Math.round(
          dungeon.atk *
            weakMult *
            buffMult *
            mult *
            armorMult *
            overwhelmMult *
            (crit ? critMultVal : 1)
        )
      );
      return { val, crit };
    };

    let primaryDmg = 0;
    let totalDmg = 0;
    let isCrit = false;

    if (useSkill && cls.id === 'mage') {
      const skillMult = 2.5 * (hasTyphoon ? 1.25 : 1) * promoSkillMult;
      for (let i = 0; i < nextMonsters.length; i++) {
        if (nextMonsters[i].hp <= 0) continue;
        const hit = calcDamage(nextMonsters[i], skillMult, 0.15 + critBonus, false);
        nextMonsters[i].hp = Math.max(0, nextMonsters[i].hp - hit.val);
        nextMonsters[i].stunnedTurns = 1;
        totalDmg += hit.val;
        if (i === activeTargetIdx) primaryDmg = hit.val;
        if (hit.crit) isCrit = true;
      }
      spawnFloat(
        'monster',
        `광역! -${primaryDmg || totalDmg}${isCrit ? ' CRIT' : ''}`,
        isCrit ? 'crit' : 'dmg'
      );
    } else if (useSkill && cls.id === 'ranger') {
      const skillBonus = (hasTyphoon ? 1.25 : 1) * promoSkillMult;
      const t1 = nextMonsters[activeTargetIdx];
      const shot1 = calcDamage(t1, 1.2 * skillBonus, 0.55 + critBonus, false);
      t1.hp = Math.max(0, t1.hp - shot1.val);
      let secondIdx = activeTargetIdx;
      if (t1.hp === 0) {
        const alt = nextMonsters.findIndex((m) => m.hp > 0);
        if (alt >= 0) secondIdx = alt;
      }
      const t2 = nextMonsters[secondIdx];
      const shot2 = calcDamage(t2, 1.2 * skillBonus, 0.55 + critBonus, false);
      t2.hp = Math.max(0, t2.hp - shot2.val);
      totalDmg = shot1.val + shot2.val;
      isCrit = shot1.crit || shot2.crit;
      spawnFloat('monster', `${shot1.crit ? 'CRIT ' : ''}-${shot1.val}`, shot1.crit ? 'crit' : 'dmg');
      spawnFloat(
        'monster',
        `${secondIdx !== activeTargetIdx ? '연쇄 ' : ''}-${shot2.val}`,
        shot2.crit ? 'crit' : 'dmg',
        160
      );
    } else if (useSkill && cls.id === 'knight') {
      const skillMult = 2.0 * (hasTyphoon ? 1.25 : 1) * promoSkillMult;
      const tMain = nextMonsters[activeTargetIdx];
      const mainHit = calcDamage(tMain, skillMult, 0.15 + critBonus, false);
      tMain.hp = Math.max(0, tMain.hp - mainHit.val);
      tMain.stunnedTurns = Math.max(0, tMain.stunnedTurns - 1);
      totalDmg += mainHit.val;
      isCrit = mainHit.crit;
      let splashCount = 0;
      for (let i = 0; i < nextMonsters.length; i++) {
        if (i === activeTargetIdx || nextMonsters[i].hp <= 0) continue;
        const splashDmg = Math.max(6, Math.round(mainHit.val * 0.45));
        nextMonsters[i].hp = Math.max(0, nextMonsters[i].hp - splashDmg);
        nextMonsters[i].stunnedTurns = Math.max(0, nextMonsters[i].stunnedTurns - 1);
        totalDmg += splashDmg;
        splashCount++;
      }
      spawnFloat(
        'monster',
        `${isCrit ? 'CRIT! ' : ''}-${mainHit.val}${splashCount > 0 ? ' +충격파' : ''}`,
        isCrit ? 'crit' : 'dmg'
      );
    } else {
      const tMain = nextMonsters[activeTargetIdx];
      const hit = calcDamage(tMain, 1, (cls.id === 'ranger' ? 0.35 : 0.15) + critBonus, true);
      tMain.hp = Math.max(0, tMain.hp - hit.val);
      tMain.stunnedTurns = Math.max(0, tMain.stunnedTurns - 1);
      totalDmg = hit.val;
      isCrit = hit.crit;
      spawnFloat('monster', `${isCrit ? 'CRIT! ' : ''}-${hit.val}`, isCrit ? 'crit' : 'dmg');
    }

    if (useSkill) gameSound.playCriticalHit();
    else gameSound.playThemeActionSuccess('rocket', isCrit ? 4 : 2);

    finalizeCombatExchange(
      nextMonsters,
      cost,
      useSkill ? `[${cls.skillName}]` : '공격',
      totalDmg,
      isCrit,
      {
        shieldTurns: useSkill && cls.id === 'knight' ? 2 : 0,
        bannerTone: useSkill ? 'skill' : 'hit',
      }
    );
  };

  // ACTION 1S: Secondary Class Tactical Skill (⚡2)
  const handleSecondarySkill = () => {
    if (!inActiveCombat || !monster) return;
    const cost = cls.secondarySkill.cost;
    if (!requireEnergy(cost)) return;

    triggerHeroAnim('lunge');
    triggerMonsterAnim('hit');
    triggerSlash(cls.id === 'alchemist' ? 'heal' : 'skill');
    gameSound.playCriticalHit();

    const weakMult = dungeon.debuff?.kind === 'weak' ? 0.7 : 1;
    const buffMult = dungeon.atkBuffTurns > 0 ? 1.35 : 1;
    const hasThermal = dungeon.boons.includes('thermal_overdrive');
    const hasOptical = dungeon.boons.includes('optical_crit_lens');
    const hasTyphoon = dungeon.boons.includes('typhoon_mastery');
    const promoSkillMult = (promoDef?.skillDamageMult ?? 1) * (awakDef?.skillDamageMult ?? 1);
    const skillMasteryMult = (hasTyphoon ? 1.25 : 1) * promoSkillMult;
    const critMultVal = hasOptical ? 1.85 : 1.55;
    const critBonus = (hasThermal ? 0.08 : 0) + (awakDef?.critBonus ?? 0);

    const nextMonsters = roomMonsters.map((m) => ({ ...m }));
    let totalDmg = 0;
    let isCrit = false;
    let hpHeal = 0;
    let clearDebuff = false;
    let shieldTurns = 0;
    let atkBuffTurns = 0;

    if (cls.id === 'knight') {
      shieldTurns = 2;
      hpHeal = 10;
      for (const m of nextMonsters) {
        if (m.hp <= 0) continue;
        const crit = Math.random() < 0.15 + critBonus;
        const hit = Math.max(
          10,
          Math.round(
            (dungeon.atk * 0.9 + dungeon.def * 2) *
              weakMult *
              buffMult *
              skillMasteryMult *
              (crit ? critMultVal : 1)
          )
        );
        m.hp = Math.max(0, m.hp - hit);
        totalDmg += hit;
        if (crit) isCrit = true;
      }
      spawnFloat('monster', `용암 파동 -${totalDmg}!`, isCrit ? 'crit' : 'dmg');
      spawnFloat('hero', '+10 HP · 방어막', 'heal', 180);
    } else if (cls.id === 'mage') {
      atkBuffTurns = 2;
      const tMain = nextMonsters[activeTargetIdx];
      const crit = Math.random() < 0.25 + critBonus;
      const hit = Math.max(
        12,
        Math.round(dungeon.atk * 2.2 * weakMult * buffMult * skillMasteryMult * (crit ? critMultVal : 1))
      );
      tMain.hp = Math.max(0, tMain.hp - hit);
      totalDmg = hit;
      isCrit = crit;
      spawnFloat('monster', `집중 관통 -${hit}${crit ? ' CRIT!' : ''}`, crit ? 'crit' : 'dmg');
      spawnFloat('hero', 'ATK +35%!', 'gold', 180);
    } else if (cls.id === 'ranger') {
      let stunCount = 0;
      for (const m of nextMonsters) {
        if (m.hp <= 0) continue;
        const armorMult = m.trait === 'armored' ? 0.75 : 1;
        const crit = Math.random() < 0.25 + critBonus;
        const hit = Math.max(
          10,
          Math.round(
            dungeon.atk *
              1.25 *
              weakMult *
              buffMult *
              armorMult *
              skillMasteryMult *
              (crit ? critMultVal : 1)
          )
        );
        m.hp = Math.max(0, m.hp - hit);
        if (m.hp > 0 && Math.random() < 0.55) {
          m.stunnedTurns = Math.max(m.stunnedTurns, 1);
          stunCount++;
        }
        totalDmg += hit;
        if (crit) isCrit = true;
      }
      spawnFloat(
        'monster',
        `자석 일제 -${totalDmg}${stunCount > 0 ? ' +기절!' : ''}`,
        isCrit ? 'crit' : 'dmg'
      );
    } else {
      hpHeal = 18 + Math.round((promoDef?.healBonus ?? 0) * 0.5);
      clearDebuff = true;
      for (const m of nextMonsters) {
        if (m.hp <= 0) continue;
        const armorMult = m.trait === 'armored' ? 0.75 : 1;
        const crit = Math.random() < 0.15 + critBonus;
        const hit = Math.max(
          10,
          Math.round(
            dungeon.atk *
              1.35 *
              weakMult *
              buffMult *
              armorMult *
              skillMasteryMult *
              (crit ? critMultVal : 1)
          )
        );
        m.hp = Math.max(0, m.hp - hit);
        totalDmg += hit;
        if (crit) isCrit = true;
      }
      spawnFloat('monster', `산성 용해 -${totalDmg}`, isCrit ? 'crit' : 'dmg');
      spawnFloat('hero', `+${hpHeal} HP · 정화`, 'heal', 180);
    }

    finalizeCombatExchange(nextMonsters, cost, `[${cls.secondarySkill.name}]`, totalDmg, isCrit, {
      hpHeal,
      clearDebuff,
      shieldTurns,
      atkBuffTurns,
      bannerTone: 'skill',
    });
  };

  // Shared kill reward handler (handles 1 or multiple defeated enemies + overwhelm crush)
  const resolveMonstersDefeated = (
    defeatedList: NonNullable<typeof monster>[],
    updatedRooms: DungeonState['rooms'],
    cost: number,
    grantKnightShield: boolean,
    crushPrefix = ''
  ) => {
    const goldBonusMult =
      (cls.id === 'ranger' ? 1.3 : 1) * (dungeon.boons.includes('magnet_looter') ? 1.25 : 1);
    let goldEarned = 0;
    let expEarned = 0;
    let bossKills = 0;
    const newDrops: DungeonItemId[] = [];

    for (const defM of defeatedList) {
      goldEarned += Math.round(defM.goldReward * goldBonusMult);
      expEarned += defM.expReward;
      if (defM.isBoss) bossKills++;
      const dropPool: DungeonItemId[] = defM.isBoss
        ? ['legend_crown', 'alchemist_stone', 'atk_relic', 'armor_relic', 'typhoon_scroll', 'magnet_emp']
        : [
            'hp_potion',
            'antidote',
            'condensation_orb',
            'thermal_bomb',
            'cryo_grenade',
            'energy_crystal',
            'convection_cloak',
            'prism_elixir',
          ];
      if (defM.isBoss || Math.random() < 0.4) {
        newDrops.push(dropPool[Math.floor(Math.random() * dropPool.length)]);
      }
    }

    const autoFilterHeal = dungeon.boons.includes('auto_filter') ? 14 * defeatedList.length : 0;
    const healedAfterKill = Math.min(dungeon.maxHp, dungeon.hp + autoFilterHeal);
    const addedInv = newDrops.map((itemId, idx) => ({
      uid: `drop-${Date.now()}-${idx}-${Math.floor(Math.random() * 999)}`,
      itemId,
    }));
    const firstDropName = newDrops[0] ? DUNGEON_ITEMS[newDrops[0]].name : '';
    const titleStr =
      defeatedList.length > 1
        ? `${defeatedList[0].name} 등 ${defeatedList.length}마리`
        : defeatedList[0].name;

    const baseState: DungeonState = {
      ...dungeon,
      hp: healedAfterKill,
      rooms: updatedRooms,
      gold: dungeon.gold + goldEarned,
      monstersDefeated: dungeon.monstersDefeated + defeatedList.length,
      bossesDefeated: dungeon.bossesDefeated + bossKills,
      shieldBuffTurns: grantKnightShield ? 2 : dungeon.shieldBuffTurns,
      inventory: [...dungeon.inventory, ...addedInv],
      logs: [
        `${crushPrefix}${titleStr} 격파! +${goldEarned}G · +${expEarned} EXP${
          newDrops.length > 0 ? ` · [${firstDropName}]${newDrops.length > 1 ? ` 외 ${newDrops.length - 1}` : ''} 드롭!` : ''
        }${autoFilterHeal > 0 ? ` · 필터 회복 +${autoFilterHeal}` : ''}`,
        ...dungeon.logs,
      ],
    };

    const { next: leveled, leveledUp } = applyExpAndLevelUp(baseState, expEarned);
    const finalState = applyTurnTick(leveled, cost);
    setDungeon(finalState);

    spawnFloat('hero', `+${goldEarned}G`, 'gold', 240);
    if (autoFilterHeal > 0) spawnFloat('hero', `+${autoFilterHeal} HP`, 'heal', 300);
    if (leveledUp) {
      setLevelUpFlash((k) => k + 1);
      spawnFloat('hero', 'LEVEL UP!', 'level', 380);
    }

    if (leveledUp || bossKills > 0) {
      setBoonDraft(rollBoonDraft(finalState.boons));
    }

    if (bossKills > 0) gameSound.playBossDefeat();
    else if (leveledUp) gameSound.playUpgradeBuy();

    showBanner(
      `${crushPrefix || (leveledUp ? 'LEVEL UP! ' : '')}${titleStr} 격파! (+${goldEarned}G${
        firstDropName ? ` · ${firstDropName}` : ''
      })`,
      'loot'
    );
  };

  // ACTION 1B: Instant Overwhelm Breakthrough on previously conquered monsters/bosses (⚡1)
  const handleOverwhelmCrush = () => {
    if (!inActiveCombat || !combatPreview.canOverwhelmSkip) return;
    if (!requireEnergy(1)) return;

    triggerHeroAnim('lunge');
    triggerMonsterAnim('hit');
    triggerSlash('skill');
    gameSound.playCriticalHit();
    spawnFloat('monster', '전원 압도 돌파!', 'crit');

    const wiped = roomMonsters.map((m) => ({ ...m, hp: 0 }));
    const updatedRooms = dungeon.rooms.map((r, idx) =>
      idx === dungeon.roomIndex
        ? { ...r, cleared: true, monster: wiped[0], monsters: wiped }
        : r
    );
    resolveMonstersDefeated(
      aliveMonsters,
      updatedRooms,
      1,
      false,
      `⚡ 압도 돌파! ${aliveMonsters.some((m) => m.isBoss) ? '기존 보스 ' : ''}`
    );
  };

  // ACTION 2: Flee from Combat (⚡1)
  const handleFlee = () => {
    if (!inActiveCombat || !monster) return;
    if (!requireEnergy(1)) return;

    const escaped = Math.random() < 0.78;
    if (escaped) {
      gameSound.playTokenHop(2);
      const updatedRooms = dungeon.rooms.map((r, idx) =>
        idx === dungeon.roomIndex ? { ...r, cleared: true } : r
      );
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            rooms: updatedRooms,
            logs: [`${monster.name}에게서 무사히 도망쳤습니다!`, ...dungeon.logs],
          },
          1
        )
      );
      showBanner('무사히 도망쳤습니다! 앞으로 나아갈 수 있어요.', 'heal');
    } else {
      gameSound.playCurseHit();
      const scratch = Math.max(4, Math.round(monster.atk * 0.6));
      triggerMonsterAnim('lunge');
      triggerHeroAnim('hit');
      spawnFloat('hero', `-${scratch}`, 'dmg');
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            hp: dungeon.hp - scratch,
            logs: [`도망 실패! 추격으로 HP -${scratch} 피해!`, ...dungeon.logs],
          },
          1
        )
      );
      showBanner(`도망 실패! HP -${scratch} 피해!`, 'danger');
    }
  };

  // ACTION 3: Open Treasure Chest (⚡1)
  const handleOpenChest = () => {
    if (currentRoom.kind !== 'treasure' || currentRoom.chestOpened) return;
    if (!requireEnergy(1)) return;

    gameSound.playCrateReveal('rare');
    const goldMult = cls.id === 'ranger' ? 1.3 : 1;
    const goldFound = Math.round(
      (85 + dungeon.floor * 25 + Math.floor(Math.random() * 60)) * goldMult
    );
    const pool: DungeonItemId[] = [
      'hp_potion',
      'antidote',
      'condensation_orb',
      'thermal_bomb',
      'cryo_grenade',
      'magnet_emp',
      'convection_cloak',
      'prism_elixir',
      'typhoon_scroll',
      'energy_crystal',
      'atk_relic',
      'armor_relic',
    ];
    const item = DUNGEON_ITEMS[pool[Math.floor(Math.random() * pool.length)]];

    const updatedRooms = dungeon.rooms.map((r, idx) =>
      idx === dungeon.roomIndex ? { ...r, cleared: true, chestOpened: true } : r
    );
    const baseNext: DungeonState = {
      ...dungeon,
      rooms: updatedRooms,
      gold: dungeon.gold + goldFound,
      chestsOpened: dungeon.chestsOpened + 1,
      inventory: [
        ...dungeon.inventory,
        { uid: `ch-${Date.now()}-${Math.floor(Math.random() * 999)}`, itemId: item.id },
      ],
      logs: [`보물상자 개봉! +${goldFound}G · [${item.name}] 획득!`, ...dungeon.logs],
    };
    const { next: leveled, leveledUp } = applyExpAndLevelUp(baseNext, 18);
    setDungeon(applyTurnTick(leveled, 1));
    spawnFloat('hero', `+${goldFound}G`, 'gold');
    if (leveledUp) {
      setLevelUpFlash((k) => k + 1);
      spawnFloat('hero', 'LEVEL UP!', 'level', 260);
    }
    showBanner(`보물상자 대박! +${goldFound}G & [${item.name}]!`, 'loot');
  };

  // ACTION 4: Rest at Camp (⚡1)
  const handleCampRest = () => {
    if (currentRoom.kind !== 'camp' || currentRoom.campUsed) return;
    if (!requireEnergy(1)) return;

    gameSound.playShieldActivate();
    const updatedRooms = dungeon.rooms.map((r, idx) =>
      idx === dungeon.roomIndex ? { ...r, campUsed: true } : r
    );
    const healed = Math.min(dungeon.maxHp, dungeon.hp + 45);
    setDungeon(
      applyTurnTick(
        {
          ...dungeon,
          hp: healed,
          debuff: null,
          rooms: updatedRooms,
          logs: ['캠프파이어 휴식! HP +45 회복 및 디버프 완전 해제!', ...dungeon.logs],
        },
        1
      )
    );
    spawnFloat('hero', '+45 HP', 'heal');
    showBanner('캠프 휴식 완료! 체력 회복 & 디버프 해제!', 'heal');
  };

  // ACTION 5: Move Forward / Descend Stairs (⚡1) + Roguelike Branching Doors
  const handleMoveForward = () => {
    if (inActiveCombat) return;
    if (currentRoom.kind === 'event' && !currentRoom.eventResolved) {
      showBanner('먼저 과학 돌발 이벤트 선택지를 골라주세요!', 'danger');
      return;
    }
    if (!requireEnergy(1)) return;

    if (dungeon.roomIndex < dungeon.rooms.length - 1) {
      const nextRoomIdx = dungeon.roomIndex + 1;
      if (nextRoomIdx <= 2) {
        gameSound.playSelect();
        setDoorChoices(
          generateNextRoomChoices(
            dungeon.floor,
            nextRoomIdx,
            progressRatio,
            getHeroPowerSnapshot(dungeon)
          )
        );
        return;
      }

      gameSound.playTokenHop(dungeon.roomIndex + 1);
      setTargetIdx(0);
      const nextRoom = dungeon.rooms[nextRoomIdx];
      if (nextRoom.kind === 'boss') {
        gameSound.playBossIntro();
      }
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            roomIndex: nextRoomIdx,
            logs: [
              `B${dungeon.floor}F · 방 ${nextRoomIdx + 1} [${nextRoom.label}] 진입!`,
              ...dungeon.logs,
            ],
          },
          1
        )
      );
      showBanner(
        nextRoom.kind === 'boss'
          ? `⚠️ 보스 조우! ${nextRoom.monster?.name ?? '던전 보스'} 출현!`
          : `방 ${nextRoomIdx + 1} [${nextRoom.label}] 도착!`,
        nextRoom.kind === 'boss' ? 'danger' : 'hit'
      );
    } else {
      const nextFloor = dungeon.floor + 1;
      const alchemistHeal = cls.id === 'alchemist' ? 15 : 0;
      const nextHp = Math.min(dungeon.maxHp, dungeon.hp + alchemistHeal);
      const hasCryo = dungeon.boons.includes('cryo_barrier');
      const nextShield = hasCryo ? Math.max(dungeon.shieldBuffTurns, 2) : dungeon.shieldBuffTurns;
      const heroSnap = getHeroPowerSnapshot(dungeon);
      const crossedFrontier =
        dungeon.previousBestFloor > 0 && nextFloor === dungeon.previousBestFloor + 1;
      gameSound.playUnitClear();
      setTargetIdx(0);
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            floor: nextFloor,
            roomIndex: 0,
            rooms: generateFloorRooms(nextFloor, progressRatio, heroSnap),
            hp: nextHp,
            shieldBuffTurns: nextShield,
            logs: [
              `지하 ${nextFloor}층(B${nextFloor}F)으로 내려왔습니다!${
                alchemistHeal > 0 ? ` (연금 힐러 HP +${alchemistHeal})` : ''
              }${hasCryo ? ' · [극저온 방어막 2턴]' : ''}${
                crossedFrontier ? ' · 🔥 새로운 한계 돌파! 전투력 맞춤 스케일링 적용' : ''
              }`,
              ...dungeon.logs,
            ],
          },
          1
        )
      );
      if (alchemistHeal > 0) spawnFloat('hero', `+${alchemistHeal} HP`, 'heal', 180);
      showBanner(
        crossedFrontier
          ? `🔥 새로운 한계 돌파! B${nextFloor}F부터 캐릭터 전투력 맞춤 스케일링 시작!`
          : `지하 ${nextFloor}층(B${nextFloor}F) 도착!`,
        crossedFrontier ? 'skill' : 'loot'
      );
    }
  };

  const handlePickDoor = (door: DungeonDoorOption) => {
    setDoorChoices(null);
    setTargetIdx(0);
    const nextRoomIdx = dungeon.roomIndex + 1;
    const updatedRooms = dungeon.rooms.map((rm, idx) => (idx === nextRoomIdx ? door.room : rm));
    gameSound.playTokenHop(nextRoomIdx + 1);
    if (door.room.kind === 'boss') gameSound.playBossIntro();
    setDungeon(
      applyTurnTick(
        {
          ...dungeon,
          roomIndex: nextRoomIdx,
          rooms: updatedRooms,
          logs: [`[${door.title}] 문으로 진입! (${door.room.label})`, ...dungeon.logs],
        },
        1
      )
    );
    showBanner(`${door.title} · [${door.room.label}] 도착!`, door.room.kind === 'event' ? 'loot' : 'hit');
  };

  const handleEventChoice = (choiceIdx: number) => {
    if (currentRoom.kind !== 'event' || currentRoom.eventResolved || !currentRoom.eventId) return;
    const res = applyDungeonEventChoice(dungeon, currentRoom.eventId, choiceIdx);
    setDungeon(res.nextState);
    if (res.triggerBoonDraft) {
      setBoonDraft(rollBoonDraft(res.nextState.boons));
    }
    if (res.tone === 'danger') {
      gameSound.playCurseHit();
      triggerHeroAnim('hit');
    } else if (res.tone === 'heal') {
      gameSound.playShieldActivate();
    } else {
      gameSound.playCrateReveal('rare');
    }
    showBanner(res.outcomeText, res.tone === 'danger' ? 'danger' : 'loot');
  };

  const handlePickPromotion = (promoId: PromotionId) => {
    gameSound.playBossDefeat();
    setDungeon((prev) => applyPromotionToState(prev, promoId));
    setLevelUpFlash((k) => k + 1);
    spawnFloat('hero', `⭐ ${CLASS_PROMOTIONS[promoId].name}!`, 'level');
    showBanner(`1차 전직 달성! [${CLASS_PROMOTIONS[promoId].name}]`, 'loot');
  };

  const handlePickAwakening = (awakId: AwakeningId) => {
    gameSound.playVictory();
    setDungeon((prev) => applyAwakeningToState(prev, awakId));
    setLevelUpFlash((k) => k + 1);
    spawnFloat('hero', `👑 ${CLASS_AWAKENINGS[awakId].name}!`, 'level');
    showBanner(`2차 각성 완료! [${CLASS_AWAKENINGS[awakId].name}]`, 'loot');
  };

  const handlePickBoon = (boonId: DungeonBoonId) => {
    setBoonDraft(null);
    gameSound.playUpgradeBuy();
    const def = DUNGEON_BOONS[boonId];
    setDungeon((prev) => applyBoonToState(prev, boonId));
    spawnFloat('hero', `✨ ${def.name}`, 'level');
    showBanner(`로그라이크 축복 획득! [${def.name}]`, 'loot');
  };

  // ACTION 6: Use Item (⚡1, Energy Crystal is ⚡0)
  const handleUseItem = (uid: string, itemId: DungeonItemId) => {
    const def = DUNGEON_ITEMS[itemId];
    if (def.energyCost > 0 && !requireEnergy(def.energyCost)) return;

    const combatOnlyItems: DungeonItemId[] = ['thermal_bomb', 'cryo_grenade', 'magnet_emp', 'typhoon_scroll'];
    if (combatOnlyItems.includes(itemId) && (!inActiveCombat || !monster)) {
      showBanner(`[${def.name}]은(는) 몬스터 전투 중에만 사용할 수 있어요!`, 'danger');
      return;
    }

    const filteredInv = dungeon.inventory.filter((it) => it.uid !== uid);
    setBagOpen(false);

    if (itemId === 'hp_potion') {
      gameSound.playShieldActivate();
      triggerSlash('heal');
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            hp: Math.min(dungeon.maxHp, dungeon.hp + 40),
            logs: ['회복 포션 사용! HP +40 회복!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', '+40 HP', 'heal');
      showBanner('회복 포션! HP +40 회복!', 'heal');
      return;
    }

    if (itemId === 'antidote') {
      gameSound.playShieldActivate();
      triggerSlash('heal');
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            hp: Math.min(dungeon.maxHp, dungeon.hp + 15),
            debuff: null,
            logs: ['정화 해독제 사용! 디버프 해제 & HP +15!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', '정화 +15', 'heal');
      showBanner('디버프 완전 해제 & HP +15!', 'heal');
      return;
    }

    if (itemId === 'energy_crystal') {
      gameSound.playCoinPickup();
      setDungeon({
        ...dungeon,
        inventory: filteredInv,
        energy: dungeon.energy + 4,
        logs: ['에너지 결정 사용! 에너지 +4 즉시 충전!', ...dungeon.logs],
      });
      spawnFloat('hero', '⚡ +4', 'gold');
      showBanner('에너지 결정! ⚡ +4 충전!', 'skill');
      return;
    }

    if (itemId === 'atk_relic') {
      gameSound.playUpgradeBuy();
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            atk: dungeon.atk + 5,
            logs: ['구리 전도 강화석 장착! 영구 공격력 +5!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', 'ATK +5!', 'level');
      showBanner('영구 공격력 +5 강화!', 'loot');
      return;
    }

    if (itemId === 'armor_relic') {
      gameSound.playUpgradeBuy();
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            maxHp: dungeon.maxHp + 20,
            hp: dungeon.hp + 20,
            def: dungeon.def + 2,
            logs: ['우주 단열 방패 코어 장착! 최대 HP +20 · 방어력 +2!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', 'DEF +2!', 'level');
      showBanner('영구 최대 HP +20 · 방어력 +2!', 'loot');
      return;
    }

    if (itemId === 'legend_crown') {
      gameSound.playBossDefeat();
      const nextMax = dungeon.maxHp + 25;
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            atk: dungeon.atk + 8,
            maxHp: nextMax,
            hp: nextMax,
            energy: dungeon.energy + 3,
            logs: ['전설의 과학 유물 각성! ATK +8 · HP 완전 회복 · 에너지 +3!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', '전설 각성!', 'level');
      showBanner('전설 유물 각성! ATK +8 · 풀회복 · ⚡+3!', 'loot');
      return;
    }

    if (itemId === 'alchemist_stone') {
      gameSound.playBossDefeat();
      const nextMax = dungeon.maxHp + 25;
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            atk: dungeon.atk + 5,
            def: dungeon.def + 3,
            maxHp: nextMax,
            hp: Math.min(nextMax, dungeon.hp + 25),
            logs: ['[실험실 현자의 돌] 영구 ATK +5 · DEF +3 · 최대 HP +25!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', 'ATK+5 DEF+3', 'level');
      showBanner('실험실 현자의 돌! 영구 ATK +5 · DEF +3 · HP +25!', 'loot');
      return;
    }

    if (itemId === 'convection_cloak') {
      gameSound.playShieldActivate();
      triggerSlash('heal');
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            hp: Math.min(dungeon.maxHp, dungeon.hp + 20),
            shieldBuffTurns: Math.max(dungeon.shieldBuffTurns, 3),
            logs: ['[대류 단열 망토] 3턴 단열 방어막 + HP +20 회복!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', '방어막 3턴 +20', 'heal');
      showBanner('대류 단열 망토! 3턴 피해 50% 감소 + HP +20!', 'heal');
      return;
    }

    if (itemId === 'prism_elixir') {
      gameSound.playUpgradeBuy();
      triggerSlash('heal');
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            atkBuffTurns: Math.max(dungeon.atkBuffTurns, 3),
            energy: dungeon.energy + 2,
            hp: Math.min(dungeon.maxHp, dungeon.hp + 15),
            logs: ['[스펙트럼 영약] 3턴 ATK +35% 버프 · 에너지 +2 · HP +15!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', 'ATK+35% ⚡+2', 'gold');
      showBanner('스펙트럼 영약! 3턴 공업 + ⚡+2 + HP+15!', 'skill');
      return;
    }

    if (itemId === 'condensation_orb') {
      gameSound.playShieldActivate();
      triggerSlash('heal');
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            inventory: filteredInv,
            hp: Math.min(dungeon.maxHp, dungeon.hp + 40),
            energy: dungeon.energy + 2,
            debuff: null,
            logs: ['[이슬 응결 보주] HP +40 회복 · ⚡+2 · 디버프 정화!', ...dungeon.logs],
          },
          def.energyCost
        )
      );
      spawnFloat('hero', '+40 HP · ⚡+2', 'heal');
      showBanner('이슬 응결 보주! HP +40 · ⚡+2 · 정화!', 'heal');
      return;
    }

    const combatEffects: Partial<
      Record<
        DungeonItemId,
        { dmg: number; stunTurns?: number; stunChance?: number; cleanse?: boolean; floatText: string; verb: string }
      >
    > = {
      thermal_bomb: { dmg: 48, floatText: '-48 광역 폭탄!', verb: '열화상 폭탄 투척! 생존 적 전원 48 피해!' },
      cryo_grenade: {
        dmg: 32,
        stunTurns: 1,
        stunChance: 1,
        floatText: '-32 + 전체 기절!',
        verb: '냉각 응결탄 투척! 전체 32 피해 + 1턴 빙결 기절!',
      },
      magnet_emp: {
        dmg: 60,
        stunTurns: 2,
        stunChance: 0.5,
        floatText: '-60 EMP 충격!',
        verb: '전자석 충격기 발동! 방어 무시 60 피해 + EMP 기절!',
      },
      typhoon_scroll: {
        dmg: 72,
        cleanse: true,
        floatText: '-72 태풍 광역!',
        verb: '저기압 돌풍 두루마리! 적 전체 72 피해 + 디버프 정화!',
      },
    };
    const cEff = combatEffects[itemId];
    if (cEff && inActiveCombat) {
      gameSound.playCriticalHit();
      triggerMonsterAnim('hit');
      triggerSlash('bomb');
      spawnFloat('monster', cEff.floatText, 'crit');
      const nextMonsters = roomMonsters.map((m) => {
        if (m.hp <= 0) return m;
        const nhp = Math.max(0, m.hp - cEff.dmg);
        const stunned =
          nhp > 0 && cEff.stunTurns && Math.random() < (cEff.stunChance ?? 0)
            ? Math.max(m.stunnedTurns, cEff.stunTurns)
            : m.stunnedTurns;
        return { ...m, hp: nhp, stunnedTurns: stunned };
      });
      const justDead = roomMonsters.filter((m, idx) => m.hp > 0 && nextMonsters[idx].hp === 0);
      const allCleared = nextMonsters.every((m) => m.hp === 0);
      const rep = nextMonsters.find((m) => m.hp > 0) ?? nextMonsters[0];
      const updatedRooms = dungeon.rooms.map((r, idx) =>
        idx === dungeon.roomIndex
          ? { ...r, cleared: allCleared, monster: rep, monsters: nextMonsters }
          : r
      );
      let base: DungeonState = {
        ...dungeon,
        inventory: filteredInv,
        debuff: cEff.cleanse ? null : dungeon.debuff,
        rooms: updatedRooms,
        logs: [cEff.verb, ...dungeon.logs],
      };
      if (justDead.length > 0) {
        const gGain = justDead.reduce((acc, d) => acc + d.goldReward, 0);
        const eGain = justDead.reduce((acc, d) => acc + d.expReward, 0);
        base = {
          ...base,
          gold: base.gold + gGain,
          monstersDefeated: base.monstersDefeated + justDead.length,
          bossesDefeated: base.bossesDefeated + justDead.filter((d) => d.isBoss).length,
        };
        const lvl = applyExpAndLevelUp(base, eGain);
        base = lvl.next;
        if (lvl.leveledUp) {
          setLevelUpFlash((k) => k + 1);
          spawnFloat('hero', 'LEVEL UP!', 'level', 300);
        }
        spawnFloat('hero', `+${gGain}G`, 'gold', 180);
      }
      setDungeon(applyTurnTick(base, def.energyCost));
      showBanner(
        justDead.length > 0 ? `[${def.name}]으로 ${justDead.length}체 격파!` : cEff.verb,
        'skill'
      );
    }
  };

  const handleBuyShopItem = (itemId: DungeonItemId) => {
    const def = DUNGEON_ITEMS[itemId];
    if (dungeon.gold < def.shopPrice) {
      showBanner(`골드가 부족합니다! (필요 ${def.shopPrice}G)`, 'danger');
      return;
    }
    gameSound.playUpgradeBuy();
    setDungeon((prev) => ({
      ...prev,
      gold: prev.gold - def.shopPrice,
      inventory: [
        ...prev.inventory,
        { uid: `shp-${Date.now()}-${Math.floor(Math.random() * 999)}`, itemId },
      ],
      logs: [`던전 상점에서 [${def.name}] 구입 (-${def.shopPrice}G)`, ...prev.logs].slice(0, 8),
    }));
    showBanner(`[${def.name}] 구입 완료!`, 'loot');
  };

  // QUIZ HANDLERS
  const openQuizModal = () => {
    if (allQuestionsSolved) return;
    setQuizOutcome(null);
    quizStartMsRef.current = Date.now();
    setQuizOpen(true);
  };

  const handleLockQuizAnswer = () => {
    if (!activeQuestion || quizOutcome) return;
    const val = responses[activeQuestion.id];
    if (typeof val !== 'number' && String(val ?? '').trim().length === 0) return;

    const elapsedSeconds = Math.max(1, Math.round((Date.now() - quizStartMsRef.current) / 1000));
    const res = evaluateDungeonQuizAnswer({
      state: dungeon,
      question: activeQuestion,
      response: val ?? null,
      elapsedSeconds,
      progressRatio,
    });
    setDungeon(res.nextState);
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
    if (nextIdx >= questions.length) {
      setQuizOpen(false);
      showBanner('모든 문제 풀이 완료! 남은 에너지를 쓰고 [최종 제출]을 눌러주세요!', 'loot');
    } else {
      quizStartMsRef.current = Date.now();
    }
  };

  const handleCloseQuizToDungeon = () => {
    if (quizOutcome) setNextQuestionIdx((prev) => prev + 1);
    setQuizOutcome(null);
    setQuizOpen(false);
  };

  const handleFinishDungeon = () => {
    if (!allQuestionsSolved || submitting) return;
    gameSound.playVictory();
    const score = computeDungeonScore(dungeon);
    const rank = getDungeonRankGrade(score);
    onComplete({
      score,
      floor: dungeon.floor,
      level: dungeon.level,
      gold: dungeon.gold,
      monstersDefeated: dungeon.monstersDefeated,
      bossesDefeated: dungeon.bossesDefeated,
      chestsOpened: dungeon.chestsOpened,
      maxStreak: dungeon.maxStreak,
      focusRate:
        questions.length > 0 ? Math.round((dungeon.focusedCount / questions.length) * 100) : 100,
      heroClass: dungeon.heroClass,
      rankGrade: rank.grade,
      atk: dungeon.atk,
      def: dungeon.def,
      maxHp: dungeon.maxHp,
      boons: dungeon.boons,
      nickname: dungeon.nickname,
      clearCount: dungeon.clearCount,
      promotionId: dungeon.promotionId,
      awakeningId: dungeon.awakeningId,
    });
  };

  const hpPct = Math.max(0, Math.min(100, Math.round((dungeon.hp / dungeon.maxHp) * 100)));
  const expPct = Math.max(0, Math.min(100, Math.round((dungeon.exp / dungeon.expToNext) * 100)));
  const biome = getDungeonFloorBiome(dungeon.floor);
  const isBossCombat = Boolean(inActiveCombat && monster?.isBoss);
  const isFever = dungeon.streak >= 3;

  return (
    <div
      className="fixed inset-0 z-30 flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* === LAYERED BIOME BACKDROP === */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={biome.backdropImage}
          alt={biome.name}
          className="animate-parallax-drift h-full w-full object-cover opacity-32 blur-[1.5px]"
        />
        <div
          className={`absolute inset-0 bg-gradient-to-br transition-all duration-700 ${biome.gradientOverlay}`}
        />
      </div>

      {/* === FLOATING BATTLE BANNER === */}
      {battleBanner && (
        <div
          key={battleBanner.key}
          className={`animate-game-pop fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-full border-2 px-5 py-1.5 text-xs font-black shadow-2xl backdrop-blur-md sm:text-sm ${
            battleBanner.tone === 'danger'
              ? 'border-rose-400 bg-rose-950/95 text-rose-100'
              : battleBanner.tone === 'heal'
                ? 'border-emerald-300 bg-emerald-950/95 text-emerald-100'
                : battleBanner.tone === 'loot'
                  ? 'border-amber-300 bg-amber-950/95 text-amber-100'
                  : 'border-cyan-300 bg-indigo-950/95 text-cyan-100'
          }`}
        >
          {battleBanner.text}
        </div>
      )}

      {/* === A. LARGE TOP RPG HUD BAR === */}
      <header className="relative z-20 shrink-0 border-b-2 border-amber-300/20 bg-slate-950/95 px-4 py-2.5 shadow-lg backdrop-blur-md md:px-6 sm:py-3">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3">
          {/* Left: Larger Hero Portrait Medallion + Thicker HP & EXP */}
          <div className="flex items-center gap-3">
            <div
              onClick={onSecretLogoTap}
              className={`relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-amber-300 bg-[#0b1020] shadow-xl sm:h-16 sm:w-16`}
            >
              <img src={cls.image} alt={cls.name} className="h-full w-full object-cover" />
              <span className="absolute right-0.5 bottom-0.5 rounded-lg border border-amber-200 bg-amber-400 px-1.5 py-0 font-mono text-[11px] font-black text-slate-950 shadow">
                Lv.{dungeon.level}
              </span>
            </div>

            <div className="w-44 sm:w-56">
              <div className="flex items-center justify-between gap-1 text-xs font-black sm:text-sm">
                <span className="truncate text-white">{effectiveClassTitle}</span>
                <span
                  className={`shrink-0 font-mono ${
                    hpPct <= 30 ? 'animate-pulse text-rose-400' : 'text-rose-200'
                  }`}
                >
                  {dungeon.hp}/{dungeon.maxHp}
                </span>
              </div>
              <div className="game-hp-track mt-1 h-3.5 rounded-full">
                <div
                  className={`game-hp-fill h-full rounded-full transition-all duration-300 ${
                    hpPct <= 30
                      ? 'animate-pulse bg-gradient-to-r from-red-600 to-rose-400'
                      : 'bg-gradient-to-r from-rose-500 to-pink-400'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
                    style={{ width: `${expPct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] font-bold text-emerald-300">
                  EXP {expPct}%
                </span>
              </div>
            </div>
          </div>

          {/* Center: Connected Dungeon Minimap Path + Floor Badge */}
          <div className="hidden items-center gap-3 lg:flex">
            <div className="flex flex-col items-end text-right">
              <span className="font-mono text-sm font-black text-amber-300 sm:text-base">
                B{dungeon.floor}F · {biome.name}
              </span>
              <span className={`mt-0.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${threatTier.badgeStyle}`}>
                {threatTier.label}
              </span>
            </div>

            <div className="flex items-center rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2">
              {dungeon.rooms.map((rm, idx) => {
                const active = idx === dungeon.roomIndex;
                const cleared = rm.cleared && idx < dungeon.roomIndex;
                return (
                  <div key={idx} className="flex items-center">
                    <div
                      title={`${idx + 1}. ${rm.label}`}
                      className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                        active
                          ? 'scale-110 border-amber-300 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
                          : cleared
                            ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                            : 'border-white/15 bg-slate-900/80 text-slate-400 opacity-65'
                      }`}
                    >
                      {cleared ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-300" />
                      ) : rm.kind === 'treasure' ? (
                        <img src="images/kenney/crate_gold.png" alt="" className="h-5 w-5 object-contain" />
                      ) : rm.kind === 'camp' ? (
                        <img src="images/kenney/rpg_campfire.png" alt="" className="h-5 w-5 object-contain" />
                      ) : rm.kind === 'event' ? (
                        <Sparkles className="h-4 w-4 text-fuchsia-300" />
                      ) : rm.kind === 'boss' ? (
                        <img src="images/kenney/icon_crown.png" alt="" className="h-5 w-5 object-contain" />
                      ) : rm.kind === 'stairs' ? (
                        <img src="images/kenney/rpg_tower.png" alt="" className="h-5 w-5 object-contain" />
                      ) : idx === 2 ? (
                        <Skull className="h-4 w-4 text-rose-300" />
                      ) : (
                        <Swords className="h-4 w-4 text-amber-200" />
                      )}
                      {active && (
                        <span className="absolute -bottom-1.5 rounded bg-amber-400 px-1.5 font-mono text-[9px] font-black text-slate-950">
                          {idx + 1}
                        </span>
                      )}
                    </div>
                    {idx < dungeon.rooms.length - 1 && (
                      <div
                        className={`h-0.5 w-5 ${
                          cleared ? 'bg-emerald-400/70' : 'bg-white/15'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Bigger Resources + Quiz CTA + Controls */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <div className="flex items-center gap-1.5 rounded-xl border border-cyan-300/60 bg-cyan-500/20 px-3 py-2 text-sm font-black text-cyan-200">
              <Zap className="h-4 w-4 fill-cyan-300 text-cyan-200" />
              <span className="font-mono text-base">{dungeon.energy}</span>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-500/15 px-3 py-2 text-sm font-black text-amber-300">
              <img src="images/kenney/coin_gold.png" alt="골드" className="h-5 w-5 object-contain" />
              <span className="font-mono text-base">{dungeon.gold}G</span>
            </div>

            <span className="hidden rounded-xl border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm font-black text-sky-200 sm:inline-block">
              {examConfig.totalSets > 1 ? `S${currentSetIndex + 1}/${examConfig.totalSets} · ` : ''}
              {nextQuestionIdx}/{questions.length}
            </span>

            {!allQuestionsSolved ? (
              <button
                type="button"
                onClick={openQuizModal}
                className={`arcade-btn-3d font-arcade inline-flex items-center gap-2 rounded-xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-4 py-2.5 text-sm text-white shadow-[0_0_24px_rgba(249,115,22,0.55)] hover:brightness-110 sm:px-5 sm:text-base ${
                  dungeon.energy === 0 ? 'animate-pulse ring-2 ring-amber-200' : ''
                }`}
              >
                <BookOpen className="h-5 w-5" />
                <span>문제 풀기 ({remainingQuestions})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinishDungeon}
                className="arcade-btn-3d font-arcade inline-flex items-center gap-2 rounded-xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm text-white shadow-lg hover:brightness-110 sm:px-5 sm:text-base"
              >
                <Send className="h-5 w-5" />
                <span>{submitting ? '제출 중...' : '최종 제출하기'}</span>
              </button>
            )}

            <LiveRankTicker
              googleScriptUrl={googleScriptUrl}
              accessCode={accessCode}
              className={className}
              studentNumber={studentNumber}
              studentName={studentName}
              themeId="dungeon_crawl"
              rp={dungeonScore}
              maxCombo={dungeon.maxStreak}
              bossesDefeated={dungeon.bossesDefeated}
              progressCurrent={nextQuestionIdx}
              progressTotal={questions.length}
              onOpenLeaderboard={() => setShowLeaderboard(true)}
            />
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-xl border border-white/15 bg-white/10 p-2.5 text-white hover:bg-white/20"
              aria-label="소리 켜기/끄기"
            >
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile/Tablet compact floor + room strip */}
        <div className="mx-auto mt-1.5 flex w-full max-w-[1440px] items-center gap-1.5 lg:hidden">
          <span className="shrink-0 rounded-lg bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-amber-200">
            B{dungeon.floor}F
          </span>
          {dungeon.rooms.map((rm, idx) => (
            <div
              key={idx}
              className={`flex-1 truncate rounded-lg border px-1.5 py-0.5 text-center text-[10px] font-bold ${
                idx === dungeon.roomIndex
                  ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                  : rm.cleared && idx < dungeon.roomIndex
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-white/5 text-slate-400'
              }`}
            >
              {idx + 1}.{rm.label}
            </div>
          ))}
        </div>
      </header>

      {/* === B. FULL-WIDTH CINEMATIC DUNGEON ARENA === */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-2.5 p-2.5 md:p-3.5">
        <section
          className={`relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-3xl border-2 bg-slate-950/80 shadow-2xl backdrop-blur-sm ${
            isBossCombat
              ? 'animate-boss-pulse border-rose-400/80'
              : isFever
                ? 'animate-fever-rim border-amber-300/75'
                : 'border-amber-300/30'
          }`}
        >
          {/* Biome Atmosphere + Flickering Torch Glows + Ornate Kenney Border */}
          <img
            src={biome.backdropImage}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
          />
          <div className="animate-dungeon-torch-flicker pointer-events-none absolute -top-10 -left-10 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(251,146,60,0.28),transparent_70%)]" />
          <div className="animate-dungeon-torch-flicker pointer-events-none absolute -top-10 -right-10 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(245,158,11,0.24),transparent_70%)]" />
          <OrnateFrameOverlay opacityClass="opacity-35" />

          {/* Perspective Stone Dungeon Floor Strip */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-[linear-gradient(to_bottom,transparent,rgba(2,6,23,0.92)),repeating-linear-gradient(90deg,rgba(255,255,255,0.04)_0_48px,rgba(0,0,0,0.25)_48px_96px)]" />

          {/* Top Arena Status Pills & Boss Ribbon */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-black ${
                  isFever
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow'
                    : 'bg-amber-400/20 text-amber-200'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                연속 정답 {dungeon.streak}회{isFever ? ' (피버!)' : ''}
              </span>

              {dungeon.shieldBuffTurns > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/50 bg-sky-500/25 px-2.5 py-1 font-bold text-sky-100">
                  <Shield className="h-3.5 w-3.5 text-sky-300" />
                  단열 방어막 ({dungeon.shieldBuffTurns}턴)
                </span>
              )}

              {dungeon.atkBuffTurns > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/50 bg-orange-500/25 px-2.5 py-1 font-bold text-orange-100">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  공격 강화 ({dungeon.atkBuffTurns}턴)
                </span>
              )}

              {dungeon.boons.length > 0 && (
                <span
                  title={dungeon.boons.map((id) => DUNGEON_BOONS[id].name).join(', ')}
                  className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/50 bg-fuchsia-500/20 px-2.5 py-1 font-bold text-fuchsia-200"
                >
                  <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
                  축복 {dungeon.boons.length}개
                </span>
              )}

              {dungeon.previousBestFloor > 0 && dungeon.floor <= dungeon.previousBestFloor ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/60 bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-200">
                  <Crown className="h-3.5 w-3.5 text-amber-300" />
                  정복 구역 (B1F~B{dungeon.previousBestFloor}F) · 압도 가능
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 font-bold text-cyan-200">
                  <Swords className="h-3.5 w-3.5 text-cyan-300" />
                  {difficultyScale.label}
                  {difficultyScale.scalingFactor > 1.05 ? ` (×${difficultyScale.scalingFactor})` : ''}
                </span>
              )}

              {dungeon.debuff && (
                <span
                  title={dungeon.debuff.description}
                  className="inline-flex animate-pulse items-center gap-1 rounded-full bg-purple-600/85 px-2.5 py-1 font-black text-white shadow"
                >
                  <Skull className="h-3.5 w-3.5" />
                  {dungeon.debuff.name} ({dungeon.debuff.turnsLeft}턴) ·{' '}
                  <span className="hidden text-[10px] font-medium opacity-90 sm:inline">
                    {dungeon.debuff.description}
                  </span>
                </span>
              )}
            </div>

            {isBossCombat && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/70 bg-gradient-to-r from-rose-600 to-amber-500 px-3.5 py-1 font-arcade text-xs text-white shadow-lg">
                <Crown className="h-3.5 w-3.5" />
                BOSS ENCOUNTER · B{dungeon.floor}F
              </span>
            )}

            <span className="hidden rounded-full border border-white/10 bg-black/45 px-2.5 py-1 text-[11px] font-bold text-slate-300 sm:inline-block">
              {getDifficultyLabel(currentDifficulty)} · {biome.unitLabel}
            </span>
          </div>

          {/* === ARENA DUEL / ROOM STAGE === */}
          <div className="relative z-10 grid flex-1 grid-cols-12 items-center gap-2 px-4 py-2 sm:px-8">
            {/* LEFT (4 cols): COOL FRAMED RPG HERO */}
            <div className="relative col-span-4 flex flex-col items-center justify-end">
              {/* Level Up Ring + Kenney Particle Burst */}
              {levelUpFlash > 0 && (
                <div key={`lvl-${levelUpFlash}`} className="pointer-events-none absolute top-1/2 left-1/2 z-30">
                  <div className="animate-dungeon-levelup-ring h-40 w-40 rounded-full border-4 border-amber-300/80 shadow-[0_0_30px_rgba(251,191,36,0.7)]" />
                  <img
                    src="images/kenney/v2/vfx_light.png"
                    alt=""
                    className="vfx-screen animate-vfx-burst absolute top-0 left-0 h-44 w-44 object-contain"
                  />
                  <img
                    src="images/kenney/v2/vfx_star.png"
                    alt=""
                    className="vfx-screen animate-vfx-burst absolute top-0 left-0 h-32 w-32 object-contain"
                  />
                </div>
              )}

              {/* Floating Numbers over Hero */}
              <div className="pointer-events-none absolute -top-4 left-1/2 z-30">
                {floatingNums
                  .filter((f) => f.target === 'hero')
                  .map((f) => (
                    <span
                      key={f.id}
                      className={`animate-dungeon-dmg-float font-arcade absolute left-0 whitespace-nowrap text-xl drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)] sm:text-2xl ${
                        f.tone === 'heal'
                          ? 'text-emerald-300'
                          : f.tone === 'gold'
                            ? 'text-amber-300'
                            : f.tone === 'level'
                              ? 'text-yellow-200'
                              : f.tone === 'debuff'
                                ? 'text-purple-300'
                                : 'text-rose-400'
                      }`}
                    >
                      {f.text}
                    </span>
                  ))}
              </div>

              <div
                key={`hero-wrap-${heroAnimKey}`}
                className={`relative flex flex-col items-center ${
                  heroAnim === 'lunge'
                    ? 'animate-dungeon-hero-lunge'
                    : heroAnim === 'hit'
                      ? 'animate-game-shake'
                      : ''
                }`}
              >
                {dungeon.shieldBuffTurns > 0 && (
                  <div className="pointer-events-none absolute -inset-3 rounded-full border-2 border-cyan-300/65 bg-cyan-400/10 shadow-[0_0_24px_rgba(56,189,248,0.35)]" />
                )}
                {heroAnim === 'hit' && (
                  <div className="animate-hit-flash pointer-events-none absolute inset-0 rounded-full bg-rose-500/45" />
                )}
                <div className="relative overflow-hidden rounded-3xl border-2 border-amber-300/75 bg-[#0b1020] shadow-[0_20px_40px_rgba(0,0,0,0.85)]">
                  <div
                    className={`pointer-events-none absolute -inset-2 rounded-full bg-gradient-to-br opacity-25 blur-md ${cls.accentGradient}`}
                  />
                  <img
                    src={cls.image}
                    alt={cls.name}
                    className="animate-arcade-bob relative z-10 h-32 w-32 object-cover sm:h-40 sm:w-40 lg:h-48 lg:w-48"
                  />
                  <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_24px_rgba(2,6,23,0.8)]" />
                </div>
              </div>

              {/* Ground Elliptical Shadow */}
              <div className="-mt-2 h-4 w-32 rounded-full bg-black/70 blur-[4px] sm:w-40" />

              {/* Underfoot Hero Stat Plate */}
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-white/15 bg-slate-900/90 px-3 py-1 font-mono text-xs font-black shadow-lg">
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <img src="images/kenney/rpg_sword.png" alt="" className="h-3.5 w-3.5 object-contain" />
                  ATK {dungeon.atk}
                </span>
                <span className="text-slate-600">|</span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <img src="images/kenney/icon_shield.png" alt="" className="h-3.5 w-3.5 object-contain" />
                  DEF {dungeon.def}
                </span>
                <span className="text-slate-600">|</span>
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  CP {combatPreview.heroPower}
                </span>
              </div>
            </div>

            {/* CENTER (1 col): SLASH / IMPACT VFX */}
            <div className="relative col-span-1 flex h-full items-center justify-center">
              {inActiveCombat && (
                <div className="font-arcade rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] text-amber-300">
                  VS
                </div>
              )}
              {slashVfx && (
                <div
                  key={slashVfx.key}
                  className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2"
                >
                  <GameVfxBurst
                    kind={slashVfx.style === 'bomb' ? 'explosion' : slashVfx.style}
                  />
                </div>
              )}
            </div>

            {/* RIGHT (7 cols): SINGLE OR MULTI-ENEMY OR ROOM ENCOUNTER */}
            <div className="relative col-span-7 flex flex-col items-center justify-end">
              {/* Floating Numbers over Monster */}
              <div className="pointer-events-none absolute -top-2 left-1/2 z-30">
                {floatingNums
                  .filter((f) => f.target === 'monster')
                  .map((f) => (
                    <span
                      key={f.id}
                      className={`animate-dungeon-dmg-float font-arcade absolute left-0 whitespace-nowrap drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)] ${
                        f.tone === 'crit'
                          ? 'text-2xl text-amber-300 sm:text-3xl'
                          : f.tone === 'gold'
                            ? 'text-xl text-yellow-200'
                            : 'text-xl text-white sm:text-2xl'
                      }`}
                    >
                      {f.text}
                    </span>
                  ))}
              </div>

              {inActiveCombat && roomMonsters.length >= 2 ? (
                <div className="flex w-full flex-col items-center">
                  {/* Pack Intent & Targeting Guide Header */}
                  <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5">
                    <span className="rounded-full border border-amber-300/60 bg-amber-500/20 px-3 py-0.5 text-[11px] font-black text-amber-200">
                      ⚔️ 무리 전투 ({aliveMonsters.length}/{roomMonsters.length}체 생존) · 클릭해 타겟 지정!
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/60 bg-rose-950/90 px-2.5 py-0.5 text-[11px] font-black text-rose-200">
                      <Swords className="h-3 w-3 text-rose-400" />
                      합산 예상 반격: ~{combatPreview.expectedCounterDmg} 피해
                    </span>
                  </div>

                  {/* Multi-Enemy Interactive Grid */}
                  <div
                    className={`grid w-full gap-2.5 ${
                      roomMonsters.length === 2
                        ? 'max-w-[520px] grid-cols-2'
                        : 'max-w-[680px] grid-cols-3'
                    }`}
                  >
                    {roomMonsters.map((m, i) => {
                      const alive = m.hp > 0;
                      const isTarget = i === activeTargetIdx && alive;
                      const mHpPct = Math.max(0, Math.round((m.hp / m.maxHp) * 100));
                      return (
                        <button
                          key={`${m.name}-${i}`}
                          type="button"
                          disabled={!alive}
                          onClick={() => alive && setTargetIdx(i)}
                          className={`group relative flex flex-col items-center rounded-2xl border-2 p-2 text-center transition ${
                            !alive
                              ? 'border-white/10 bg-slate-950/40 opacity-40 grayscale'
                              : isTarget
                                ? 'scale-[1.03] border-amber-300 bg-slate-900/95 shadow-[0_0_24px_rgba(251,191,36,0.35)] ring-2 ring-amber-400/50'
                                : 'border-rose-400/40 bg-slate-950/80 hover:border-amber-200/75 hover:bg-slate-900/90'
                          }`}
                        >
                          {isTarget && (
                            <span className="absolute -top-2.5 z-20 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950 shadow">
                              🎯 타겟
                            </span>
                          )}
                          {!alive && (
                            <span className="absolute top-1/2 z-20 -translate-y-1/2 rounded-full bg-slate-950/90 px-2.5 py-1 text-xs font-black text-slate-300">
                              💀 격파
                            </span>
                          )}
                          {m.stunnedTurns > 0 && alive && (
                            <span className="absolute top-1.5 right-1.5 z-20 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                              💫 기절
                            </span>
                          )}
                          <div
                            key={isTarget ? `mon-${monsterAnimKey}` : `idle-${i}`}
                            className={`relative mt-1 overflow-hidden rounded-2xl border bg-[#0b1020] ${
                              isTarget && monsterAnim === 'hit'
                                ? 'animate-dungeon-enemy-hit'
                                : isTarget && monsterAnim === 'lunge'
                                  ? 'animate-dungeon-enemy-lunge'
                                  : alive
                                    ? 'animate-arcade-bob'
                                    : ''
                            } ${
                              roomMonsters.length === 3
                                ? 'h-24 w-24 sm:h-28 sm:w-28'
                                : 'h-28 w-28 sm:h-36 sm:w-36'
                            } ${isTarget ? 'border-amber-300/80' : 'border-white/15'}`}
                          >
                            <img src={m.image} alt={m.name} className="h-full w-full object-cover" />
                          </div>
                          <p className="font-arcade mt-1.5 w-full truncate text-xs text-white sm:text-sm">
                            {m.name}
                          </p>
                          <div className="game-hp-track mt-1 h-2 w-full rounded-full">
                            <div
                              className="game-hp-fill h-full rounded-full bg-gradient-to-r from-rose-600 to-orange-400 transition-all duration-300"
                              style={{ width: `${mHpPct}%` }}
                            />
                          </div>
                          <div className="mt-1 flex w-full items-center justify-between font-mono text-[10px] font-bold text-rose-200">
                            <span>
                              {m.hp}/{m.maxHp}
                            </span>
                            <span className="text-amber-300">ATK {m.atk}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : inActiveCombat && monster ? (
                <div className="flex w-full max-w-[300px] flex-col items-center">
                  {/* Live Enemy Intent Badge */}
                  <div className="mb-1.5 flex flex-wrap items-center justify-center gap-1">
                    {monster.stunnedTurns > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-black text-amber-200">
                        💫 기절 — 반격 불가!
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/60 bg-rose-950/90 px-2.5 py-0.5 text-[11px] font-black text-rose-200 shadow">
                        <Swords className="h-3 w-3 text-rose-400" />
                        예상 반격: ~{combatPreview.expectedCounterDmg} 피해
                      </span>
                    )}
                    {combatPreview.hasVenomRisk && monster.stunnedTurns === 0 && (
                      <span className="rounded-full bg-purple-600/80 px-2 py-0.5 text-[10px] font-black text-purple-100">
                        ☠️ 맹독 위험
                      </span>
                    )}
                    {combatPreview.isEnraged && (
                      <span className="animate-pulse rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-black text-white">
                        🔥 광폭화 발동!
                      </span>
                    )}
                    {monster.masteryMode === 'conquered_overwhelm' && (
                      <span className="rounded-full border border-emerald-300/70 bg-emerald-500/25 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                        ⚡ 기존 정복 적 · 피해 +35%
                      </span>
                    )}
                    {monster.masteryMode === 'hero_advantage' && (
                      <span className="rounded-full border border-amber-300/60 bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                        🔥 성장 우위 · 피해 +15%
                      </span>
                    )}
                    {monster.masteryMode === 'power_scaled' && (monster.scalingFactor ?? 1) > 1.05 && (
                      <span className="rounded-full border border-cyan-300/60 bg-cyan-500/20 px-2 py-0.5 text-[10px] font-black text-cyan-200">
                        ⚔️ 맞춤 ×{monster.scalingFactor}
                      </span>
                    )}
                  </div>

                  {/* Monster RPG Artwork Stage */}
                  <div
                    key={`mon-${monsterAnimKey}`}
                    className={`relative my-1 flex items-center justify-center ${
                      monsterAnim === 'hit'
                        ? 'animate-dungeon-enemy-hit'
                        : monsterAnim === 'lunge'
                          ? 'animate-dungeon-enemy-lunge'
                          : 'animate-arcade-bob'
                    }`}
                  >
                    {/* Elemental Boss / Monster Aura Ring */}
                    <div
                      className={`pointer-events-none absolute -inset-3 rounded-full blur-md transition-all ${
                        monster.isBoss
                          ? 'animate-pulse bg-[radial-gradient(circle,rgba(244,63,94,0.55),rgba(245,158,11,0.28),transparent_72%)]'
                          : 'bg-[radial-gradient(circle,rgba(168,85,247,0.35),rgba(244,63,94,0.22),transparent_72%)]'
                      }`}
                    />
                    <div
                      className={`relative overflow-hidden rounded-3xl border-2 bg-[#0b1020] shadow-[0_20px_40px_rgba(0,0,0,0.85)] ${
                        monster.isBoss
                          ? 'h-40 w-40 border-amber-300 ring-2 ring-rose-500/75 sm:h-48 sm:w-48 lg:h-52 lg:w-52'
                          : 'h-36 w-36 border-rose-400/70 sm:h-44 sm:w-44 lg:h-48 lg:w-48'
                      }`}
                    >
                      <img
                        src={monster.image}
                        alt={monster.name}
                        className="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_24px_rgba(2,6,23,0.85)]" />
                    </div>
                    <img
                      src={monster.isBoss ? 'images/kenney/icon_crown.png' : 'images/kenney/rpg_skull.png'}
                      alt=""
                      className={`absolute -bottom-2 -left-2 z-10 rounded-full border border-white/30 bg-slate-950/95 p-1.5 object-contain shadow-lg ${
                        monster.isBoss ? 'h-9 w-9 border-amber-300/80' : 'h-8 w-8'
                      }`}
                    />
                    {monster.traitLabel && (
                      <span className="absolute -top-2 right-0 z-10 rounded-full border border-purple-300/70 bg-purple-950/95 px-2.5 py-0.5 text-[10px] font-black text-purple-100 shadow-lg">
                        {monster.traitLabel.split(' (')[0]}
                      </span>
                    )}
                  </div>

                  {/* Ground Shadow */}
                  <div className="mt-0.5 h-4 w-36 rounded-full bg-black/70 blur-[4px] sm:w-44" />

                  {/* Monster Name + RPG HP Bar */}
                  <div className="mt-1 w-full rounded-2xl border border-white/15 bg-slate-950/85 px-3 py-2 shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-arcade truncate text-sm text-white sm:text-base">
                        {monster.name}
                      </h3>
                      <span className="shrink-0 font-mono text-[11px] font-black text-amber-300">
                        ATK {monster.atk}
                      </span>
                    </div>
                    <div className="game-hp-track mt-1 h-2.5 rounded-full">
                      <div
                        className="game-hp-fill h-full rounded-full bg-gradient-to-r from-rose-600 via-red-500 to-orange-400 transition-all duration-300"
                        style={{
                          width: `${Math.max(0, Math.round((monster.hp / monster.maxHp) * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] font-bold text-rose-200">
                      <span>
                        HP {monster.hp}/{monster.maxHp}
                      </span>
                      <span className="text-slate-400">
                        보상 +{monster.goldReward}G · +{monster.expReward}EXP
                      </span>
                    </div>
                  </div>
                </div>
              ) : currentRoom.kind === 'treasure' ? (
                <button
                  type="button"
                  disabled={currentRoom.chestOpened}
                  onClick={handleOpenChest}
                  className="group flex flex-col items-center text-center disabled:cursor-default"
                >
                  <div className="relative flex h-36 w-36 items-center justify-center overflow-hidden rounded-3xl border-2 border-amber-300/75 bg-slate-900 shadow-2xl transition group-hover:scale-105">
                    <img
                      src="images/textbook/u1_mineral_ore.webp"
                      alt="광석 보물"
                      className="absolute inset-0 h-full w-full object-cover opacity-55"
                    />
                    {!currentRoom.chestOpened && (
                      <div className="animate-sunburst pointer-events-none absolute inset-0 bg-[conic-gradient(from_0deg,rgba(251,191,36,0.28),transparent_35%,rgba(251,191,36,0.28),transparent_70%)]" />
                    )}
                    <img
                      src={
                        currentRoom.chestOpened
                          ? 'images/kenney/crate_mystery_open.png'
                          : 'images/kenney/crate_gold.png'
                      }
                      alt="황금 보물상자"
                      className={`relative z-10 h-24 w-24 object-contain drop-shadow-[0_14px_18px_rgba(0,0,0,0.75)] ${
                        !currentRoom.chestOpened ? 'animate-arcade-bob' : 'opacity-80'
                      }`}
                    />
                  </div>
                  <div className="-mt-1 h-3.5 w-28 rounded-full bg-black/65 blur-[3px]" />
                  <h3 className="font-arcade mt-2 text-lg text-amber-300 sm:text-xl">
                    {currentRoom.chestOpened ? '보물상자 획득 완료!' : '황금 보물상자 발견!'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">
                    {currentRoom.chestOpened
                      ? '이제 다음 방으로 전진하세요!'
                      : '클릭하거나 아래 버튼으로 열기 (⚡1)'}
                  </p>
                </button>
              ) : currentRoom.kind === 'camp' ? (
                <div className="flex flex-col items-center text-center">
                  <div className="relative h-36 w-44 overflow-hidden rounded-3xl border-2 border-amber-300/70 shadow-2xl">
                    <img
                      src="images/textbook/u3_camping.webp"
                      alt="야영 캠프"
                      className="h-full w-full object-cover"
                    />
                    <div className="animate-dungeon-torch-flicker pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_75%,rgba(251,146,60,0.45),transparent_55%)]" />
                    <img
                      src="images/kenney/rpg_campfire.png"
                      alt=""
                      className="absolute right-2 bottom-2 h-10 w-10 rounded-full border border-amber-300/50 bg-slate-950/85 p-1 object-contain shadow-lg"
                    />
                  </div>
                  <div className="-mt-1 h-3.5 w-28 rounded-full bg-black/65 blur-[3px]" />
                  <h3 className="font-arcade mt-2 text-lg text-emerald-300 sm:text-xl">
                    모닥불 캠프 · 상점
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">
                    체력 회복·디버프 정화 또는 강화 유물을 구입하세요!
                  </p>
                </div>
              ) : currentRoom.kind === 'event' ? (
                (() => {
                  const ev =
                    DUNGEON_EVENTS.find((e) => e.id === currentRoom.eventId) ?? DUNGEON_EVENTS[0];
                  return (
                    <div className="flex flex-col items-center text-center">
                      <div className="relative flex h-36 w-44 items-center justify-center overflow-hidden rounded-3xl border-2 border-fuchsia-300/75 bg-slate-900 shadow-2xl">
                        <img
                          src={ev.image}
                          alt={ev.title}
                          className="h-full w-full object-cover opacity-85"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />
                        <span className="absolute top-2 right-2 rounded-full bg-fuchsia-600/90 px-2 py-0.5 text-[10px] font-black text-white">
                          돌발 이벤트
                        </span>
                      </div>
                      <div className="-mt-1 h-3.5 w-28 rounded-full bg-black/65 blur-[3px]" />
                      <h3 className="font-arcade mt-2 text-lg text-fuchsia-300 sm:text-xl">
                        {ev.title}
                      </h3>
                      <p className="mt-0.5 max-w-xs text-xs leading-snug text-slate-200">
                        {currentRoom.eventResolved
                          ? '선택 완료! 이제 아래 [다음 방 전진]으로 이동하세요.'
                          : ev.subtitle}
                      </p>
                    </div>
                  );
                })()
              ) : (
                <div className="flex flex-col items-center text-center">
                  <div className="relative flex h-32 w-32 items-center justify-center overflow-hidden rounded-3xl border-2 border-cyan-300/65 bg-slate-900 shadow-2xl">
                    <img
                      src="images/textbook/u2_sat_clear.webp"
                      alt="다음 구역"
                      className="absolute inset-0 h-full w-full object-cover opacity-50"
                    />
                    <img
                      src={
                        dungeon.roomIndex === dungeon.rooms.length - 1
                          ? 'images/kenney/rpg_tower.png'
                          : 'images/kenney/medal_9.png'
                      }
                      alt="클리어"
                      className="animate-arcade-bob relative z-10 h-20 w-20 object-contain drop-shadow-xl"
                    />
                  </div>
                  <div className="-mt-1 h-3.5 w-28 rounded-full bg-black/65 blur-[3px]" />
                  <h3 className="font-arcade mt-2 text-lg text-cyan-200 sm:text-xl">
                    {dungeon.roomIndex === dungeon.rooms.length - 1
                      ? `지하 ${dungeon.floor + 1}층 하강 계단!`
                      : '구역 클리어!'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">
                    아래 [다음 방 전진]으로 더 깊은 곳에 도전하세요!
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* === C. BOTTOM RPG TACTICAL COMMAND DOCK (12-COL) === */}
        <section className="grid shrink-0 grid-cols-1 gap-2.5 md:grid-cols-12">
          {/* LEFT (3 cols): Energy Crystal Meter + Enlarged 1-Tap Quick-Item Slots */}
          <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/15 bg-slate-900/95 p-3 shadow-xl backdrop-blur-md md:col-span-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {Array.from({ length: 8 }).map((_, idx) => {
                  const lit = idx < dungeon.energy;
                  return (
                    <img
                      key={idx}
                      src="images/kenney/diamond_cyan.png"
                      alt=""
                      className={`h-5 w-5 object-contain transition ${
                        lit
                          ? 'scale-105 opacity-100 drop-shadow-[0_0_8px_rgba(34,211,238,0.85)]'
                          : 'opacity-20 grayscale'
                      }`}
                    />
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-lg bg-cyan-500/20 px-2 py-0.5 font-mono text-xs font-black text-cyan-200">
                  ⚡ {dungeon.energy}
                </span>
                {!allQuestionsSolved && dungeon.energy <= 1 && (
                  <button
                    type="button"
                    onClick={openQuizModal}
                    className="rounded-lg bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 hover:brightness-110"
                  >
                    +충전
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {quickSlots.map((slot) => {
                const def = DUNGEON_ITEMS[slot.itemId];
                const disabled =
                  (['thermal_bomb', 'cryo_grenade', 'magnet_emp', 'typhoon_scroll'].includes(slot.itemId) &&
                    !inActiveCombat) ||
                  dungeon.energy < def.energyCost;
                return (
                  <button
                    key={slot.itemId}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleUseItem(slot.firstUid, slot.itemId)}
                    title={`${def.name}: ${def.description} (⚡${def.energyCost})`}
                    className="arcade-btn-3d relative flex h-14 flex-1 items-center gap-2 rounded-xl border border-white/20 bg-slate-800/95 px-2 text-left hover:border-cyan-300/80 disabled:opacity-40 sm:h-16"
                  >
                    <img
                      src={def.textbookImage}
                      alt={def.name}
                      className="h-10 w-10 shrink-0 rounded-lg border border-white/15 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-black text-white">{def.name}</p>
                      <p className="font-mono text-[10px] font-bold text-cyan-300">
                        ×{slot.count} · ⚡{def.energyCost}
                      </p>
                    </div>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setBagOpen(true)}
                className="arcade-btn-3d flex h-14 shrink-0 flex-col items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-3 text-[11px] font-black text-cyan-100 hover:bg-cyan-500/30 sm:h-16"
              >
                <Backpack className="h-5 w-5" />
                <span className="mt-0.5">가방({dungeon.inventory.length})</span>
              </button>
            </div>
          </div>

          {/* CENTER (7 cols): Clear Live Skill Guide + Spacious RPG Skill & Command Bar */}
          <div className="flex flex-col justify-center gap-2 rounded-2xl border border-amber-300/25 bg-slate-900/95 p-3 shadow-xl backdrop-blur-md md:col-span-7">
            {inActiveCombat && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-400/30 bg-indigo-950/60 px-3 py-1.5 text-xs">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                    {inspectedAction === 'attack'
                      ? '일반 공격 가이드'
                      : inspectedAction === 'skill2'
                        ? `${cls.secondarySkill.name} · ${cls.secondarySkill.tag}`
                        : inspectedAction === 'bag'
                          ? '가방 가이드'
                          : inspectedAction === 'overwhelm'
                            ? '압도 돌파 가이드'
                            : inspectedAction === 'flee'
                              ? '도망치기 가이드'
                              : `${cls.skillName} · ${cls.skillTag}`}
                  </span>
                  <span className="truncate font-bold text-slate-100">
                    {inspectedAction === 'attack'
                      ? `선택한 적 1체에게 약 ${combatPreview.normalMinDmg} (치명타 ${combatPreview.normalCritDmg}) 피해를 입힙니다.`
                      : inspectedAction === 'skill2'
                        ? `${cls.secondarySkill.desc} (예상 피해 ~${combatPreview.secondarySkillDmg}${
                            combatPreview.secondarySkillHeal > 0
                              ? ` · 회복 +${combatPreview.secondarySkillHeal}`
                              : ''
                          })`
                        : inspectedAction === 'bag'
                          ? '회복 포션·해독제·다양한 전투/버프/영구 유물을 사용합니다.'
                          : inspectedAction === 'overwhelm'
                            ? `이미 정복한 구역의 적(${combatPreview.aliveEnemyCount}체)을 ⚡1로 즉시 전원 격파합니다!`
                            : inspectedAction === 'flee'
                              ? '78% 확률로 전투에서 벗어나 다음 방으로 진행할 수 있습니다.'
                              : cls.skillDesc}
                  </span>
                </div>
                {combatPreview.aliveEnemyCount >= 2 &&
                  (!inspectedAction || inspectedAction === 'skill') && (
                    <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                      {cls.id === 'mage'
                        ? '⚡ 전체 광역+기절 적용!'
                        : cls.id === 'knight'
                          ? `💥 다른 적 ${combatPreview.skillSplashDmg} 충격파!`
                          : cls.id === 'ranger'
                            ? '🎯 처치 시 자동 연쇄!'
                            : '💚 위기 시 회복!'}
                    </span>
                  )}
              </div>
            )}
            {inActiveCombat ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {/* SLOT 1: Normal Attack */}
                <button
                  type="button"
                  onMouseEnter={() => setInspectedAction('attack')}
                  onMouseLeave={() => setInspectedAction(null)}
                  onClick={() => handleCombatAttack(false)}
                  className="arcade-btn-3d group flex min-h-[86px] items-center gap-2.5 rounded-2xl border-b-4 border-rose-950 bg-gradient-to-br from-rose-600 via-red-600 to-orange-600 px-3 py-2.5 text-left text-white shadow-lg transition hover:brightness-110 sm:min-h-[94px]"
                >
                  <div className="relative shrink-0">
                    <img
                      src="images/dungeon/skill_normal_attack.png"
                      alt="일반 공격"
                      className="h-12 w-12 rounded-xl border-2 border-amber-200/75 object-cover shadow-md transition group-hover:scale-105 sm:h-14 sm:w-14"
                    />
                    <span className="absolute -top-1.5 -right-1.5 rounded-full border border-cyan-300 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-black text-cyan-200 shadow">
                      ⚡1
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-arcade truncate text-sm leading-tight sm:text-base">
                      일반 공격
                    </p>
                    <p className="mt-0.5 text-[11px] font-bold text-amber-100">
                      ~{combatPreview.normalMinDmg} 피해
                    </p>
                    {combatPreview.isArmored && (
                      <p className="text-[10px] font-bold text-rose-200">외피 -25%</p>
                    )}
                  </div>
                </button>

                {/* SLOT 2: Hero Signature Skill */}
                <button
                  type="button"
                  onMouseEnter={() => setInspectedAction('skill')}
                  onMouseLeave={() => setInspectedAction(null)}
                  onClick={() => handleCombatAttack(true)}
                  className={`arcade-btn-3d group flex min-h-[86px] items-center gap-2.5 rounded-2xl border-b-4 border-black/55 bg-gradient-to-br px-3 py-2.5 text-left text-white shadow-lg transition hover:brightness-110 sm:min-h-[94px] ${
                    cls.accentGradient
                  } ${
                    dungeon.energy >= cls.skillCost
                      ? 'ring-2 ring-amber-300/80'
                      : 'opacity-75'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={cls.skillIcon}
                      alt={cls.skillName}
                      className="h-12 w-12 rounded-xl border-2 border-amber-200/85 object-cover shadow-md transition group-hover:scale-105 sm:h-14 sm:w-14"
                    />
                    <span
                      className={`absolute -top-1.5 -right-1.5 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-black shadow ${
                        dungeon.energy >= cls.skillCost
                          ? 'border-amber-300 bg-slate-950 text-amber-200'
                          : 'border-rose-400 bg-rose-950 text-rose-200'
                      }`}
                    >
                      ⚡{cls.skillCost}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-arcade truncate text-sm leading-tight sm:text-base">
                      {cls.skillName}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-bold text-white/95">
                      {combatPreview.skillHeal > 0
                        ? `HP +${combatPreview.skillHeal} · 정화`
                        : cls.id === 'mage' && combatPreview.aliveEnemyCount >= 2
                          ? `전원 ~${combatPreview.skillDmg} · 기절`
                          : cls.id === 'knight' && combatPreview.aliveEnemyCount >= 2
                            ? `~${combatPreview.skillDmg} + 충격파`
                            : `~${combatPreview.skillDmg} 강타`}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-amber-200">
                      {cls.skillTag}
                    </p>
                  </div>
                </button>

                {/* SLOT 2B: Secondary Class Tactical Skill */}
                <button
                  type="button"
                  onMouseEnter={() => setInspectedAction('skill2')}
                  onMouseLeave={() => setInspectedAction(null)}
                  onClick={handleSecondarySkill}
                  className={`arcade-btn-3d group flex min-h-[86px] items-center gap-2 rounded-2xl border-b-4 border-fuchsia-950 bg-gradient-to-br from-fuchsia-600 via-purple-700 to-indigo-800 px-2.5 py-2 text-left text-white shadow-lg transition hover:brightness-110 sm:min-h-[94px] ${
                    dungeon.energy >= cls.secondarySkill.cost
                      ? 'ring-2 ring-fuchsia-300/70'
                      : 'opacity-75'
                  }`}
                >
                  <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-fuchsia-200/80 bg-slate-950/90 shadow-md transition group-hover:scale-105 sm:h-12 sm:w-12">
                    <img
                      src={cls.secondarySkill.icon}
                      alt={cls.secondarySkill.name}
                      className="h-8 w-8 object-contain sm:h-9 sm:w-9"
                    />
                    <span className="absolute -top-1.5 -right-1.5 rounded-full border border-fuchsia-300 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-black text-fuchsia-200 shadow">
                      ⚡{cls.secondarySkill.cost}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-arcade truncate text-xs leading-tight sm:text-sm">
                      {cls.secondarySkill.name}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-bold text-amber-100">
                      {combatPreview.secondarySkillIsAoe ? '광역 ' : ''}~{combatPreview.secondarySkillDmg}
                      {combatPreview.secondarySkillHeal > 0
                        ? ` · +${combatPreview.secondarySkillHeal}`
                        : ''}
                    </p>
                    <p className="truncate text-[10px] font-semibold text-fuchsia-200">
                      {cls.secondarySkill.tag}
                    </p>
                  </div>
                </button>

                {/* SLOT 3: Potion & Relic Bag */}
                <button
                  type="button"
                  onMouseEnter={() => setInspectedAction('bag')}
                  onMouseLeave={() => setInspectedAction(null)}
                  onClick={() => setBagOpen(true)}
                  className="arcade-btn-3d group flex min-h-[86px] items-center gap-2.5 rounded-2xl border-b-4 border-cyan-950 bg-gradient-to-br from-cyan-700/60 to-sky-900/75 px-3 py-2.5 text-left text-cyan-50 shadow-lg transition hover:brightness-115 sm:min-h-[94px]"
                >
                  <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-cyan-300/70 bg-slate-950/90 shadow-md transition group-hover:scale-105 sm:h-14 sm:w-14">
                    <img
                      src="images/kenney/icon_flask.png"
                      alt="아이템 가방"
                      className="h-9 w-9 object-contain sm:h-10 sm:w-10"
                    />
                    <span className="absolute -top-1.5 -right-1.5 rounded-full border border-cyan-300 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-black text-cyan-200">
                      {dungeon.inventory.length}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-arcade truncate text-sm leading-tight sm:text-base">
                      아이템 가방
                    </p>
                    <p className="mt-0.5 text-[11px] font-bold text-cyan-200">
                      회복 · 폭탄
                    </p>
                    <p className="text-[10px] text-cyan-300/90">보유 {dungeon.inventory.length}개</p>
                  </div>
                </button>

                {/* SLOT 4: Overwhelm Breakthrough or Tactical Flee */}
                {combatPreview.canOverwhelmSkip ? (
                  <button
                    type="button"
                    onMouseEnter={() => setInspectedAction('overwhelm')}
                    onMouseLeave={() => setInspectedAction(null)}
                    onClick={handleOverwhelmCrush}
                    className="arcade-btn-3d group flex min-h-[86px] items-center gap-2.5 rounded-2xl border-b-4 border-emerald-950 bg-gradient-to-br from-emerald-400 via-teal-400 to-amber-300 px-3 py-2.5 text-left text-slate-950 shadow-lg ring-2 ring-emerald-200/80 transition hover:brightness-110 sm:min-h-[94px]"
                  >
                    <div className="relative shrink-0">
                      <img
                        src="images/dungeon/skill_overwhelm.png"
                        alt="압도 돌파"
                        className="h-12 w-12 rounded-xl border-2 border-white/80 object-cover shadow-md transition group-hover:scale-105 sm:h-14 sm:w-14"
                      />
                      <span className="absolute -top-1.5 -right-1.5 rounded-full border border-emerald-300 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-black text-emerald-200 shadow">
                        ⚡1
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-arcade truncate text-sm leading-tight sm:text-base">
                        압도 돌파!
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-black text-slate-900">
                        기존 {monster?.isBoss ? '보스 ' : ''}즉결!
                      </p>
                      <p className="text-[10px] font-bold text-emerald-950">원터치 격파</p>
                    </div>
                  </button>
                ) : (
                  <button
                    type="button"
                    onMouseEnter={() => setInspectedAction('flee')}
                    onMouseLeave={() => setInspectedAction(null)}
                    onClick={handleFlee}
                    className="arcade-btn-3d group flex min-h-[86px] items-center gap-2.5 rounded-2xl border-b-4 border-slate-950 bg-gradient-to-br from-slate-700 to-slate-800 px-3 py-2.5 text-left text-slate-100 shadow-lg transition hover:brightness-115 sm:min-h-[94px]"
                  >
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-slate-400/50 bg-slate-950/90 shadow-md transition group-hover:scale-105 sm:h-14 sm:w-14">
                      <img
                        src="images/kenney/rpg_flag.png"
                        alt="도망치기"
                        className="h-9 w-9 object-contain sm:h-10 sm:w-10"
                      />
                      <span className="absolute -top-1.5 -right-1.5 rounded-full border border-cyan-300 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-black text-cyan-200">
                        ⚡1
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-arcade truncate text-sm leading-tight sm:text-base">
                        도망치기
                      </p>
                      <p className="mt-0.5 text-[11px] font-bold text-slate-200">성공률 78%</p>
                      <p className="text-[10px] text-slate-400">전투 회피</p>
                    </div>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-stretch gap-2.5">
                {currentRoom.kind === 'treasure' && !currentRoom.chestOpened && (
                  <button
                    type="button"
                    onClick={handleOpenChest}
                    className="arcade-btn-3d group flex min-h-[82px] flex-1 items-center justify-between gap-2 rounded-2xl border-b-4 border-amber-700 bg-gradient-to-r from-amber-400 to-yellow-500 px-4 py-2.5 text-left text-slate-950 shadow-lg hover:brightness-110"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-amber-900/30 bg-slate-950/90 shadow">
                        <img
                          src="images/kenney/crate_gold.png"
                          alt=""
                          className="h-9 w-9 object-contain"
                        />
                      </div>
                      <div>
                        <p className="font-arcade text-base leading-tight">보물상자 열기!</p>
                        <p className="mt-0.5 text-xs font-bold opacity-85">골드 + 과학 유물</p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-black/25 px-2.5 py-1 font-mono text-xs font-black text-white">
                      ⚡1
                    </span>
                  </button>
                )}

                {currentRoom.kind === 'camp' && (
                  <>
                    <button
                      type="button"
                      disabled={currentRoom.campUsed}
                      onClick={handleCampRest}
                      className="arcade-btn-3d flex min-h-[82px] flex-1 items-center justify-between gap-2 rounded-2xl border-b-4 border-emerald-900 bg-emerald-600/40 px-3.5 py-2.5 text-left text-emerald-50 hover:bg-emerald-600/55 disabled:opacity-40"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-300/50 bg-slate-950/90">
                          <Heart className="h-6 w-6 text-emerald-400" />
                        </div>
                        <div>
                          <p className="font-arcade text-sm sm:text-base">
                            {currentRoom.campUsed ? '휴식 완료' : '캠프 휴식'}
                          </p>
                          <p className="text-[11px] font-bold opacity-90">HP +45 · 정화</p>
                        </div>
                      </div>
                      <span className="rounded-lg bg-black/35 px-2 py-1 font-mono text-xs font-black text-cyan-200">
                        ⚡1
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopOpen(true)}
                      className="arcade-btn-3d flex min-h-[82px] flex-1 items-center justify-center gap-2.5 rounded-2xl border-b-4 border-amber-700 bg-amber-400/25 px-3.5 py-2.5 font-arcade text-sm text-amber-100 hover:bg-amber-400/35 sm:text-base"
                    >
                      <ShoppingBag className="h-6 w-6 text-amber-300" />
                      던전 상점
                    </button>
                  </>
                )}

                {currentRoom.kind === 'event' && !currentRoom.eventResolved ? (
                  (() => {
                    const ev =
                      DUNGEON_EVENTS.find((e) => e.id === currentRoom.eventId) ?? DUNGEON_EVENTS[0];
                    return ev.choices.map((ch, idx) => (
                      <button
                        key={ch.label}
                        type="button"
                        onClick={() => handleEventChoice(idx)}
                        className="arcade-btn-3d flex min-h-[82px] flex-1 flex-col justify-between rounded-2xl border-b-4 border-fuchsia-800 bg-fuchsia-600/30 px-3.5 py-2.5 text-left text-white hover:bg-fuchsia-600/45"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-arcade text-sm text-fuchsia-200 sm:text-base">
                            {ch.label}
                          </span>
                          <span className="rounded-md bg-black/45 px-2 py-0.5 text-[10px] font-black text-amber-300">
                            {ch.riskTag}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] font-semibold text-slate-200">{ch.hint}</p>
                      </button>
                    ));
                  })()
                ) : (
                  <button
                    type="button"
                    onClick={handleMoveForward}
                    className="arcade-btn-3d group flex min-h-[82px] flex-[1.5] items-center justify-between gap-3 rounded-2xl border-b-4 border-blue-950 bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-500 px-4 py-2.5 text-left text-white shadow-lg hover:brightness-110"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-cyan-200/65 bg-slate-950/90 shadow transition group-hover:scale-105">
                        {dungeon.roomIndex === dungeon.rooms.length - 1 ? (
                          <ArrowDownCircle className="h-7 w-7 text-amber-300" />
                        ) : (
                          <ArrowRight className="h-7 w-7 text-amber-300" />
                        )}
                      </div>
                      <div>
                        <p className="font-arcade text-base leading-tight sm:text-lg">
                          {dungeon.roomIndex === dungeon.rooms.length - 1
                            ? `지하 ${dungeon.floor + 1}층 하강!`
                            : '다음 방 전진'}
                        </p>
                        <p className="mt-0.5 text-xs font-bold opacity-95">
                          {dungeon.roomIndex + 1 <= 2 ? '3갈래 문 선택' : '더 깊은 던전 탐험'}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-black/35 px-2.5 py-1 font-mono text-xs font-black text-cyan-200">
                      ⚡1
                    </span>
                  </button>
                )}
              </div>
            )}

            {!allQuestionsSolved && dungeon.energy === 0 && (
              <button
                type="button"
                onClick={openQuizModal}
                className="animate-pulse rounded-xl border border-amber-300/70 bg-amber-400/20 py-2 text-center text-xs font-black text-amber-200 hover:bg-amber-400/30"
              >
                ⚡ 에너지 0! [문제 풀기]로 즉시 ⚡+3~+7 충전하기
              </button>
            )}
          </div>

          {/* RIGHT (2 cols): Color-Coded Adventure Log & Run Stats */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-slate-900/95 p-3 text-xs backdrop-blur-md md:col-span-2">
            <div className="space-y-1">
              <p className="truncate font-bold text-amber-200">{dungeon.logs[0]}</p>
              {dungeon.logs[1] && (
                <p className="truncate text-[11px] text-slate-300">{dungeon.logs[1]}</p>
              )}
              {dungeon.logs[2] && (
                <p className="truncate text-[10px] text-slate-500">{dungeon.logs[2]}</p>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between gap-1 border-t border-white/10 pt-1.5 font-mono text-[10px] font-black">
              <span className="text-rose-300">처치 {dungeon.monstersDefeated}</span>
              <span className="text-amber-300">상자 {dungeon.chestsOpened}</span>
              <span className="text-cyan-300">{dungeonScore.toLocaleString()}</span>
            </div>
          </div>
        </section>
      </main>

      {/* QUIZ MODAL ([문제 풀기 · 에너지 충전]) */}
      {quizOpen && activeQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-5">
          <div className="animate-game-pop flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-cyan-300/80 bg-white text-slate-900 shadow-2xl">
            <div className="shrink-0 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-3.5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-cyan-400 px-2.5 py-0.5 font-mono text-xs font-black text-slate-950">
                    Q{nextQuestionIdx + 1} / {questions.length}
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
                    연속 {dungeon.streak}회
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
                  정답 보상: ⚡+{Math.min(7, 3 + dungeon.streak) + (cls.id === 'mage' ? 1 : 0)} 에너지 · 보너스 골드
                  {dungeon.streak >= 2 ? ' + 던전 유물/아이템!' : '!'}
                </span>
                <span className="font-bold text-rose-300">
                  오답 시: 체력(HP) 감소 및 약화/중독/방어붕괴 디버프!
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
                    const selected = responses[activeQuestion.id] === cIdx;
                    const isRight = quizOutcome && activeQuestion.answer === cIdx;
                    const isWrongPick = quizOutcome && selected && activeQuestion.answer !== cIdx;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        disabled={Boolean(quizOutcome)}
                        onClick={() => {
                          gameSound.playSelect();
                          setResponses((prev) => ({ ...prev, [activeQuestion.id]: cIdx }));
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

              {activeQuestion.type === 'true_false' && activeQuestion.choices && (
                <div className="grid grid-cols-2 gap-3">
                  {activeQuestion.choices.map((choice, cIdx) => {
                    const selected = responses[activeQuestion.id] === cIdx;
                    const isRight = quizOutcome && activeQuestion.answer === cIdx;
                    const isWrongPick = quizOutcome && selected && activeQuestion.answer !== cIdx;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        disabled={Boolean(quizOutcome)}
                        onClick={() => {
                          gameSound.playSelect();
                          setResponses((prev) => ({ ...prev, [activeQuestion.id]: cIdx }));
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
                  value={String(responses[activeQuestion.id] ?? '')}
                  onPaste={onBlockedPaste}
                  onDrop={(e) => e.preventDefault()}
                  onChange={(e) =>
                    setResponses((prev) => ({ ...prev, [activeQuestion.id]: e.target.value }))
                  }
                  placeholder="정답을 직접 입력하세요"
                  className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3.5 text-base font-bold focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
              )}

              {activeQuestion.type === 'descriptive' && (
                <textarea
                  rows={4}
                  disabled={Boolean(quizOutcome)}
                  value={String(responses[activeQuestion.id] ?? '')}
                  onPaste={onBlockedPaste}
                  onDrop={(e) => e.preventDefault()}
                  onChange={(e) =>
                    setResponses((prev) => ({ ...prev, [activeQuestion.id]: e.target.value }))
                  }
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
                      {quizOutcome.energyGain > 0 && (
                        <span className="rounded-full bg-cyan-500 px-2.5 py-0.5 text-slate-950">
                          ⚡ +{quizOutcome.energyGain}
                        </span>
                      )}
                      {quizOutcome.goldGain > 0 && (
                        <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-slate-950">
                          +{quizOutcome.goldGain}G
                        </span>
                      )}
                      {quizOutcome.hpLoss > 0 && (
                        <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-white">
                          HP -{quizOutcome.hpLoss}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-xs font-semibold">{quizOutcome.detail}</p>
                  {quizOutcome.bonusItem && (
                    <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-white p-2">
                      <div className="relative shrink-0">
                        <img
                          src={quizOutcome.bonusItem.textbookImage}
                          alt={quizOutcome.bonusItem.name}
                          className="h-11 w-11 rounded-xl border border-amber-300 object-cover"
                        />
                        <img
                          src={quizOutcome.bonusItem.image}
                          alt=""
                          className="absolute -right-1 -bottom-1 h-5 w-5 rounded-full bg-slate-900 p-0.5 object-contain"
                        />
                      </div>
                      <div>
                        <p className="text-xs font-black text-amber-800">
                          [{quizOutcome.bonusItem.rarityLabel}] {quizOutcome.bonusItem.name} 획득!
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {quizOutcome.bonusItem.description}
                        </p>
                      </div>
                    </div>
                  )}
                  {quizOutcome.appliedDebuff && (
                    <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-purple-100 px-3 py-1.5 text-xs font-bold text-purple-900">
                      <AlertTriangle className="h-4 w-4 text-purple-700" />
                      <span>
                        디버프 [{quizOutcome.appliedDebuff.name}]:{' '}
                        {quizOutcome.appliedDebuff.description}
                      </span>
                    </div>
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
                    typeof responses[activeQuestion.id] !== 'number' &&
                    String(responses[activeQuestion.id] ?? '').trim().length === 0
                  }
                  onClick={handleLockQuizAnswer}
                  className="arcade-btn-3d font-arcade w-full rounded-2xl border-b-4 border-blue-800 bg-gradient-to-r from-blue-600 to-indigo-600 py-3.5 text-lg text-white shadow-md hover:brightness-110 disabled:opacity-45"
                >
                  정답 확인하고 에너지 충전!
                </button>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleCloseQuizToDungeon}
                    className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-emerald-800 bg-emerald-500 py-3 text-base text-white hover:brightness-105"
                  >
                    <Swords className="h-5 w-5" />
                    던전으로 (⚡ {dungeon.energy})
                  </button>
                  {nextQuestionIdx + 1 < questions.length && (
                    <button
                      type="button"
                      onClick={handleContinueNextQuiz}
                      className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-base text-white hover:brightness-105"
                    >
                      <Flame className="h-5 w-5" />
                      {quizOutcome.isCorrect
                        ? `연속 도전! (${dungeon.streak + 1}연속 보너스)`
                        : '다음 문제 바로 풀기'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ITEM BAG MODAL */}
      {bagOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setBagOpen(false)}
        >
          <div
            className="animate-game-pop w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-cyan-400/70 bg-slate-900 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 bg-slate-950/80 px-5 py-4">
              <h3 className="font-arcade flex items-center gap-2 text-lg">
                <Backpack className="h-5 w-5 text-cyan-300" />
                던전 아이템 가방 ({dungeon.inventory.length}개)
              </h3>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[65dvh] space-y-2.5 overflow-y-auto p-5">
              {dungeon.inventory.length === 0 ? (
                <p className="rounded-2xl bg-white/5 p-6 text-center text-sm text-slate-300">
                  보유한 아이템이 없습니다. 보물상자·몬스터 처치·연속 정답으로 모아보세요!
                </p>
              ) : (
                dungeon.inventory.map((entry) => {
                  const def = DUNGEON_ITEMS[entry.itemId];
                  return (
                    <div
                      key={entry.uid}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${RARITY_BORDER[def.rarity]}`}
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
                              className={`rounded-full px-2 py-0.5 text-[10px] font-black ${RARITY_BADGE[def.rarity]}`}
                            >
                              {def.rarityLabel}
                            </span>
                            <p className="font-arcade text-base">{def.name}</p>
                          </div>
                          <p className="text-xs text-slate-300">{def.description}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUseItem(entry.uid, entry.itemId)}
                        className="arcade-btn-3d shrink-0 rounded-xl border-b-4 border-cyan-700 bg-cyan-400 px-3.5 py-2 text-xs font-black text-slate-950 hover:brightness-110"
                      >
                        사용 (⚡{def.energyCost})
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* MERCHANT SHOP MODAL */}
      {shopOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setShopOpen(false)}
        >
          <div
            className="animate-game-pop w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-slate-900 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/15 bg-slate-950/80 px-5 py-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-amber-300" />
                <h3 className="font-arcade text-lg">던전 캠프 상점</h3>
                <span className="rounded-full bg-amber-400/20 px-3 py-0.5 font-mono text-xs font-black text-amber-300">
                  {dungeon.gold}G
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
            <div className="grid max-h-[65dvh] grid-cols-1 gap-2.5 overflow-y-auto p-5 sm:grid-cols-2">
              {SHOP_ITEM_IDS.map((id) => {
                const def = DUNGEON_ITEMS[id];
                return (
                  <div
                    key={id}
                    className={`flex flex-col justify-between rounded-2xl border p-3.5 ${RARITY_BORDER[def.rarity]}`}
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
                          className="absolute -right-1 -bottom-1 h-5 w-5 rounded-full border border-white/30 bg-slate-950 p-0.5 object-contain"
                        />
                      </div>
                      <div>
                        <span
                          className={`inline-block rounded-full px-2 py-0 text-[9px] font-black ${RARITY_BADGE[def.rarity]}`}
                        >
                          {def.rarityLabel}
                        </span>
                        <p className="font-arcade mt-0.5 text-sm text-white">{def.name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-300">{def.description}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={dungeon.gold < def.shopPrice}
                      onClick={() => handleBuyShopItem(id)}
                      className="arcade-btn-3d mt-3 inline-flex w-full items-center justify-center gap-1 rounded-xl border-b-4 border-amber-700 bg-amber-400 py-2 text-xs font-black text-slate-950 disabled:opacity-40"
                    >
                      <img src="images/kenney/coin_gold.png" alt="" className="h-4 w-4 object-contain" />
                      {def.shopPrice}G 구입
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {doorChoices && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-3xl border-2 border-cyan-300/60 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-cyan-300">
                  ROGUELIKE PATH · B{dungeon.floor}F
                </p>
                <h3 className="font-arcade text-xl text-white sm:text-2xl">
                  어느 통로로 이동할까요? (⚡1)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDoorChoices(null)}
                className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-white/20"
              >
                잠시 닫기
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {doorChoices.map((door) => (
                <button
                  key={door.id}
                  type="button"
                  onClick={() => handlePickDoor(door)}
                  className="arcade-btn-3d group flex flex-col items-center rounded-2xl border-2 border-white/20 bg-slate-950/90 p-4 text-center transition hover:border-amber-300 hover:bg-slate-800"
                >
                  <img
                    src={door.icon}
                    alt={door.title}
                    className="h-14 w-14 object-contain transition group-hover:scale-110"
                  />
                  <span className="mt-2 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-black text-cyan-200">
                    {door.riskBadge}
                  </span>
                  <h4 className="font-arcade mt-2 text-base text-amber-300">{door.title}</h4>
                  <p className="mt-1 text-xs leading-snug text-slate-300">{door.subtitle}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {pendingPromoTier !== null && !boonDraft && !quizOpen && !doorChoices && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl border-2 border-fuchsia-300/80 bg-slate-900 p-5 text-white shadow-[0_0_50px_rgba(217,70,239,0.35)]">
            <div className="text-center">
              <p className="text-xs font-black text-fuchsia-300">
                {pendingPromoTier === 1
                  ? `LV.${dungeon.level} CLASS PROMOTION · 1차 전직 달성!`
                  : `LV.${dungeon.level} FINAL AWAKENING · 2차 초월 각성!`}
              </p>
              <h3 className="font-arcade mt-1 text-2xl text-white">
                {pendingPromoTier === 1
                  ? '전직 루트를 선택하세요'
                  : '최종 각성 칭호를 선택하세요'}
              </h3>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {pendingPromoTier === 1
                ? getPromotionsForClass(dungeon.heroClass).map((promo) => (
                    <button
                      key={promo.id}
                      type="button"
                      onClick={() => handlePickPromotion(promo.id)}
                      className="arcade-btn-3d group flex flex-col items-center rounded-2xl border-2 border-fuchsia-400/70 bg-gradient-to-b from-fuchsia-500/20 to-slate-950 p-4 text-center transition hover:scale-[1.02] hover:border-amber-300"
                    >
                      <img
                        src={promo.badgeIcon}
                        alt={promo.name}
                        className="h-14 w-14 object-contain drop-shadow-lg"
                      />
                      <span className="mt-2 rounded-full bg-fuchsia-500/30 px-2.5 py-0.5 text-[10px] font-black text-fuchsia-200">
                        {promo.titleBadge}
                      </span>
                      <h4 className="font-arcade mt-2 text-lg text-amber-300">{promo.name}</h4>
                      <p className="mt-1.5 text-xs font-bold leading-relaxed text-slate-100">
                        {promo.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-300">{promo.passiveNote}</p>
                    </button>
                  ))
                : CLASS_AWAKENING_LIST.map((awak) => (
                    <button
                      key={awak.id}
                      type="button"
                      onClick={() => handlePickAwakening(awak.id)}
                      className="arcade-btn-3d group flex flex-col items-center rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-amber-500/25 to-slate-950 p-4 text-center transition hover:scale-[1.02]"
                    >
                      <img
                        src={awak.badgeIcon}
                        alt={awak.name}
                        className="h-14 w-14 object-contain drop-shadow-lg"
                      />
                      <span className="mt-2 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                        {awak.titleBadge}
                      </span>
                      <h4 className="font-arcade mt-2 text-lg text-amber-200">{awak.name}</h4>
                      <p className="mt-1.5 text-xs font-bold leading-relaxed text-slate-100">
                        {awak.summary}
                      </p>
                    </button>
                  ))}
            </div>
          </div>
        </div>
      )}

      {boonDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-3xl border-2 border-amber-300/75 bg-slate-900 p-5 text-white shadow-[0_0_50px_rgba(251,191,36,0.3)]">
            <div className="text-center">
              <p className="text-xs font-black text-amber-300">
                SCIENCE ROGUELIKE BLESSING · 축복 1개 선택!
              </p>
              <h3 className="font-arcade mt-1 text-2xl text-white">
                던전 강화 축복을 선택하세요
              </h3>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {boonDraft.map((boon) => (
                <button
                  key={boon.id}
                  type="button"
                  onClick={() => handlePickBoon(boon.id)}
                  className={`arcade-btn-3d group flex flex-col items-center rounded-2xl border-2 p-4 text-center transition hover:scale-[1.02] ${
                    boon.rarity === 'legendary'
                      ? 'border-amber-300 bg-gradient-to-b from-amber-500/20 to-slate-950'
                      : boon.rarity === 'rare'
                        ? 'border-sky-400 bg-gradient-to-b from-sky-500/20 to-slate-950'
                        : 'border-emerald-400/70 bg-slate-950/90'
                  }`}
                >
                  <img
                    src={boon.icon}
                    alt={boon.name}
                    className="h-14 w-14 object-contain drop-shadow-lg"
                  />
                  <span
                    className={`mt-2 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                      boon.rarity === 'legendary'
                        ? 'bg-amber-400 text-slate-950'
                        : boon.rarity === 'rare'
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-emerald-400/25 text-emerald-200'
                    }`}
                  >
                    {boon.rarityLabel}
                  </span>
                  <h4 className="font-arcade mt-2 text-base text-white">{boon.name}</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {boon.description}
                  </p>
                </button>
              ))}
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
          currentLiveRp={dungeonScore}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      <span className="sr-only">{presetTitle}</span>
    </div>
  );
}

interface DungeonCompletionViewProps {
  submission: Submission;
  summary: DungeonCompletionPayload;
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

export function DungeonCompletionView({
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
}: DungeonCompletionViewProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'review' | 'leaderboard'>('summary');
  const rank = getDungeonRankGrade(summary.score);
  const cls = HERO_CLASSES[summary.heroClass];
  const wrongCount = submission.answers.filter((ans) =>
    ans.type === 'descriptive' ? ans.earnedPoints < ans.maxPoints : ans.isCorrect === false
  ).length;
  const hasNextSet = currentSetIndex + 1 < examConfig.totalSets;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950 p-4 md:p-6">
      <div className="relative z-10 w-full max-w-5xl rounded-[2rem] bg-gradient-to-r from-rose-400 via-amber-300 to-violet-400 p-1.5 shadow-2xl">
        <div className="grid grid-cols-1 overflow-hidden rounded-[1.75rem] bg-white md:grid-cols-12">
          <div
            className={`relative flex flex-col items-center justify-center bg-gradient-to-br ${rank.gradient} px-6 py-8 text-center text-white md:col-span-5`}
          >
            <img src={cls.image} alt={cls.name} className="h-24 w-auto object-contain drop-shadow-xl" />
            <span className="mt-3 rounded-full bg-black/30 px-4 py-1 text-xs font-black">
              사이언스 던전 · Lv.{summary.level} {cls.name} · RANK {rank.grade}
            </span>
            <h2 className="font-arcade mt-2 text-2xl lg:text-3xl">{rank.title}</h2>
            <p className="mt-1.5 text-xs text-white/95">{rank.subtitle}</p>
            <div className="mt-5 inline-flex items-baseline gap-2 rounded-2xl border border-white/30 bg-black/30 px-6 py-3">
              <span className="text-xs font-bold opacity-85">던전 탐험 점수</span>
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
                던전 기록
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
                    <p className="text-[11px] font-bold text-slate-500">최고 도달 층</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-indigo-600">
                      B{summary.floor}F
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">최종 레벨</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-emerald-600">
                      Lv.{summary.level}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">몬스터 처치</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-rose-600">
                      {summary.monstersDefeated}마리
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

                <SaveHeroCard
                  googleScriptUrl={googleScriptUrl}
                  accessCode={accessCode}
                  className={submission.className}
                  studentNumber={submission.studentNumber}
                  studentName={submission.studentName}
                  heroClass={summary.heroClass}
                  level={summary.level}
                  maxHp={summary.maxHp ?? cls.maxHp + (summary.level - 1) * 16}
                  atk={summary.atk ?? cls.baseAtk + (summary.level - 1) * 4}
                  def={summary.def ?? cls.baseDef + Math.floor((summary.level - 1) / 2)}
                  gold={summary.gold}
                  floor={summary.floor}
                  score={summary.score}
                  rankGrade={summary.rankGrade}
                  boons={summary.boons ?? []}
                  prevClearCount={summary.clearCount ?? 0}
                  initialNickname={summary.nickname}
                  promotionId={summary.promotionId}
                  awakeningId={summary.awakeningId}
                />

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
