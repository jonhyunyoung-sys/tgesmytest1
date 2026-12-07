export type IslandWeatherId =
  | 'sunny_breeze'
  | 'morning_fog'
  | 'rain_shower'
  | 'heatwave'
  | 'cold_snap'
  | 'typhoon';

export interface IslandWeatherMeta {
  id: IslandWeatherId;
  name: string;
  tagline: string;
  backdropImage: string;
  badgeClass: string;
  waterDrain: number;
  warmthDrain: number;
  stormDamage: number;
  solarBonus: number;
  dewBonus: number;
  minDay: number;
}

export interface IslandResources {
  water: number;
  material: number;
  energy: number;
  blueprint: number;
}

export type FacilityId =
  | 'water_filter'
  | 'saltern_depot'
  | 'dew_harvester'
  | 'weather_station'
  | 'campfire_hearth'
  | 'insulator_shelter'
  | 'ai_sorter_plant'
  | 'rescue_beacon';

export interface FacilityDef {
  id: FacilityId;
  name: string;
  unit: 1 | 2 | 3;
  roleTag: string;
  description: string;
  image: string;
  badgeIcon: string;
  maxLevel: number;
  buildCost: IslandResources;
  upgradeCost: (currentLevel: number) => IslandResources;
  dailyYield: (level: number) => Partial<IslandResources>;
  vitalRestore?: (level: number) => { hp?: number; water?: number; warmth?: number };
  disasterReduction?: (level: number) => number; // 0..0.6
  isRescueGoal?: boolean;
}

export interface BuiltFacility {
  slotIndex: number;
  facilityId: FacilityId;
  level: number;
}

export interface IslandThreatTier {
  level: 1 | 2 | 3 | 4;
  label: string;
  shortLabel: string;
  drainMultiplier: number;
  rewardMultiplier: number;
  badgeClass: string;
}

export interface IslandEventChoice {
  label: string;
  hint: string;
  effect: (res: IslandResources) => {
    resourceDelta: Partial<IslandResources>;
    vitalDelta: { hp?: number; water?: number; warmth?: number };
    log: string;
  };
}

export interface IslandDailyEvent {
  id: string;
  title: string;
  description: string;
  image: string;
  choices: [IslandEventChoice, IslandEventChoice];
}

export interface SupplyCrateOption {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  kind: 'free_upgrade' | 'mega_resources' | 'full_vitals_shield';
}

export const ISLAND_WEATHERS: Record<IslandWeatherId, IslandWeatherMeta> = {
  sunny_breeze: {
    id: 'sunny_breeze',
    name: '맑은 해풍',
    tagline: '낮에 바닷바람이 불어 쾌적합니다. 태양열·염전 효율 +40%!',
    backdropImage: 'images/textbook/u2_beach_day.webp',
    badgeClass: 'bg-sky-500/25 text-sky-200 border-sky-400/50',
    waterDrain: 14,
    warmthDrain: 8,
    stormDamage: 0,
    solarBonus: 1.4,
    dewBonus: 1.0,
    minDay: 1,
  },
  morning_fog: {
    id: 'morning_fog',
    name: '짙은 안개와 이슬',
    tagline: '공기 중 수증기가 응결합니다. 이슬 수확기 식수 생산 2배!',
    backdropImage: 'images/textbook/u2_fog_forest.webp',
    badgeClass: 'bg-teal-500/25 text-teal-200 border-teal-400/50',
    waterDrain: 10,
    warmthDrain: 14,
    stormDamage: 0,
    solarBonus: 0.9,
    dewBonus: 2.0,
    minDay: 1,
  },
  rain_shower: {
    id: 'rain_shower',
    name: '소나기 강우',
    tagline: '비가 내려 수분 소모가 줄지만 체온이 떨어집니다.',
    backdropImage: 'images/textbook/u2_weather_rain_street.webp',
    badgeClass: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50',
    waterDrain: 6,
    warmthDrain: 19,
    stormDamage: 4,
    solarBonus: 0.75,
    dewBonus: 1.6,
    minDay: 2,
  },
  heatwave: {
    id: 'heatwave',
    name: '폭염 복사열',
    tagline: '강한 복사열로 수분이 빠르게 소모되지만 열에너지 효율이 급상승!',
    backdropImage: 'images/game/bg_unit3_fire.webp',
    badgeClass: 'bg-orange-500/25 text-orange-200 border-orange-400/50',
    waterDrain: 24,
    warmthDrain: 4,
    stormDamage: 6,
    solarBonus: 1.7,
    dewBonus: 0.8,
    minDay: 3,
  },
  cold_snap: {
    id: 'cold_snap',
    name: '야간 한파',
    tagline: '밤 기온이 급강하합니다! 모닥불과 단열 쉘터가 중요합니다.',
    backdropImage: 'images/textbook/u2_beach_night.webp',
    badgeClass: 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50',
    waterDrain: 12,
    warmthDrain: 27,
    stormDamage: 10,
    solarBonus: 0.85,
    dewBonus: 1.2,
    minDay: 3,
  },
  typhoon: {
    id: 'typhoon',
    name: '초강력 태풍 경보',
    tagline: '강풍과 폭우가 몰아칩니다! 기상 관측소와 단열 쉘터로 피해를 줄이세요.',
    backdropImage: 'images/textbook/u2_sat_cloudy.webp',
    badgeClass: 'bg-rose-600/30 text-rose-100 border-rose-400/60',
    waterDrain: 14,
    warmthDrain: 24,
    stormDamage: 22,
    solarBonus: 0.6,
    dewBonus: 1.5,
    minDay: 4,
  },
};

export const ISLAND_BASE_SLOTS = [
  { index: 0, zoneName: '해변 정수 구역', hint: '식수·염전 추천' },
  { index: 1, zoneName: '중앙 야영지', hint: '모닥불·쉘터 추천' },
  { index: 2, zoneName: '숲속 응결지', hint: '이슬·정제 추천' },
  { index: 3, zoneName: '언덕 관측대', hint: '기상 관측소 추천' },
  { index: 4, zoneName: '양지 공방', hint: 'AI 분류기 추천' },
  { index: 5, zoneName: '정상 봉우리', hint: '구조 신호탑 추천' },
] as const;

export const ISLAND_FACILITIES: Record<FacilityId, FacilityDef> = {
  water_filter: {
    id: 'water_filter',
    name: '간이 정수기',
    unit: 1,
    roleTag: '식수 생산',
    description: '자갈·모래·거름종이로 흙탕물을 걸러 매일 식수와 수분을 보급합니다.',
    image: 'images/textbook/u1_portable_filter.webp',
    badgeIcon: 'images/kenney/gem_blue.png',
    maxLevel: 3,
    buildCost: { water: 0, material: 20, energy: 10, blueprint: 0 },
    upgradeCost: (lvl) => ({
      water: 0,
      material: 20 + lvl * 18,
      energy: 12 + lvl * 10,
      blueprint: lvl * 10,
    }),
    dailyYield: (lvl) => ({ water: 16 + lvl * 10 }),
    vitalRestore: (lvl) => ({ water: 12 + lvl * 8 }),
  },
  saltern_depot: {
    id: 'saltern_depot',
    name: '태양열 천일염전',
    unit: 1,
    roleTag: '자재·설계도',
    description: '바닷물을 증발시켜 소금과 표류 자재, 연구 설계도를 매일 생산합니다.',
    image: 'images/textbook/u1_saltern.webp',
    badgeIcon: 'images/kenney/icon_gear.png',
    maxLevel: 3,
    buildCost: { water: 10, material: 15, energy: 10, blueprint: 0 },
    upgradeCost: (lvl) => ({
      water: 10 + lvl * 8,
      material: 18 + lvl * 16,
      energy: 10 + lvl * 10,
      blueprint: lvl * 8,
    }),
    dailyYield: (lvl) => ({ material: 18 + lvl * 12, blueprint: 8 + lvl * 6 }),
  },
  campfire_hearth: {
    id: 'campfire_hearth',
    name: '모닥불 열전도 화로',
    unit: 3,
    roleTag: '체온·열에너지',
    description: '전도와 대류로 기지를 따뜻하게 데워 체온과 열에너지를 공급합니다.',
    image: 'images/textbook/u3_camping.webp',
    badgeIcon: 'images/kenney/rpg_campfire.png',
    maxLevel: 3,
    buildCost: { water: 0, material: 18, energy: 8, blueprint: 0 },
    upgradeCost: (lvl) => ({
      water: 0,
      material: 20 + lvl * 15,
      energy: 10 + lvl * 12,
      blueprint: lvl * 8,
    }),
    dailyYield: (lvl) => ({ energy: 16 + lvl * 10 }),
    vitalRestore: (lvl) => ({ warmth: 14 + lvl * 9, hp: 4 * lvl }),
  },
  dew_harvester: {
    id: 'dew_harvester',
    name: '이슬 응결 수확기',
    unit: 2,
    roleTag: '안개 식수×2',
    description: '밤사이 공기 중 수증기를 응결시켜 식수를 모읍니다. 안개 날씨에 2배!',
    image: 'images/textbook/u2_dew_berry.webp',
    badgeIcon: 'images/kenney/gem_green.png',
    maxLevel: 3,
    buildCost: { water: 0, material: 24, energy: 12, blueprint: 8 },
    upgradeCost: (lvl) => ({
      water: 0,
      material: 24 + lvl * 16,
      energy: 12 + lvl * 10,
      blueprint: 10 + lvl * 10,
    }),
    dailyYield: (lvl) => ({ water: 14 + lvl * 10, blueprint: 6 + lvl * 4 }),
    vitalRestore: (lvl) => ({ water: 10 + lvl * 7 }),
  },
  weather_station: {
    id: 'weather_station',
    name: '무인도 기상 관측소',
    unit: 2,
    roleTag: '예보·태풍 방어',
    description: '내일 날씨를 정확히 예보하고 폭우·태풍 피해를 최대 45%까지 줄입니다.',
    image: 'images/textbook/u2_obs_land.webp',
    badgeIcon: 'images/kenney/diamond_cyan.png',
    maxLevel: 3,
    buildCost: { water: 10, material: 28, energy: 18, blueprint: 12 },
    upgradeCost: (lvl) => ({
      water: 10,
      material: 26 + lvl * 18,
      energy: 18 + lvl * 14,
      blueprint: 12 + lvl * 12,
    }),
    dailyYield: (lvl) => ({ blueprint: 14 + lvl * 10 }),
    disasterReduction: (lvl) => 0.18 + lvl * 0.09,
  },
  insulator_shelter: {
    id: 'insulator_shelter',
    name: '융합 단열 쉘터',
    unit: 3,
    roleTag: '한파 방어·회복',
    description: '이중창과 단열재로 열 손실을 막아 매일 체력·체온 회복 & 재난 방어!',
    image: 'images/textbook/u3_fusion_insulator.webp',
    badgeIcon: 'images/kenney/icon_shield.png',
    maxLevel: 3,
    buildCost: { water: 12, material: 32, energy: 22, blueprint: 12 },
    upgradeCost: (lvl) => ({
      water: 12,
      material: 30 + lvl * 20,
      energy: 20 + lvl * 16,
      blueprint: 14 + lvl * 12,
    }),
    dailyYield: (lvl) => ({ energy: 8 + lvl * 6 }),
    vitalRestore: (lvl) => ({ hp: 10 + lvl * 7, warmth: 12 + lvl * 8 }),
    disasterReduction: (lvl) => 0.15 + lvl * 0.08,
  },
  ai_sorter_plant: {
    id: 'ai_sorter_plant',
    name: 'AI 광학 자원 선별소',
    unit: 1,
    roleTag: '대량 자동화',
    description: '섬의 표류물과 광물을 고속 분리해 자재·에너지·설계도를 대량 생산!',
    image: 'images/textbook/u1_ai_sorter.webp',
    badgeIcon: 'images/kenney/diamond_purple.png',
    maxLevel: 3,
    buildCost: { water: 15, material: 38, energy: 28, blueprint: 22 },
    upgradeCost: (lvl) => ({
      water: 15,
      material: 35 + lvl * 22,
      energy: 25 + lvl * 18,
      blueprint: 18 + lvl * 14,
    }),
    dailyYield: (lvl) => ({
      material: 26 + lvl * 16,
      energy: 14 + lvl * 10,
      blueprint: 12 + lvl * 8,
    }),
  },
  rescue_beacon: {
    id: 'rescue_beacon',
    name: '구조 신호 송신탑',
    unit: 2,
    roleTag: '최종 탈출 목표',
    description: 'Lv.3까지 완성하면 구조 탐사선이 무인도에 도착해 초대형 보너스(+1,200점)!',
    image: 'images/textbook/u2_weather_tablet.webp',
    badgeIcon: 'images/kenney/icon_crown.png',
    maxLevel: 3,
    buildCost: { water: 20, material: 45, energy: 38, blueprint: 30 },
    upgradeCost: (lvl) => ({
      water: 20 + lvl * 12,
      material: 42 + lvl * 28,
      energy: 36 + lvl * 24,
      blueprint: 26 + lvl * 20,
    }),
    dailyYield: (lvl) => ({ blueprint: 10 * lvl }),
    isRescueGoal: true,
  },
};

export const FACILITY_LIST: FacilityDef[] = Object.values(ISLAND_FACILITIES);

export const SUPPLY_CRATE_OPTIONS: SupplyCrateOption[] = [
  {
    id: 'crate_upgrade',
    title: '즉시 무료 시설 강화권',
    subtitle: '현재 지어진 시설 중 1개를 자원 소모 없이 즉시 +1레벨 업그레이드!',
    icon: 'images/kenney/crate_gold.png',
    kind: 'free_upgrade',
  },
  {
    id: 'crate_resources',
    title: '황금 탐사 보급품 세트',
    subtitle: '식수 +45 · 자재 +55 · 열에너지 +45 · 설계도 +35 즉시 보급!',
    icon: 'images/kenney/crate_mystery_open.png',
    kind: 'mega_resources',
  },
  {
    id: 'crate_vitals',
    title: '완벽 생존 회복 + 태풍 보호막',
    subtitle: '체력·수분·체온 100% 완충 + 다음 재난 피해 100% 방어막 획득!',
    icon: 'images/kenney/icon_shield.png',
    kind: 'full_vitals_shield',
  },
];

export const ISLAND_EVENTS: IslandDailyEvent[] = [
  {
    id: 'drift_crate',
    title: '해안에 표류한 실험 보급 상자!',
    description: '바닷바람을 타고 과학 실험 도구가 든 방수 상자가 떠밀려 왔습니다.',
    image: 'images/textbook/u1_seawater_clean.webp',
    choices: [
      {
        label: '거름장치로 분리 정제하기',
        hint: '자재 +30 · 설계도 +18 획득',
        effect: () => ({
          resourceDelta: { material: 30, blueprint: 18 },
          vitalDelta: {},
          log: '표류 상자를 정밀 분리해 자재 +30, 설계도 +18을 확보했습니다!',
        }),
      },
      {
        label: '비상 식수와 보온팩 꺼내기',
        hint: '식수 +25 · 체력/수분/체온 +14',
        effect: () => ({
          resourceDelta: { water: 25 },
          vitalDelta: { hp: 14, water: 14, warmth: 14 },
          log: '비상 식수와 보온팩으로 생존 게이지를 든든하게 채웠습니다!',
        }),
      },
    ],
  },
  {
    id: 'sea_breeze_shift',
    title: '낮과 밤의 해풍·육풍 변화 관찰',
    description: '바다와 육지의 온도 차이로 강한 바람이 불기 시작했습니다.',
    image: 'images/textbook/u2_beach_day.webp',
    choices: [
      {
        label: '바람 에너지로 발전기 가동',
        hint: '열에너지 +34 · 설계도 +14',
        effect: () => ({
          resourceDelta: { energy: 34, blueprint: 14 },
          vitalDelta: {},
          log: '해풍을 활용해 열에너지 +34, 기상 설계도 +14를 얻었습니다!',
        }),
      },
      {
        label: '바람막이 단열 보강하기',
        hint: '체온 +20 · 체력 +12',
        effect: () => ({
          resourceDelta: {},
          vitalDelta: { warmth: 20, hp: 12 },
          log: '단열재로 바람을 막아 기지가 아늑해졌습니다! (체온 +20, 체력 +12)',
        }),
      },
    ],
  },
  {
    id: 'thermal_spring',
    title: '지열 온천수 발견!',
    description: '섬 안쪽 바위 틈에서 따뜻한 물과 수증기가 올라오고 있습니다.',
    image: 'images/textbook/u3_steamer_conv.webp',
    choices: [
      {
        label: '수증기 응결로 깨끗한 식수 증류',
        hint: '식수 +38 · 수분 +18',
        effect: () => ({
          resourceDelta: { water: 38 },
          vitalDelta: { water: 18 },
          log: '온천 수증기를 응결시켜 깨끗한 식수 +38을 얻었습니다!',
        }),
      },
      {
        label: '지열로 기지 난방 및 에너지 충전',
        hint: '열에너지 +32 · 체온 +22',
        effect: () => ({
          resourceDelta: { energy: 32 },
          vitalDelta: { warmth: 22 },
          log: '지열 대류 난방으로 체온 +22, 열에너지 +32를 충전했습니다!',
        }),
      },
    ],
  },
];

export function getIslandThreatTier(day: number): IslandThreatTier {
  if (day <= 2) {
    return {
      level: 1,
      label: 'Lv.1 잔잔한 해변',
      shortLabel: 'Lv.1',
      drainMultiplier: 1.0,
      rewardMultiplier: 1.0,
      badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    };
  }
  if (day <= 4) {
    return {
      level: 2,
      label: 'Lv.2 변덕 계절풍',
      shortLabel: 'Lv.2',
      drainMultiplier: 1.18,
      rewardMultiplier: 1.3,
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    };
  }
  if (day <= 6) {
    return {
      level: 3,
      label: 'Lv.3 극한 폭염·한파',
      shortLabel: 'Lv.3',
      drainMultiplier: 1.36,
      rewardMultiplier: 1.65,
      badgeClass: 'bg-orange-500/25 text-orange-200 border-orange-400/50',
    };
  }
  return {
    level: 4,
    label: 'Lv.4 초강력 태풍 생존',
    shortLabel: 'Lv.4',
    drainMultiplier: 1.55,
    rewardMultiplier: 2.05,
    badgeClass: 'bg-rose-600/30 text-rose-100 border-rose-400/60',
  };
}

export function canAfford(resources: IslandResources, cost: IslandResources): boolean {
  return (
    resources.water >= cost.water &&
    resources.material >= cost.material &&
    resources.energy >= cost.energy &&
    resources.blueprint >= cost.blueprint
  );
}

export function subtractCost(resources: IslandResources, cost: IslandResources): IslandResources {
  return {
    water: Math.max(0, resources.water - cost.water),
    material: Math.max(0, resources.material - cost.material),
    energy: Math.max(0, resources.energy - cost.energy),
    blueprint: Math.max(0, resources.blueprint - cost.blueprint),
  };
}

export function addResources(
  resources: IslandResources,
  delta: Partial<IslandResources>
): IslandResources {
  return {
    water: Math.max(0, resources.water + (delta.water ?? 0)),
    material: Math.max(0, resources.material + (delta.material ?? 0)),
    energy: Math.max(0, resources.energy + (delta.energy ?? 0)),
    blueprint: Math.max(0, resources.blueprint + (delta.blueprint ?? 0)),
  };
}

export function rollWeatherForDay(day: number): IslandWeatherId {
  const candidates = Object.values(ISLAND_WEATHERS).filter((w) => day >= w.minDay);
  if (day >= 4 && day % 3 === 1) return 'typhoon';
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  return picked?.id ?? 'sunny_breeze';
}

export interface IslandQuizResult {
  correct: boolean;
  nextStreak: number;
  resourceDelta: Partial<IslandResources>;
  vitalDelta: { hp?: number; water?: number; warmth?: number };
  triggerCrateModal: boolean;
  headline: string;
  detail: string;
}

export function evaluateIslandQuizAnswer(params: {
  isCorrect: boolean;
  currentStreak: number;
  day: number;
}): IslandQuizResult {
  const tier = getIslandThreatTier(params.day);
  if (params.isCorrect) {
    const nextStreak = params.currentStreak + 1;
    const isFever = nextStreak > 0 && nextStreak % 3 === 0;
    const mult = tier.rewardMultiplier * (nextStreak >= 2 ? 1.35 : 1);

    const water = Math.round(16 * mult);
    const material = Math.round(22 * mult);
    const energy = Math.round(16 * mult);
    const blueprint = Math.round(12 * mult);

    return {
      correct: true,
      nextStreak,
      resourceDelta: { water, material, energy, blueprint },
      vitalDelta: nextStreak >= 2 ? { hp: 8, water: 10, warmth: 10 } : { water: 5, warmth: 5 },
      triggerCrateModal: isFever,
      headline: isFever
        ? `${nextStreak}연속 피버! 긴급 항공 보급 상자 3택1 해금!`
        : nextStreak >= 2
          ? `${nextStreak}연속 풍성한 보급! 식수+${water} 자재+${material} 에너지+${energy} 설계도+${blueprint}`
          : `탐사 보급 성공! 식수+${water} 자재+${material} 에너지+${energy} 설계도+${blueprint}`,
      detail: isFever
        ? '자원 보급과 함께 특별 항공 보급 상자에서 원하는 생존 보너스 1개를 선택할 수 있습니다!'
        : '모은 자원으로 무인도 기지에 과학 시설을 건설·업그레이드하세요.',
    };
  }

  // Wrong answer setback (balanced, educational, never blocks exam)
  const penaltyScale = Math.round(8 * tier.drainMultiplier);
  const roll = Math.random();
  if (roll < 0.5) {
    return {
      correct: false,
      nextStreak: 0,
      resourceDelta: { material: -penaltyScale },
      vitalDelta: { water: -penaltyScale, warmth: -Math.round(penaltyScale * 0.8) },
      triggerCrateModal: false,
      headline: `오답 페널티! 갑작스러운 돌풍 (수분 -${penaltyScale}, 체온 -${Math.round(penaltyScale * 0.8)})`,
      detail: '실험 오차로 자재 일부가 흩어졌습니다. 다음 문제를 맞혀 보급품을 확보하세요!',
    };
  }
  return {
    correct: false,
    nextStreak: 0,
    resourceDelta: { energy: -penaltyScale },
    vitalDelta: { hp: -Math.round(penaltyScale * 0.9), warmth: -penaltyScale },
    triggerCrateModal: false,
    headline: `오답 페널티! 열손실 냉각 (체온 -${penaltyScale}, 체력 -${Math.round(penaltyScale * 0.9)})`,
    detail: '단열과 에너지가 일시적으로 떨어졌습니다. 모닥불이나 단열 쉘터를 점검해 보세요!',
  };
}

export function calculateIslandRank(
  score: number,
  accuracy: number,
  rescued: boolean
): 'S' | 'A' | 'B' | 'C' {
  if (rescued || accuracy >= 85 || score >= 3000) return 'S';
  if (accuracy >= 70 || score >= 2000) return 'A';
  if (accuracy >= 50 || score >= 1200) return 'B';
  return 'C';
}
