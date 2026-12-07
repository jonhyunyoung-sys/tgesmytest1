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
  Footprints,
  Heart,
  Send,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import {
  applyExpAndLevelUp,
  computeDungeonScore,
  createInitialDungeonState,
  DEBUFF_CATALOG,
  DUNGEON_ITEMS,
  evaluateDungeonQuizAnswer,
  generateFloorRooms,
  getDungeonFloorBiome,
  getDungeonRankGrade,
  getDungeonThreatTier,
  HERO_CLASS_LIST,
  HERO_CLASSES,
  type DungeonItemId,
  type DungeonQuizResult,
  type DungeonState,
  type HeroClassId,
} from '../lib/dungeonEngine';
import { getDifficultyLabel } from '../lib/personalizedExam';
import { gameSound } from '../lib/soundEffects';
import type { DifficultyMode, ExamConfig, Question, Submission } from '../types';
import { GameLeaderboardModal, GameLeaderboardPanel } from './GameLeaderboardModal';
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
  const [selectedClass, setSelectedClass] = useState<HeroClassId | null>(null);
  const [dungeon, setDungeon] = useState<DungeonState>(() => createInitialDungeonState('knight'));
  const [nextQuestionIdx, setNextQuestionIdx] = useState<number>(0);
  const [muted, setMuted] = useState(false);

  // Overlays & animations
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizOutcome, setQuizOutcome] = useState<DungeonQuizResult | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [monsterHitKey, setMonsterHitKey] = useState(0);
  const [heroHitKey, setHeroHitKey] = useState(0);
  const [battleBanner, setBattleBanner] = useState<{
    key: number;
    text: string;
    tone: 'hit' | 'skill' | 'heal' | 'danger' | 'loot';
  } | null>(null);

  const quizStartMsRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!battleBanner) return;
    const t = window.setTimeout(() => setBattleBanner(null), 2400);
    return () => window.clearTimeout(t);
  }, [battleBanner]);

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

  // CLASS SELECTION SCREEN
  if (!selectedClass) {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-center overflow-y-auto bg-slate-950 p-4 text-white select-none">
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src="images/game/bg_unit3_fire.webp"
            alt=""
            className="h-full w-full scale-105 object-cover opacity-30 blur-[2px]"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-indigo-950/85 to-rose-950/85" />
        </div>

        <div className="relative z-10 w-full max-w-5xl">
          <div className="mb-5 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/15 px-3.5 py-1 text-xs font-black text-amber-200">
              <Swords className="h-3.5 w-3.5" />
              GAME #2 · 사이언스 던전크롤 RPG
            </span>
            <h1 className="font-arcade mt-2 text-3xl tracking-wide text-white sm:text-4xl">
              던전에 입장할 직업을 선택하세요!
            </h1>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">
              {className} {studentNumber}번 {studentName} · 문제를 풀어{' '}
              <strong className="text-cyan-300">에너지</strong>를 모으고, 몬스터 처치·보물상자·레벨업으로 지하 깊은 층에 도전하세요!
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {HERO_CLASS_LIST.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => handleChooseClass(cls.id)}
                className="arcade-btn-3d group flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-white/20 border-b-4 border-b-black/60 bg-slate-900/90 p-4 text-left transition hover:-translate-y-1.5 hover:border-amber-300 hover:shadow-[0_0_28px_rgba(251,191,36,0.3)]"
              >
                <div>
                  <div
                    className={`relative mb-3 flex h-32 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${cls.accentGradient} p-2`}
                  >
                    <img
                      src={cls.image}
                      alt={cls.name}
                      className="h-28 w-auto object-contain drop-shadow-xl transition group-hover:scale-105"
                    />
                    <img
                      src={cls.badgeIcon}
                      alt=""
                      className="absolute top-2 right-2 h-8 w-8 object-contain drop-shadow"
                    />
                  </div>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
                    {cls.roleTag}
                  </span>
                  <h2 className="font-arcade mt-1 text-xl text-white">{cls.name}</h2>

                  {/* Stats */}
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
                    <div className="rounded-lg bg-white/5 py-1">
                      <p className="text-[9px] text-slate-400">체력</p>
                      <p className="font-mono font-black text-rose-300">{cls.maxHp}</p>
                    </div>
                    <div className="rounded-lg bg-white/5 py-1">
                      <p className="text-[9px] text-slate-400">공격력</p>
                      <p className="font-mono font-black text-amber-300">{cls.baseAtk}</p>
                    </div>
                    <div className="rounded-lg bg-white/5 py-1">
                      <p className="text-[9px] text-slate-400">방어력</p>
                      <p className="font-mono font-black text-sky-300">{cls.baseDef}</p>
                    </div>
                  </div>

                  <p className="mt-2.5 rounded-xl bg-white/5 px-2.5 py-1.5 text-[11px] leading-snug text-emerald-200">
                    <strong>특성:</strong> {cls.passiveDesc}
                  </p>
                  <p className="mt-1.5 rounded-xl bg-indigo-950/80 px-2.5 py-1.5 text-[11px] leading-snug text-indigo-200">
                    <strong>스킬 [{cls.skillName}] (⚡{cls.skillCost}):</strong> {cls.skillDesc}
                  </p>
                </div>

                <div className="font-arcade mt-3 w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2 text-center text-sm text-slate-950 shadow-sm group-hover:brightness-110">
                  이 직업으로 입장!
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const cls = HERO_CLASSES[dungeon.heroClass];
  const currentRoom = dungeon.rooms[dungeon.roomIndex];
  const monster = currentRoom?.monster;
  const inActiveCombat = Boolean(monster && monster.hp > 0 && !currentRoom.cleared);
  const remainingQuestions = Math.max(0, questions.length - nextQuestionIdx);
  const allQuestionsSolved = remainingQuestions === 0;
  const activeQuestion = questions[nextQuestionIdx] ?? null;
  const progressRatio = questions.length > 0 ? nextQuestionIdx / questions.length : 0;
  const threatTier = getDungeonThreatTier(dungeon.floor, progressRatio);
  const dungeonScore = useMemo(() => computeDungeonScore(dungeon), [dungeon]);

  // Helper: consume energy & tick poison/buffs & handle emergency revive if HP <= 0
  const applyTurnTick = (draft: DungeonState, energySpent: number): DungeonState => {
    let hp = draft.hp;
    let gold = draft.gold;
    let debuff = draft.debuff;
    const logs = [...draft.logs];

    if (debuff?.kind === 'poison') {
      hp -= 7;
      logs.unshift('중독 디버프로 HP -7 피해!');
    }
    if (debuff) {
      const left = debuff.turnsLeft - 1;
      debuff = left > 0 ? { ...debuff, turnsLeft: left } : null;
    }

    const shieldBuffTurns = Math.max(0, draft.shieldBuffTurns - 1);
    const atkBuffTurns = Math.max(0, draft.atkBuffTurns - 1);

    if (hp <= 0) {
      // Safe Educational RPG Emergency Revive (never loses quiz progress!)
      const lostGold = Math.round(gold * 0.25);
      gold = Math.max(0, gold - lostGold);
      hp = Math.round(draft.maxHp * 0.65);
      debuff = null;
      logs.unshift(`체력 0! 긴급 귀환 부활! (-${lostGold}G · 체력 65% 회복)`);
      showBanner('긴급 귀환 부활! 체력 65% 회복!', 'danger');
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

  // ACTION 1: Normal Attack (⚡1) or Class Skill (⚡2~3)
  const handleCombatAttack = (useSkill: boolean) => {
    if (!inActiveCombat || !monster) return;
    const cost = useSkill ? cls.skillCost : 1;
    if (!requireEnergy(cost)) return;

    // Alchemist skill is heal + cleanse + atk buff (no monster hit, but still strong!)
    if (useSkill && cls.id === 'alchemist') {
      gameSound.playShieldActivate();
      const healedHp = Math.min(dungeon.maxHp, dungeon.hp + 38);
      const next = applyTurnTick(
        {
          ...dungeon,
          hp: healedHp,
          debuff: null,
          atkBuffTurns: 2,
          logs: ['[정화의 영약] HP +38 회복 · 디버프 해제 · 공격력 강화!', ...dungeon.logs],
        },
        cost
      );
      setDungeon(next);
      showBanner('정화의 영약! HP +38 & 디버프 해제!', 'heal');
      return;
    }

    const weakMult = dungeon.debuff?.kind === 'weak' ? 0.7 : 1;
    const buffMult = dungeon.atkBuffTurns > 0 ? 1.35 : 1;
    const critChance = cls.id === 'ranger' ? (useSkill ? 0.65 : 0.35) : 0.15;
    const isCrit = Math.random() < critChance;
    const critMult = isCrit ? 1.55 : 1;

    let skillMult = 1;
    if (useSkill) {
      if (cls.id === 'knight') skillMult = 2.0;
      else if (cls.id === 'mage') skillMult = 2.5;
      else if (cls.id === 'ranger') skillMult = 2.4; // 2 rapid hits
    }

    // Monster Trait: 'armored' reduces basic (non-skill) damage by 25%
    const armorTraitMult = !useSkill && monster.trait === 'armored' ? 0.75 : 1;
    const dmg = Math.max(
      8,
      Math.round(dungeon.atk * weakMult * buffMult * skillMult * critMult * armorTraitMult)
    );
    const nextMonsterHp = Math.max(0, monster.hp - dmg);
    const nextMonsterStun =
      useSkill && cls.id === 'mage' ? 1 : Math.max(0, monster.stunnedTurns - 1);

    setMonsterHitKey((k) => k + 1);
    if (useSkill) gameSound.playCriticalHit();
    else gameSound.playThemeActionSuccess('rocket', isCrit ? 4 : 2);

    const updatedRooms = dungeon.rooms.map((r, idx) =>
      idx === dungeon.roomIndex
        ? {
            ...r,
            cleared: nextMonsterHp === 0,
            monster: { ...monster, hp: nextMonsterHp, stunnedTurns: nextMonsterStun },
          }
        : r
    );

    if (nextMonsterHp === 0) {
      // MONSTER DEFEATED!
      const goldBonusMult = cls.id === 'ranger' ? 1.3 : 1;
      const goldEarned = Math.round(monster.goldReward * goldBonusMult);
      const dropPool: DungeonItemId[] = monster.isBoss
        ? ['legend_crown', 'atk_relic', 'armor_relic']
        : ['hp_potion', 'antidote', 'thermal_bomb', 'energy_crystal'];
      const dropped =
        monster.isBoss || Math.random() < 0.45
          ? DUNGEON_ITEMS[dropPool[Math.floor(Math.random() * dropPool.length)]]
          : null;

      const nextInv = dropped
        ? [
            ...dungeon.inventory,
            { uid: `drop-${Date.now()}-${Math.floor(Math.random() * 999)}`, itemId: dropped.id },
          ]
        : dungeon.inventory;

      const baseState: DungeonState = {
        ...dungeon,
        rooms: updatedRooms,
        gold: dungeon.gold + goldEarned,
        monstersDefeated: dungeon.monstersDefeated + 1,
        bossesDefeated: dungeon.bossesDefeated + (monster.isBoss ? 1 : 0),
        shieldBuffTurns:
          useSkill && cls.id === 'knight' ? 2 : dungeon.shieldBuffTurns,
        inventory: nextInv,
        logs: [
          `${monster.name} 격파! +${goldEarned}G · +${monster.expReward} EXP${
            dropped ? ` · [${dropped.name}] 드롭!` : ''
          }`,
          ...dungeon.logs,
        ],
      };

      const { next: leveled, leveledUp } = applyExpAndLevelUp(baseState, monster.expReward);
      const finalState = applyTurnTick(leveled, cost);
      setDungeon(finalState);

      if (monster.isBoss) gameSound.playBossDefeat();
      else if (leveledUp) gameSound.playUpgradeBuy();

      showBanner(
        `${leveledUp ? 'LEVEL UP! ' : ''}${monster.name} 격파! (+${goldEarned}G${
          dropped ? ` · ${dropped.name}` : ''
        })`,
        'loot'
      );
      return;
    }

    // Monster survives -> Counterattack (unless stunned!)
    let nextHp = dungeon.hp;
    let nextDebuff = dungeon.debuff;
    let counterLog = '';
    const nextShieldTurns = useSkill && cls.id === 'knight' ? 2 : dungeon.shieldBuffTurns;

    if (monster.stunnedTurns > 0 || (useSkill && cls.id === 'mage')) {
      counterLog = `${monster.name}이(가) 기절해 반격하지 못했습니다!`;
    } else {
      const fragileMult = dungeon.debuff?.kind === 'fragile' ? 1.4 : 1;
      const shieldMult = nextShieldTurns > 0 ? 0.5 : 1;
      const enrageMult =
        monster.trait === 'enrage' && nextMonsterHp <= monster.maxHp * 0.5 ? 1.35 : 1;
      const monsterDmg = Math.max(
        3,
        Math.round((monster.atk * enrageMult - dungeon.def) * fragileMult * shieldMult)
      );
      nextHp -= monsterDmg;
      setHeroHitKey((k) => k + 1);
      counterLog = `${monster.name}의 ${enrageMult > 1 ? '광폭 ' : ''}반격! HP -${monsterDmg}`;
      if (monster.trait === 'venom' && Math.random() < 0.35) {
        nextDebuff = { ...DEBUFF_CATALOG.poison, turnsLeft: 2 };
        counterLog += ' + [중독]!';
      }
    }

    const nextState = applyTurnTick(
      {
        ...dungeon,
        hp: nextHp,
        debuff: nextDebuff,
        rooms: updatedRooms,
        shieldBuffTurns: nextShieldTurns,
        logs: [
          `${useSkill ? `[${cls.skillName}]` : '공격'} ${dmg} 피해${isCrit ? '(치명타!)' : ''} · ${counterLog}`,
          ...dungeon.logs,
        ],
      },
      cost
    );
    setDungeon(nextState);
    showBanner(
      `${useSkill ? cls.skillName : '공격'} -${dmg} HP! ${isCrit ? 'CRITICAL!' : ''}`,
      useSkill ? 'skill' : 'hit'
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
      setHeroHitKey((k) => k + 1);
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
    const goldFound = Math.round((85 + dungeon.floor * 25 + Math.floor(Math.random() * 60)) * goldMult);
    const pool: DungeonItemId[] = [
      'hp_potion',
      'antidote',
      'thermal_bomb',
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
    const { next: leveled } = applyExpAndLevelUp(baseNext, 18);
    setDungeon(applyTurnTick(leveled, 1));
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
    showBanner('캠프 휴식 완료! 체력 회복 & 디버프 해제!', 'heal');
  };

  // ACTION 5: Move Forward / Descend Stairs (⚡1)
  const handleMoveForward = () => {
    if (inActiveCombat) return;
    if (!requireEnergy(1)) return;

    gameSound.playTokenHop(dungeon.roomIndex + 1);
    if (dungeon.roomIndex < dungeon.rooms.length - 1) {
      const nextRoomIdx = dungeon.roomIndex + 1;
      const nextRoom = dungeon.rooms[nextRoomIdx];
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            roomIndex: nextRoomIdx,
            logs: [`B${dungeon.floor}F · 방 ${nextRoomIdx + 1} [${nextRoom.label}] 진입!`, ...dungeon.logs],
          },
          1
        )
      );
      showBanner(`방 ${nextRoomIdx + 1} [${nextRoom.label}] 도착!`, 'hit');
    } else {
      // Descend to Next Floor!
      const nextFloor = dungeon.floor + 1;
      const alchemistHeal = cls.id === 'alchemist' ? 15 : 0;
      const nextHp = Math.min(dungeon.maxHp, dungeon.hp + alchemistHeal);
      gameSound.playUnitClear();
      setDungeon(
        applyTurnTick(
          {
            ...dungeon,
            floor: nextFloor,
            roomIndex: 0,
            rooms: generateFloorRooms(nextFloor, progressRatio),
            hp: nextHp,
            logs: [
              `지하 ${nextFloor}층(B${nextFloor}F)으로 내려왔습니다!${
                alchemistHeal > 0 ? ` (연금 힐러 HP +${alchemistHeal})` : ''
              }`,
              ...dungeon.logs,
            ],
          },
          1
        )
      );
      showBanner(`지하 ${nextFloor}층(B${nextFloor}F) 도착!`, 'loot');
    }
  };

  // ACTION 6: Use Item (⚡1, Energy Crystal is ⚡0)
  const handleUseItem = (uid: string, itemId: DungeonItemId) => {
    const def = DUNGEON_ITEMS[itemId];
    if (def.energyCost > 0 && !requireEnergy(def.energyCost)) return;

    if (itemId === 'thermal_bomb' && (!inActiveCombat || !monster)) {
      showBanner('열에너지 폭탄은 몬스터 전투 중에만 사용할 수 있어요!', 'danger');
      return;
    }

    const filteredInv = dungeon.inventory.filter((it) => it.uid !== uid);
    setBagOpen(false);

    if (itemId === 'hp_potion') {
      gameSound.playShieldActivate();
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
      showBanner('회복 포션! HP +40 회복!', 'heal');
      return;
    }

    if (itemId === 'antidote') {
      gameSound.playShieldActivate();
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
      showBanner('전설 유물 각성! ATK +8 · 풀회복 · ⚡+3!', 'loot');
      return;
    }

    if (itemId === 'thermal_bomb' && monster) {
      gameSound.playCriticalHit();
      setMonsterHitKey((k) => k + 1);
      const nextHp = Math.max(0, monster.hp - 48);
      const updatedRooms = dungeon.rooms.map((r, idx) =>
        idx === dungeon.roomIndex
          ? { ...r, cleared: nextHp === 0, monster: { ...monster, hp: nextHp } }
          : r
      );
      let base: DungeonState = {
        ...dungeon,
        inventory: filteredInv,
        rooms: updatedRooms,
        logs: [`열에너지 폭탄 투척! ${monster.name}에게 48 고정 피해!`, ...dungeon.logs],
      };
      if (nextHp === 0) {
        base = {
          ...base,
          gold: base.gold + monster.goldReward,
          monstersDefeated: base.monstersDefeated + 1,
          bossesDefeated: base.bossesDefeated + (monster.isBoss ? 1 : 0),
        };
        base = applyExpAndLevelUp(base, monster.expReward).next;
      }
      setDungeon(applyTurnTick(base, def.energyCost));
      showBanner(nextHp === 0 ? `폭탄으로 ${monster.name} 즉사 격파!` : '열에너지 폭탄 -48 피해!', 'skill');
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
    });
  };

  const hpPct = Math.max(0, Math.min(100, Math.round((dungeon.hp / dungeon.maxHp) * 100)));
  const expPct = Math.max(0, Math.min(100, Math.round((dungeon.exp / dungeon.expToNext) * 100)));
  const biome = getDungeonFloorBiome(dungeon.floor);

  return (
    <div
      className="fixed inset-0 z-30 flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Per-Floor Science Textbook Biome Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={biome.backdropImage}
          alt={biome.name}
          className="h-full w-full scale-105 object-cover opacity-35 blur-[1.5px] transition-all duration-700"
        />
        <div
          className={`absolute inset-0 bg-gradient-to-br transition-all duration-700 ${biome.gradientOverlay}`}
        />
      </div>

      {/* Floating Battle / Loot Banner */}
      {battleBanner && (
        <div
          key={battleBanner.key}
          className={`animate-game-pop fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-2xl border-2 px-5 py-2 text-sm font-black shadow-2xl backdrop-blur-md ${
            battleBanner.tone === 'danger'
              ? 'border-rose-400 bg-rose-950/95 text-rose-200'
              : battleBanner.tone === 'heal'
                ? 'border-emerald-300 bg-emerald-950/95 text-emerald-200'
                : battleBanner.tone === 'loot'
                  ? 'border-amber-300 bg-amber-950/95 text-amber-200'
                  : 'border-cyan-300 bg-indigo-950/95 text-cyan-200'
          }`}
        >
          {battleBanner.text}
        </div>
      )}

      {/* TOP RPG HUD BAR */}
      <header className="relative z-20 shrink-0 border-b border-white/15 bg-slate-950/85 px-3 py-2 backdrop-blur-md md:px-5">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2">
          {/* Left: Hero Class + Level + Floor */}
          <div className="flex items-center gap-2">
            <div
              onClick={onSecretLogoTap}
              className={`flex items-center gap-2 rounded-xl bg-gradient-to-r px-3 py-1.5 shadow-md ${cls.accentGradient}`}
            >
              <img src={cls.badgeIcon} alt={cls.name} className="h-5 w-5 object-contain" />
              <span className="font-arcade text-sm text-white">
                Lv.{dungeon.level} {cls.name}
              </span>
            </div>
            <span className="rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1 font-mono text-xs font-black text-amber-200">
              B{dungeon.floor}F · {biome.name}
            </span>
            <span className="rounded-lg bg-black/50 px-2.5 py-1 font-mono text-xs font-black text-sky-200">
              {examConfig.totalSets > 1 ? `SET ${currentSetIndex + 1}/${examConfig.totalSets} · ` : ''}
              문제 {nextQuestionIdx}/{questions.length}
            </span>
            <span className="hidden rounded-lg bg-violet-500/25 px-2 py-1 text-[11px] font-bold text-violet-200 xl:inline-block">
              {getDifficultyLabel(currentDifficulty)}
            </span>
          </div>

          {/* Right: HP | ⚡ Energy | Gold | Items | [문제 풀기] | Rank | Mute */}
          <div className="flex flex-wrap items-center gap-2">
            {/* HP Bar */}
            <div className="flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-950/50 px-2.5 py-1">
              <Heart className="h-4 w-4 fill-rose-500 text-rose-400" />
              <div className="w-16 sm:w-20">
                <div className="flex justify-between font-mono text-[10px] font-black text-rose-200">
                  <span>HP</span>
                  <span>
                    {dungeon.hp}/{dungeon.maxHp}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-black/50">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-500 to-pink-400 transition-all"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Energy */}
            <div className="flex items-center gap-1 rounded-xl border border-cyan-300/60 bg-cyan-500/20 px-2.5 py-1.5 text-xs font-black text-cyan-200">
              <Zap className="h-4 w-4 fill-cyan-300 text-cyan-200" />
              <span className="font-mono text-sm">{dungeon.energy}</span>
              <span className="hidden text-[10px] sm:inline">에너지</span>
            </div>

            {/* Gold */}
            <div className="flex items-center gap-1 rounded-xl border border-amber-300/50 bg-amber-500/15 px-2.5 py-1.5 text-xs font-black text-amber-300">
              <img src="images/kenney/coin_gold.png" alt="골드" className="h-4 w-4 object-contain" />
              <span className="font-mono text-sm">{dungeon.gold}G</span>
            </div>

            {/* Item Bag */}
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="arcade-btn-3d inline-flex items-center gap-1 rounded-xl border border-white/20 border-b-2 border-b-black/60 bg-white/10 px-2.5 py-1.5 text-xs font-black text-white hover:bg-white/20"
            >
              <Backpack className="h-4 w-4 text-cyan-300" />
              <span className="hidden sm:inline">아이템</span>
              <span className="rounded-full bg-cyan-400 px-1.5 font-mono text-[10px] text-slate-950">
                {dungeon.inventory.length}
              </span>
            </button>

            {/* [문제 풀기 (에너지 충전)] or [최종 제출] */}
            {!allQuestionsSolved ? (
              <button
                type="button"
                onClick={openQuizModal}
                className={`arcade-btn-3d font-arcade inline-flex items-center gap-1.5 rounded-xl border-b-4 border-orange-800 bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-3.5 py-2 text-xs text-white shadow-[0_0_20px_rgba(249,115,22,0.5)] hover:brightness-110 sm:text-sm ${
                  dungeon.energy === 0 ? 'animate-pulse ring-2 ring-amber-200' : ''
                }`}
              >
                <BookOpen className="h-4 w-4" />
                <span>문제 풀기 ({remainingQuestions})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinishDungeon}
                className="arcade-btn-3d font-arcade inline-flex items-center gap-1.5 rounded-xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 py-2 text-xs text-white shadow-lg hover:brightness-110 sm:text-sm"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? '제출 중...' : '최종 제출하기'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowLeaderboard(true)}
              className="rounded-xl border border-amber-300/40 bg-amber-400/15 p-2 text-amber-200 hover:bg-amber-400/25"
              title="명예의 전당"
            >
              <Trophy className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-xl border border-white/15 bg-white/10 p-2 text-white hover:bg-white/20"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* 5-Room Floor Corridor Strip */}
        <div className="mx-auto mt-2 flex w-full max-w-[1440px] items-center gap-2">
          {dungeon.rooms.map((rm, idx) => {
            const active = idx === dungeon.roomIndex;
            return (
              <div
                key={idx}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 py-1 text-[11px] font-extrabold transition ${
                  active
                    ? 'border-amber-300 bg-amber-400/25 text-amber-100 shadow-sm'
                    : rm.cleared && idx < dungeon.roomIndex
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                <span>
                  {idx + 1}. {rm.label}
                </span>
                {rm.cleared && idx < dungeon.roomIndex && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                )}
              </div>
            );
          })}
        </div>
      </header>

      {/* MAIN 2-COLUMN DUNGEON VIEWPORT */}
      <main className="relative z-10 mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-1 gap-3 p-3 md:grid-cols-12 md:gap-4 md:p-4">
        {/* LEFT/CENTER STAGE (7/12): Hero vs Dungeon Encounter */}
        <section className="relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-amber-300/35 bg-slate-900/80 p-4 shadow-2xl backdrop-blur-md md:col-span-7">
          {/* Ornate Kenney CC0 Fantasy UI Frame + Subtle Textbook Biome Vignette */}
          <img
            src={biome.backdropImage}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"
          />
          <div
            className="pointer-events-none absolute inset-1 rounded-2xl opacity-25"
            style={{
              borderStyle: 'solid',
              borderWidth: '14px',
              borderImageSource: 'url(images/kenney/ui_fantasy_border.png)',
              borderImageSlice: 16,
              borderImageRepeat: 'stretch',
            }}
          />
          {/* Status Strip: Streak, Debuffs, Buffs, EXP */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 font-black text-amber-200">
                <Flame className="h-3.5 w-3.5" />
                연속 정답 {dungeon.streak}회
              </span>
              <span
                title="층수와 문제 진행도가 올라갈수록 몬스터가 강해지고 특수 패턴이 등장하며, 보상도 함께 상승합니다!"
                className={`rounded-full px-2.5 py-1 text-[11px] font-black ${threatTier.badgeStyle}`}
              >
                {threatTier.label}
              </span>
              {dungeon.shieldBuffTurns > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/25 px-2.5 py-1 font-bold text-sky-200">
                  <Shield className="h-3.5 w-3.5" />
                  단열 방어막 ({dungeon.shieldBuffTurns}턴)
                </span>
              )}
              {dungeon.atkBuffTurns > 0 && (
                <span className="rounded-full bg-orange-500/25 px-2.5 py-1 font-bold text-orange-200">
                  공격력 강화 ({dungeon.atkBuffTurns}턴)
                </span>
              )}
              {dungeon.debuff && (
                <span className="inline-flex animate-pulse items-center gap-1 rounded-full bg-purple-600/80 px-2.5 py-1 font-black text-white">
                  <Skull className="h-3.5 w-3.5" />
                  {dungeon.debuff.name} ({dungeon.debuff.turnsLeft}턴)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold text-emerald-300">
                EXP {dungeon.exp}/{dungeon.expToNext}
              </span>
              <div className="h-2 w-24 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all"
                  style={{ width: `${expPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Main Stage Duel / Room Scene */}
          <div className="relative z-10 my-3 grid flex-1 grid-cols-2 items-center gap-4">
            {/* HERO SIDE */}
            <div
              key={`hero-${heroHitKey}`}
              className={`relative flex flex-col items-center justify-center rounded-2xl border border-amber-300/25 bg-black/40 p-4 text-center shadow-inner ${
                heroHitKey > 0 ? 'animate-game-shake' : ''
              }`}
            >
              <img
                src={cls.badgeIcon}
                alt=""
                className="absolute top-2.5 left-2.5 h-6 w-6 object-contain opacity-85"
              />
              <img
                src={cls.image}
                alt={cls.name}
                className="animate-arcade-bob h-32 w-auto object-contain drop-shadow-[0_14px_20px_rgba(0,0,0,0.65)] sm:h-40"
              />
              <p className="font-arcade mt-2 text-lg text-white">
                Lv.{dungeon.level} {cls.name}
              </p>
              <div className="mt-1.5 flex items-center gap-3 font-mono text-xs font-bold">
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <img src="images/kenney/rpg_sword.png" alt="" className="h-3.5 w-3.5 object-contain" />
                  ATK {dungeon.atk}
                </span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <img src="images/kenney/icon_shield.png" alt="" className="h-3.5 w-3.5 object-contain" />
                  DEF {dungeon.def}
                </span>
              </div>
            </div>

            {/* ENCOUNTER SIDE */}
            <div className="relative flex flex-col items-center justify-center rounded-2xl border border-white/15 bg-black/45 p-4 text-center shadow-inner">
              {inActiveCombat && monster ? (
                <div key={`mon-${monsterHitKey}`} className="flex w-full flex-col items-center">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                      monster.isBoss
                        ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white'
                        : 'bg-rose-500/25 text-rose-200'
                    }`}
                  >
                    {monster.title}
                  </span>
                  <div className="relative my-2.5">
                    <img
                      src={monster.image}
                      alt={monster.name}
                      className={`h-28 w-28 rounded-2xl border-2 object-cover shadow-xl sm:h-36 sm:w-36 ${
                        monster.isBoss ? 'border-amber-300' : 'border-rose-400/70'
                      } ${monsterHitKey > 0 ? 'animate-game-shake' : ''}`}
                    />
                    <img
                      src={monster.isBoss ? 'images/kenney/icon_crown.png' : 'images/kenney/rpg_skull.png'}
                      alt=""
                      className="absolute -bottom-2 -left-2 h-7 w-7 rounded-full border border-white/30 bg-slate-950/90 p-1 object-contain"
                    />
                    {monster.stunnedTurns > 0 && (
                      <span className="absolute -top-2 -right-2 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                        기절!
                      </span>
                    )}
                  </div>
                  <h3 className="font-arcade text-lg text-white">{monster.name}</h3>
                  {monster.traitLabel && (
                    <span className="mt-0.5 rounded-full bg-purple-500/30 px-2 py-0.5 text-[10px] font-bold text-purple-200 ring-1 ring-purple-400/60">
                      특수 패턴: {monster.traitLabel}
                    </span>
                  )}
                  <div className="mt-1.5 w-full max-w-[200px]">
                    <div className="flex justify-between font-mono text-[11px] font-black text-rose-200">
                      <span>HP {monster.hp}/{monster.maxHp}</span>
                      <span>ATK {monster.atk}</span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-black/60">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-rose-600 to-orange-400 transition-all"
                        style={{
                          width: `${Math.round((monster.hp / monster.maxHp) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              ) : currentRoom.kind === 'treasure' && !currentRoom.chestOpened ? (
                <div className="flex flex-col items-center">
                  <div className="relative flex h-32 w-32 items-center justify-center overflow-hidden rounded-2xl border-2 border-amber-300/70 bg-slate-900 shadow-lg">
                    <img
                      src="images/textbook/u1_mineral_ore.webp"
                      alt="광석 보물"
                      className="absolute inset-0 h-full w-full object-cover opacity-55"
                    />
                    <img
                      src="images/kenney/crate_gold.png"
                      alt="황금 보물상자"
                      className="animate-arcade-bob relative z-10 h-20 w-20 object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.65)]"
                    />
                  </div>
                  <h3 className="font-arcade mt-2 text-xl text-amber-300">황금 보물상자 발견!</h3>
                  <p className="mt-1 text-xs text-slate-300">
                    에너지 ⚡1을 사용해 교과서 과학 유물·보물을 열어보세요!
                  </p>
                </div>
              ) : currentRoom.kind === 'camp' ? (
                <div className="flex flex-col items-center">
                  <div className="relative h-32 w-32 overflow-hidden rounded-2xl border-2 border-amber-300/70 shadow-lg">
                    <img
                      src="images/textbook/u3_camping.webp"
                      alt="야영 캠프"
                      className="h-full w-full object-cover"
                    />
                    <img
                      src="images/kenney/rpg_campfire.png"
                      alt=""
                      className="absolute right-1.5 bottom-1.5 h-8 w-8 rounded-full bg-slate-950/75 p-1 object-contain"
                    />
                  </div>
                  <h3 className="font-arcade mt-2 text-xl text-emerald-300">안전한 캠프 · 상점</h3>
                  <p className="mt-1 text-xs text-slate-300">
                    휴식으로 체력을 회복하거나 골드로 과학 강화 유물을 구입하세요!
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-cyan-300/60 bg-slate-900 shadow-lg">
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
                      className="relative z-10 h-16 w-16 object-contain drop-shadow-lg"
                    />
                  </div>
                  <h3 className="font-arcade mt-2 text-xl text-cyan-200">
                    {dungeon.roomIndex === dungeon.rooms.length - 1
                      ? `지하 ${dungeon.floor + 1}층 계단 발견!`
                      : '방 클리어!'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    오른쪽에서 [앞으로 가기]를 눌러 더 깊은 곳으로 내려가세요!
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Exploration Log */}
          <div className="rounded-2xl border border-white/10 bg-black/45 px-3.5 py-2.5 text-xs text-slate-200">
            <p className="truncate font-bold text-amber-200">{dungeon.logs[0]}</p>
            {dungeon.logs[1] && (
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{dungeon.logs[1]}</p>
            )}
          </div>
        </section>

        {/* RIGHT TACTICAL ACTION CONSOLE (5/12) */}
        <section className="flex flex-col justify-between gap-3 rounded-3xl border-2 border-white/15 bg-slate-900/85 p-4 shadow-2xl backdrop-blur-md md:col-span-5">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-arcade text-lg text-white">던전 행동 선택</h3>
              <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 font-mono text-xs font-black text-cyan-200">
                보유 ⚡ {dungeon.energy}
              </span>
            </div>

            <div className="space-y-2.5">
              {inActiveCombat ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleCombatAttack(false)}
                    className="arcade-btn-3d flex w-full items-center justify-between rounded-2xl border-b-4 border-rose-900 bg-gradient-to-r from-rose-500 to-orange-500 px-4 py-3.5 text-left text-white shadow-md hover:brightness-110"
                  >
                    <div className="flex items-center gap-2.5">
                      <Swords className="h-5 w-5" />
                      <div>
                        <p className="font-arcade text-base">일반 공격</p>
                        <p className="text-[11px] opacity-90">몬스터에게 기본 공격을 가합니다</p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-black/35 px-2.5 py-1 font-mono text-xs font-black text-cyan-200">
                      ⚡ 1
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCombatAttack(true)}
                    className={`arcade-btn-3d flex w-full items-center justify-between rounded-2xl border-b-4 border-black/40 bg-gradient-to-r px-4 py-3.5 text-left text-white shadow-md hover:brightness-110 ${cls.accentGradient}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="h-5 w-5 text-amber-200" />
                      <div>
                        <p className="font-arcade text-base">스킬 · {cls.skillName}</p>
                        <p className="text-[11px] opacity-90">{cls.skillDesc}</p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-black/35 px-2.5 py-1 font-mono text-xs font-black text-amber-200">
                      ⚡ {cls.skillCost}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setBagOpen(true)}
                      className="arcade-btn-3d flex items-center justify-center gap-1.5 rounded-2xl border-b-4 border-cyan-800 bg-cyan-500/25 py-3 text-xs font-black text-cyan-100 hover:bg-cyan-500/35"
                    >
                      <Backpack className="h-4 w-4" />
                      아이템 사용 ({dungeon.inventory.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleFlee}
                      className="arcade-btn-3d flex items-center justify-center gap-1.5 rounded-2xl border-b-4 border-slate-950 bg-slate-700 py-3 text-xs font-black text-slate-100 hover:bg-slate-600"
                    >
                      <Footprints className="h-4 w-4" />
                      도망치기 (⚡1)
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {currentRoom.kind === 'treasure' && !currentRoom.chestOpened && (
                    <button
                      type="button"
                      onClick={handleOpenChest}
                      className="arcade-btn-3d flex w-full items-center justify-between rounded-2xl border-b-4 border-amber-700 bg-gradient-to-r from-amber-400 to-yellow-500 px-4 py-3.5 text-left text-slate-950 shadow-md hover:brightness-110"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src="images/kenney/crate_gold.png"
                          alt=""
                          className="h-7 w-7 object-contain"
                        />
                        <div>
                          <p className="font-arcade text-base">보물상자 열기!</p>
                          <p className="text-[11px] font-bold opacity-85">
                            골드 + 랜덤 장비/포션 + 경험치 획득
                          </p>
                        </div>
                      </div>
                      <span className="rounded-lg bg-black/20 px-2.5 py-1 font-mono text-xs font-black">
                        ⚡ 1
                      </span>
                    </button>
                  )}

                  {currentRoom.kind === 'camp' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={currentRoom.campUsed}
                        onClick={handleCampRest}
                        className="arcade-btn-3d flex flex-col items-center justify-center rounded-2xl border-b-4 border-emerald-800 bg-emerald-500/25 py-3 text-xs font-black text-emerald-100 hover:bg-emerald-500/35 disabled:opacity-40"
                      >
                        <Heart className="mb-1 h-4 w-4 text-emerald-300" />
                        {currentRoom.campUsed ? '휴식 완료' : '캠프 휴식 (⚡1)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShopOpen(true)}
                        className="arcade-btn-3d flex flex-col items-center justify-center rounded-2xl border-b-4 border-amber-700 bg-amber-400/25 py-3 text-xs font-black text-amber-100 hover:bg-amber-400/35"
                      >
                        <ShoppingBag className="mb-1 h-4 w-4 text-amber-300" />
                        던전 상점 열기
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleMoveForward}
                    className="arcade-btn-3d flex w-full items-center justify-between rounded-2xl border-b-4 border-blue-800 bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-500 px-4 py-4 text-left text-white shadow-lg hover:brightness-110"
                  >
                    <div className="flex items-center gap-2.5">
                      {dungeon.roomIndex === dungeon.rooms.length - 1 ? (
                        <ArrowDownCircle className="h-6 w-6 text-amber-300" />
                      ) : (
                        <ArrowRight className="h-6 w-6 text-amber-300" />
                      )}
                      <div>
                        <p className="font-arcade text-lg">
                          {dungeon.roomIndex === dungeon.rooms.length - 1
                            ? `지하 ${dungeon.floor + 1}층으로 내려가기!`
                            : '앞으로 가기 (다음 방)'}
                        </p>
                        <p className="text-[11px] opacity-90">
                          더 강한 몬스터와 고급 보물이 기다립니다!
                        </p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-black/35 px-2.5 py-1 font-mono text-xs font-black text-cyan-200">
                      ⚡ 1
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBagOpen(true)}
                    className="arcade-btn-3d flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-slate-950 bg-white/10 py-2.5 text-xs font-black text-white hover:bg-white/20"
                  >
                    <Backpack className="h-4 w-4 text-cyan-300" />
                    아이템 가방 열기 ({dungeon.inventory.length}개)
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Bottom Score / Energy Recharge Callout */}
          <div className="space-y-2 rounded-2xl border border-white/10 bg-black/40 p-3 text-xs">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10px] text-slate-400">처치 몬스터</p>
                <p className="font-mono text-sm font-black text-rose-300">
                  {dungeon.monstersDefeated}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">열은 상자</p>
                <p className="font-mono text-sm font-black text-amber-300">
                  {dungeon.chestsOpened}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">탐험 점수</p>
                <p className="font-mono text-sm font-black text-cyan-300">
                  {dungeonScore.toLocaleString()}
                </p>
              </div>
            </div>

            {!allQuestionsSolved && dungeon.energy <= 1 && (
              <button
                type="button"
                onClick={openQuizModal}
                className="w-full rounded-xl bg-amber-400/20 py-2 text-center text-xs font-black text-amber-200 ring-1 ring-amber-400/60 hover:bg-amber-400/30"
              >
                에너지 부족! 지금 [문제 풀기]로 ⚡+3~+7 충전하기
              </button>
            )}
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
                            <span className="rounded-full bg-cyan-400/20 px-2 py-0.5 text-[10px] font-black text-cyan-200">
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
              {(
                [
                  'hp_potion',
                  'antidote',
                  'thermal_bomb',
                  'energy_crystal',
                  'atk_relic',
                  'armor_relic',
                ] as DungeonItemId[]
              ).map((id) => {
                const def = DUNGEON_ITEMS[id];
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
                          className="absolute -right-1 -bottom-1 h-5 w-5 rounded-full border border-white/30 bg-slate-950 p-0.5 object-contain"
                        />
                      </div>
                      <div>
                        <p className="font-arcade text-sm text-white">{def.name}</p>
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
