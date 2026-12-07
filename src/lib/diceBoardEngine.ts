import { gradeDescriptiveByKeywords } from './grading';
import { detectNonsenseSubjective } from './integrityMonitor';
import type { Question } from '../types';

export type BoardTileKind =
  | 'start'
  | 'lab'
  | 'treasure'
  | 'chance'
  | 'trap'
  | 'shop'
  | 'warp'
  | 'boss';

export interface BoardTile {
  index: number;
  kind: BoardTileKind;
  name: string;
  shortLabel: string;
  unitNumber?: number;
  price?: number;
  baseDividend?: number;
  image: string;
  bgImage?: string;
  accentBg: string;
  accentBorder: string;
}

export const BOARD_TOKEN_OPTIONS = [
  { id: 'duo', name: '탐험 듀오', image: 'images/game/char_jump_duo.webp' },
  { id: 'boy', name: '열정 연구원', image: 'images/game/char_boy.webp' },
  { id: 'girl', name: '기상 탐험가', image: 'images/game/char_girl.webp' },
  { id: 'pets', name: '펭귄과 여우', image: 'images/game/char_penguin_fox.webp' },
];

/**
 * 24-tile perimeter loop (8 top: 0..7, 4 right: 8..11, 8 bottom: 12..19, 4 left: 20..23)
 * Grid coordinates (col: 1..8, row: 1..6) for a gorgeous iPad Landscape Board!
 */
export const BOARD_TILES: BoardTile[] = [
  // Top row (left -> right): 0..7
  {
    index: 0,
    kind: 'start',
    name: '과학 연구본부 (출발)',
    shortLabel: 'START',
    image: 'images/kenney/medal_1.png',
    bgImage: 'images/textbook/u3_living_home.webp',
    accentBg: 'from-amber-400 to-orange-500',
    accentBorder: 'border-amber-300',
  },
  {
    index: 1,
    kind: 'lab',
    name: '소금 염전 연구소',
    shortLabel: '소금 염전',
    unitNumber: 1,
    price: 120,
    baseDividend: 70,
    image: 'images/textbook/u1_saltern.webp',
    accentBg: 'from-indigo-500 to-blue-600',
    accentBorder: 'border-indigo-300',
  },
  {
    index: 2,
    kind: 'treasure',
    name: '황금 보물섬',
    shortLabel: '보물섬',
    image: 'images/kenney/crate_gold.png',
    bgImage: 'images/textbook/u1_mineral_ore.webp',
    accentBg: 'from-yellow-400 to-amber-500',
    accentBorder: 'border-yellow-300',
  },
  {
    index: 3,
    kind: 'lab',
    name: '거름 정수 기지',
    shortLabel: '정수 기지',
    unitNumber: 1,
    price: 150,
    baseDividend: 85,
    image: 'images/textbook/u1_filter_setup.webp',
    accentBg: 'from-indigo-500 to-blue-600',
    accentBorder: 'border-indigo-300',
  },
  {
    index: 4,
    kind: 'chance',
    name: '황금 열쇠 찬스',
    shortLabel: '황금 열쇠',
    image: 'images/kenney/crate_mystery.png',
    bgImage: 'images/textbook/u1_ai_sorter_illus.webp',
    accentBg: 'from-fuchsia-500 to-purple-600',
    accentBorder: 'border-fuchsia-300',
  },
  {
    index: 5,
    kind: 'lab',
    name: '기름 분리 선박',
    shortLabel: '기름 분리',
    unitNumber: 1,
    price: 180,
    baseDividend: 100,
    image: 'images/textbook/u1_oil_spill.webp',
    accentBg: 'from-indigo-500 to-blue-600',
    accentBorder: 'border-indigo-300',
  },
  {
    index: 6,
    kind: 'trap',
    name: '혼합물 소용돌이',
    shortLabel: '함정',
    image: 'images/textbook/u1_gravel_sand_real.webp',
    accentBg: 'from-rose-600 to-red-700',
    accentBorder: 'border-rose-400',
  },
  {
    index: 7,
    kind: 'shop',
    name: '비밀 아이템 상점',
    shortLabel: '상점',
    image: 'images/kenney/diamond_cyan.png',
    bgImage: 'images/textbook/u1_portable_filter.webp',
    accentBg: 'from-cyan-500 to-teal-600',
    accentBorder: 'border-cyan-300',
  },

  // Right column (top -> bottom): 8..11
  {
    index: 8,
    kind: 'lab',
    name: '이슬·안개 관측소',
    shortLabel: '안개 관측',
    unitNumber: 2,
    price: 160,
    baseDividend: 90,
    image: 'images/game/bg_unit2_dew.webp',
    accentBg: 'from-sky-500 to-cyan-600',
    accentBorder: 'border-sky-300',
  },
  {
    index: 9,
    kind: 'treasure',
    name: '구름 보물상자',
    shortLabel: '보물상자',
    image: 'images/kenney/crate_gold.png',
    bgImage: 'images/textbook/u2_weather_park.webp',
    accentBg: 'from-yellow-400 to-amber-500',
    accentBorder: 'border-yellow-300',
  },
  {
    index: 10,
    kind: 'lab',
    name: '기압·태풍 레이더',
    shortLabel: '기압 레이더',
    unitNumber: 2,
    price: 200,
    baseDividend: 115,
    image: 'images/textbook/u2_weather_tablet.webp',
    accentBg: 'from-sky-500 to-cyan-600',
    accentBorder: 'border-sky-300',
  },
  {
    index: 11,
    kind: 'warp',
    name: '초광속 워프 게이트',
    shortLabel: '워프!',
    image: 'images/kenney/diamond_purple.png',
    bgImage: 'images/textbook/u2_sat_clear.webp',
    accentBg: 'from-violet-600 to-indigo-700',
    accentBorder: 'border-violet-300',
  },

  // Bottom row (right -> left): 12..19
  {
    index: 12,
    kind: 'boss',
    name: '전설의 과학 보스섬',
    shortLabel: '보스 섬',
    image: 'images/kenney/icon_crown.png',
    bgImage: 'images/textbook/u3_fusion_insulator.webp',
    accentBg: 'from-amber-500 via-rose-600 to-purple-700',
    accentBorder: 'border-amber-300',
  },
  {
    index: 13,
    kind: 'lab',
    name: '해풍·육풍 등대',
    shortLabel: '바람 등대',
    unitNumber: 2,
    price: 210,
    baseDividend: 120,
    image: 'images/textbook/u2_wind_box_setup.webp',
    accentBg: 'from-sky-500 to-cyan-600',
    accentBorder: 'border-sky-300',
  },
  {
    index: 14,
    kind: 'trap',
    name: '초대형 태풍 경보',
    shortLabel: '태풍 함정',
    image: 'images/textbook/u2_sat_mixed.webp',
    accentBg: 'from-rose-600 to-red-700',
    accentBorder: 'border-rose-400',
  },
  {
    index: 15,
    kind: 'chance',
    name: '황금 열쇠 찬스',
    shortLabel: '황금 열쇠',
    image: 'images/kenney/crate_mystery.png',
    bgImage: 'images/textbook/u2_weather_icons.webp',
    accentBg: 'from-fuchsia-500 to-purple-600',
    accentBorder: 'border-fuchsia-300',
  },
  {
    index: 16,
    kind: 'lab',
    name: '구리판 전도 센터',
    shortLabel: '전도 센터',
    unitNumber: 3,
    price: 220,
    baseDividend: 130,
    image: 'images/textbook/u3_copper_straight.webp',
    accentBg: 'from-orange-500 to-rose-600',
    accentBorder: 'border-orange-300',
  },
  {
    index: 17,
    kind: 'treasure',
    name: '열에너지 금고',
    shortLabel: '황금 금고',
    image: 'images/kenney/coin_gold.png',
    bgImage: 'images/textbook/u3_camping.webp',
    accentBg: 'from-yellow-400 to-amber-500',
    accentBorder: 'border-yellow-300',
  },
  {
    index: 18,
    kind: 'lab',
    name: '열화상 관측 타워',
    shortLabel: '열화상 타워',
    unitNumber: 3,
    price: 250,
    baseDividend: 150,
    image: 'images/textbook/u3_thermal_camera.webp',
    accentBg: 'from-orange-500 to-rose-600',
    accentBorder: 'border-orange-300',
  },
  {
    index: 19,
    kind: 'shop',
    name: '비밀 아이템 상점',
    shortLabel: '상점',
    image: 'images/kenney/diamond_cyan.png',
    bgImage: 'images/textbook/u3_greenhouse_therm.webp',
    accentBg: 'from-cyan-500 to-teal-600',
    accentBorder: 'border-cyan-300',
  },

  // Left column (bottom -> top): 20..23
  {
    index: 20,
    kind: 'lab',
    name: '우주 단열 돔 기지',
    shortLabel: '단열 돔',
    unitNumber: 3,
    price: 280,
    baseDividend: 170,
    image: 'images/textbook/u3_fusion_insulator.webp',
    accentBg: 'from-orange-500 to-rose-600',
    accentBorder: 'border-orange-300',
  },
  {
    index: 21,
    kind: 'trap',
    name: '열폭주 과열 지대',
    shortLabel: '과열 함정',
    image: 'images/game/bg_unit3_fire.webp',
    accentBg: 'from-rose-600 to-red-700',
    accentBorder: 'border-rose-400',
  },
  {
    index: 22,
    kind: 'chance',
    name: '황금 열쇠 찬스',
    shortLabel: '황금 열쇠',
    image: 'images/kenney/crate_mystery.png',
    bgImage: 'images/textbook/u3_handwarmer.webp',
    accentBg: 'from-fuchsia-500 to-purple-600',
    accentBorder: 'border-fuchsia-300',
  },
  {
    index: 23,
    kind: 'treasure',
    name: '대박 다이아 섬',
    shortLabel: '다이아 섬',
    image: 'images/kenney/diamond_gold.png',
    bgImage: 'images/textbook/u3_rad_sun_plate.webp',
    accentBg: 'from-amber-400 to-yellow-500',
    accentBorder: 'border-amber-300',
  },
];

/**
 * Returns 1-based CSS grid { col, row } on an 8×6 landscape board!
 */
export function getBoardTileCoords(index: number): { col: number; row: number } {
  const i = ((index % 24) + 24) % 24;
  if (i <= 7) return { col: i + 1, row: 1 }; // top: (1,1)..(8,1)
  if (i <= 11) return { col: 8, row: i - 6 }; // right: (8,2)..(8,5)
  if (i <= 19) return { col: 20 - i, row: 6 }; // bottom: (8,6)..(1,6)
  return { col: 1, row: 25 - i }; // left: (1,5)..(1,2)
}

export type BoardItemRarity = 'common' | 'rare' | 'legendary';

export type BoardItemId =
  | 'extra_dice'
  | 'gold_pouch'
  | 'cleanse_potion'
  | 'double_dice'
  | 'precision_dice'
  | 'curse_shield'
  | 'gold_blessing'
  | 'warp_ticket'
  | 'royal_jackpot';

export interface BoardItemDef {
  id: BoardItemId;
  name: string;
  rarity: BoardItemRarity;
  rarityLabel: string;
  description: string;
  shopPrice: number;
  image: string;
  textbookImage: string;
  badgeStyle: string;
}

export const BOARD_ITEMS: Record<BoardItemId, BoardItemDef> = {
  extra_dice: {
    id: 'extra_dice',
    name: '보너스 주사위',
    rarity: 'common',
    rarityLabel: '일반',
    description: '사용 즉시 주사위 +1개를 충전합니다.',
    shopPrice: 120,
    image: 'images/kenney/rpg_dice_3d.png',
    textbookImage: 'images/textbook/u1_ai_sorter_illus.webp',
    badgeStyle: 'border-slate-300 bg-slate-100 text-slate-800',
  },
  gold_pouch: {
    id: 'gold_pouch',
    name: '탐구 골드 주머니',
    rarity: 'common',
    rarityLabel: '일반',
    description: '사용 즉시 +150 골드를 획득합니다.',
    shopPrice: 110,
    image: 'images/kenney/coin_gold.png',
    textbookImage: 'images/textbook/u1_mineral_ore.webp',
    badgeStyle: 'border-slate-300 bg-slate-100 text-slate-800',
  },
  cleanse_potion: {
    id: 'cleanse_potion',
    name: '간이 정수 해독 물약',
    rarity: 'common',
    rarityLabel: '일반',
    description: '현재 걸려 있는 모든 저주를 말끔히 해제합니다.',
    shopPrice: 100,
    image: 'images/kenney/icon_flask.png',
    textbookImage: 'images/textbook/u1_portable_filter.webp',
    badgeStyle: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  double_dice: {
    id: 'double_dice',
    name: '더블 주사위 부스터',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '다음 굴림에서 주사위 2개를 굴려 2~12칸 전진합니다!',
    shopPrice: 180,
    image: 'images/kenney/gem_blue.png',
    textbookImage: 'images/textbook/u2_wind_box_setup.webp',
    badgeStyle: 'border-cyan-400 bg-cyan-50 text-cyan-900',
  },
  precision_dice: {
    id: 'precision_dice',
    name: '황금 지정 주사위',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '원하는 숫자(1~6)를 직접 골라 정확히 원하는 칸에 착지!',
    shopPrice: 220,
    image: 'images/kenney/diamond_cyan.png',
    textbookImage: 'images/textbook/u2_weather_tablet.webp',
    badgeStyle: 'border-cyan-400 bg-cyan-50 text-cyan-900',
  },
  curse_shield: {
    id: 'curse_shield',
    name: '단열 수호 방패',
    rarity: 'rare',
    rarityLabel: '레어',
    description: '함정/저주/오답 페널티를 1회 완벽 방어!',
    shopPrice: 190,
    image: 'images/kenney/icon_shield.png',
    textbookImage: 'images/textbook/u3_diy_insulator.webp',
    badgeStyle: 'border-sky-400 bg-sky-50 text-sky-900',
  },
  gold_blessing: {
    id: 'gold_blessing',
    name: '태양열 황금 2배 축복',
    rarity: 'legendary',
    rarityLabel: '전설',
    description: '앞으로 3턴 동안 모든 골드·월급·배당금이 2배가 됩니다!',
    shopPrice: 300,
    image: 'images/kenney/diamond_gold.png',
    textbookImage: 'images/textbook/u3_rad_sun_plate.webp',
    badgeStyle: 'border-amber-400 bg-amber-50 text-amber-900',
  },
  warp_ticket: {
    id: 'warp_ticket',
    name: '인공위성 보물 워프권',
    rarity: 'legendary',
    rarityLabel: '전설',
    description: '가장 가까운 보물섬으로 순간이동하고 +180 골드를 받습니다!',
    shopPrice: 280,
    image: 'images/kenney/diamond_purple.png',
    textbookImage: 'images/textbook/u2_sat_clear.webp',
    badgeStyle: 'border-amber-400 bg-amber-50 text-amber-900',
  },
  royal_jackpot: {
    id: 'royal_jackpot',
    name: '전설의 융합 과학 왕관',
    rarity: 'legendary',
    rarityLabel: '전설',
    description: '즉시 +400 골드 + 주사위 +2개 + 모든 저주 해제!',
    shopPrice: 420,
    image: 'images/kenney/icon_crown.png',
    textbookImage: 'images/textbook/u3_fusion_insulator.webp',
    badgeStyle: 'border-amber-400 bg-amber-50 text-amber-900',
  },
};

export const COMMON_ITEM_POOL: BoardItemId[] = ['extra_dice', 'gold_pouch', 'cleanse_potion'];
export const RARE_ITEM_POOL: BoardItemId[] = ['double_dice', 'precision_dice', 'curse_shield'];
export const LEGENDARY_ITEM_POOL: BoardItemId[] = [
  'gold_blessing',
  'warp_ticket',
  'royal_jackpot',
];

export type CurseKind = 'turtle' | 'tax' | 'reverse';

export interface ActiveCurse {
  kind: CurseKind;
  name: string;
  description: string;
  turnsLeft: number;
}

export const CURSE_CATALOG: Record<CurseKind, Omit<ActiveCurse, 'turnsLeft'>> = {
  turtle: {
    kind: 'turtle',
    name: '거북이 저주',
    description: '주사위 눈이 1~3으로 제한됩니다',
  },
  tax: {
    kind: 'tax',
    name: '세금 폭탄 저주',
    description: '말판 골드 보상이 절반으로 줄어듭니다',
  },
  reverse: {
    kind: 'reverse',
    name: '거꾸로 바람 저주',
    description: '다음 1회 주사위 이동이 뒤로 갑니다',
  },
};

export interface BoardInventoryItem {
  uid: string;
  itemId: BoardItemId;
}

export interface DiceBoardState {
  position: number; // 0..23
  laps: number;
  gold: number;
  dice: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  wrongCount: number;
  focusedCount: number;
  ownedLabs: Record<number, number>; // tileIndex -> level (1..3)
  inventory: BoardInventoryItem[];
  curse: ActiveCurse | null;
  doubleDiceArmed: boolean;
  shieldArmed: boolean;
  goldDoubleTurns: number;
  bossVisits: number;
  eventLogs: string[];
}

export function createInitialDiceBoardState(): DiceBoardState {
  return {
    position: 0,
    laps: 0,
    gold: 200, // Starter allowance so first landmark purchase feels exciting!
    dice: 1,   // 1 welcome starter die so students can immediately experience rolling!
    streak: 0,
    maxStreak: 0,
    correctCount: 0,
    wrongCount: 0,
    focusedCount: 0,
    ownedLabs: {},
    inventory: [
      { uid: 'starter-shield', itemId: 'curse_shield' },
    ],
    curse: null,
    doubleDiceArmed: false,
    shieldArmed: false,
    goldDoubleTurns: 0,
    bossVisits: 0,
    eventLogs: ['과학 마블 탐험 시작! 상단 [문제 풀기]를 눌러 주사위와 골드, 레어 아이템을 모아보세요!'],
  };
}

export function computeTotalAssets(state: DiceBoardState): number {
  let labValue = 0;
  for (const [tileIdxStr, level] of Object.entries(state.ownedLabs)) {
    const tile = BOARD_TILES[Number(tileIdxStr)];
    if (tile?.price) {
      labValue += tile.price * level;
    }
  }
  return state.gold + labValue;
}

export interface QuizBoardRewardResult {
  isCorrect: boolean;
  isPartialDescriptive: boolean;
  newStreak: number;
  diceDelta: number;
  goldDelta: number;
  grantedItem: BoardItemDef | null;
  penaltySummary: string | null;
  removedItemName: string | null;
  appliedCurse: ActiveCurse | null;
  shieldBlockedPenalty: boolean;
  headline: string;
  detail: string;
  nextState: DiceBoardState;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export interface BoardDangerTier {
  level: 1 | 2 | 3 | 4;
  label: string;
  trapDamage: number;
  trapCurseChance: number;
  wrongGoldLoss: number;
  curseTurns: number;
  rewardMult: number;
  badgeStyle: string;
}

export function getBoardDangerTier(progressRatio: number, laps: number): BoardDangerTier {
  const score = progressRatio + laps * 0.22;
  if (score >= 0.82) {
    return {
      level: 4,
      label: '위험도 Lv.4 · 극한 파이널',
      trapDamage: 210,
      trapCurseChance: 0.9,
      wrongGoldLoss: 170,
      curseTurns: 3,
      rewardMult: 1.55,
      badgeStyle: 'bg-gradient-to-r from-rose-600 to-purple-600 text-white ring-1 ring-rose-300',
    };
  }
  if (score >= 0.55) {
    return {
      level: 3,
      label: '위험도 Lv.3 · 고위험',
      trapDamage: 155,
      trapCurseChance: 0.55,
      wrongGoldLoss: 130,
      curseTurns: 3,
      rewardMult: 1.35,
      badgeStyle: 'bg-orange-500/30 text-orange-200 ring-1 ring-orange-400',
    };
  }
  if (score >= 0.25) {
    return {
      level: 2,
      label: '위험도 Lv.2 · 긴장 상승',
      trapDamage: 115,
      trapCurseChance: 0.25,
      wrongGoldLoss: 100,
      curseTurns: 2,
      rewardMult: 1.15,
      badgeStyle: 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/70',
    };
  }
  return {
    level: 1,
    label: '위험도 Lv.1 · 평온',
    trapDamage: 75,
    trapCurseChance: 0,
    wrongGoldLoss: 75,
    curseTurns: 2,
    rewardMult: 1.0,
    badgeStyle: 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/60',
  };
}

/**
 * Evaluates 1 quiz answer inside the Dice Board Game:
 * - 1st correct -> +1 Die (+ base Gold)
 * - Streak 2+ -> escalates Gold + random Common/Rare/Legendary Item!
 * - Wrong -> Penalty escalates with progress dangerTier!
 */
export function evaluateBoardQuizAnswer(params: {
  state: DiceBoardState;
  question: Question;
  response: string | number | null;
  elapsedSeconds: number;
  progressRatio?: number;
}): QuizBoardRewardResult {
  const { state, question, response, elapsedSeconds, progressRatio = 0 } = params;
  const danger = getBoardDangerTier(progressRatio, state.laps);
  const wasFocused = elapsedSeconds >= (question.type === 'descriptive' ? 7 : 4);

  let isCorrect = false;
  let isPartialDescriptive = false;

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
    // Descriptive: keyword auto-grader!
    const text = String(response ?? '').trim();
    if (!detectNonsenseSubjective(text, 'descriptive', question.prompt)) {
      const auto = gradeDescriptiveByKeywords(question, text);
      if (auto.earnedPoints >= question.points * 0.5) {
        isCorrect = true;
        isPartialDescriptive = auto.earnedPoints < question.points;
      }
    }
  }

  if (isCorrect) {
    const newStreak = state.streak + 1;
    const diceDelta = newStreak >= 4 ? 2 : 1;
    const baseGold =
      newStreak === 1
        ? 50
        : newStreak === 2
          ? 110
          : newStreak === 3
            ? 190
            : newStreak === 4
              ? 280
              : 400;
    const goldMult = (state.goldDoubleTurns > 0 ? 2 : 1) * danger.rewardMult;
    const goldDelta = Math.round((baseGold + (wasFocused ? 20 : 0)) * goldMult);

    let grantedItemId: BoardItemId | null = null;
    if (newStreak >= 5) {
      grantedItemId = pickRandom(LEGENDARY_ITEM_POOL);
    } else if (newStreak >= 3) {
      grantedItemId = pickRandom(RARE_ITEM_POOL);
    } else if (newStreak === 2) {
      // 2-streak: 65% Common item, 35% extra bonus gold
      if (Math.random() < 0.65) {
        grantedItemId = pickRandom(COMMON_ITEM_POOL);
      }
    }

    const grantedItem = grantedItemId ? BOARD_ITEMS[grantedItemId] : null;
    const nextInventory = grantedItem
      ? [
          ...state.inventory,
          { uid: `itm-${Date.now()}-${Math.floor(Math.random() * 1000)}`, itemId: grantedItem.id },
        ]
      : state.inventory;

    const logLine =
      newStreak === 1
        ? `정답! 주사위 +${diceDelta}개, +${goldDelta}G 획득`
        : `${newStreak}연속 정답! 주사위 +${diceDelta}개, +${goldDelta}G${
            grantedItem ? ` + [${grantedItem.rarityLabel}] ${grantedItem.name} 획득!` : '!'
          }`;

    const nextState: DiceBoardState = {
      ...state,
      dice: state.dice + diceDelta,
      gold: state.gold + goldDelta,
      streak: newStreak,
      maxStreak: Math.max(state.maxStreak, newStreak),
      correctCount: state.correctCount + 1,
      focusedCount: state.focusedCount + (wasFocused ? 1 : 0),
      inventory: nextInventory,
      eventLogs: [logLine, ...state.eventLogs].slice(0, 8),
    };

    return {
      isCorrect: true,
      isPartialDescriptive,
      newStreak,
      diceDelta,
      goldDelta,
      grantedItem,
      penaltySummary: null,
      removedItemName: null,
      appliedCurse: null,
      shieldBlockedPenalty: false,
      headline:
        newStreak >= 5
          ? `전설 ${newStreak}연속 정답!`
          : newStreak >= 3
            ? `레어 보상! ${newStreak}연속 정답!`
            : newStreak === 2
              ? '2연속 정답 보너스!'
              : '정답! 주사위 1개 획득!',
      detail:
        newStreak === 1
          ? '말판으로 돌아가 주사위를 굴리거나, 연속 도전에 성공해 레어 아이템을 노려보세요!'
          : grantedItem
            ? `연속 정답 보상으로 [${grantedItem.rarityLabel}] ${grantedItem.name}과 +${goldDelta}G를 획득했습니다!`
            : `연속 정답 보상으로 +${goldDelta}G와 주사위 +${diceDelta}개를 획득했습니다!`,
      nextState,
    };
  }

  // WRONG ANSWER -> PENALTY!
  if (state.shieldArmed) {
    const nextState: DiceBoardState = {
      ...state,
      shieldArmed: false,
      streak: 0,
      wrongCount: state.wrongCount + 1,
      eventLogs: ['플라즈마 수호 방패가 오답 페널티를 완벽 방어했습니다!', ...state.eventLogs].slice(
        0,
        8
      ),
    };
    return {
      isCorrect: false,
      isPartialDescriptive: false,
      newStreak: 0,
      diceDelta: 0,
      goldDelta: 0,
      grantedItem: null,
      penaltySummary: '수호 방패가 페널티를 막아냈습니다!',
      removedItemName: null,
      appliedCurse: null,
      shieldBlockedPenalty: true,
      headline: '오답! 하지만 수호 방패 발동!',
      detail: '플라즈마 수호 방패가 주사위 감소·저주·아이템 삭제 페널티를 모두 막아냈습니다.',
      nextState,
    };
  }

  // Choose a random tangible penalty among eligible penalties
  const penaltyPool: Array<'lose_dice' | 'delete_item' | 'curse' | 'lose_gold'> = ['curse', 'lose_gold'];
  if (state.dice > 0) penaltyPool.push('lose_dice');
  if (state.inventory.length > 0) penaltyPool.push('delete_item');

  const chosenPenalty = pickRandom(penaltyPool);
  let diceDelta = 0;
  let goldDelta = 0;
  let removedItemName: string | null = null;
  let appliedCurse: ActiveCurse | null = null;
  let nextInventory = state.inventory;
  let nextCurse = state.curse;
  let penaltySummary = '';

  if (chosenPenalty === 'lose_dice' && state.dice > 0) {
    diceDelta = danger.level >= 4 && state.dice >= 2 ? -2 : -1;
    penaltySummary = `페널티(${danger.label}): 주사위 ${diceDelta}개 감소!`;
  } else if (chosenPenalty === 'delete_item' && state.inventory.length > 0) {
    const rmIdx = Math.floor(Math.random() * state.inventory.length);
    const removed = state.inventory[rmIdx];
    removedItemName = BOARD_ITEMS[removed.itemId].name;
    nextInventory = state.inventory.filter((_, idx) => idx !== rmIdx);
    penaltySummary = `페널티: 보유 아이템 [${removedItemName}] 삭제!`;
    if (danger.level >= 4) {
      const extraLoss = Math.min(state.gold, 80);
      goldDelta = -extraLoss;
      if (extraLoss > 0) penaltySummary += ` + -${extraLoss}G!`;
    }
  } else if (chosenPenalty === 'curse') {
    const curseKind = pickRandom<CurseKind>(['turtle', 'tax', 'reverse']);
    const meta = CURSE_CATALOG[curseKind];
    appliedCurse = {
      ...meta,
      turnsLeft: curseKind === 'reverse' ? (danger.level >= 4 ? 2 : 1) : danger.curseTurns,
    };
    nextCurse = appliedCurse;
    penaltySummary = `저주 발동! [${appliedCurse.name}] ${appliedCurse.turnsLeft}턴 (${appliedCurse.description})`;
  } else {
    const lost = Math.min(state.gold, danger.wrongGoldLoss);
    goldDelta = -lost;
    penaltySummary = lost > 0 ? `페널티: -${lost} 골드 증발!` : '연속 콤보 초기화!';
  }

  const nextState: DiceBoardState = {
    ...state,
    dice: Math.max(0, state.dice + diceDelta),
    gold: Math.max(0, state.gold + goldDelta),
    streak: 0,
    wrongCount: state.wrongCount + 1,
    inventory: nextInventory,
    curse: nextCurse,
    eventLogs: [`오답 페널티 · ${penaltySummary}`, ...state.eventLogs].slice(0, 8),
  };

  return {
    isCorrect: false,
    isPartialDescriptive: false,
    newStreak: 0,
    diceDelta,
    goldDelta,
    grantedItem: null,
    penaltySummary,
    removedItemName,
    appliedCurse,
    shieldBlockedPenalty: false,
    headline: '오답! 페널티가 발동했습니다!',
    detail: `${penaltySummary} 다음 문제는 끝까지 정독해 보세요.`,
    nextState,
  };
}

export interface TileLandingEvent {
  title: string;
  description: string;
  tone: 'gold' | 'item' | 'lab' | 'danger' | 'info';
  canBuyLabTile?: BoardTile;
  canUpgradeLabTile?: BoardTile;
  openShop?: boolean;
  nextState: DiceBoardState;
}

export function resolveBoardTileLanding(
  state: DiceBoardState,
  tileIndex: number,
  passedStart: boolean,
  progressRatio = 0
): TileLandingEvent {
  const tile = BOARD_TILES[tileIndex];
  const danger = getBoardDangerTier(progressRatio, state.laps);
  const taxFactor = state.curse?.kind === 'tax' ? 0.5 : 1;
  const blessingFactor = state.goldDoubleTurns > 0 ? 2 : 1;
  const goldMult = taxFactor * blessingFactor * danger.rewardMult;

  let nextGold = state.gold;
  let nextDice = state.dice;
  let nextLaps = state.laps;
  let nextPos = tileIndex;
  let nextCurse = state.curse;
  let nextInventory = [...state.inventory];
  let nextBossVisits = state.bossVisits;
  let nextShieldArmed = state.shieldArmed;
  const nextGoldDoubleTurns = Math.max(0, state.goldDoubleTurns - 1);

  // Decrement curse turns after a completed roll
  if (nextCurse) {
    const left = nextCurse.turnsLeft - 1;
    nextCurse = left > 0 ? { ...nextCurse, turnsLeft: left } : null;
  }

  const salaryLogs: string[] = [];
  if (passedStart && tileIndex !== 0) {
    const salary = Math.round(200 * goldMult);
    nextGold += salary;
    nextLaps += 1;
    salaryLogs.push(`출발지 통과 완주 월급 +${salary}G!`);
  }

  const buildNext = (log: string): DiceBoardState => ({
    ...state,
    position: nextPos,
    laps: nextLaps,
    gold: Math.max(0, nextGold),
    dice: Math.max(0, nextDice),
    curse: nextCurse,
    inventory: nextInventory,
    bossVisits: nextBossVisits,
    shieldArmed: nextShieldArmed,
    goldDoubleTurns: nextGoldDoubleTurns,
    eventLogs: [...salaryLogs, log, ...state.eventLogs].slice(0, 8),
  });

  if (tile.kind === 'start') {
    const bonus = Math.round(250 * goldMult);
    nextGold += bonus;
    nextLaps += 1;
    nextCurse = null; // Landing right on Start cleanses curse!
    return {
      title: '과학 연구본부 도착! 완주 대보너스!',
      description: `탐구 월급 +${bonus}G 지급! 걸려 있던 저주도 깨끗이 정화되었습니다.`,
      tone: 'gold',
      nextState: buildNext(`출발지 도착! +${bonus}G 및 저주 정화!`),
    };
  }

  if (tile.kind === 'treasure') {
    const jackpot = Math.round((120 + Math.floor(Math.random() * 110)) * goldMult);
    nextGold += jackpot;
    const bonusItem = Math.random() < 0.4 ? BOARD_ITEMS[pickRandom(COMMON_ITEM_POOL)] : null;
    if (bonusItem) {
      nextInventory.push({
        uid: `trs-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        itemId: bonusItem.id,
      });
    }
    return {
      title: `${tile.name} 발견!`,
      description: bonusItem
        ? `+${jackpot}G와 함께 [${bonusItem.name}] 아이템을 발견했습니다!`
        : `보물 상자에서 +${jackpot}G를 획득했습니다!`,
      tone: 'gold',
      nextState: buildNext(
        `${tile.name}: +${jackpot}G${bonusItem ? ` + ${bonusItem.name}` : ''}`
      ),
    };
  }

  if (tile.kind === 'chance') {
    const roll = Math.random();
    if (roll < 0.28) {
      const reward = Math.round(180 * goldMult);
      nextGold += reward;
      return {
        title: '황금 열쇠 · 우수 과학 장학금!',
        description: `연구 성과가 인정되어 +${reward}G를 받았습니다!`,
        tone: 'gold',
        nextState: buildNext(`황금 열쇠: 과학 장학금 +${reward}G!`),
      };
    }
    if (roll < 0.56) {
      nextDice += 1;
      return {
        title: '황금 열쇠 · 행운의 주사위!',
        description: '보너스 주사위 +1개를 추가로 받았습니다!',
        tone: 'item',
        nextState: buildNext('황금 열쇠: 보너스 주사위 +1개!'),
      };
    }
    if (roll < 0.82) {
      const item = BOARD_ITEMS[pickRandom(RARE_ITEM_POOL)];
      nextInventory.push({
        uid: `chc-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        itemId: item.id,
      });
      return {
        title: `황금 열쇠 · 레어 [${item.name}] 획득!`,
        description: item.description,
        tone: 'item',
        nextState: buildNext(`황금 열쇠: 레어 [${item.name}] 획득!`),
      };
    }
    nextPos = (tileIndex + 3) % 24;
    const bonus = Math.round(90 * goldMult);
    nextGold += bonus;
    return {
      title: '황금 열쇠 · 순풍 부스터 +3칸!',
      description: `따뜻한 바람을 타고 3칸 앞으로 전진하며 +${bonus}G를 얻었습니다!`,
      tone: 'info',
      nextState: buildNext(`황금 열쇠: +3칸 전진 & +${bonus}G!`),
    };
  }

  if (tile.kind === 'trap') {
    if (nextShieldArmed) {
      nextShieldArmed = false;
      return {
        title: `${tile.name} — 수호 방패로 완벽 방어!`,
        description: '플라즈마 수호 방패가 함정 피해를 0으로 막아냈습니다!',
        tone: 'info',
        nextState: buildNext(`${tile.name} 방패 방어 성공!`),
      };
    }
    const lost = Math.min(nextGold, danger.trapDamage);
    nextGold -= lost;
    let extraCurseText = '';
    if (danger.trapCurseChance > 0 && Math.random() < danger.trapCurseChance) {
      const ck = pickRandom<CurseKind>(['turtle', 'tax', 'reverse']);
      nextCurse = {
        ...CURSE_CATALOG[ck],
        turnsLeft: ck === 'reverse' ? 1 : danger.curseTurns,
      };
      extraCurseText = ` + [${nextCurse.name}] 저주 추가!`;
    }
    return {
      title: `${tile.name} 발생! (Lv.${danger.level})`,
      description: `긴급 복구 비용으로 -${lost}G가 소모되었습니다.${extraCurseText}`,
      tone: 'danger',
      nextState: buildNext(`${tile.name}: -${lost}G 손실${extraCurseText}`),
    };
  }

  if (tile.kind === 'warp') {
    nextPos = 0;
    const bonus = Math.round(220 * goldMult);
    nextGold += bonus;
    nextLaps += 1;
    return {
      title: '초광속 워프 게이트 가동!',
      description: `출발지(과학 연구본부)로 즉시 워프하여 완주 월급 +${bonus}G를 획득했습니다!`,
      tone: 'gold',
      nextState: buildNext(`워프 게이트 → 출발지 직행 (+${bonus}G)!`),
    };
  }

  if (tile.kind === 'boss') {
    nextBossVisits += 1;
    const reward = Math.round(320 * goldMult);
    nextGold += reward;
    const legItem = BOARD_ITEMS[pickRandom(LEGENDARY_ITEM_POOL)];
    nextInventory.push({
      uid: `boss-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      itemId: legItem.id,
    });
    return {
      title: '전설의 과학 보스섬 정복!',
      description: `대보상 +${reward}G와 전설 아이템 [${legItem.name}]을 획득했습니다!`,
      tone: 'item',
      nextState: buildNext(`보스섬 정복! +${reward}G + [${legItem.name}]`),
    };
  }

  if (tile.kind === 'shop') {
    return {
      title: '비밀 아이템 상점 도착!',
      description: '보유한 골드로 레어·전설 아이템을 구입할 수 있습니다.',
      tone: 'info',
      openShop: true,
      nextState: buildNext('비밀 아이템 상점 방문!'),
    };
  }

  // SCIENCE LAB LANDMARK
  const ownedLevel = state.ownedLabs[tileIndex] ?? 0;
  if (ownedLevel > 0) {
    const dividend = Math.round((tile.baseDividend ?? 80) * ownedLevel * goldMult);
    nextGold += dividend;
    return {
      title: `내 연구소 [${tile.name} Lv.${ownedLevel}] 배당금!`,
      description:
        ownedLevel < 3
          ? `연구 배당금 +${dividend}G 획득! 원하면 Lv.${ownedLevel + 1}로 증축할 수 있어요.`
          : `최고급 Lv.3 랜드마크에서 +${dividend}G 대박 배당금을 받았습니다!`,
      tone: 'lab',
      canUpgradeLabTile: ownedLevel < 3 ? tile : undefined,
      nextState: buildNext(`${tile.name} Lv.${ownedLevel} 배당금 +${dividend}G!`),
    };
  }

  return {
    title: `${tile.name} 도착!`,
    description: `${tile.price ?? 150}G로 내 과학 연구소를 건설하면 도착할 때마다 큰 배당금을 받습니다!`,
    tone: 'lab',
    canBuyLabTile: tile,
    nextState: buildNext(`${tile.name} 도착 (건설 가능)`),
  };
}

export function getBoardRankGrade(totalAssets: number): {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  subtitle: string;
  medalImage: string;
  gradient: string;
} {
  if (totalAssets >= 2400) {
    return {
      grade: 'S',
      title: '전설의 사이언스 마블 대부호',
      subtitle: '압도적인 과학 실력과 전략으로 모든 연구소를 석권했습니다!',
      medalImage: 'images/kenney/medal_1.png',
      gradient: 'from-amber-400 via-orange-500 to-rose-600',
    };
  }
  if (totalAssets >= 1500) {
    return {
      grade: 'A',
      title: '수석 과학 탐험 사업가',
      subtitle: '꾸준한 연속 정답과 영리한 아이템 활용으로 큰 자산을 모았습니다!',
      medalImage: 'images/kenney/medal_9.png',
      gradient: 'from-indigo-500 via-purple-600 to-fuchsia-600',
    };
  }
  if (totalAssets >= 850) {
    return {
      grade: 'B',
      title: '성장하는 연구소 운영자',
      subtitle: '차분히 문제를 풀고 말판을 탐험하며 멋진 기록을 남겼습니다!',
      medalImage: 'images/kenney/medal_5.png',
      gradient: 'from-sky-500 via-blue-600 to-indigo-600',
    };
  }
  return {
    grade: 'C',
    title: '새싹 과학 보드 탐험가',
    subtitle: '끝까지 포기하지 않고 완주했습니다! 다음엔 연속 정답과 아이템을 노려보세요!',
    medalImage: 'images/kenney/medal_3.png',
    gradient: 'from-emerald-500 via-teal-600 to-cyan-600',
  };
}
