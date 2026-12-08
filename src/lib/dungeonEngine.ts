import { evaluateShortAnswer, gradeDescriptiveByKeywords } from './grading';
import { detectNonsenseSubjective } from './integrityMonitor';
import type { Question, SavedHeroProfile } from '../types';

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
  skillTag: string;
  skillDesc: string;
  skillEffects: string[];
  skillIcon: string;
}

export const HERO_CLASSES: Record<HeroClassId, HeroClassDef> = {
  knight: {
    id: 'knight',
    name: '열화상 나이트',
    roleTag: '방어 · 생존 특화',
    image: 'images/heroes/hero_knight.png',
    badgeIcon: 'images/kenney/icon_shield.png',
    accentGradient: 'from-amber-500 via-orange-600 to-rose-600',
    maxHp: 130,
    baseAtk: 18,
    baseDef: 6,
    startEnergy: 4,
    passiveDesc: '오답·함정 피해 25% 자동 경감',
    skillName: '열방패 강타',
    skillCost: 3,
    skillTag: '강타 + 광역 충격파 + 방어막',
    skillDesc: '강력한 ×2.0 타격 + 다수 적 충격파 + 2턴 단열 방어막!',
    skillEffects: [
      '⚔️ 선택한 적에게 ×2.0 강력한 열방패 강타',
      '💥 적이 여럿이면 다른 적에게 45% 충격파 광역 피해',
      '🛡️ 2턴간 받는 모든 피해 50% 감소 단열 방어막 발동',
    ],
    skillIcon: 'images/dungeon/skill_knight_shield.png',
  },
  mage: {
    id: 'mage',
    name: '기상 아크메이지',
    roleTag: '고화력 · 광역 마법',
    image: 'images/heroes/hero_mage.png',
    badgeIcon: 'images/kenney/diamond_purple.png',
    accentGradient: 'from-violet-600 via-purple-600 to-fuchsia-600',
    maxHp: 95,
    baseAtk: 24,
    baseDef: 3,
    startEnergy: 5,
    passiveDesc: '문제 정답마다 에너지 +1 추가 충전!',
    skillName: '태풍 번개 폭풍',
    skillCost: 3,
    skillTag: '전체 광역 + 기절',
    skillDesc: '모든 적에게 ×2.5 번개 폭격 + 적 전체 1턴 기절!',
    skillEffects: [
      '⚡ 방어 무시 ×2.5 번개 폭격 (모든 적 동시 광역 타격)',
      '💫 적중한 모든 적 1턴 기절 — 다음 턴 반격 완전 차단',
    ],
    skillIcon: 'images/dungeon/skill_mage_storm.png',
  },
  ranger: {
    id: 'ranger',
    name: '혼합물 레인저',
    roleTag: '연속 치명타 · 연쇄 사냥',
    image: 'images/heroes/hero_ranger.png',
    badgeIcon: 'images/kenney/gem_green.png',
    accentGradient: 'from-emerald-500 via-teal-600 to-cyan-600',
    maxHp: 105,
    baseAtk: 21,
    baseDef: 4,
    startEnergy: 4,
    passiveDesc: '치명타 35% + 처치/상자 골드 +30%',
    skillName: '정밀 분리 연사',
    skillCost: 2,
    skillTag: '2연속 치명타 + 연쇄 사격',
    skillDesc: '고치명타 2연속 사격! 첫 발로 처치 시 다음 적 자동 추격!',
    skillEffects: [
      '🏹 빠른 2연속 정밀 사격 (매 타격 높은 치명타 확률 55%+)',
      '🎯 첫 발로 적 처치 시 두 번째 화살이 다음 적에게 자동 연쇄',
    ],
    skillIcon: 'images/dungeon/skill_ranger_arrows.png',
  },
  alchemist: {
    id: 'alchemist',
    name: '연금 힐러',
    roleTag: '대량 회복 · 디버프 정화',
    image: 'images/heroes/hero_alchemist.png',
    badgeIcon: 'images/kenney/icon_flask.png',
    accentGradient: 'from-sky-500 via-blue-600 to-indigo-600',
    maxHp: 115,
    baseAtk: 17,
    baseDef: 5,
    startEnergy: 4,
    passiveDesc: '다음 층 하강 시 체력 +15 자동 회복',
    skillName: '정화의 영약',
    skillCost: 2,
    skillTag: '대량 회복 + 정화 + 공업',
    skillDesc: 'HP +38 즉시 회복 + 모든 디버프 해제 + 2턴 공격 강화!',
    skillEffects: [
      '💚 즉시 체력 +38 대량 회복 및 중독/약화 디버프 완전 해제',
      '✨ 2턴간 일반 공격 피해 +35% 강화 버프 부여',
    ],
    skillIcon: 'images/dungeon/skill_alchemist_elixir.png',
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

export type DungeonRoomKind = 'entrance' | 'battle' | 'treasure' | 'camp' | 'event' | 'boss' | 'stairs';

export type DungeonBoonId =
  | 'thermal_overdrive'
  | 'multi_insulation'
  | 'solar_capacitor'
  | 'magnet_looter'
  | 'auto_filter'
  | 'typhoon_mastery'
  | 'optical_crit_lens'
  | 'cryo_barrier'
  | 'fusion_awakening';

export interface DungeonBoonDef {
  id: DungeonBoonId;
  name: string;
  rarity: 'common' | 'rare' | 'legendary';
  rarityLabel: string;
  description: string;
  icon: string;
}

export const DUNGEON_BOONS: Record<DungeonBoonId, DungeonBoonDef> = {
  thermal_overdrive: {
    id: 'thermal_overdrive',
    name: '열전도 과부하',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '영구 공격력 +6 · 모든 공격 치명타 확률 +8%',
    icon: 'images/kenney/rpg_fire.png',
  },
  multi_insulation: {
    id: 'multi_insulation',
    name: '다중 단열 장갑',
    rarity: 'common',
    rarityLabel: '일반',
    description: '최대 HP +25 · 방어력 +2 · 즉시 HP +25 회복',
    icon: 'images/kenney/icon_shield.png',
  },
  solar_capacitor: {
    id: 'solar_capacitor',
    name: '태양광 축전기',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '문제 정답 시 에너지 +1 추가 충전 · 즉시 ⚡+3',
    icon: 'images/kenney/diamond_cyan.png',
  },
  magnet_looter: {
    id: 'magnet_looter',
    name: '자석 약탈자',
    rarity: 'common',
    rarityLabel: '일반',
    description: '전투/이벤트 골드 획득 +25% · 즉시 +100G',
    icon: 'images/kenney/coin_gold.png',
  },
  auto_filter: {
    id: 'auto_filter',
    name: '자동 정화 필터',
    rarity: 'common',
    rarityLabel: '일반',
    description: '몬스터 처치할 때마다 HP +14 자동 회복',
    icon: 'images/kenney/icon_flask.png',
  },
  typhoon_mastery: {
    id: 'typhoon_mastery',
    name: '태풍 스킬 증폭',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '직업 필살 스킬 피해량 +25% 증가!',
    icon: 'images/kenney/rpg_sword.png',
  },
  optical_crit_lens: {
    id: 'optical_crit_lens',
    name: '광학 치명타 렌즈',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '치명타 피해 배율이 ×1.55에서 ×1.85로 상승!',
    icon: 'images/kenney/diamond_purple.png',
  },
  cryo_barrier: {
    id: 'cryo_barrier',
    name: '절대영도 방벽',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '새로운 층에 진입할 때마다 단열 방어막 2턴 자동 발동',
    icon: 'images/kenney/gem_blue.png',
  },
  fusion_awakening: {
    id: 'fusion_awakening',
    name: '융합 과학 각성',
    rarity: 'legendary',
    rarityLabel: '전설',
    description: '영구 ATK +8 · DEF +3 · 최대 HP +30 · HP 전체 회복!',
    icon: 'images/kenney/icon_crown.png',
  },
};

export const DUNGEON_BOON_LIST: DungeonBoonDef[] = Object.values(DUNGEON_BOONS);

export type MonsterTraitId = 'armored' | 'enrage' | 'venom';
export type MonsterMasteryMode =
  | 'conquered_overwhelm'
  | 'hero_advantage'
  | 'power_scaled'
  | 'balanced';

export interface HeroPowerSnapshot {
  level: number;
  atk: number;
  def: number;
  maxHp: number;
  boonCount: number;
  previousBestFloor: number;
}

export interface DifficultyScaleResult {
  hpMult: number;
  atkMult: number;
  rewardMult: number;
  heroPower: number;
  dominanceRatio: number;
  masteryMode: MonsterMasteryMode;
  label: string;
  scalingFactor: number;
}

export const BASE_HERO_POWER = 205;

export function computeHeroPower(hero: Pick<HeroPowerSnapshot, 'level' | 'atk' | 'def' | 'maxHp' | 'boonCount'>): number {
  return Math.max(
    100,
    Math.round(
      hero.atk * 5 +
        hero.def * 7 +
        hero.maxHp * 0.65 +
        hero.boonCount * 32 +
        Math.max(0, hero.level - 1) * 14
    )
  );
}

export function getHeroPowerSnapshot(state: DungeonState): HeroPowerSnapshot {
  return {
    level: state.level,
    atk: state.atk,
    def: state.def,
    maxHp: state.maxHp,
    boonCount: state.boons.length,
    previousBestFloor: state.previousBestFloor,
  };
}

export function computeDynamicDifficultyScale(
  floor: number,
  progressRatio = 0,
  hero?: HeroPowerSnapshot
): DifficultyScaleResult {
  const heroPower = hero ? computeHeroPower(hero) : BASE_HERO_POWER;
  const expectedFloorPower = BASE_HERO_POWER * (1 + (floor - 1) * 0.38);
  const dominanceRatio = heroPower / expectedFloorPower;
  const classicScale = 1 + (floor - 1) * 0.34 + progressRatio * 0.42;

  const isConqueredFloor = Boolean(hero && hero.previousBestFloor > 0 && floor <= hero.previousBestFloor);
  if (isConqueredFloor) {
    const hpMult = classicScale * (dominanceRatio > 1.25 ? 0.92 : 1.0);
    const atkMult = classicScale * 0.9;
    const masteryMode: MonsterMasteryMode =
      dominanceRatio >= 1.2 ? 'conquered_overwhelm' : 'hero_advantage';
    return {
      hpMult,
      atkMult,
      rewardMult: 1.0,
      heroPower,
      dominanceRatio,
      masteryMode,
      label: masteryMode === 'conquered_overwhelm' ? '정복 구역 · 압도 돌파' : '정복 구역 · 성장 우위',
      scalingFactor: Number((hpMult / classicScale).toFixed(2)),
    };
  }

  let hpMult = classicScale;
  let atkMult = classicScale;
  let rewardMult = 1.0;
  let masteryMode: MonsterMasteryMode = 'balanced';
  let label = '표준 탐험 밸런스';

  if (dominanceRatio > 1.05) {
    const excess = dominanceRatio - 1.0;
    const hpPowerBoost = 1 + Math.pow(excess, 0.72) * 0.45;
    const atkPowerBoost = Math.min(2.1, 1 + Math.pow(excess, 0.68) * 0.28);
    hpMult = classicScale * hpPowerBoost;
    atkMult = classicScale * atkPowerBoost;
    rewardMult = 1 + Math.pow(excess, 0.7) * 0.35;
    if (dominanceRatio >= 1.45) {
      masteryMode = 'hero_advantage';
      label = '성장 우위 · 고보상';
    } else {
      masteryMode = 'power_scaled';
      label = '전투력 맞춤 강화';
    }
  } else if (dominanceRatio < 0.95) {
    const deficit = Math.max(0.84, dominanceRatio);
    hpMult = classicScale * deficit;
    atkMult = classicScale * Math.max(0.86, deficit);
    masteryMode = 'balanced';
    label = '성장 배려 완화';
  }

  return {
    hpMult,
    atkMult,
    rewardMult,
    heroPower,
    dominanceRatio,
    masteryMode,
    label,
    scalingFactor: Number((hpMult / classicScale).toFixed(2)),
  };
}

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
  masteryMode?: MonsterMasteryMode;
  scalingFactor?: number;
}

export interface DungeonRoom {
  roomIndex: number; // 0..4 per floor
  kind: DungeonRoomKind;
  label: string;
  cleared: boolean;
  monster?: DungeonMonster;
  monsters?: DungeonMonster[];
  chestOpened?: boolean;
  campUsed?: boolean;
  eventId?: string;
  eventResolved?: boolean;
}

export interface DungeonInventoryItem {
  uid: string;
  itemId: DungeonItemId;
}

export interface DungeonState {
  heroClass: HeroClassId;
  nickname: string;
  clearCount: number;
  previousBestFloor: number;
  boons: DungeonBoonId[];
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
    image: 'images/monsters/mon_mud_slime.png',
    baseHp: 38,
    baseAtk: 10,
  },
  {
    name: '철가루 자석 골렘',
    title: '1단원 정예 몬스터',
    image: 'images/monsters/mon_magnet_golem.png',
    baseHp: 44,
    baseAtk: 11,
  },
  {
    name: '기름 유출 크라켄',
    title: '1단원 정예 몬스터',
    image: 'images/monsters/mon_oil_kraken.png',
    baseHp: 46,
    baseAtk: 12,
  },
  {
    name: '빗방울 안개 유령',
    title: '2단원 하급 몬스터',
    image: 'images/monsters/mon_rain_ghost.png',
    baseHp: 42,
    baseAtk: 11,
  },
  {
    name: '폭우 먹구름 정령',
    title: '2단원 정예 몬스터',
    image: 'images/monsters/mon_storm_elemental.png',
    baseHp: 48,
    baseAtk: 12,
  },
  {
    name: '태풍 소용돌이 와이번',
    title: '2단원 정예 몬스터',
    image: 'images/monsters/mon_typhoon_wyvern.png',
    baseHp: 52,
    baseAtk: 13,
  },
  {
    name: '난로 열폭주 정령',
    title: '3단원 하급 몬스터',
    image: 'images/monsters/mon_stove_spirit.png',
    baseHp: 50,
    baseAtk: 13,
  },
  {
    name: '열화상 플라즈마 드론',
    title: '3단원 정예 몬스터',
    image: 'images/monsters/mon_plasma_drone.png',
    baseHp: 56,
    baseAtk: 14,
  },
];

const BOSS_TEMPLATES = [
  {
    name: '혼합물 광석 대마왕',
    title: '1단원 던전 보스',
    image: 'images/monsters/boss_mineral_lord.png',
  },
  {
    name: '초대형 기상 이변 드래곤',
    title: '2단원 던전 보스',
    image: 'images/monsters/boss_weather_dragon.png',
  },
  {
    name: '극한 단열 폭주 코어',
    title: '3단원 최종 보스',
    image: 'images/monsters/boss_thermal_core.png',
  },
];

const TRAIT_META: Record<MonsterTraitId, string> = {
  armored: '강철 외피 (일반피해 -25%)',
  enrage: '광폭화 (HP 50%↓ 공격력 +35%)',
  venom: '맹독 송곳니 (반격 시 중독)',
};

function createMonster(
  floor: number,
  isBoss: boolean,
  progressRatio = 0,
  hero?: HeroPowerSnapshot
): DungeonMonster {
  const threat = getDungeonThreatTier(floor, progressRatio);
  const diff = computeDynamicDifficultyScale(floor, progressRatio, hero);
  const assignTrait =
    diff.masteryMode === 'conquered_overwhelm' && !isBoss
      ? false
      : isBoss || threat.level >= 3 || (threat.level === 2 && Math.random() < 0.55);
  const trait: MonsterTraitId | undefined = assignTrait
    ? (['armored', 'enrage', 'venom'] as MonsterTraitId[])[Math.floor(Math.random() * 3)]
    : undefined;

  if (isBoss) {
    const tmpl = BOSS_TEMPLATES[(floor - 1) % BOSS_TEMPLATES.length];
    const maxHp = Math.round(96 * diff.hpMult);
    return {
      name: tmpl.name,
      title: `B${floor}F · ${tmpl.title}`,
      image: tmpl.image,
      hp: maxHp,
      maxHp,
      atk: Math.round(16 * diff.atkMult),
      expReward: Math.round(58 * diff.hpMult),
      goldReward: Math.round(165 * threat.rewardMult * diff.rewardMult),
      isBoss: true,
      stunnedTurns: 0,
      trait,
      traitLabel: trait ? TRAIT_META[trait] : undefined,
      masteryMode: diff.masteryMode,
      scalingFactor: diff.scalingFactor,
    };
  }
  const tmpl = MONSTER_TEMPLATES[Math.floor(Math.random() * MONSTER_TEMPLATES.length)];
  const maxHp = Math.round(tmpl.baseHp * diff.hpMult);
  return {
    name: tmpl.name,
    title: `B${floor}F · ${tmpl.title}`,
    image: tmpl.image,
    hp: maxHp,
    maxHp,
    atk: Math.round(tmpl.baseAtk * diff.atkMult),
    expReward: Math.round(28 * diff.hpMult),
    goldReward: Math.round(68 * threat.rewardMult * diff.rewardMult),
    isBoss: false,
    stunnedTurns: 0,
    trait,
    traitLabel: trait ? TRAIT_META[trait] : undefined,
    masteryMode: diff.masteryMode,
    scalingFactor: diff.scalingFactor,
  };
}

export function getRoomMonsters(room?: DungeonRoom): DungeonMonster[] {
  if (!room) return [];
  if (room.monsters && room.monsters.length > 0) return room.monsters;
  return room.monster ? [room.monster] : [];
}

function createMonsterGroup(
  floor: number,
  count: 2 | 3,
  progressRatio = 0,
  hero?: HeroPowerSnapshot
): DungeonMonster[] {
  const hpMult = count === 2 ? 0.66 : 0.54;
  const atkMult = count === 2 ? 0.82 : 0.74;
  const goldMult = count === 2 ? 0.68 : 0.52;
  const expMult = count === 2 ? 0.68 : 0.54;

  const idxs = MONSTER_TEMPLATES.map((_, i) => i);
  for (let i = idxs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [idxs[i], idxs[j]] = [idxs[j], idxs[i]];
  }

  return idxs.slice(0, count).map((tIdx) => {
    const base = createMonster(floor, false, progressRatio, hero);
    const tmpl = MONSTER_TEMPLATES[tIdx];
    const diff = computeDynamicDifficultyScale(floor, progressRatio, hero);
    const maxHp = Math.max(18, Math.round(tmpl.baseHp * diff.hpMult * hpMult));
    return {
      ...base,
      name: tmpl.name,
      title: `B${floor}F · ${tmpl.title}`,
      image: tmpl.image,
      hp: maxHp,
      maxHp,
      atk: Math.max(6, Math.round(tmpl.baseAtk * diff.atkMult * atkMult)),
      goldReward: Math.max(20, Math.round(base.goldReward * goldMult)),
      expReward: Math.max(10, Math.round(base.expReward * expMult)),
      trait: count === 3 ? undefined : base.trait,
      traitLabel: count === 3 ? undefined : base.traitLabel,
    };
  });
}

export function generateFloorRooms(
  floor: number,
  progressRatio = 0,
  hero?: HeroPowerSnapshot
): DungeonRoom[] {
  const isBossFloor = floor % 2 === 0; // Boss every 2nd floor so students meet bosses frequently!
  const room0Multi = floor >= 2 && Math.random() < 0.5;
  const room0Monsters = room0Multi
    ? createMonsterGroup(floor, 2, progressRatio, hero)
    : [createMonster(floor, false, progressRatio, hero)];
  const packCount: 2 | 3 = floor >= 3 ? 3 : 2;
  const room2Pack = createMonsterGroup(floor, packCount, Math.min(1, progressRatio + 0.15), hero);
  const bossMonster = createMonster(floor, true, Math.min(1, progressRatio + 0.2), hero);

  return [
    {
      roomIndex: 0,
      kind: 'battle',
      label: room0Multi ? `무리 전투 (${room0Monsters.length}마리)` : '몬스터 방',
      cleared: false,
      monster: room0Monsters[0],
      monsters: room0Monsters,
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
      label: `무리 전투 (${room2Pack.length}마리)`,
      cleared: false,
      monster: room2Pack[0],
      monsters: room2Pack,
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
          monster: bossMonster,
          monsters: [bossMonster],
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
  const initialHero: HeroPowerSnapshot = {
    level: 1,
    atk: cls.baseAtk,
    def: cls.baseDef,
    maxHp: cls.maxHp,
    boonCount: 0,
    previousBestFloor: 0,
  };
  return {
    heroClass,
    nickname: cls.name,
    clearCount: 0,
    previousBestFloor: 0,
    boons: [],
    floor: 1,
    roomIndex: 0,
    rooms: generateFloorRooms(1, 0, initialHero),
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
    isCorrect = evaluateShortAnswer(question, response).isCorrect;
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
    const boonEnergyBonus = state.boons.includes('solar_capacitor') ? 1 : 0;
    const energyGain =
      (newStreak === 1 ? 3 : newStreak === 2 ? 4 : newStreak === 3 ? 5 : newStreak === 4 ? 6 : 7) +
      mageBonus +
      boonEnergyBonus;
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
  skillSplashDmg: number; // AoE / splash damage on secondary enemies
  skillHeal: number; // 38 for alchemist, 0 otherwise
  expectedCounterDmg: number; // combined counter dmg from alive non-stunned enemies
  isEnraged: boolean;
  isArmored: boolean;
  hasVenomRisk: boolean;
  heroPower: number;
  overwhelmBonusPct: number;
  canOverwhelmSkip: boolean;
  aliveEnemyCount: number;
}

export function computeCombatPreview(state: DungeonState, targetIdx = 0): CombatPreview {
  const cls = HERO_CLASSES[state.heroClass];
  const room = state.rooms[state.roomIndex];
  const roomMonsters = getRoomMonsters(room);
  const aliveMonsters = roomMonsters.filter((m) => m.hp > 0);
  const chosenRaw = roomMonsters[targetIdx];
  const monster = (chosenRaw && chosenRaw.hp > 0 ? chosenRaw : aliveMonsters[0]) ?? room?.monster;
  const heroPower = computeHeroPower(getHeroPowerSnapshot(state));

  const weakMult = state.debuff?.kind === 'weak' ? 0.7 : 1;
  const buffMult = state.atkBuffTurns > 0 ? 1.35 : 1;
  const isArmored = Boolean(monster?.trait === 'armored');
  const armorMult = isArmored ? 0.75 : 1;
  const overwhelmBonusMult =
    monster?.masteryMode === 'conquered_overwhelm'
      ? 1.35
      : monster?.masteryMode === 'hero_advantage'
        ? 1.15
        : 1;
  const overwhelmBonusPct = Math.round((overwhelmBonusMult - 1) * 100);
  const canOverwhelmSkip = Boolean(
    aliveMonsters.length > 0 &&
      !room?.cleared &&
      aliveMonsters.every((m) => m.masteryMode === 'conquered_overwhelm')
  );

  const normalMinDmg = Math.max(
    8,
    Math.round(state.atk * weakMult * buffMult * armorMult * overwhelmBonusMult)
  );
  const critMult = state.boons.includes('optical_crit_lens') ? 1.85 : 1.55;
  const normalCritDmg = Math.max(
    8,
    Math.round(state.atk * weakMult * buffMult * armorMult * critMult * overwhelmBonusMult)
  );
  const skillMasteryMult = state.boons.includes('typhoon_mastery') ? 1.25 : 1;
  const skillMult =
    cls.id === 'knight' ? 2.0 : cls.id === 'mage' ? 2.5 : cls.id === 'ranger' ? 2.4 : 0;
  const skillDmg =
    cls.id === 'alchemist'
      ? 0
      : Math.max(
          8,
          Math.round(state.atk * weakMult * buffMult * skillMult * skillMasteryMult * overwhelmBonusMult)
        );
  const skillSplashDmg =
    cls.id === 'mage' ? skillDmg : cls.id === 'knight' ? Math.max(6, Math.round(skillDmg * 0.45)) : 0;
  const skillHeal = cls.id === 'alchemist' ? 38 : 0;
  const isEnraged = Boolean(
    monster && monster.trait === 'enrage' && monster.hp <= monster.maxHp * 0.5
  );

  if (aliveMonsters.length === 0 || room?.cleared) {
    return {
      normalMinDmg,
      normalCritDmg,
      skillDmg,
      skillSplashDmg,
      skillHeal,
      expectedCounterDmg: 0,
      isEnraged,
      isArmored,
      hasVenomRisk: false,
      heroPower,
      overwhelmBonusPct,
      canOverwhelmSkip: false,
      aliveEnemyCount: 0,
    };
  }

  const fragileMult = state.debuff?.kind === 'fragile' ? 1.4 : 1;
  const shieldMult = state.shieldBuffTurns > 0 ? 0.5 : 1;
  const packCoordMult = aliveMonsters.length >= 2 ? 0.72 : 1.0;

  let expectedCounterDmg = 0;
  let hasVenomRisk = false;
  for (const m of aliveMonsters) {
    if (m.stunnedTurns > 0) continue;
    const mEnrage = m.trait === 'enrage' && m.hp <= m.maxHp * 0.5 ? 1.35 : 1;
    const mOverwhelmDef = m.masteryMode === 'conquered_overwhelm' ? 0.65 : 1;
    const singleHit = Math.max(
      m.masteryMode === 'conquered_overwhelm' ? 2 : 3,
      Math.round((m.atk * mEnrage * packCoordMult - state.def) * fragileMult * shieldMult * mOverwhelmDef)
    );
    expectedCounterDmg += singleHit;
    if (m.trait === 'venom') hasVenomRisk = true;
  }

  return {
    normalMinDmg,
    normalCritDmg,
    skillDmg,
    skillSplashDmg,
    skillHeal,
    expectedCounterDmg,
    isEnraged,
    isArmored,
    hasVenomRisk,
    heroPower,
    overwhelmBonusPct,
    canOverwhelmSkip,
    aliveEnemyCount: aliveMonsters.length,
  };
}

/* ============================
 * ROGUELIKE BOON DRAFTS, EVENTS & BRANCHING DOORS
 * ============================ */

export function rollBoonDraft(owned: DungeonBoonId[]): DungeonBoonDef[] {
  const unowned = DUNGEON_BOON_LIST.filter((b) => !owned.includes(b.id));
  const pool = unowned.length >= 3 ? [...unowned] : [...DUNGEON_BOON_LIST];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

export function applyBoonToState(state: DungeonState, boonId: DungeonBoonId): DungeonState {
  const def = DUNGEON_BOONS[boonId];
  const nextBoons = state.boons.includes(boonId) ? state.boons : [...state.boons, boonId];
  let next: DungeonState = {
    ...state,
    boons: nextBoons,
    logs: [`[축복 획득: ${def.name}] ${def.description}`, ...state.logs].slice(0, 8),
  };
  if (boonId === 'thermal_overdrive') {
    next = { ...next, atk: next.atk + 6 };
  } else if (boonId === 'multi_insulation') {
    const mhp = next.maxHp + 25;
    next = { ...next, maxHp: mhp, hp: Math.min(mhp, next.hp + 25), def: next.def + 2 };
  } else if (boonId === 'solar_capacitor') {
    next = { ...next, energy: next.energy + 3 };
  } else if (boonId === 'magnet_looter') {
    next = { ...next, gold: next.gold + 100 };
  } else if (boonId === 'fusion_awakening') {
    const mhp = next.maxHp + 30;
    next = { ...next, atk: next.atk + 8, def: next.def + 3, maxHp: mhp, hp: mhp };
  }
  return next;
}

export interface DungeonEventChoice {
  label: string;
  hint: string;
  riskTag: string;
}

export interface DungeonEventDef {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  choices: DungeonEventChoice[];
}

export const DUNGEON_EVENTS: DungeonEventDef[] = [
  {
    id: 'alchemy_altar',
    title: '고대 연금술 제단',
    subtitle: '붉게 빛나는 실험 제단이 체력을 바치면 영구 공격력을 부여하겠다고 속삭입니다.',
    image: 'images/textbook/u1_saltern.webp',
    choices: [
      { label: '체력을 바쳐 힘 각성', hint: 'HP -15 → 영구 ATK +7', riskTag: '하이리스크' },
      { label: '정화수로 안전 휴식', hint: 'HP +25 안전 회복', riskTag: '안전' },
    ],
  },
  {
    id: 'thermal_vault',
    title: '미지의 열화상 금고',
    subtitle: '잠긴 단열 금고 안에서 강력한 유물 신호가 감지됩니다. 함정이 있을 수도 있습니다.',
    image: 'images/textbook/u3_thermal_camera.webp',
    choices: [
      { label: '금고 강제 해체 시도', hint: '55% 레어/전설 유물 · 45% 함정 -16 HP', riskTag: '도박' },
      { label: '주변 보석만 챙기기', hint: '안전하게 +85G 획득', riskTag: '안전' },
    ],
  },
  {
    id: 'overloaded_generator',
    title: '과부하 태양열 발전기',
    subtitle: '불꽃이 튀는 복사열 발전기에서 넘치는 에너지를 흡수할 수 있습니다.',
    image: 'images/textbook/u3_rad_sun_plate.webp',
    choices: [
      { label: '최대 출력 에너지 흡수', hint: '⚡+5 충전 · 40% [중독] 위험', riskTag: '위험' },
      { label: '안정 전압만 충전', hint: '안전하게 ⚡+2 충전', riskTag: '안전' },
    ],
  },
  {
    id: 'wandering_merchant',
    title: '수상한 떠돌이 상인',
    subtitle: '지하 상인이 65G만 내면 비밀 유물 주머니를 하나 열어보라고 제안합니다.',
    image: 'images/textbook/u1_mineral_ore.webp',
    choices: [
      { label: '65G로 비밀 유물 뽑기', hint: '65G 소모 → 랜덤 유물/포션 획득', riskTag: '거래' },
      { label: '정중히 거절하고 탐구', hint: '골드 소모 없이 +20 EXP 획득', riskTag: '무료' },
    ],
  },
  {
    id: 'insulation_vein',
    title: '단열 결정 광맥',
    subtitle: '반짝이는 융합 단열 결정들이 동굴 벽면에 박혀 있습니다.',
    image: 'images/textbook/u3_fusion_insulator.webp',
    choices: [
      { label: '단열 갑옷 보강하기', hint: '영구 DEF +2 · 최대 HP +15', riskTag: '방어' },
      { label: '결정 채굴해 판매하기', hint: '즉시 +120G 획득', riskTag: '재화' },
    ],
  },
  {
    id: 'typhoon_shrine',
    title: '태풍의 눈 제단',
    subtitle: '고요한 소용돌이 중심에서 기상 에너지가 회오리치고 있습니다.',
    image: 'images/textbook/u2_sat_mixed.webp',
    choices: [
      { label: '기상 방벽 축복 받기', hint: '디버프 정화 + 단열 방어막 2턴', riskTag: '정화' },
      { label: '기상 데이터 기록하기', hint: '즉시 +45 EXP 획득', riskTag: '성장' },
    ],
  },
];

export function pickRandomDungeonEvent(floor: number): DungeonEventDef {
  const offset = (floor + Math.floor(Math.random() * DUNGEON_EVENTS.length)) % DUNGEON_EVENTS.length;
  return DUNGEON_EVENTS[offset];
}

export function applyDungeonEventChoice(
  state: DungeonState,
  eventId: string,
  choiceIndex: number
): { nextState: DungeonState; outcomeText: string; tone: 'loot' | 'heal' | 'danger' } {
  const updatedRooms = state.rooms.map((r, idx) =>
    idx === state.roomIndex ? { ...r, cleared: true, eventResolved: true } : r
  );
  const base: DungeonState = { ...state, rooms: updatedRooms };

  if (eventId === 'alchemy_altar') {
    if (choiceIndex === 0) {
      const nextHp = Math.max(1, base.hp - 15);
      const next: DungeonState = {
        ...base,
        hp: nextHp,
        atk: base.atk + 7,
        logs: ['[연금술 제단] HP -15 바치고 영구 ATK +7 각성!', ...base.logs].slice(0, 8),
      };
      return { nextState: next, outcomeText: '연금술 각성! 영구 ATK +7 (HP -15)', tone: 'loot' };
    }
    const nextHp = Math.min(base.maxHp, base.hp + 25);
    return {
      nextState: {
        ...base,
        hp: nextHp,
        logs: ['[연금술 제단] 정화수로 HP +25 안전 회복!', ...base.logs].slice(0, 8),
      },
      outcomeText: '정화수로 HP +25 회복!',
      tone: 'heal',
    };
  }

  if (eventId === 'thermal_vault') {
    if (choiceIndex === 0) {
      if (Math.random() < 0.55) {
        const pool: DungeonItemId[] = ['thermal_bomb', 'atk_relic', 'armor_relic', 'legend_crown'];
        const item = DUNGEON_ITEMS[pool[Math.floor(Math.random() * pool.length)]];
        return {
          nextState: {
            ...base,
            inventory: [
              ...base.inventory,
              { uid: `ev-${Date.now()}-${Math.floor(Math.random() * 999)}`, itemId: item.id },
            ],
            logs: [`[열화상 금고] 성공! [${item.name}] 획득!`, ...base.logs].slice(0, 8),
          },
          outcomeText: `금고 해제 성공! [${item.name}] 획득!`,
          tone: 'loot',
        };
      }
      const nextHp = Math.max(1, base.hp - 16);
      return {
        nextState: {
          ...base,
          hp: nextHp,
          logs: ['[열화상 금고] 함정 작동! HP -16 피해!', ...base.logs].slice(0, 8),
        },
        outcomeText: '금고 함정 발동! HP -16 피해!',
        tone: 'danger',
      };
    }
    const goldGain = Math.round(85 * (base.boons.includes('magnet_looter') ? 1.25 : 1));
    return {
      nextState: {
        ...base,
        gold: base.gold + goldGain,
        logs: [`[열화상 금고] 안전하게 +${goldGain}G 획득!`, ...base.logs].slice(0, 8),
      },
      outcomeText: `안전 채굴! +${goldGain}G 획득!`,
      tone: 'loot',
    };
  }

  if (eventId === 'overloaded_generator') {
    if (choiceIndex === 0) {
      const poisoned = Math.random() < 0.4;
      return {
        nextState: {
          ...base,
          energy: base.energy + 5,
          debuff: poisoned ? { ...DEBUFF_CATALOG.poison, turnsLeft: 2 } : base.debuff,
          logs: [
            `[발전기] ⚡+5 대량 충전!${poisoned ? ' (과부하 중독 발동!)' : ''}`,
            ...base.logs,
          ].slice(0, 8),
        },
        outcomeText: poisoned ? '⚡+5 충전! (단, 중독 디버프 2턴!)' : '최대 출력 ⚡+5 완벽 충전!',
        tone: poisoned ? 'danger' : 'loot',
      };
    }
    return {
      nextState: {
        ...base,
        energy: base.energy + 2,
        logs: ['[발전기] 안정 전압으로 ⚡+2 충전!', ...base.logs].slice(0, 8),
      },
      outcomeText: '안정적으로 ⚡+2 충전!',
      tone: 'heal',
    };
  }

  if (eventId === 'wandering_merchant') {
    if (choiceIndex === 0) {
      if (base.gold < 65) {
        return {
          nextState: {
            ...base,
            logs: ['[떠돌이 상인] 골드가 부족해 그냥 지나쳤습니다.', ...base.logs].slice(0, 8),
          },
          outcomeText: '골드 부족(65G 필요) — 빈손으로 통과',
          tone: 'danger',
        };
      }
      const pool: DungeonItemId[] = ['energy_crystal', 'thermal_bomb', 'atk_relic', 'armor_relic'];
      const item = DUNGEON_ITEMS[pool[Math.floor(Math.random() * pool.length)]];
      return {
        nextState: {
          ...base,
          gold: base.gold - 65,
          inventory: [
            ...base.inventory,
            { uid: `merch-${Date.now()}-${Math.floor(Math.random() * 999)}`, itemId: item.id },
          ],
          logs: [`[떠돌이 상인] 65G로 [${item.name}] 획득!`, ...base.logs].slice(0, 8),
        },
        outcomeText: `비밀 주머니에서 [${item.name}] 획득!`,
        tone: 'loot',
      };
    }
    const { next } = applyExpAndLevelUp(base, 20);
    return {
      nextState: {
        ...next,
        logs: ['[떠돌이 상인] 대화로 +20 EXP 획득!', ...next.logs].slice(0, 8),
      },
      outcomeText: '+20 EXP 획득!',
      tone: 'heal',
    };
  }

  if (eventId === 'insulation_vein') {
    if (choiceIndex === 0) {
      const mhp = base.maxHp + 15;
      return {
        nextState: {
          ...base,
          def: base.def + 2,
          maxHp: mhp,
          hp: Math.min(mhp, base.hp + 15),
          logs: ['[단열 광맥] 영구 DEF +2 · 최대 HP +15 보강!', ...base.logs].slice(0, 8),
        },
        outcomeText: '영구 DEF +2 · 최대 HP +15!',
        tone: 'loot',
      };
    }
    const goldGain = Math.round(120 * (base.boons.includes('magnet_looter') ? 1.25 : 1));
    return {
      nextState: {
        ...base,
        gold: base.gold + goldGain,
        logs: [`[단열 광맥] 보석 채굴로 +${goldGain}G 획득!`, ...base.logs].slice(0, 8),
      },
      outcomeText: `+${goldGain}G 채굴 성공!`,
      tone: 'loot',
    };
  }

  // typhoon_shrine
  if (choiceIndex === 0) {
    return {
      nextState: {
        ...base,
        debuff: null,
        shieldBuffTurns: Math.max(base.shieldBuffTurns, 2),
        logs: ['[태풍의 눈 제단] 디버프 정화 + 단열 방어막 2턴 발동!', ...base.logs].slice(0, 8),
      },
      outcomeText: '디버프 완전 정화 + 방어막 2턴!',
      tone: 'heal',
    };
  }
  const { next } = applyExpAndLevelUp(base, 45);
  return {
    nextState: {
      ...next,
      logs: ['[태풍의 눈 제단] 기상 탐구로 +45 EXP 획득!', ...next.logs].slice(0, 8),
    },
    outcomeText: '+45 EXP 대폭 성장!',
    tone: 'loot',
  };
}

export interface DungeonDoorOption {
  id: string;
  kind: 'battle' | 'treasure' | 'camp' | 'event';
  title: string;
  subtitle: string;
  riskBadge: string;
  icon: string;
  room: DungeonRoom;
}

export function generateNextRoomChoices(
  floor: number,
  nextRoomIndex: number,
  progressRatio: number,
  hero?: HeroPowerSnapshot
): DungeonDoorOption[] {
  const spawnSwarm = nextRoomIndex >= 2 || floor >= 2;
  const swarmCount: 2 | 3 = floor >= 3 && nextRoomIndex >= 2 ? 3 : 2;
  const ev = pickRandomDungeonEvent(floor + nextRoomIndex);

  let battleDoor: DungeonDoorOption;
  if (spawnSwarm) {
    const pack = createMonsterGroup(floor, swarmCount, Math.min(1, progressRatio + 0.12), hero);
    battleDoor = {
      id: 'door-swarm',
      kind: 'battle',
      title: `무리 습격 방 (${pack.length}마리)`,
      subtitle: `${pack.map((m) => m.name).slice(0, 2).join(', ')}${pack.length > 2 ? ' 외 1' : ''} · 광역·연쇄 보상!`,
      riskBadge: `다수 전투 · ${pack.length}체`,
      icon: 'images/kenney/rpg_sword.png',
      room: {
        roomIndex: nextRoomIndex,
        kind: 'battle',
        label: `무리 전투 (${pack.length}마리)`,
        cleared: false,
        monster: pack[0],
        monsters: pack,
      },
    };
  } else {
    const eliteMon = createMonster(floor, false, Math.min(1, progressRatio + 0.18), hero);
    const scaledElite: DungeonMonster = {
      ...eliteMon,
      name: `정예 ${eliteMon.name}`,
      hp: Math.round(eliteMon.hp * 1.15),
      maxHp: Math.round(eliteMon.maxHp * 1.15),
      atk: eliteMon.atk,
      goldReward: Math.round(eliteMon.goldReward * 1.4),
      expReward: Math.round(eliteMon.expReward * 1.35),
    };
    battleDoor = {
      id: 'door-elite',
      kind: 'battle',
      title: '정예 몬스터 방',
      subtitle: `${scaledElite.name} 조우 · 골드/EXP 1.4배`,
      riskBadge: '전투 · 고보상',
      icon: 'images/kenney/rpg_sword.png',
      room: {
        roomIndex: nextRoomIndex,
        kind: 'battle',
        label: '정예 전투',
        cleared: false,
        monster: scaledElite,
        monsters: [scaledElite],
      },
    };
  }

  const eventDoor: DungeonDoorOption = {
    id: 'door-event',
    kind: 'event',
    title: '미지의 과학 사건방',
    subtitle: `${ev.title} — 위험과 보상의 선택지!`,
    riskBadge: '로그라이크 이벤트',
    icon: 'images/kenney/rpg_book.png',
    room: {
      roomIndex: nextRoomIndex,
      kind: 'event',
      label: '과학 사건',
      cleared: false,
      eventId: ev.id,
      eventResolved: false,
    },
  };

  const thirdIsCamp = nextRoomIndex >= 2;
  const safeDoor: DungeonDoorOption = thirdIsCamp
    ? {
        id: 'door-camp',
        kind: 'camp',
        title: '모닥불 캠프 · 상점',
        subtitle: 'HP +45 회복 & 디버프 정화 또는 강화 유물 구입',
        riskBadge: '안전 · 정비',
        icon: 'images/kenney/rpg_campfire.png',
        room: {
          roomIndex: nextRoomIndex,
          kind: 'camp',
          label: '캠프 · 상점',
          cleared: true,
          campUsed: false,
        },
      }
    : {
        id: 'door-treasure',
        kind: 'treasure',
        title: '황금 보물상자 방',
        subtitle: '즉시 보물상자를 열어 골드 + 랜덤 과학 유물 획득',
        riskBadge: '보물 확정',
        icon: 'images/kenney/crate_gold.png',
        room: {
          roomIndex: nextRoomIndex,
          kind: 'treasure',
          label: '보물 방',
          cleared: false,
          chestOpened: false,
        },
      };

  return [battleDoor, eventDoor, safeDoor];
}

export function createDungeonStateFromSavedHero(saved: SavedHeroProfile): DungeonState {
  const validClass: HeroClassId = HERO_CLASSES[saved.heroClass] ? saved.heroClass : 'knight';
  const cls = HERO_CLASSES[validClass];
  const validBoons = (Array.isArray(saved.boons) ? saved.boons : []).filter(
    (b): b is DungeonBoonId => b in DUNGEON_BOONS
  );
  const previousBestFloor = Math.max(1, saved.maxFloor || 1);
  const safeLevel = Math.max(1, saved.level || 1);
  const safeMaxHp = Math.max(cls.maxHp, saved.maxHp || cls.maxHp);
  const safeAtk = Math.max(cls.baseAtk, saved.atk || cls.baseAtk);
  const safeDef = Math.max(cls.baseDef, saved.def || cls.baseDef);

  const heroSnap: HeroPowerSnapshot = {
    level: safeLevel,
    atk: safeAtk,
    def: safeDef,
    maxHp: safeMaxHp,
    boonCount: validBoons.length,
    previousBestFloor,
  };
  const rooms = generateFloorRooms(1, 0, heroSnap);

  return {
    heroClass: validClass,
    nickname: saved.nickname || cls.name,
    clearCount: saved.clearCount || 1,
    previousBestFloor,
    boons: validBoons,
    floor: 1,
    roomIndex: 0,
    rooms,
    level: safeLevel,
    exp: 0,
    expToNext: Math.round(50 * Math.pow(1.25, Math.max(0, safeLevel - 1))),
    hp: safeMaxHp,
    maxHp: safeMaxHp,
    atk: safeAtk,
    def: safeDef,
    energy: cls.startEnergy + (validBoons.includes('solar_capacitor') ? 1 : 0),
    gold: Math.min(250, 80 + Math.round((saved.gold || 0) * 0.25)),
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
    shieldBuffTurns: validBoons.includes('cryo_barrier') ? 2 : 0,
    atkBuffTurns: 0,
    logs: [
      `저장된 영웅 [Lv.${safeLevel} ${saved.nickname || cls.name}] 불러오기! (B1F~B${previousBestFloor}F 압도 돌파 가능 · B${previousBestFloor + 1}F부터 전투력 맞춤 스케일링)`,
    ],
  };
}
