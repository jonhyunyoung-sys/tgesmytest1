export type CardType = 'attack' | 'defense' | 'skill' | 'curse';
export type CardRarity = 'starter' | 'common' | 'rare' | 'legendary' | 'curse';
export type DeckArchetypeId = 'mixture_alchemist' | 'weather_forecaster' | 'thermal_mage';

export interface ScienceCardDef {
  id: string;
  name: string;
  unit: 1 | 2 | 3;
  type: CardType;
  rarity: CardRarity;
  cost: number;
  damage?: number;
  hits?: number;
  pierce?: boolean;
  doubleVsShield?: boolean;
  shield?: number;
  heal?: number;
  draw?: number;
  gainMana?: number;
  nextTurnMana?: number;
  gainStrength?: number;
  gainThorns?: number;
  applyBurn?: number;
  applyWeaken?: number;
  doubleNextAttack?: boolean;
  cleanseCurse?: boolean;
  exhaust?: boolean;
  endTurnSelfDamage?: number;
  image: string;
  badgeIcon: string;
  description: string;
}

export interface CardInstance {
  uid: string;
  defId: string;
}

export interface ScienceRelic {
  id: string;
  name: string;
  description: string;
  image: string;
  effectType:
    | 'start_shield'
    | 'extra_draw'
    | 'bonus_attack'
    | 'third_card_mana'
    | 'quiz_heal'
    | 'burn_mastery';
  value: number;
}

export interface DeckArchetype {
  id: DeckArchetypeId;
  name: string;
  unitLabel: string;
  tagline: string;
  description: string;
  avatarImage: string;
  accentGradient: string;
  maxHp: number;
  starterRelicId: string;
  starterDeckIds: string[];
}

export type EnemyIntentType = 'attack' | 'heavy_attack' | 'multi_attack' | 'defend' | 'buff_attack' | 'curse_attack';

export interface EnemyIntent {
  type: EnemyIntentType;
  label: string;
  damage: number;
  hits?: number;
  shield?: number;
  buffStrength?: number;
  addCurse?: boolean;
}

export interface DeckEnemy {
  id: string;
  stage: number;
  name: string;
  subtitle: string;
  unit: 1 | 2 | 3;
  isBoss: boolean;
  image: string;
  backdropImage: string;
  maxHp: number;
  hp: number;
  shield: number;
  strength: number;
  burn: number;
  weakenTurns: number;
  rewardGold: number;
  intentIndex: number;
  intent: EnemyIntent;
}

export interface DeckThreatTier {
  level: 1 | 2 | 3 | 4;
  label: string;
  shortLabel: string;
  hpMultiplier: number;
  atkMultiplier: number;
  rewardMultiplier: number;
  wrongPenaltyDamage: number;
  badgeClass: string;
}

export const DECK_RELICS: Record<string, ScienceRelic> = {
  filter_relic: {
    id: 'filter_relic',
    name: '초정밀 거름종이',
    description: '매 턴 시작 시 카드를 1장 더 뽑습니다.',
    image: 'images/textbook/u1_filter_setup.webp',
    effectType: 'extra_draw',
    value: 1,
  },
  barometer_relic: {
    id: 'barometer_relic',
    name: '측우기 기압계',
    description: '매 전투에서 카드를 3장 쓸 때마다 마나 +1 회복.',
    image: 'images/textbook/u2_chugugi.webp',
    effectType: 'third_card_mana',
    value: 1,
  },
  thermos_relic: {
    id: 'thermos_relic',
    name: '융합 단열 보온병',
    description: '매 턴 시작 시 자동으로 방어도 +6 획득.',
    image: 'images/textbook/u3_fusion_insulator.webp',
    effectType: 'start_shield',
    value: 6,
  },
  thermal_lens: {
    id: 'thermal_lens',
    name: '열화상 탐지 렌즈',
    description: '모든 공격 카드의 기본 피해 +3 증가.',
    image: 'images/textbook/u3_thermal_camera.webp',
    effectType: 'bonus_attack',
    value: 3,
  },
  dew_drop_amulet: {
    id: 'dew_drop_amulet',
    name: '이슬 응결 부적',
    description: '과학 문제를 맞힐 때마다 체력 +5 회복.',
    image: 'images/textbook/u2_dew_berry.webp',
    effectType: 'quiz_heal',
    value: 5,
  },
  copper_catalyst: {
    id: 'copper_catalyst',
    name: '구리 전도 촉매',
    description: '적에게 입히는 화상 피해가 매 턴 +3 추가됩니다.',
    image: 'images/textbook/u3_copper_ushape.webp',
    effectType: 'burn_mastery',
    value: 3,
  },
};

export const SCIENCE_CARDS: Record<string, ScienceCardDef> = {
  // === STARTER / COMMON ATTACKS ===
  magnet_strike: {
    id: 'magnet_strike',
    name: '자석 철가루 사격',
    unit: 1,
    type: 'attack',
    rarity: 'starter',
    cost: 1,
    damage: 9,
    image: 'images/textbook/u1_salt_sand_mag.webp',
    badgeIcon: 'images/kenney/rpg_sword.png',
    description: '적에게 피해 9를 입힙니다.',
  },
  evap_wave: {
    id: 'evap_wave',
    name: '증발 열기 파동',
    unit: 1,
    type: 'attack',
    rarity: 'common',
    cost: 1,
    damage: 7,
    applyBurn: 4,
    image: 'images/textbook/u1_evaporation.webp',
    badgeIcon: 'images/kenney/rpg_fire.png',
    description: '피해 7 + 적에게 화상 4(매 턴 지속 피해).',
  },
  wind_gust: {
    id: 'wind_gust',
    name: '돌풍 기압 강타',
    unit: 2,
    type: 'attack',
    rarity: 'common',
    cost: 2,
    damage: 16,
    applyWeaken: 2,
    image: 'images/textbook/u2_wind_box_smoke.webp',
    badgeIcon: 'images/kenney/rpg_sword.png',
    description: '피해 16 + 적 2턴간 약화(공격력 -25%).',
  },
  copper_beam: {
    id: 'copper_beam',
    name: '구리막대 전도 빔',
    unit: 3,
    type: 'attack',
    rarity: 'common',
    cost: 1,
    damage: 10,
    doubleVsShield: true,
    image: 'images/textbook/u3_copper_straight.webp',
    badgeIcon: 'images/kenney/rpg_fire.png',
    description: '피해 10. 적에게 방어도가 있으면 피해 2배!',
  },
  sieve_combo: {
    id: 'sieve_combo',
    name: '이중 체 분리 타격',
    unit: 1,
    type: 'attack',
    rarity: 'common',
    cost: 1,
    damage: 6,
    hits: 2,
    image: 'images/textbook/u1_two_sieves.webp',
    badgeIcon: 'images/kenney/rpg_sword.png',
    description: '피해 6 × 2회 연타 (힘 효과 2배 적용).',
  },

  // === RARE & LEGENDARY ATTACKS ===
  infrared_snipe: {
    id: 'infrared_snipe',
    name: '적외선 정밀 저격',
    unit: 3,
    type: 'attack',
    rarity: 'rare',
    cost: 2,
    damage: 22,
    pierce: true,
    image: 'images/textbook/u3_infrared_closeup.webp',
    badgeIcon: 'images/kenney/diamond_cyan.png',
    description: '적 방어도 무시(관통) 피해 22.',
  },
  typhoon_flurry: {
    id: 'typhoon_flurry',
    name: '태풍 회오리 연타',
    unit: 2,
    type: 'attack',
    rarity: 'rare',
    cost: 2,
    damage: 8,
    hits: 3,
    image: 'images/textbook/u2_sat_cloudy.webp',
    badgeIcon: 'images/kenney/diamond_cyan.png',
    description: '피해 8 × 3회 연속 폭격!',
  },
  ai_sorter_slash: {
    id: 'ai_sorter_slash',
    name: 'AI 광학 분리 일섬',
    unit: 1,
    type: 'attack',
    rarity: 'legendary',
    cost: 2,
    damage: 18,
    draw: 2,
    gainMana: 1,
    image: 'images/textbook/u1_ai_sorter.webp',
    badgeIcon: 'images/kenney/diamond_gold.png',
    description: '피해 18 + 카드 2장 드로우 + 마나 +1.',
  },
  thermal_nova: {
    id: 'thermal_nova',
    name: '열화상 복사 대폭발',
    unit: 3,
    type: 'attack',
    rarity: 'legendary',
    cost: 3,
    damage: 36,
    applyBurn: 8,
    image: 'images/textbook/u3_thermal_camera.webp',
    badgeIcon: 'images/kenney/diamond_gold.png',
    description: '초강력 피해 36 + 화상 8 부여!',
  },

  // === DEFENSE CARDS ===
  filter_barrier: {
    id: 'filter_barrier',
    name: '거름종이 방어막',
    unit: 1,
    type: 'defense',
    rarity: 'starter',
    cost: 1,
    shield: 8,
    image: 'images/textbook/u1_filter_setup.webp',
    badgeIcon: 'images/kenney/icon_shield.png',
    description: '방어도 +8을 얻습니다.',
  },
  fog_cloak: {
    id: 'fog_cloak',
    name: '안개 은신막',
    unit: 2,
    type: 'defense',
    rarity: 'common',
    cost: 1,
    shield: 9,
    applyWeaken: 1,
    image: 'images/textbook/u2_fog_bottle.webp',
    badgeIcon: 'images/kenney/icon_shield.png',
    description: '방어도 +9 + 적 1턴간 약화.',
  },
  double_window_wall: {
    id: 'double_window_wall',
    name: '이중창 단열 장벽',
    unit: 3,
    type: 'defense',
    rarity: 'rare',
    cost: 1,
    shield: 12,
    nextTurnMana: 1,
    image: 'images/textbook/u3_double_window.webp',
    badgeIcon: 'images/kenney/diamond_cyan.png',
    description: '방어도 +12 + 다음 턴 시작 마나 +1.',
  },
  foil_reflector: {
    id: 'foil_reflector',
    name: '알루미늄 호일 반사',
    unit: 3,
    type: 'defense',
    rarity: 'rare',
    cost: 1,
    shield: 10,
    gainThorns: 6,
    image: 'images/textbook/u3_foil_insulator.webp',
    badgeIcon: 'images/kenney/diamond_cyan.png',
    description: '방어도 +10 + 반사 가시 +6(피격 시 적 반격).',
  },
  fusion_fortress: {
    id: 'fusion_fortress',
    name: '융합 단열 요새',
    unit: 3,
    type: 'defense',
    rarity: 'legendary',
    cost: 2,
    shield: 24,
    heal: 8,
    image: 'images/textbook/u3_fusion_insulator.webp',
    badgeIcon: 'images/kenney/diamond_gold.png',
    description: '방어도 +24 + 체력 +8 즉시 회복.',
  },

  // === SKILL CARDS ===
  sieve_refine: {
    id: 'sieve_refine',
    name: '정밀 분리 정제',
    unit: 1,
    type: 'skill',
    rarity: 'common',
    cost: 0,
    draw: 2,
    gainMana: 1,
    image: 'images/textbook/u1_portable_filter.webp',
    badgeIcon: 'images/kenney/icon_flask.png',
    description: '0코스트! 카드 2장 드로우 + 마나 +1.',
  },
  dew_heal: {
    id: 'dew_heal',
    name: '이슬 응결 치유',
    unit: 2,
    type: 'skill',
    rarity: 'common',
    cost: 1,
    heal: 12,
    cleanseCurse: true,
    image: 'images/textbook/u2_dew_berry.webp',
    badgeIcon: 'images/kenney/rpg_heart.png',
    description: '체력 +12 회복 + 손패 저주 카드 1장 정화.',
  },
  oil_dropper_boost: {
    id: 'oil_dropper_boost',
    name: '스포이트 정밀 추출',
    unit: 1,
    type: 'skill',
    rarity: 'rare',
    cost: 0,
    gainMana: 2,
    shield: 5,
    exhaust: true,
    image: 'images/textbook/u1_oil_dropper.webp',
    badgeIcon: 'images/kenney/diamond_cyan.png',
    description: '0코스트! 마나 +2 + 방어도 +5 (1회 소멸).',
  },
  convection_surge: {
    id: 'convection_surge',
    name: '대류 순환 각성',
    unit: 3,
    type: 'skill',
    rarity: 'rare',
    cost: 1,
    gainStrength: 4,
    draw: 1,
    image: 'images/textbook/u3_steamer_conv.webp',
    badgeIcon: 'images/kenney/diamond_cyan.png',
    description: '이번 전투 내 공격력(힘) +4 영구 상승 + 1장 드로우.',
  },
  kma_forecast: {
    id: 'kma_forecast',
    name: '기상청 초정밀 예보',
    unit: 2,
    type: 'skill',
    rarity: 'legendary',
    cost: 1,
    draw: 3,
    doubleNextAttack: true,
    image: 'images/textbook/u2_kma_map.webp',
    badgeIcon: 'images/kenney/diamond_gold.png',
    description: '카드 3장 드로우 + 다음 공격 카드 피해 2배!',
  },

  // === CURSE CARDS (WRONG QUIZ PENALTY) ===
  curse_pollution: {
    id: 'curse_pollution',
    name: '오염된 혼합물',
    unit: 1,
    type: 'curse',
    rarity: 'curse',
    cost: 1,
    exhaust: true,
    image: 'images/textbook/u1_oil_spill.webp',
    badgeIcon: 'images/kenney/rpg_skull.png',
    description: '오답 저주! 손패를 차지합니다. 마나 1로 정화(소멸).',
  },
  curse_chill: {
    id: 'curse_chill',
    name: '열손실 한기',
    unit: 3,
    type: 'curse',
    rarity: 'curse',
    cost: 1,
    exhaust: true,
    endTurnSelfDamage: 4,
    image: 'images/textbook/u3_ice_cans.webp',
    badgeIcon: 'images/kenney/rpg_skull.png',
    description: '오답 저주! 턴 종료 시 손에 있으면 체력 -4. 마나 1로 정화.',
  },
};

export const DECK_ARCHETYPES: DeckArchetype[] = [
  {
    id: 'mixture_alchemist',
    name: '혼합물 연금술 덱',
    unitLabel: '1단원 · 분리와 정제',
    tagline: '빠른 드로우 & 마나 순환 밸런스 덱',
    description: '매 턴 카드를 1장 더 뽑아 다양한 과학 콤보를 안정적으로 이어갑니다.',
    avatarImage: 'images/game/char_sieve_girl.webp',
    accentGradient: 'from-cyan-500 to-indigo-600',
    maxHp: 85,
    starterRelicId: 'filter_relic',
    starterDeckIds: [
      'magnet_strike',
      'magnet_strike',
      'magnet_strike',
      'sieve_combo',
      'filter_barrier',
      'filter_barrier',
      'filter_barrier',
      'sieve_refine',
      'evap_wave',
    ],
  },
  {
    id: 'weather_forecaster',
    name: '기상 예보관 덱',
    unitLabel: '2단원 · 날씨와 바람',
    tagline: '적 약화 · 다단 연타 · 마나 회복 덱',
    description: '카드를 3장 쓸 때마다 마나가 1 회복되어 폭풍처럼 카드를 연속 발동합니다.',
    avatarImage: 'images/game/char_bird.webp',
    accentGradient: 'from-sky-500 to-emerald-600',
    maxHp: 80,
    starterRelicId: 'barometer_relic',
    starterDeckIds: [
      'magnet_strike',
      'magnet_strike',
      'wind_gust',
      'sieve_combo',
      'filter_barrier',
      'filter_barrier',
      'fog_cloak',
      'dew_heal',
      'sieve_refine',
    ],
  },
  {
    id: 'thermal_mage',
    name: '열역학 마도사 덱',
    unitLabel: '3단원 · 열전도와 단열',
    tagline: '철벽 단열 방어 & 화상 폭발 덱',
    description: '매 턴 시작 시 방어도 +6을 기본으로 얻고, 강력한 열기 카드로 적을 녹입니다.',
    avatarImage: 'images/game/char_stove_kid.webp',
    accentGradient: 'from-orange-500 to-rose-600',
    maxHp: 90,
    starterRelicId: 'thermos_relic',
    starterDeckIds: [
      'magnet_strike',
      'magnet_strike',
      'copper_beam',
      'evap_wave',
      'filter_barrier',
      'filter_barrier',
      'double_window_wall',
      'convection_surge',
      'dew_heal',
    ],
  },
];

let uidCounter = 1;
export function createCardInstance(defId: string): CardInstance {
  uidCounter += 1;
  return {
    uid: `card-${Date.now()}-${uidCounter}-${Math.random().toString(36).slice(2, 6)}`,
    defId,
  };
}

export function shuffleCards<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getDeckThreatTier(stage: number): DeckThreatTier {
  if (stage <= 2) {
    return {
      level: 1,
      label: 'Lv.1 초급 실험실',
      shortLabel: 'Lv.1',
      hpMultiplier: 1.0,
      atkMultiplier: 1.0,
      rewardMultiplier: 1.0,
      wrongPenaltyDamage: 6,
      badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    };
  }
  if (stage <= 4) {
    return {
      level: 2,
      label: 'Lv.2 중급 기상대',
      shortLabel: 'Lv.2',
      hpMultiplier: 1.32,
      atkMultiplier: 1.22,
      rewardMultiplier: 1.35,
      wrongPenaltyDamage: 9,
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    };
  }
  if (stage <= 6) {
    return {
      level: 3,
      label: 'Lv.3 고급 열역학 탑',
      shortLabel: 'Lv.3',
      hpMultiplier: 1.68,
      atkMultiplier: 1.48,
      rewardMultiplier: 1.7,
      wrongPenaltyDamage: 12,
      badgeClass: 'bg-orange-500/25 text-orange-200 border-orange-400/50',
    };
  }
  return {
    level: 4,
    label: 'Lv.4 극한 융합 코어',
    shortLabel: 'Lv.4',
    hpMultiplier: 2.1,
    atkMultiplier: 1.78,
    rewardMultiplier: 2.15,
    wrongPenaltyDamage: 15,
    badgeClass: 'bg-rose-600/30 text-rose-100 border-rose-400/60',
  };
}

interface EnemyBlueprint {
  id: string;
  name: string;
  subtitle: string;
  unit: 1 | 2 | 3;
  isBoss: boolean;
  baseHp: number;
  baseAtk: number;
  baseReward: number;
  image: string;
  backdropImage: string;
}

const NORMAL_ENEMIES: EnemyBlueprint[] = [
  {
    id: 'mud_golem',
    name: '흙탕물 골렘',
    subtitle: '1단원 · 탁한 혼합물 방해꾼',
    unit: 1,
    isBoss: false,
    baseHp: 46,
    baseAtk: 10,
    baseReward: 95,
    image: 'images/textbook/u1_salt_sand_water.webp',
    backdropImage: 'images/game/bg_unit1_salt.webp',
  },
  {
    id: 'oil_slime',
    name: '기름막 슬라임',
    subtitle: '1단원 · 미끈거리는 수면 오염체',
    unit: 1,
    isBoss: false,
    baseHp: 52,
    baseAtk: 11,
    baseReward: 105,
    image: 'images/textbook/u1_oil_layers_two.webp',
    backdropImage: 'images/game/bg_unit1_salt.webp',
  },
  {
    id: 'fog_phantom',
    name: '짙은 안개 유령',
    subtitle: '2단원 · 시야 차단 응결체',
    unit: 2,
    isBoss: false,
    baseHp: 56,
    baseAtk: 12,
    baseReward: 115,
    image: 'images/textbook/u2_fog_forest.webp',
    backdropImage: 'images/game/bg_unit2_dew.webp',
  },
  {
    id: 'heatwave_spark',
    name: '열대야 불꽃 정령',
    subtitle: '3단원 · 고온 복사 공격체',
    unit: 3,
    isBoss: false,
    baseHp: 60,
    baseAtk: 13,
    baseReward: 125,
    image: 'images/textbook/u3_kitchen_heat.webp',
    backdropImage: 'images/game/bg_unit3_fire.webp',
  },
];

const BOSS_ENEMIES: EnemyBlueprint[] = [
  {
    id: 'boss_saltern_titan',
    name: '보스 · 염전 혼합물 거신',
    subtitle: '1단원 수호자 · 소금 결정 장갑',
    unit: 1,
    isBoss: true,
    baseHp: 78,
    baseAtk: 14,
    baseReward: 220,
    image: 'images/textbook/u1_saltern.webp',
    backdropImage: 'images/game/bg_unit1_salt.webp',
  },
  {
    id: 'boss_typhoon_dragon',
    name: '보스 · 초강력 태풍 기압룡',
    subtitle: '2단원 수호자 · 폭풍 연타',
    unit: 2,
    isBoss: true,
    baseHp: 90,
    baseAtk: 15,
    baseReward: 260,
    image: 'images/textbook/u2_sat_cloudy.webp',
    backdropImage: 'images/game/bg_unit2_dew.webp',
  },
  {
    id: 'boss_entropy_lord',
    name: '보스 · 용암 전도 대마왕',
    subtitle: '3단원 수호자 · 초고온 복사 폭주',
    unit: 3,
    isBoss: true,
    baseHp: 105,
    baseAtk: 17,
    baseReward: 320,
    image: 'images/textbook/u3_thermal_camera.webp',
    backdropImage: 'images/game/bg_unit3_fire.webp',
  },
];

export function rollEnemyIntent(enemy: Pick<DeckEnemy, 'stage' | 'isBoss' | 'strength'>, turnIndex: number): EnemyIntent {
  const tier = getDeckThreatTier(enemy.stage);
  const baseDmg = Math.round((enemy.isBoss ? 13 : 10) * tier.atkMultiplier) + enemy.strength;
  const pattern = turnIndex % 4;

  if (enemy.isBoss) {
    if (pattern === 0) {
      return {
        type: 'attack',
        label: `강력 공격 ${baseDmg}`,
        damage: baseDmg,
      };
    }
    if (pattern === 1) {
      const shield = Math.round(12 * tier.hpMultiplier);
      return {
        type: 'defend',
        label: `단단한 방어 +${shield} · 힘 +2`,
        damage: 0,
        shield,
        buffStrength: 2,
      };
    }
    if (pattern === 2) {
      const hitDmg = Math.max(5, Math.round(baseDmg * 0.62));
      return {
        type: 'multi_attack',
        label: `연속 강타 ${hitDmg} × 2`,
        damage: hitDmg,
        hits: 2,
      };
    }
    return {
      type: 'curse_attack',
      label: `저주 폭격 ${Math.round(baseDmg * 0.9)} + 오염`,
      damage: Math.round(baseDmg * 0.9),
      addCurse: true,
    };
  }

  if (pattern === 0 || pattern === 2) {
    return {
      type: 'attack',
      label: `공격 ${baseDmg}`,
      damage: baseDmg,
    };
  }
  if (pattern === 1) {
    const shield = Math.round(8 * tier.hpMultiplier);
    return {
      type: 'defend',
      label: `방어 +${shield}`,
      damage: 0,
      shield,
    };
  }
  return {
    type: 'buff_attack',
    label: `강타 ${Math.round(baseDmg * 1.15)} + 힘 +2`,
    damage: Math.round(baseDmg * 1.15),
    buffStrength: 2,
  };
}

export function spawnDeckEnemy(stage: number): DeckEnemy {
  const tier = getDeckThreatTier(stage);
  const isBoss = stage % 2 === 0;
  const pool = isBoss ? BOSS_ENEMIES : NORMAL_ENEMIES;
  const idx = isBoss
    ? Math.floor((stage / 2 - 1) % pool.length)
    : (stage - 1) % pool.length;
  const bp = pool[Math.max(0, idx)];

  const maxHp = Math.round(bp.baseHp * tier.hpMultiplier + (stage - 1) * 5);
  const baseEnemy: DeckEnemy = {
    id: `${bp.id}-s${stage}`,
    stage,
    name: bp.name,
    subtitle: bp.subtitle,
    unit: bp.unit,
    isBoss,
    image: bp.image,
    backdropImage: bp.backdropImage,
    maxHp,
    hp: maxHp,
    shield: isBoss ? Math.round(8 * tier.hpMultiplier) : 0,
    strength: Math.max(0, tier.level - 1),
    burn: 0,
    weakenTurns: 0,
    rewardGold: Math.round(bp.baseReward * tier.rewardMultiplier),
    intentIndex: 0,
    intent: { type: 'attack', label: '공격', damage: 10 },
  };
  baseEnemy.intent = rollEnemyIntent(baseEnemy, 0);
  return baseEnemy;
}

export function pickDraftRewardCards(stage: number, guaranteedRareOrLegend = false): ScienceCardDef[] {
  const tier = getDeckThreatTier(stage);
  const pool = Object.values(SCIENCE_CARDS).filter(
    (c) => c.rarity !== 'starter' && c.rarity !== 'curse'
  );
  const commons = pool.filter((c) => c.rarity === 'common');
  const rares = pool.filter((c) => c.rarity === 'rare');
  const legendaries = pool.filter((c) => c.rarity === 'legendary');

  const chosen: ScienceCardDef[] = [];
  const usedIds = new Set<string>();

  const pickFrom = (arr: ScienceCardDef[]) => {
    const avail = arr.filter((c) => !usedIds.has(c.id));
    if (avail.length === 0) return null;
    const item = avail[Math.floor(Math.random() * avail.length)];
    usedIds.add(item.id);
    return item;
  };

  for (let i = 0; i < 3; i += 1) {
    const roll = Math.random();
    let card: ScienceCardDef | null = null;
    if (i === 0 && (guaranteedRareOrLegend || stage >= 2)) {
      card =
        roll < 0.35 + tier.level * 0.1
          ? pickFrom(legendaries) ?? pickFrom(rares)
          : pickFrom(rares) ?? pickFrom(commons);
    } else if (roll < 0.18 + tier.level * 0.08) {
      card = pickFrom(legendaries) ?? pickFrom(rares);
    } else if (roll < 0.62) {
      card = pickFrom(rares) ?? pickFrom(commons);
    } else {
      card = pickFrom(commons) ?? pickFrom(rares);
    }
    if (card) chosen.push(card);
  }
  return chosen;
}

export function pickBossRelicReward(ownedRelicIds: string[]): ScienceRelic | null {
  const candidates = Object.values(DECK_RELICS).filter((r) => !ownedRelicIds.includes(r.id));
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export interface DeckQuizRewardResult {
  correct: boolean;
  nextStreak: number;
  manaGained: number;
  drawCards: number;
  shieldGained: number;
  goldGained: number;
  triggerRareDraft: boolean;
  empowerTurn: boolean;
  penaltyType?: 'enemy_enrage' | 'curse_card' | 'backlash_damage';
  penaltyDamage: number;
  curseCardId?: string;
  headline: string;
  detail: string;
}

export function evaluateDeckQuizAnswer(params: {
  isCorrect: boolean;
  currentStreak: number;
  stage: number;
}): DeckQuizRewardResult {
  const tier = getDeckThreatTier(params.stage);
  if (params.isCorrect) {
    const nextStreak = params.currentStreak + 1;
    const isFever = nextStreak > 0 && nextStreak % 3 === 0;
    const isCombo2 = nextStreak >= 2;
    const manaGained = isFever ? 3 : isCombo2 ? 3 : 2;
    const drawCards = isFever ? 2 : 1;
    const shieldGained = isCombo2 ? 12 : 0;
    const goldGained = Math.round((55 + nextStreak * 18) * tier.rewardMultiplier);

    return {
      correct: true,
      nextStreak,
      manaGained,
      drawCards,
      shieldGained,
      goldGained,
      triggerRareDraft: isFever,
      empowerTurn: isFever,
      penaltyDamage: 0,
      headline: isFever
        ? `${nextStreak}연속 피버! 마나 +${manaGained} · 카드 2장 · 희귀 카드 3택1 해금!`
        : isCombo2
          ? `${nextStreak}연속 정답! 마나 +${manaGained} · 방어도 +${shieldGained} · 1장 드로우`
          : `정답! 마나 +${manaGained} · 카드 1장 드로우 · +${goldGained}G`,
      detail: isFever
        ? '이번 턴 모든 공격/방어 효과가 +30% 증폭되며, 덱에 새 과학 카드를 영구 추가할 수 있습니다!'
        : '충전된 마나로 손패의 과학 카드를 조합해 적을 공략하세요.',
    };
  }

  // Wrong answer penalty (scales with threat tier, balanced & fair)
  const roll = Math.random();
  if (roll < 0.42) {
    const curseCardId = Math.random() < 0.5 ? 'curse_pollution' : 'curse_chill';
    const curseDef = SCIENCE_CARDS[curseCardId];
    return {
      correct: false,
      nextStreak: 0,
      manaGained: 0,
      drawCards: 0,
      shieldGained: 0,
      goldGained: 0,
      triggerRareDraft: false,
      empowerTurn: false,
      penaltyType: 'curse_card',
      penaltyDamage: 0,
      curseCardId,
      headline: `오답 페널티! 저주 카드 [${curseDef.name}] 손패 유입`,
      detail: '손패에 방해 카드가 들어왔습니다. 마나 1로 정화하거나 이슬 치유 카드로 제거하세요!',
    };
  }
  if (roll < 0.72) {
    return {
      correct: false,
      nextStreak: 0,
      manaGained: 0,
      drawCards: 0,
      shieldGained: 0,
      goldGained: 0,
      triggerRareDraft: false,
      empowerTurn: false,
      penaltyType: 'enemy_enrage',
      penaltyDamage: 0,
      headline: `오답 페널티! 적 분노(힘 +${2 + tier.level}) 발동`,
      detail: '실험 오차로 적의 공격력이 올라갔습니다. 방어 카드나 약화 카드로 대비하세요!',
    };
  }
  return {
    correct: false,
    nextStreak: 0,
    manaGained: 0,
    drawCards: 0,
    shieldGained: 0,
    goldGained: 0,
    triggerRareDraft: false,
    empowerTurn: false,
    penaltyType: 'backlash_damage',
    penaltyDamage: tier.wrongPenaltyDamage,
    headline: `오답 페널티! 실험 역류 피해 -${tier.wrongPenaltyDamage} HP`,
    detail: '체력이 감소했습니다. 다음 문제를 맞혀 마나와 치유 카드를 확보하세요!',
  };
}

export function calculateDeckRank(
  score: number,
  accuracy: number
): 'S' | 'A' | 'B' | 'C' {
  if (accuracy >= 85 || score >= 2800) return 'S';
  if (accuracy >= 70 || score >= 1900) return 'A';
  if (accuracy >= 50 || score >= 1100) return 'B';
  return 'C';
}
