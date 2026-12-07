import { gradeDescriptiveByKeywords } from './grading';
import { detectNonsenseSubjective } from './integrityMonitor';
import type { Question } from '../types';

export type TowerTypeId = 'magnet' | 'filter' | 'typhoon' | 'thermal' | 'fusion';

export interface TowerDef {
  id: TowerTypeId;
  name: string;
  unitTag: string;
  roleTag: string;
  description: string;
  cost: number;
  upgradeCost: (currLv: number) => number;
  damage: (lv: number) => number;
  range: (lv: number) => number; // normalized 0..1000 map units
  fireIntervalMs: (lv: number) => number;
  splashRadius?: number;
  slowFactor?: number; // e.g., 0.55 means 45% slow
  color: string;
  beamColor: string;
  textbookImage: string;
  kenneyBadge: string;
  legendary?: boolean;
}

export const SCIENCE_TOWERS: Record<TowerTypeId, TowerDef> = {
  magnet: {
    id: 'magnet',
    name: '자석 연사 포탑',
    unitTag: '1단원',
    roleTag: '고속 연사',
    description: '빠른 속도로 자기장 탄환을 발사해 단일 적을 집중 공격합니다.',
    cost: 60,
    upgradeCost: (lv) => (lv === 1 ? 70 : 110),
    damage: (lv) => 16 + (lv - 1) * 12,
    range: (lv) => 195 + (lv - 1) * 24,
    fireIntervalMs: (lv) => Math.max(320, 560 - (lv - 1) * 90),
    color: '#38bdf8',
    beamColor: '#7dd3fc',
    textbookImage: 'images/textbook/u1_salt_sand_mag.webp',
    kenneyBadge: 'images/kenney/gem_blue.png',
  },
  filter: {
    id: 'filter',
    name: '거름망 슬로우 탑',
    unitTag: '1단원',
    roleTag: '광역 감속',
    description: '적의 이동 속도를 45% 늦추고 지속 정화 피해를 입힙니다.',
    cost: 80,
    upgradeCost: (lv) => (lv === 1 ? 85 : 130),
    damage: (lv) => 11 + (lv - 1) * 8,
    range: (lv) => 185 + (lv - 1) * 26,
    fireIntervalMs: (lv) => Math.max(520, 780 - (lv - 1) * 100),
    splashRadius: 72,
    slowFactor: 0.55,
    color: '#34d399',
    beamColor: '#6ee7b7',
    textbookImage: 'images/textbook/u1_filter_setup.webp',
    kenneyBadge: 'images/kenney/icon_flask.png',
  },
  typhoon: {
    id: 'typhoon',
    name: '태풍 기압 대포',
    unitTag: '2단원',
    roleTag: '광역 폭발',
    description: '강력한 기압 충격파로 뭉쳐 있는 적 무리를 한꺼번에 날려버립니다!',
    cost: 100,
    upgradeCost: (lv) => (lv === 1 ? 105 : 155),
    damage: (lv) => 28 + (lv - 1) * 20,
    range: (lv) => 210 + (lv - 1) * 26,
    fireIntervalMs: (lv) => Math.max(760, 1120 - (lv - 1) * 130),
    splashRadius: 96,
    color: '#a78bfa',
    beamColor: '#c4b5fd',
    textbookImage: 'images/textbook/u2_wind_box_setup.webp',
    kenneyBadge: 'images/kenney/star_cartoon.png',
  },
  thermal: {
    id: 'thermal',
    name: '열화상 레이저 탑',
    unitTag: '3단원',
    roleTag: '초고화력 저격',
    description: '긴 사거리에서 보스·강철 적을 녹이는 고출력 열화상 빔을 발사합니다!',
    cost: 125,
    upgradeCost: (lv) => (lv === 1 ? 125 : 185),
    damage: (lv) => 46 + (lv - 1) * 32,
    range: (lv) => 265 + (lv - 1) * 30,
    fireIntervalMs: (lv) => Math.max(820, 1220 - (lv - 1) * 140),
    color: '#fb7185',
    beamColor: '#fdba74',
    textbookImage: 'images/textbook/u3_thermal_camera.webp',
    kenneyBadge: 'images/kenney/rpg_fire.png',
  },
  fusion: {
    id: 'fusion',
    name: '융합 단열 프리즘',
    unitTag: '전설 타워',
    roleTag: '초강력 광역+감속',
    description: '3연속 정답으로 해금! 광역 열화상 빔 + 감속 + 보너스 골드를 제공합니다.',
    cost: 155,
    upgradeCost: (lv) => (lv === 1 ? 150 : 210),
    damage: (lv) => 56 + (lv - 1) * 36,
    range: (lv) => 260 + (lv - 1) * 28,
    fireIntervalMs: (lv) => Math.max(600, 880 - (lv - 1) * 100),
    splashRadius: 85,
    slowFactor: 0.6,
    color: '#fbbf24',
    beamColor: '#fde047',
    textbookImage: 'images/textbook/u3_fusion_insulator.webp',
    kenneyBadge: 'images/kenney/icon_crown.png',
    legendary: true,
  },
};

export const TOWER_LIST: TowerDef[] = [
  SCIENCE_TOWERS.magnet,
  SCIENCE_TOWERS.filter,
  SCIENCE_TOWERS.typhoon,
  SCIENCE_TOWERS.thermal,
  SCIENCE_TOWERS.fusion,
];

/**
 * S-curve path waypoints on a 1000 × 520 logical coordinate arena (iPad Landscape!)
 */
export const TD_PATH_POINTS: Array<{ x: number; y: number }> = [
  { x: 40, y: 115 },
  { x: 255, y: 115 },
  { x: 255, y: 405 },
  { x: 525, y: 405 },
  { x: 525, y: 120 },
  { x: 775, y: 120 },
  { x: 775, y: 375 },
  { x: 945, y: 375 },
];

export interface TowerSlotDef {
  id: number;
  x: number; // 0..1000
  y: number; // 0..520
  label: string;
}

export const TD_TOWER_SLOTS: TowerSlotDef[] = [
  { id: 0, x: 155, y: 215, label: '슬롯 1' },
  { id: 1, x: 355, y: 120, label: '슬롯 2' },
  { id: 2, x: 385, y: 310, label: '슬롯 3' },
  { id: 3, x: 155, y: 395, label: '슬롯 4' },
  { id: 4, x: 650, y: 225, label: '슬롯 5' },
  { id: 5, x: 650, y: 410, label: '슬롯 6' },
  { id: 6, x: 875, y: 130, label: '슬롯 7' },
  { id: 7, x: 865, y: 280, label: '슬롯 8' },
];

export interface PlacedTower {
  slotId: number;
  typeId: TowerTypeId;
  level: 1 | 2 | 3;
  lastFireAt: number;
}

export interface WaveEnemySpec {
  id: string;
  name: string;
  image: string;
  maxHp: number;
  speed: number; // logical units per second
  rewardGold: number;
  rewardCores: number;
  baseDamage: number;
  isBoss: boolean;
  isArmored?: boolean;
}

export interface TdThreatTier {
  level: 1 | 2 | 3 | 4;
  label: string;
  badgeStyle: string;
  missBaseDmg: number;
  rewardMult: number;
}

export function getTdThreatTier(wave: number, progressRatio: number): TdThreatTier {
  const score = progressRatio + (wave - 1) * 0.22;
  if (score >= 0.95) {
    return {
      level: 4,
      label: '위험도 Lv.4 · 극한 웨이브',
      badgeStyle: 'bg-gradient-to-r from-rose-600 to-purple-600 text-white ring-1 ring-rose-300',
      missBaseDmg: 18,
      rewardMult: 1.55,
    };
  }
  if (score >= 0.6) {
    return {
      level: 3,
      label: '위험도 Lv.3 · 정예 공세',
      badgeStyle: 'bg-orange-500/30 text-orange-200 ring-1 ring-orange-400',
      missBaseDmg: 14,
      rewardMult: 1.35,
    };
  }
  if (score >= 0.25) {
    return {
      level: 2,
      label: '위험도 Lv.2 · 경계 태세',
      badgeStyle: 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/70',
      missBaseDmg: 11,
      rewardMult: 1.15,
    };
  }
  return {
    level: 1,
    label: '위험도 Lv.1 · 초기 방어',
    badgeStyle: 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/60',
    missBaseDmg: 8,
    rewardMult: 1.0,
  };
}

export function buildWaveEnemyQueue(
  wave: number,
  progressRatio: number,
  enragedBoost: boolean
): WaveEnemySpec[] {
  const scale = (1 + (wave - 1) * 0.36 + progressRatio * 0.5) * (enragedBoost ? 1.2 : 1);
  const speedScale = (1 + Math.min(0.42, (wave - 1) * 0.06)) * (enragedBoost ? 1.12 : 1);
  const count = Math.min(14, 5 + wave * 2);
  const isBossWave = wave % 2 === 0;
  const queue: WaveEnemySpec[] = [];

  for (let i = 0; i < count; i++) {
    const pick = (wave + i) % 4;
    if (pick === 0) {
      queue.push({
        id: `w${wave}-e${i}`,
        name: '진흙 혼합물 슬라임',
        image: 'images/textbook/u1_gravel_sand_real.webp',
        maxHp: Math.round(52 * scale),
        speed: Math.round(74 * speedScale),
        rewardGold: Math.round(22 * (1 + wave * 0.12)),
        rewardCores: 8,
        baseDamage: 7,
        isBoss: false,
      });
    } else if (pick === 1) {
      queue.push({
        id: `w${wave}-e${i}`,
        name: '폭우 돌풍 정령',
        image: 'images/textbook/u2_weather_rain_street.webp',
        maxHp: Math.round(42 * scale),
        speed: Math.round(102 * speedScale),
        rewardGold: Math.round(25 * (1 + wave * 0.12)),
        rewardCores: 9,
        baseDamage: 8,
        isBoss: false,
      });
    } else if (pick === 2) {
      queue.push({
        id: `w${wave}-e${i}`,
        name: '철가루 장갑 골렘',
        image: 'images/textbook/u1_salt_sand_mag.webp',
        maxHp: Math.round(82 * scale),
        speed: Math.round(58 * speedScale),
        rewardGold: Math.round(32 * (1 + wave * 0.12)),
        rewardCores: 12,
        baseDamage: 10,
        isBoss: false,
        isArmored: true,
      });
    } else {
      queue.push({
        id: `w${wave}-e${i}`,
        name: '열폭주 불꽃 드론',
        image: 'images/game/bg_unit3_fire.webp',
        maxHp: Math.round(62 * scale),
        speed: Math.round(86 * speedScale),
        rewardGold: Math.round(28 * (1 + wave * 0.12)),
        rewardCores: 10,
        baseDamage: 9,
        isBoss: false,
      });
    }
  }

  if (isBossWave) {
    const bossPool = [
      { name: '기름 유출 거대 크라켄', image: 'images/textbook/u1_oil_spill.webp' },
      { name: '초대형 기상 태풍 드래곤', image: 'images/textbook/u2_sat_mixed.webp' },
      { name: '극한 열에너지 폭주 보스', image: 'images/textbook/u3_fusion_insulator.webp' },
    ];
    const b = bossPool[(Math.floor(wave / 2) - 1 + bossPool.length) % bossPool.length];
    queue.push({
      id: `w${wave}-boss`,
      name: b.name,
      image: b.image,
      maxHp: Math.round(240 * scale),
      speed: Math.round(52 * speedScale),
      rewardGold: Math.round(140 * (1 + wave * 0.15)),
      rewardCores: 45,
      baseDamage: 22,
      isBoss: true,
      isArmored: wave >= 4,
    });
  }

  return queue;
}

export interface TdGameState {
  wave: number;
  wavesCleared: number;
  baseHp: number;
  maxBaseHp: number;
  cores: number;
  gold: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  wrongCount: number;
  focusedCount: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  fusionUnlocked: boolean;
  purifyCharges: number; // Full-screen ultimate wave!
  nextWaveEnraged: boolean;
  towers: Record<number, PlacedTower>;
  logs: string[];
}

export function createInitialTdState(): TdGameState {
  return {
    wave: 1,
    wavesCleared: 0,
    baseHp: 100,
    maxBaseHp: 100,
    cores: 120, // Enough to build 1~2 starter towers immediately!
    gold: 100,
    streak: 0,
    maxStreak: 0,
    correctCount: 0,
    wrongCount: 0,
    focusedCount: 0,
    enemiesDefeated: 0,
    bossesDefeated: 0,
    fusionUnlocked: false,
    purifyCharges: 1, // 1 starter ultimate wave so students can feel its dopamine!
    nextWaveEnraged: false,
    towers: {},
    logs: ['과학 방어 기지 가동! 빈 슬롯에 타워를 건설하고 [문제 풀기]로 과학 코어를 모아 웨이브를 막아내세요!'],
  };
}

export function computeTdScore(state: TdGameState): number {
  const towerScore = Object.values(state.towers).reduce(
    (sum, t) => sum + t.level * (t.typeId === 'fusion' ? 140 : 85),
    0
  );
  return (
    state.gold +
    state.wavesCleared * 220 +
    state.enemiesDefeated * 24 +
    state.bossesDefeated * 280 +
    towerScore +
    state.baseHp * 3
  );
}

export interface TdQuizResult {
  isCorrect: boolean;
  newStreak: number;
  coresGain: number;
  goldGain: number;
  unlockedFusion: boolean;
  gainedPurify: boolean;
  baseHpDelta: number;
  enragedTriggered: boolean;
  headline: string;
  detail: string;
  nextState: TdGameState;
}

export function evaluateTdQuizAnswer(params: {
  state: TdGameState;
  question: Question;
  response: string | number | null;
  elapsedSeconds: number;
  progressRatio: number;
}): TdQuizResult {
  const { state, question, response, elapsedSeconds, progressRatio } = params;
  const threat = getTdThreatTier(state.wave, progressRatio);
  const wasFocused = elapsedSeconds >= (question.type === 'descriptive' ? 7 : 4);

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
      if (auto.earnedPoints >= question.points * 0.5) isCorrect = true;
    }
  }

  if (isCorrect) {
    const newStreak = state.streak + 1;
    const baseCores =
      newStreak === 1 ? 65 : newStreak === 2 ? 95 : newStreak === 3 ? 130 : 170;
    const coresGain = Math.round((baseCores + (wasFocused ? 15 : 0)) * threat.rewardMult);
    const goldGain = Math.round((40 + newStreak * 25) * threat.rewardMult);
    const unlockedFusion = !state.fusionUnlocked && newStreak >= 3;
    const gainedPurify = newStreak >= 3 && newStreak % 3 === 0;
    const healBase = newStreak >= 4 ? 12 : 0;

    const logLine = `${
      newStreak >= 2 ? `${newStreak}연속 정답!` : '정답!'
    } 과학 코어 +${coresGain} · +${goldGain}G${
      unlockedFusion ? ' · 전설 타워 [융합 단열 프리즘] 해금!' : ''
    }${gainedPurify ? ' · 필살기 [정화파] +1!' : ''}`;

    const nextState: TdGameState = {
      ...state,
      cores: state.cores + coresGain,
      gold: state.gold + goldGain,
      baseHp: Math.min(state.maxBaseHp, state.baseHp + healBase),
      streak: newStreak,
      maxStreak: Math.max(state.maxStreak, newStreak),
      correctCount: state.correctCount + 1,
      focusedCount: state.focusedCount + (wasFocused ? 1 : 0),
      fusionUnlocked: state.fusionUnlocked || unlockedFusion,
      purifyCharges: state.purifyCharges + (gainedPurify ? 1 : 0),
      logs: [logLine, ...state.logs].slice(0, 8),
    };

    return {
      isCorrect: true,
      newStreak,
      coresGain,
      goldGain,
      unlockedFusion,
      gainedPurify,
      baseHpDelta: healBase,
      enragedTriggered: false,
      headline:
        newStreak >= 3 ? `${newStreak}연속 방어 보너스 폭발!` : '정답! 과학 코어 충전!',
      detail: logLine,
      nextState,
    };
  }

  // WRONG -> Base Shield Damage OR Next Wave Enrage!
  const triggerEnrage = !state.nextWaveEnraged && Math.random() < 0.45;
  const dmg = triggerEnrage ? Math.round(threat.missBaseDmg * 0.5) : threat.missBaseDmg;
  const nextHp = Math.max(10, state.baseHp - dmg);
  const penaltyMsg = triggerEnrage
    ? `기지 방어막 -${dmg} & 다음 웨이브 [적 폭주 경보(+20% 강화)] 발동!`
    : `기지 방어막 -${dmg} 손상! (연속 콤보 초기화)`;

  const nextState: TdGameState = {
    ...state,
    baseHp: nextHp,
    streak: 0,
    wrongCount: state.wrongCount + 1,
    nextWaveEnraged: state.nextWaveEnraged || triggerEnrage,
    logs: [`오답 페널티 · ${penaltyMsg}`, ...state.logs].slice(0, 8),
  };

  return {
    isCorrect: false,
    newStreak: 0,
    coresGain: 0,
    goldGain: 0,
    unlockedFusion: false,
    gainedPurify: false,
    baseHpDelta: -dmg,
    enragedTriggered: triggerEnrage,
    headline: '오답! 기지 방어망에 타격이 발생했습니다!',
    detail: penaltyMsg,
    nextState,
  };
}

export function getTdRankGrade(score: number): {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  subtitle: string;
  medalImage: string;
  gradient: string;
} {
  if (score >= 2200) {
    return {
      grade: 'S',
      title: '무적의 과학 기지 총사령관',
      subtitle: '철벽 타워 배치와 정확한 과학 실력으로 모든 웨이브를 완파했습니다!',
      medalImage: 'images/kenney/medal_1.png',
      gradient: 'from-amber-400 via-orange-500 to-rose-600',
    };
  }
  if (score >= 1350) {
    return {
      grade: 'A',
      title: '최정예 방어 전략가',
      subtitle: '타워 업그레이드와 필살기 운용으로 기지를 멋지게 지켜냈습니다!',
      medalImage: 'images/kenney/medal_9.png',
      gradient: 'from-indigo-500 via-blue-600 to-cyan-600',
    };
  }
  if (score >= 750) {
    return {
      grade: 'B',
      title: '든든한 과학 기지 수호자',
      subtitle: '끝까지 침착하게 문제를 풀며 방어선을 유지했습니다!',
      medalImage: 'images/kenney/medal_5.png',
      gradient: 'from-emerald-500 via-teal-600 to-cyan-600',
    };
  }
  return {
    grade: 'C',
    title: '새싹 기지 방어 대원',
    subtitle: '첫 기지 방어를 완주했습니다! 다음엔 3연속 정답으로 전설 타워를 해금해 보세요!',
    medalImage: 'images/kenney/medal_3.png',
    gradient: 'from-sky-500 via-indigo-600 to-purple-600',
  };
}
