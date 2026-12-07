import type { GameSessionState } from './gamificationEngine';

export type IdleUpgradeId = 'auto_filter' | 'weather_radar' | 'thermal_amp' | 'plasma_core';

export interface IdleUpgradeDef {
  id: IdleUpgradeId;
  name: string;
  unitTag: string;
  description: string;
  effectLabel: (level: number) => string;
  nextEffectLabel: (nextLevel: number) => string;
  textbookImage: string;
  kenneyGemImage: string;
  accentGradient: string;
  maxLevel: number;
  costs: number[];
}

export const IDLE_UPGRADES: IdleUpgradeDef[] = [
  {
    id: 'auto_filter',
    name: '자동 거름장치',
    unitTag: '1단원 · 자동 연구',
    description: '문제를 읽는 동안 자동으로 연구 에너지(RP)를 생산합니다.',
    effectLabel: (lv) => (lv === 0 ? '미설치' : `초당 +${lv * 3} RP 자동 생산`),
    nextEffectLabel: (next) => `초당 +${next * 3} RP`,
    textbookImage: 'images/textbook/u1_filter_setup.webp',
    kenneyGemImage: 'images/kenney/gem_blue.png',
    accentGradient: 'from-sky-500 to-indigo-600',
    maxLevel: 5,
    costs: [45, 75, 115, 170, 240],
  },
  {
    id: 'weather_radar',
    name: '기상 관측소',
    unitTag: '2단원 · 코인 가속',
    description: '자동 생산을 높이고 정답마다 얻는 탐구 코인을 증폭합니다.',
    effectLabel: (lv) => (lv === 0 ? '미설치' : `코인 +${lv * 20}% · +${lv * 2} RP/초`),
    nextEffectLabel: (next) => `코인 +${next * 20}% · +${next * 2} RP/초`,
    textbookImage: 'images/textbook/u2_weather_tablet.webp',
    kenneyGemImage: 'images/kenney/gem_green.png',
    accentGradient: 'from-emerald-500 to-teal-600',
    maxLevel: 5,
    costs: [60, 95, 145, 210, 290],
  },
  {
    id: 'thermal_amp',
    name: '열화상 증폭기',
    unitTag: '3단원 · 크리티컬',
    description: '정답 시 황금 크리티컬 대박(×1.65)이 터질 확률을 올립니다.',
    effectLabel: (lv) => `크리티컬 확률 ${10 + lv * 14}%`,
    nextEffectLabel: (next) => `크리티컬 ${10 + next * 14}%`,
    textbookImage: 'images/textbook/u3_thermal_camera.webp',
    kenneyGemImage: 'images/kenney/gem_red.png',
    accentGradient: 'from-orange-500 to-rose-600',
    maxLevel: 5,
    costs: [70, 110, 165, 235, 320],
  },
  {
    id: 'plasma_core',
    name: '단열 방어 코어',
    unitTag: '3단원 · 보호막',
    description: '오답 손실을 줄이고 Lv.2·Lv.4 달성 시 방패를 즉시 충전합니다.',
    effectLabel: (lv) => (lv === 0 ? '기본 방어' : `오답 손실 -${lv * 12}% 경감`),
    nextEffectLabel: (next) =>
      next === 2 || next === 4 ? `손실 -${next * 12}% + 방패 1개` : `오답 손실 -${next * 12}%`,
    textbookImage: 'images/textbook/u3_fusion_insulator.webp',
    kenneyGemImage: 'images/kenney/gem_yellow.png',
    accentGradient: 'from-amber-400 to-orange-600',
    maxLevel: 4,
    costs: [80, 130, 195, 280],
  },
];

export interface LabEvolutionTier {
  level: number;
  name: string;
  minTotalUpgrades: number;
  idleMultiplier: number;
  medalImage: string;
  badgeColor: string;
}

export const LAB_EVOLUTION_TIERS: LabEvolutionTier[] = [
  {
    level: 1,
    name: 'Lv.1 기초 실험실',
    minTotalUpgrades: 0,
    idleMultiplier: 1.0,
    medalImage: 'images/kenney/medal_3.png',
    badgeColor: 'from-slate-600 to-slate-800',
  },
  {
    level: 2,
    name: 'Lv.2 스마트 탐구실',
    minTotalUpgrades: 2,
    idleMultiplier: 1.25,
    medalImage: 'images/kenney/medal_5.png',
    badgeColor: 'from-sky-500 to-blue-700',
  },
  {
    level: 3,
    name: 'Lv.3 하이테크 연구소',
    minTotalUpgrades: 5,
    idleMultiplier: 1.6,
    medalImage: 'images/kenney/medal_9.png',
    badgeColor: 'from-violet-500 to-fuchsia-600',
  },
  {
    level: 4,
    name: 'Lv.4 우주 과학기지',
    minTotalUpgrades: 9,
    idleMultiplier: 2.0,
    medalImage: 'images/kenney/medal_1.png',
    badgeColor: 'from-amber-400 via-orange-500 to-rose-600',
  },
];

export interface LabQuestDef {
  id: string;
  title: string;
  rewardCoins: number;
  rewardRp: number;
  target: number;
  getProgress: (game: GameSessionState, idle: IdleLabState) => number;
}

export const LAB_QUESTS: LabQuestDef[] = [
  {
    id: 'focus_2',
    title: '문제를 차분히 정독해 2회 정답',
    rewardCoins: 55,
    rewardRp: 50,
    target: 2,
    getProgress: (game) => game.focusedCount,
  },
  {
    id: 'first_upgrade',
    title: '연구실 장비 1회 업그레이드',
    rewardCoins: 65,
    rewardRp: 80,
    target: 1,
    getProgress: (_game, idle) => getTotalUpgradeLevels(idle.upgrades),
  },
  {
    id: 'fever_3',
    title: '3연속 정답으로 피버 점화',
    rewardCoins: 80,
    rewardRp: 100,
    target: 3,
    getProgress: (game) => game.maxCombo,
  },
  {
    id: 'capsule_2',
    title: '정독 보급 캡슐 2회 수집',
    rewardCoins: 75,
    rewardRp: 80,
    target: 2,
    getProgress: (_game, idle) => idle.capsulesCollected,
  },
  {
    id: 'upgrade_3',
    title: '연구실 장비 총 3레벨 달성',
    rewardCoins: 95,
    rewardRp: 120,
    target: 3,
    getProgress: (_game, idle) => getTotalUpgradeLevels(idle.upgrades),
  },
  {
    id: 'super_fever_5',
    title: '5연속 슈퍼 피버 돌파',
    rewardCoins: 120,
    rewardRp: 180,
    target: 5,
    getProgress: (game) => game.maxCombo,
  },
  {
    id: 'boss_1',
    title: '단원 보스 1회 격파',
    rewardCoins: 130,
    rewardRp: 200,
    target: 1,
    getProgress: (game) => game.bossesDefeated,
  },
  {
    id: 'upgrade_6',
    title: '하이테크 연구소(총 6레벨) 도달',
    rewardCoins: 180,
    rewardRp: 300,
    target: 6,
    getProgress: (_game, idle) => getTotalUpgradeLevels(idle.upgrades),
  },
];

export interface IdleLabState {
  coins: number;
  totalCoinsEarned: number;
  idleRpEarned: number;
  upgrades: Record<IdleUpgradeId, number>;
  completedQuestIds: string[];
  capsulesCollected: number;
  criticalHits: number;
  cratesOpened: number;
  overdriveUntil: number; // timestamp ms
  overdriveMultiplier: number;
}

export function createInitialIdleState(): IdleLabState {
  return {
    coins: 30, // small welcome starter coins so 1 correct answer unlocks first upgrade quickly!
    totalCoinsEarned: 30,
    idleRpEarned: 0,
    upgrades: {
      auto_filter: 0,
      weather_radar: 0,
      thermal_amp: 0,
      plasma_core: 0,
    },
    completedQuestIds: [],
    capsulesCollected: 0,
    criticalHits: 0,
    cratesOpened: 0,
    overdriveUntil: 0,
    overdriveMultiplier: 1,
  };
}

export function getTotalUpgradeLevels(upgrades: Record<IdleUpgradeId, number>): number {
  return (
    upgrades.auto_filter +
    upgrades.weather_radar +
    upgrades.thermal_amp +
    upgrades.plasma_core
  );
}

export function getLabEvolutionTier(upgrades: Record<IdleUpgradeId, number>): LabEvolutionTier {
  const total = getTotalUpgradeLevels(upgrades);
  let matched = LAB_EVOLUTION_TIERS[0];
  for (const tier of LAB_EVOLUTION_TIERS) {
    if (total >= tier.minTotalUpgrades) matched = tier;
  }
  return matched;
}

export function getUpgradeCost(def: IdleUpgradeDef, currentLevel: number): number | null {
  if (currentLevel >= def.maxLevel) return null;
  return def.costs[currentLevel] ?? null;
}

export function hasAffordableUpgrade(idle: IdleLabState): boolean {
  return IDLE_UPGRADES.some((def) => {
    const cost = getUpgradeCost(def, idle.upgrades[def.id]);
    return cost !== null && idle.coins >= cost;
  });
}

export function getIdleRpPerSecond(
  idle: IdleLabState,
  combo: number,
  nowMs: number = Date.now()
): number {
  const baseRate =
    1 + // gentle starter lab pulse (1 RP/s) so students immediately see their lab alive!
    idle.upgrades.auto_filter * 3 +
    idle.upgrades.weather_radar * 2;
  const tier = getLabEvolutionTier(idle.upgrades);
  const feverBoost = combo >= 8 ? 1.8 : combo >= 5 ? 1.5 : combo >= 3 ? 1.25 : 1;
  const overdrive = nowMs < idle.overdriveUntil ? idle.overdriveMultiplier : 1;
  return Math.round(baseRate * tier.idleMultiplier * feverBoost * overdrive);
}

export function getCritChance(upgrades: Record<IdleUpgradeId, number>): number {
  return Math.min(0.8, 0.1 + upgrades.thermal_amp * 0.14);
}

export function getCoinMultiplier(upgrades: Record<IdleUpgradeId, number>): number {
  return 1 + upgrades.weather_radar * 0.2;
}

export function getLossReductionRatio(upgrades: Record<IdleUpgradeId, number>): number {
  return Math.min(0.5, upgrades.plasma_core * 0.12);
}

export function getActiveQuest(idle: IdleLabState): LabQuestDef | null {
  return LAB_QUESTS.find((q) => !idle.completedQuestIds.includes(q.id)) ?? null;
}

export type CrateRarity = 'common' | 'rare' | 'legendary';

export interface SupplyCrateOption {
  id: string;
  rarity: CrateRarity;
  rarityLabel: string;
  title: string;
  subtitle: string;
  iconImage: string;
  coins: number;
  bonusRp: number;
  shieldGuards: number;
  doubleSurges: number;
  overdriveSeconds: number;
  overdriveMult: number;
}

export function generateSupplyCrateChoices(seed: number): SupplyCrateOption[] {
  const pool: SupplyCrateOption[] = [
    {
      id: 'leg_fever',
      rarity: 'legendary',
      rarityLabel: '전설 보급',
      title: '황금 피버 잭팟',
      subtitle: '+135 코인 · 2배 피버권 +1',
      iconImage: 'images/kenney/diamond_gold.png',
      coins: 135,
      bonusRp: 120,
      shieldGuards: 0,
      doubleSurges: 1,
      overdriveSeconds: 0,
      overdriveMult: 1,
    },
    {
      id: 'leg_overdrive',
      rarity: 'legendary',
      rarityLabel: '전설 보급',
      title: '초광속 오버드라이브',
      subtitle: '+110 코인 · 45초간 자동연구 ×2.5',
      iconImage: 'images/kenney/diamond_purple.png',
      coins: 110,
      bonusRp: 100,
      shieldGuards: 0,
      doubleSurges: 0,
      overdriveSeconds: 45,
      overdriveMult: 2.5,
    },
    {
      id: 'rare_shield',
      rarity: 'rare',
      rarityLabel: '희귀 보급',
      title: '플라즈마 방어 키트',
      subtitle: '+90 코인 · 에너지 방패 +1',
      iconImage: 'images/kenney/diamond_cyan.png',
      coins: 90,
      bonusRp: 80,
      shieldGuards: 1,
      doubleSurges: 0,
      overdriveSeconds: 0,
      overdriveMult: 1,
    },
    {
      id: 'rare_coins',
      rarity: 'rare',
      rarityLabel: '희귀 보급',
      title: '탐구 코인 금고',
      subtitle: '+125 코인 · +140 RP 즉시 획득',
      iconImage: 'images/kenney/coin_gold.png',
      coins: 125,
      bonusRp: 140,
      shieldGuards: 0,
      doubleSurges: 0,
      overdriveSeconds: 0,
      overdriveMult: 1,
    },
    {
      id: 'common_turbo',
      rarity: 'common',
      rarityLabel: '일반 보급',
      title: '연구실 터보 팩',
      subtitle: '+75 코인 · 35초간 자동연구 ×2.0',
      iconImage: 'images/kenney/star_cartoon.png',
      coins: 75,
      bonusRp: 60,
      shieldGuards: 0,
      doubleSurges: 0,
      overdriveSeconds: 35,
      overdriveMult: 2.0,
    },
  ];

  // Always guarantee 1 Legendary + 1 Rare + 1 Common/Rare shuffled deterministically with seed + Math.random
  const leg = pool[seed % 2];
  const rare = pool[2 + (seed % 2)];
  const third = pool[4];
  const trio = [leg, rare, third];
  for (let i = trio.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [trio[i], trio[j]] = [trio[j], trio[i]];
  }
  return trio;
}
