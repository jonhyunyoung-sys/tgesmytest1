import { gradeDescriptiveByKeywords } from './grading';
import { detectNonsenseSubjective } from './integrityMonitor';
import type { Question } from '../types';

export type HeroClassId = 'knight' | 'mage' | 'ranger' | 'alchemist';

export interface HeroClassDef {
  id: HeroClassId;
  name: string;
  roleTag: string;
  image: string;
  badgeIcon: string;
  accentGradient: string;
  maxHp: number;
  baseAtk: number;
  baseDef: number;
  startEnergy: number;
  passiveDesc: string;
  skillName: string;
  skillCost: number;
  skillDesc: string;
}

export const HERO_CLASSES: Record<HeroClassId, HeroClassDef> = {
  knight: {
    id: 'knight',
    name: '열화상 나이트',
    roleTag: '방어 · 생존 특화',
    image: 'images/game/char_boy.webp',
    badgeIcon: 'images/kenney/icon_shield.png',
    accentGradient: 'from-amber-500 via-orange-600 to-rose-600',
    maxHp: 130,
    baseAtk: 18,
    baseDef: 6,
    startEnergy: 4,
    passiveDesc: '오답·함정 피해 25% 자동 경감',
    skillName: '열방패 강타',
    skillCost: 3,
    skillDesc: '강력한 2배 타격 + 2턴간 받는 피해 절반 방어막!',
  },
  mage: {
    id: 'mage',
    name: '기상 아크메이지',
    roleTag: '고화력 · 에너지 특화',
    image: 'images/game/char_girl.webp',
    badgeIcon: 'images/kenney/diamond_purple.png',
    accentGradient: 'from-violet-600 via-purple-600 to-fuchsia-600',
    maxHp: 95,
    baseAtk: 24,
    baseDef: 3,
    startEnergy: 5,
    passiveDesc: '문제 정답마다 에너지 +1 추가 충전!',
    skillName: '태풍 번개 폭풍',
    skillCost: 3,
    skillDesc: '방어 무시 2.5배 번개 폭격 + 몬스터 1턴 기절!',
  },
  ranger: {
    id: 'ranger',
    name: '혼합물 레인저',
    roleTag: '치명타 · 보물 사냥꾼',
    image: 'images/game/char_jump_duo.webp',
    badgeIcon: 'images/kenney/gem_green.png',
    accentGradient: 'from-emerald-500 via-teal-600 to-cyan-600',
    maxHp: 105,
    baseAtk: 21,
    baseDef: 4,
    startEnergy: 4,
    passiveDesc: '치명타 35% + 처치/상자 골드 +30%',
    skillName: '정밀 분리 연사',
    skillCost: 2,
    skillDesc: '빠른 2연속 공격 (매 타격 높은 치명타 확률)!',
  },
  alchemist: {
    id: 'alchemist',
    name: '연금 힐러',
    roleTag: '회복 · 디버프 정화',
    image: 'images/game/char_sieve_girl.webp',
    badgeIcon: 'images/kenney/icon_flask.png',
    accentGradient: 'from-sky-500 via-blue-600 to-indigo-600',
    maxHp: 115,
    baseAtk: 17,
    baseDef: 5,
    startEnergy: 4,
    passiveDesc: '다음 층 하강 시 체력 +15 자동 회복',
    skillName: '정화의 영약',
    skillCost: 2,
    skillDesc: 'HP +38 즉시 회복 + 모든 디버프 해제 + 2턴 공격 강화!',
  },
};

export const HERO_CLASS_LIST: HeroClassDef[] = [
  HERO_CLASSES.knight,
  HERO_CLASSES.mage,
  HERO_CLASSES.ranger,
  HERO_CLASSES.alchemist,
];

export type DungeonItemId =
  | 'hp_potion'
  | 'antidote'
  | 'thermal_bomb'
  | 'energy_crystal'
  | 'atk_relic'
  | 'armor_relic'
  | 'legend_crown';

export interface DungeonItemDef {
  id: DungeonItemId;
  name: string;
  rarity: 'common' | 'rare' | 'legendary';
  rarityLabel: string;
  description: string;
  energyCost: number;
  shopPrice: number;
  image: string;
  textbookImage: string;
}

export const DUNGEON_ITEMS: Record<DungeonItemId, DungeonItemDef> = {
  hp_potion: {
    id: 'hp_potion',
    name: '따뜻한 회복 팩',
    rarity: 'common',
    rarityLabel: '일반',
    description: '체력을 +40 회복합니다.',
    energyCost: 1,
    shopPrice: 60,
    image: 'images/kenney/rpg_heart.png',
    textbookImage: 'images/textbook/u3_handwarmer.webp',
  },
  antidote: {
    id: 'antidote',
    name: '간이 정수 해독제',
    rarity: 'common',
    rarityLabel: '일반',
    description: '걸려 있는 모든 디버프(약화·중독·방어붕괴)를 해제하고 HP +15 회복!',
    energyCost: 1,
    shopPrice: 55,
    image: 'images/kenney/icon_flask.png',
    textbookImage: 'images/textbook/u1_portable_filter.webp',
  },
  thermal_bomb: {
    id: 'thermal_bomb',
    name: '열화상 플라즈마 폭탄',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '전투 중인 몬스터에게 방어 무시 48 고정 피해!',
    energyCost: 1,
    shopPrice: 95,
    image: 'images/kenney/rpg_fire.png',
    textbookImage: 'images/textbook/u3_thermal_camera.webp',
  },
  energy_crystal: {
    id: 'energy_crystal',
    name: '태양 복사 에너지 결정',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '에너지 소모 없이 즉시 에너지 +4 충전!',
    energyCost: 0,
    shopPrice: 110,
    image: 'images/kenney/diamond_cyan.png',
    textbookImage: 'images/textbook/u3_rad_sun_plate.webp',
  },
  atk_relic: {
    id: 'atk_relic',
    name: '구리 전도 강화석',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '영구적으로 공격력 +5 상승!',
    energyCost: 1,
    shopPrice: 130,
    image: 'images/kenney/rpg_sword.png',
    textbookImage: 'images/textbook/u3_copper_straight.webp',
  },
  armor_relic: {
    id: 'armor_relic',
    name: '우주 단열 방패 코어',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '영구적으로 최대 HP +20 및 방어력 +2 상승!',
    energyCost: 1,
    shopPrice: 130,
    image: 'images/kenney/icon_shield.png',
    textbookImage: 'images/textbook/u3_diy_insulator.webp',
  },
  legend_crown: {
    id: 'legend_crown',
    name: '전설의 융합 단열 유물',
    rarity: 'legendary',
    rarityLabel: '전설',
    description: '영구 공격력 +8 · 최대 HP +25 · HP 전체 회복 · 에너지 +3!',
    energyCost: 1,
    shopPrice: 240,
    image: 'images/kenney/icon_crown.png',
    textbookImage: 'images/textbook/u3_fusion_insulator.webp',
  },
};

export type DebuffKind = 'weak' | 'poison' | 'fragile';

export interface ActiveDebuff {
  kind: DebuffKind;
  name: string;
  description: string;
  turnsLeft: number;
}

export const DEBUFF_CATALOG: Record<DebuffKind, Omit<ActiveDebuff, 'turnsLeft'>> = {
  weak: {
    kind: 'weak',
    name: '약화',
    description: '공격력이 30% 감소합니다',
  },
  poison: {
    kind: 'poison',
    name: '중독',
    description: '행동할 때마다 체력이 7씩 감소합니다',
  },
  fragile: {
    kind: 'fragile',
    name: '방어 붕괴',
    description: '받는 피해가 40% 증가합니다',
  },
};

export type DungeonRoomKind = 'entrance' | 'battle' | 'treasure' | 'camp' | 'boss' | 'stairs';

export type MonsterTraitId = 'armored' | 'enrage' | 'venom';

export interface DungeonThreatTier {
  level: 1 | 2 | 3 | 4;
  label: string;
  quizMissBaseDmg: number;
  quizDebuffChance: number;
  debuffTurns: number;
  rewardMult: number;
  badgeStyle: string;
}

export function getDungeonThreatTier(floor: number, progressRatio: number): DungeonThreatTier {
  const score = progressRatio + (floor - 1) * 0.3;
  if (score >= 0.95) {
    return {
      level: 4,
      label: '위험도 Lv.4 · 극한 심연',
      quizMissBaseDmg: 30,
      quizDebuffChance: 0.9,
      debuffTurns: 4,
      rewardMult: 1.65,
      badgeStyle: 'bg-gradient-to-r from-rose-600 to-purple-600 text-white ring-1 ring-rose-300',
    };
  }
  if (score >= 0.6) {
    return {
      level: 3,
      label: '위험도 Lv.3 · 정예 위협',
      quizMissBaseDmg: 24,
      quizDebuffChance: 0.78,
      debuffTurns: 3,
      rewardMult: 1.4,
      badgeStyle: 'bg-orange-500/30 text-orange-200 ring-1 ring-orange-400',
    };
  }
  if (score >= 0.28) {
    return {
      level: 2,
      label: '위험도 Lv.2 · 심화 구역',
      quizMissBaseDmg: 19,
      quizDebuffChance: 0.62,
      debuffTurns: 3,
      rewardMult: 1.2,
      badgeStyle: 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/70',
    };
  }
  return {
    level: 1,
    label: '위험도 Lv.1 · 탐색 구역',
    quizMissBaseDmg: 14,
    quizDebuffChance: 0.45,
    debuffTurns: 2,
    rewardMult: 1.0,
    badgeStyle: 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/60',
  };
}

export interface DungeonMonster {
  name: string;
  title: string;
  image: string;
  hp: number;
  maxHp: number;
  atk: number;
  expReward: number;
  goldReward: number;
  isBoss: boolean;
  stunnedTurns: number;
  trait?: MonsterTraitId;
  traitLabel?: string;
}

export interface DungeonRoom {
  roomIndex: number; // 0..4 per floor
  kind: DungeonRoomKind;
  label: string;
  cleared: boolean;
  monster?: DungeonMonster;
  chestOpened?: boolean;
  campUsed?: boolean;
}

export interface DungeonInventoryItem {
  uid: string;
  itemId: DungeonItemId;
}

export interface DungeonState {
  heroClass: HeroClassId;
  floor: number; // B1F, B2F, ...
  roomIndex: number; // 0..4
  rooms: DungeonRoom[];
  level: number;
  exp: number;
  expToNext: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  energy: number;
  gold: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  wrongCount: number;
  focusedCount: number;
  monstersDefeated: number;
  bossesDefeated: number;
  chestsOpened: number;
  inventory: DungeonInventoryItem[];
  debuff: ActiveDebuff | null;
  shieldBuffTurns: number;
  atkBuffTurns: number;
  logs: string[];
}

export interface DungeonFloorBiome {
  name: string;
  unitLabel: string;
  backdropImage: string;
  gradientOverlay: string;
}

export function getDungeonFloorBiome(floor: number): DungeonFloorBiome {
  const mod = (floor - 1) % 3;
  if (mod === 0) {
    return {
      name: '혼합물 광산 지하실',
      unitLabel: '1단원 · 혼합물의 분리',
      backdropImage: 'images/textbook/u1_saltern.webp',
      gradientOverlay: 'from-slate-950/88 via-indigo-950/82 to-slate-950/90',
    };
  }
  if (mod === 1) {
    return {
      name: '안개·태풍 기상 신전',
      unitLabel: '2단원 · 날씨와 우리 생활',
      backdropImage: 'images/game/bg_unit2_dew.webp',
      gradientOverlay: 'from-slate-950/88 via-cyan-950/82 to-slate-950/90',
    };
  }
  return {
    name: '열화상 용암 연구실',
    unitLabel: '3단원 · 열과 우리 생활',
    backdropImage: 'images/game/bg_unit3_fire.webp',
    gradientOverlay: 'from-slate-950/88 via-rose-950/82 to-amber-950/88',
  };
}

const MONSTER_TEMPLATES = [
  {
    name: '진흙 혼합물 슬라임',
    title: '1단원 하급 몬스터',
    image: 'images/textbook/u1_gravel_sand_real.webp',
    baseHp: 38,
    baseAtk: 10,
  },
  {
    name: '철가루 자석 골렘',
    title: '1단원 정예 몬스터',
    image: 'images/textbook/u1_salt_sand_mag.webp',
    baseHp: 44,
    baseAtk: 11,
  },
  {
    name: '기름 유출 크라켄',
    title: '1단원 정예 몬스터',
    image: 'images/textbook/u1_oil_spill.webp',
    baseHp: 46,
    baseAtk: 12,
  },
  {
    name: '빗방울 안개 유령',
    title: '2단원 하급 몬스터',
    image: 'images/textbook/u2_weather_window_rain.webp',
    baseHp: 42,
    baseAtk: 11,
  },
  {
    name: '폭우 먹구름 정령',
    title: '2단원 정예 몬스터',
    image: 'images/textbook/u2_weather_rain_street.webp',
    baseHp: 48,
    baseAtk: 12,
  },
  {
    name: '태풍 소용돌이 와이번',
    title: '2단원 정예 몬스터',
    image: 'images/textbook/u2_sat_mixed.webp',
    baseHp: 52,
    baseAtk: 13,
  },
  {
    name: '난로 열폭주 정령',
    title: '3단원 하급 몬스터',
    image: 'images/textbook/u3_stove_kid.webp',
    baseHp: 50,
    baseAtk: 13,
  },
  {
    name: '열화상 플라즈마 드론',
    title: '3단원 정예 몬스터',
    image: 'images/textbook/u3_thermal_camera.webp',
    baseHp: 56,
    baseAtk: 14,
  },
];

const BOSS_TEMPLATES = [
  {
    name: '혼합물 광석 대마왕',
    title: '1단원 던전 보스',
    image: 'images/textbook/u1_mineral_ore.webp',
  },
  {
    name: '초대형 기상 이변 드래곤',
    title: '2단원 던전 보스',
    image: 'images/textbook/u2_sat_mixed.webp',
  },
  {
    name: '극한 단열 폭주 코어',
    title: '3단원 최종 보스',
    image: 'images/textbook/u3_fusion_insulator.webp',
  },
];

const TRAIT_META: Record<MonsterTraitId, string> = {
  armored: '강철 외피 (일반피해 -25%)',
  enrage: '광폭화 (HP 50%↓ 공격력 +35%)',
  venom: '맹독 송곳니 (반격 시 중독)',
};

function createMonster(floor: number, isBoss: boolean, progressRatio = 0): DungeonMonster {
  const threat = getDungeonThreatTier(floor, progressRatio);
  const scale = 1 + (floor - 1) * 0.36 + progressRatio * 0.55;
  const assignTrait =
    isBoss || threat.level >= 3 || (threat.level === 2 && Math.random() < 0.55);
  const trait: MonsterTraitId | undefined = assignTrait
    ? (['armored', 'enrage', 'venom'] as MonsterTraitId[])[Math.floor(Math.random() * 3)]
    : undefined;

  if (isBoss) {
    const tmpl = BOSS_TEMPLATES[(floor - 1) % BOSS_TEMPLATES.length];
    const maxHp = Math.round(96 * scale);
    return {
      name: tmpl.name,
      title: `B${floor}F · ${tmpl.title}`,
      image: tmpl.image,
      hp: maxHp,
      maxHp,
      atk: Math.round(16 * scale),
      expReward: Math.round(58 * scale),
      goldReward: Math.round(165 * threat.rewardMult),
      isBoss: true,
      stunnedTurns: 0,
      trait,
      traitLabel: trait ? TRAIT_META[trait] : undefined,
    };
  }
  const tmpl = MONSTER_TEMPLATES[Math.floor(Math.random() * MONSTER_TEMPLATES.length)];
  const maxHp = Math.round(tmpl.baseHp * scale);
  return {
    name: tmpl.name,
    title: `B${floor}F · ${tmpl.title}`,
    image: tmpl.image,
    hp: maxHp,
    maxHp,
    atk: Math.round(tmpl.baseAtk * scale),
    expReward: Math.round(28 * scale),
    goldReward: Math.round(68 * threat.rewardMult),
    isBoss: false,
    stunnedTurns: 0,
    trait,
    traitLabel: trait ? TRAIT_META[trait] : undefined,
  };
}

export function generateFloorRooms(floor: number, progressRatio = 0): DungeonRoom[] {
  const isBossFloor = floor % 2 === 0; // Boss every 2nd floor so students meet bosses frequently!
  return [
    {
      roomIndex: 0,
      kind: 'battle',
      label: '몬스터 방',
      cleared: false,
      monster: createMonster(floor, false, progressRatio),
    },
    {
      roomIndex: 1,
      kind: 'treasure',
      label: '보물 방',
      cleared: false,
      chestOpened: false,
    },
    {
      roomIndex: 2,
      kind: 'battle',
      label: '정예 전투',
      cleared: false,
      monster: createMonster(floor, false, Math.min(1, progressRatio + 0.15)),
    },
    {
      roomIndex: 3,
      kind: 'camp',
      label: '캠프 · 상점',
      cleared: true,
      campUsed: false,
    },
    isBossFloor
      ? {
          roomIndex: 4,
          kind: 'boss',
          label: '보스방',
          cleared: false,
          monster: createMonster(floor, true, Math.min(1, progressRatio + 0.2)),
        }
      : {
          roomIndex: 4,
          kind: 'stairs',
          label: '하강 계단',
          cleared: true,
        },
  ];
}

export function createInitialDungeonState(heroClass: HeroClassId): DungeonState {
  const cls = HERO_CLASSES[heroClass];
  return {
    heroClass,
    floor: 1,
    roomIndex: 0,
    rooms: generateFloorRooms(1),
    level: 1,
    exp: 0,
    expToNext: 50,
    hp: cls.maxHp,
    maxHp: cls.maxHp,
    atk: cls.baseAtk,
    def: cls.baseDef,
    energy: cls.startEnergy,
    gold: 80,
    streak: 0,
    maxStreak: 0,
    correctCount: 0,
    wrongCount: 0,
    focusedCount: 0,
    monstersDefeated: 0,
    bossesDefeated: 0,
    chestsOpened: 0,
    inventory: [
      { uid: 'init-potion', itemId: 'hp_potion' },
      { uid: 'init-antidote', itemId: 'antidote' },
    ],
    debuff: null,
    shieldBuffTurns: 0,
    atkBuffTurns: 0,
    logs: [`[${cls.name}] 직업을 선택해 지하 1층 던전에 진입했습니다! 문제를 풀어 에너지를 모으세요!`],
  };
}

export function applyExpAndLevelUp(
  state: DungeonState,
  gainedExp: number
): { next: DungeonState; leveledUp: boolean } {
  let exp = state.exp + gainedExp;
  let level = state.level;
  let expToNext = state.expToNext;
  let maxHp = state.maxHp;
  let hp = state.hp;
  let atk = state.atk;
  let def = state.def;
  let leveledUp = false;

  while (exp >= expToNext) {
    exp -= expToNext;
    level += 1;
    expToNext = Math.round(expToNext * 1.35);
    maxHp += 16;
    hp = Math.min(maxHp, hp + 28);
    atk += 4;
    def += 1;
    leveledUp = true;
  }

  return {
    leveledUp,
    next: {
      ...state,
      level,
      exp,
      expToNext,
      maxHp,
      hp,
      atk,
      def,
    },
  };
}

export function computeDungeonScore(state: DungeonState): number {
  return (
    state.gold +
    state.floor * 180 +
    state.level * 140 +
    state.monstersDefeated * 65 +
    state.bossesDefeated * 260 +
    state.chestsOpened * 70
  );
}

export interface DungeonQuizResult {
  isCorrect: boolean;
  newStreak: number;
  energyGain: number;
  goldGain: number;
  expGain: number;
  bonusItem: DungeonItemDef | null;
  hpLoss: number;
  appliedDebuff: ActiveDebuff | null;
  headline: string;
  detail: string;
  nextState: DungeonState;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function evaluateDungeonQuizAnswer(params: {
  state: DungeonState;
  question: Question;
  response: string | number | null;
  elapsedSeconds: number;
  progressRatio?: number;
}): DungeonQuizResult {
  const { state, question, response, elapsedSeconds, progressRatio = 0 } = params;
  const threat = getDungeonThreatTier(state.floor, progressRatio);
  const wasFocused = elapsedSeconds >= (question.type === 'descriptive' ? 7 : 4);
  const cls = HERO_CLASSES[state.heroClass];

  let isCorrect = false;
  if (question.type === 'multiple_choice' || question.type === 'true_false') {
    isCorrect = typeof response === 'number' && response === question.answer;
  } else if (question.type === 'short_answer') {
    const norm = String(response ?? '')
      .trim()
      .replace(/\s+/g, '')
      .toLowerCase();
    const accepted = (question.acceptedAnswers ?? []).map((a) =>
      a.trim().replace(/\s+/g, '').toLowerCase()
    );
    isCorrect = norm.length > 0 && accepted.includes(norm);
  } else {
    const text = String(response ?? '').trim();
    if (!detectNonsenseSubjective(text, 'descriptive', question.prompt)) {
      const auto = gradeDescriptiveByKeywords(question, text);
      if (auto.earnedPoints >= question.points * 0.5) {
        isCorrect = true;
      }
    }
  }

  if (isCorrect) {
    const newStreak = state.streak + 1;
    const mageBonus = cls.id === 'mage' ? 1 : 0;
    const energyGain =
      (newStreak === 1 ? 3 : newStreak === 2 ? 4 : newStreak === 3 ? 5 : newStreak === 4 ? 6 : 7) +
      mageBonus;
    const goldGain = Math.round(
      ((newStreak === 1
        ? 45
        : newStreak === 2
          ? 95
          : newStreak === 3
            ? 160
            : newStreak === 4
              ? 240
              : 340) +
        (wasFocused ? 15 : 0)) *
        threat.rewardMult
    );
    const expGain = 15 + newStreak * 4;

    let bonusItem: DungeonItemDef | null = null;
    if (newStreak >= 5) {
      bonusItem = DUNGEON_ITEMS.legend_crown;
    } else if (newStreak >= 3) {
      bonusItem = DUNGEON_ITEMS[pickRandom<DungeonItemId>(['thermal_bomb', 'energy_crystal', 'atk_relic', 'armor_relic'])];
    }

    const nextInv = bonusItem
      ? [
          ...state.inventory,
          { uid: `qdrop-${Date.now()}-${Math.floor(Math.random() * 999)}`, itemId: bonusItem.id },
        ]
      : state.inventory;

    const logLine =
      newStreak >= 2
        ? `${newStreak}연속 정답! 에너지 +${energyGain} · +${goldGain}G${
            bonusItem ? ` · [${bonusItem.name}] 획득!` : ''
          }`
        : `정답! 에너지 +${energyGain} · +${goldGain}G 충전`;

    const baseNext: DungeonState = {
      ...state,
      energy: state.energy + energyGain,
      gold: state.gold + goldGain,
      streak: newStreak,
      maxStreak: Math.max(state.maxStreak, newStreak),
      correctCount: state.correctCount + 1,
      focusedCount: state.focusedCount + (wasFocused ? 1 : 0),
      inventory: nextInv,
      logs: [logLine, ...state.logs].slice(0, 8),
    };

    const { next: leveledState, leveledUp } = applyExpAndLevelUp(baseNext, expGain);

    return {
      isCorrect: true,
      newStreak,
      energyGain,
      goldGain,
      expGain,
      bonusItem,
      hpLoss: 0,
      appliedDebuff: null,
      headline:
        newStreak >= 3
          ? `${newStreak}연속 대성공! 보너스 폭주!`
          : newStreak === 2
            ? '2연속 정답 보너스!'
            : '정답! 던전 에너지 충전!',
      detail: `${leveledUp ? 'LEVEL UP! ' : ''}에너지 +${energyGain}, 골드 +${goldGain}G, 경험치 +${expGain} EXP를 획득했습니다!`,
      nextState: leveledState,
    };
  }

  // WRONG -> HP LOSS + POSSIBLE DEBUFF (escalates with Dungeon Threat Tier!)
  const knightFactor = cls.id === 'knight' ? 0.75 : 1;
  const rawDmg = Math.round((threat.quizMissBaseDmg + state.floor * 2) * knightFactor);
  const nextHp = Math.max(1, state.hp - rawDmg);
  const rollDebuff = Math.random() < threat.quizDebuffChance;
  let appliedDebuff: ActiveDebuff | null = null;
  if (rollDebuff) {
    const dk = pickRandom<DebuffKind>(['weak', 'poison', 'fragile']);
    appliedDebuff = { ...DEBUFF_CATALOG[dk], turnsLeft: threat.debuffTurns };
  }

  const penaltyText = appliedDebuff
    ? `HP -${rawDmg} 및 [${appliedDebuff.name}] 디버프 발동! (${appliedDebuff.description})`
    : `HP -${rawDmg} 피해를 입었습니다!`;

  const nextState: DungeonState = {
    ...state,
    hp: nextHp,
    streak: 0,
    wrongCount: state.wrongCount + 1,
    debuff: appliedDebuff ?? state.debuff,
    logs: [`오답 페널티 · ${penaltyText}`, ...state.logs].slice(0, 8),
  };

  return {
    isCorrect: false,
    newStreak: 0,
    energyGain: 0,
    goldGain: 0,
    expGain: 0,
    bonusItem: null,
    hpLoss: rawDmg,
    appliedDebuff,
    headline: '오답! 던전의 반격을 받았습니다!',
    detail: penaltyText,
    nextState,
  };
}

export function getDungeonRankGrade(score: number): {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  subtitle: string;
  medalImage: string;
  gradient: string;
} {
  if (score >= 2200) {
    return {
      grade: 'S',
      title: '전설의 심연 던전 마스터',
      subtitle: '강력한 몬스터와 보스를 모두 격파한 최고의 과학 용사입니다!',
      medalImage: 'images/kenney/medal_1.png',
      gradient: 'from-amber-400 via-orange-500 to-rose-600',
    };
  }
  if (score >= 1350) {
    return {
      grade: 'A',
      title: '정예 과학 던전 탐험가',
      subtitle: '지혜로운 에너지 관리와 레벨업으로 깊은 층까지 정복했습니다!',
      medalImage: 'images/kenney/medal_9.png',
      gradient: 'from-violet-600 via-purple-600 to-fuchsia-600',
    };
  }
  if (score >= 750) {
    return {
      grade: 'B',
      title: '용감한 실험실 모험가',
      subtitle: '아이템과 스킬을 활용해 끝까지 던전 탐험을 완주했습니다!',
      medalImage: 'images/kenney/medal_5.png',
      gradient: 'from-sky-500 via-blue-600 to-indigo-600',
    };
  }
  return {
    grade: 'C',
    title: '새싹 던전 도전자',
    subtitle: '첫 던전 탐험을 무사히 마쳤습니다! 다음엔 연속 정답으로 더 깊이 내려가 보세요!',
    medalImage: 'images/kenney/medal_3.png',
    gradient: 'from-emerald-500 via-teal-600 to-cyan-600',
  };
}

export interface CombatPreview {
  normalMinDmg: number;
  normalCritDmg: number;
  skillDmg: number; // 0 for alchemist
  skillHeal: number; // 38 for alchemist, 0 otherwise
  expectedCounterDmg: number; // 0 if monster stunned or no active monster
  isEnraged: boolean;
  isArmored: boolean;
  hasVenomRisk: boolean;
}

export function computeCombatPreview(state: DungeonState): CombatPreview {
  const cls = HERO_CLASSES[state.heroClass];
  const room = state.rooms[state.roomIndex];
  const monster = room?.monster;

  const weakMult = state.debuff?.kind === 'weak' ? 0.7 : 1;
  const buffMult = state.atkBuffTurns > 0 ? 1.35 : 1;
  const isArmored = Boolean(monster?.trait === 'armored');
  const armorMult = isArmored ? 0.75 : 1;

  const normalMinDmg = Math.max(8, Math.round(state.atk * weakMult * buffMult * armorMult));
  const normalCritDmg = Math.max(8, Math.round(state.atk * weakMult * buffMult * armorMult * 1.55));
  const skillMult =
    cls.id === 'knight' ? 2.0 : cls.id === 'mage' ? 2.5 : cls.id === 'ranger' ? 2.4 : 0;
  const skillDmg =
    cls.id === 'alchemist' ? 0 : Math.max(8, Math.round(state.atk * weakMult * buffMult * skillMult));
  const skillHeal = cls.id === 'alchemist' ? 38 : 0;
  const isEnraged = Boolean(
    monster && monster.trait === 'enrage' && monster.hp <= monster.maxHp * 0.5
  );

  if (!monster || monster.hp <= 0 || room?.cleared || monster.stunnedTurns > 0) {
    return {
      normalMinDmg,
      normalCritDmg,
      skillDmg,
      skillHeal,
      expectedCounterDmg: 0,
      isEnraged,
      isArmored,
      hasVenomRisk: false,
    };
  }

  const fragileMult = state.debuff?.kind === 'fragile' ? 1.4 : 1;
  const shieldMult = state.shieldBuffTurns > 0 ? 0.5 : 1;
  const enrageMult = isEnraged ? 1.35 : 1;
  const expectedCounterDmg = Math.max(
    3,
    Math.round((monster.atk * enrageMult - state.def) * fragileMult * shieldMult)
  );

  return {
    normalMinDmg,
    normalCritDmg,
    skillDmg,
    skillHeal,
    expectedCounterDmg,
    isEnraged,
    isArmored,
    hasVenomRisk: monster.trait === 'venom',
  };
}
