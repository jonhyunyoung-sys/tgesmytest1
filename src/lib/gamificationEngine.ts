import { detectNonsenseSubjective } from './integrityMonitor';
import type { Question } from '../types';

export type ExamPlayMode = 'game' | 'standard';

export type GameThemeId = 'rhythm' | 'jump' | 'tower' | 'rocket';

export interface GameThemeMeta {
  id: GameThemeId;
  name: string;
  shortName: string;
  iconImage: string;
  tagline: string;
  actionVerb: string;
  successActionText: string;
  failActionText: string;
  heroImage: string;
  partnerImage: string;
  previewBg: string;
  accentGradient: string;
  ringColor: string;
}

export const GAME_THEMES: Record<GameThemeId, GameThemeMeta> = {
  rhythm: {
    id: 'rhythm',
    name: '리듬 과학 스테이지',
    shortName: '리듬 게임',
    iconImage: 'images/game/char_girl.webp',
    tagline: '정답을 맞히면 비트에 맞춰 점프·댄스! 틀리면 음 이탈 & 정지!',
    actionVerb: '비트 히트!',
    successActionText: 'PERFECT BEAT! 스테이지 댄스 성공!',
    failActionText: 'MISS! 음 이탈로 리듬이 멈췄어요!',
    heroImage: 'images/game/char_girl.webp',
    partnerImage: 'images/game/char_trio.webp',
    previewBg: 'images/game/bg_unit2_dew.webp',
    accentGradient: 'from-fuchsia-600 via-purple-600 to-indigo-600',
    ringColor: 'border-fuchsia-400',
  },
  jump: {
    id: 'jump',
    name: '점프 어드벤처',
    shortName: '점프 런',
    iconImage: 'images/game/char_jump_duo.webp',
    tagline: '정답을 맞히면 장애물을 슈퍼 점프! 틀리면 부딪혀 멈춤!',
    actionVerb: '슈퍼 점프!',
    successActionText: 'SUPER JUMP! 장애물을 멋지게 뛰어넘었어요!',
    failActionText: '점프 불발! 장애물에 부딪혔어요!',
    heroImage: 'images/game/char_jump_duo.webp',
    partnerImage: 'images/game/char_jeep.webp',
    previewBg: 'images/game/bg_unit1_salt.webp',
    accentGradient: 'from-emerald-500 via-teal-500 to-cyan-600',
    ringColor: 'border-emerald-400',
  },
  tower: {
    id: 'tower',
    name: '과학 타워 쌓기',
    shortName: '타워 스택',
    iconImage: 'images/game/char_sieve.webp',
    tagline: '정답을 맞히면 블록이 딱 쌓여 탑 상승! 틀리면 미끄러져 흔들!',
    actionVerb: '블록 드롭!',
    successActionText: 'PERFECT STACK! 과학 타워가 1층 높아졌어요!',
    failActionText: '미끄덩! 블록이 빗나가 탑이 흔들렸어요!',
    heroImage: 'images/game/char_sieve.webp',
    partnerImage: 'images/game/char_sieve_girl.webp',
    previewBg: 'images/textbook/u2_clouds_sky.webp',
    accentGradient: 'from-sky-500 via-blue-600 to-indigo-600',
    ringColor: 'border-sky-400',
  },
  rocket: {
    id: 'rocket',
    name: '실험실 로켓 부스터',
    shortName: '로켓 발사',
    iconImage: 'images/game/char_boy.webp',
    tagline: '정답을 맞히면 열에너지 점화·상승! 틀리면 엔진 불발·추락!',
    actionVerb: '부스터 점화!',
    successActionText: 'IGNITION! 로켓이 우주로 힘차게 솟아올랐어요!',
    failActionText: '엔진 불발로 고도가 떨어졌어요!',
    heroImage: 'images/game/char_boy.webp',
    partnerImage: 'images/game/char_stove_kid.webp',
    previewBg: 'images/game/bg_unit3_fire.webp',
    accentGradient: 'from-amber-500 via-orange-600 to-rose-600',
    ringColor: 'border-amber-400',
  },
};

export const GAME_THEME_LIST: GameThemeMeta[] = [
  GAME_THEMES.rhythm,
  GAME_THEMES.jump,
  GAME_THEMES.tower,
  GAME_THEMES.rocket,
];

export interface GameBadge {
  id: string;
  iconImage: string;
  title: string;
  description: string;
}

export interface UnitTheme {
  unitNumber: number;
  labName: string;
  iconImage: string;
  gradient: string;
  badgeBg: string;
  badgeText: string;
  accentBorder: string;
}

export const UNIT_THEMES: Record<number, UnitTheme> = {
  1: {
    unitNumber: 1,
    labName: '1단원 · 물질 분리 연구실',
    iconImage: 'images/game/char_sieve.webp',
    gradient: 'from-indigo-600 via-blue-600 to-cyan-500',
    badgeBg: 'bg-indigo-100',
    badgeText: 'text-indigo-800',
    accentBorder: 'border-indigo-300',
  },
  2: {
    unitNumber: 2,
    labName: '2단원 · 기상 관측소',
    iconImage: 'images/textbook/u2_weather_icons.webp',
    gradient: 'from-sky-600 via-cyan-600 to-teal-500',
    badgeBg: 'bg-sky-100',
    badgeText: 'text-sky-800',
    accentBorder: 'border-sky-300',
  },
  3: {
    unitNumber: 3,
    labName: '3단원 · 열에너지 실험실',
    iconImage: 'images/game/prop_thermometer.webp',
    gradient: 'from-amber-500 via-orange-500 to-rose-500',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-900',
    accentBorder: 'border-amber-300',
  },
};

export const INITIAL_GAME_RP = 1000;
export const MAX_SHIELD_CORES = 3;

export function getFocusTimingRules(type: Question['type']): {
  rushSeconds: number;
  focusSeconds: number;
} {
  if (type === 'descriptive') {
    return { rushSeconds: 7, focusSeconds: 12 };
  }
  if (type === 'short_answer') {
    return { rushSeconds: 5, focusSeconds: 8 };
  }
  return { rushSeconds: 4, focusSeconds: 6 };
}

export function getComboMultiplier(combo: number): number {
  if (combo >= 8) return 2.5;
  if (combo >= 5) return 2.0;
  if (combo >= 3) return 1.5;
  if (combo >= 2) return 1.25;
  return 1.0;
}

export function getComboTierLabel(combo: number): string {
  if (combo >= 8) return '레전드 연구자';
  if (combo >= 5) return '과학 천재 피버';
  if (combo >= 3) return '집중 모드 ON';
  if (combo >= 2) return '상승 기류';
  return '탐구 준비';
}

export type QuestionOutcomeKind =
  | 'correct_focused'
  | 'correct_normal'
  | 'correct_rushed'
  | 'descriptive_great'
  | 'descriptive_good'
  | 'wrong_normal'
  | 'wrong_rushed'
  | 'nonsense_penalty';

export interface UnitBossInfo {
  unitNumber: number;
  name: string;
  iconImage: string;
  subtitle: string;
  rewardRp: number;
  gradient: string;
}

export const UNIT_BOSSES: Record<number, UnitBossInfo> = {
  1: {
    unitNumber: 1,
    name: '혼합물 대혼란 소용돌이',
    iconImage: 'images/textbook/u1_oil_spill.webp',
    subtitle: '1단원 최종 관문 · 정확히 분리해 소용돌이를 잠재우세요!',
    rewardRp: 250,
    gradient: 'from-indigo-600 via-purple-600 to-rose-600',
  },
  2: {
    unitNumber: 2,
    name: '초대형 기상 이변 태풍',
    iconImage: 'images/textbook/u2_sat_mixed.webp',
    subtitle: '2단원 최종 관문 · 날씨 원리로 먹구름을 걷어내세요!',
    rewardRp: 250,
    gradient: 'from-slate-800 via-cyan-700 to-rose-600',
  },
  3: {
    unitNumber: 3,
    name: '극한 열에너지 폭주 코어',
    iconImage: 'images/textbook/u3_fusion_insulator.webp',
    subtitle: '3단원 최종 보스 · 열의 이동과 단열로 코어를 안정화하세요!',
    rewardRp: 300,
    gradient: 'from-orange-600 via-rose-600 to-purple-700',
  },
};

export function isUnitBossQuestion(allQuestions: Question[], index: number): boolean {
  const q = allQuestions[index];
  if (!q) return false;
  const sameUnitCount = allQuestions.filter((item) => item.unitNumber === q.unitNumber).length;
  if (sameUnitCount < 3) return false;
  const lastIndexOfUnit = allQuestions.reduce(
    (last, item, idx) => (item.unitNumber === q.unitNumber ? idx : last),
    -1
  );
  return index === lastIndexOfUnit;
}

export interface QuestionOutcome {
  questionId: string;
  unitNumber: number;
  kind: QuestionOutcomeKind;
  isPositive: boolean;
  isCriticalLoss: boolean;
  shieldBlocked?: boolean;
  usedConfidenceBoost?: boolean;
  usedDoubleSurge?: boolean;
  bossDefeated?: UnitBossInfo;
  bossBonus?: number;
  rpDelta: number;
  baseRp: number;
  multiplier: number;
  focusBonus: number;
  unitBonus: number;
  newRp: number;
  prevCombo: number;
  newCombo: number;
  shieldDelta: number;
  newShields: number;
  elapsedSeconds: number;
  wasFocused: boolean;
  wasRushed: boolean;
  headline: string;
  detail: string;
  unitCleared?: {
    unitNumber: number;
    perfect: boolean;
    bonusRp: number;
  };
  newlyUnlockedBadges: GameBadge[];
}

export interface GameSessionState {
  rp: number;
  peakRp: number;
  combo: number;
  maxCombo: number;
  shields: number;
  shieldGuardCharges: number;
  doubleSurgeCharges: number;
  bossesDefeated: number;
  confidenceWins: number;
  focusedCount: number;
  focusedStreak: number;
  rushedCount: number;
  correctCount: number;
  wrongCount: number;
  descriptiveGoodCount: number;
  hadWrongBefore: boolean;
  postWrongStreak: number;
  integrityPenaltyCount: number;
  unitWrongCounts: Record<number, number>;
  completedUnitNumbers: number[];
  unlockedBadgeIds: string[];
  outcomes: Record<string, QuestionOutcome>;
}

export function createInitialGameState(): GameSessionState {
  return {
    rp: INITIAL_GAME_RP,
    peakRp: INITIAL_GAME_RP,
    combo: 0,
    maxCombo: 0,
    shields: MAX_SHIELD_CORES,
    shieldGuardCharges: 1,
    doubleSurgeCharges: 0,
    bossesDefeated: 0,
    confidenceWins: 0,
    focusedCount: 0,
    focusedStreak: 0,
    rushedCount: 0,
    correctCount: 0,
    wrongCount: 0,
    descriptiveGoodCount: 0,
    hadWrongBefore: false,
    postWrongStreak: 0,
    integrityPenaltyCount: 0,
    unitWrongCounts: { 1: 0, 2: 0, 3: 0 },
    completedUnitNumbers: [],
    unlockedBadgeIds: [],
    outcomes: {},
  };
}

export const BADGE_CATALOG: Record<string, GameBadge> = {
  careful_reader: {
    id: 'careful_reader',
    iconImage: 'images/textbook/u2_tablet_cloud_study.webp',
    title: '신중한 정독가',
    description: '문제를 차분히 끝까지 읽고 5회 이상 정독 완료',
  },
  streak_3: {
    id: 'streak_3',
    iconImage: 'images/textbook/u3_copper_straight.webp',
    title: '집중의 불꽃',
    description: '3문항 연속 정답 달성',
  },
  streak_5: {
    id: 'streak_5',
    iconImage: 'images/textbook/u3_thermal_camera.webp',
    title: '과학 천재 피버',
    description: '5문항 연속 정답으로 피버 모드 돌파',
  },
  streak_8: {
    id: 'streak_8',
    iconImage: 'images/textbook/u2_sat_clear.webp',
    title: '레전드 탐구자',
    description: '8문항 연속 정답의 압도적 집중력',
  },
  perfect_unit: {
    id: 'perfect_unit',
    iconImage: 'images/textbook/u1_saltern.webp',
    title: '무결점 단원 클리어',
    description: '한 단원의 모든 문항을 단 한 번의 실수도 없이 완료',
  },
  thoughtful_writer: {
    id: 'thoughtful_writer',
    iconImage: 'images/textbook/u2_weather_tablet.webp',
    title: '꼬마 과학 저술가',
    description: '서술형 문항에 과학 원리를 담아 성실히 서술',
  },
  comeback: {
    id: 'comeback',
    iconImage: 'images/game/char_jeep.webp',
    title: '오뚝이 과학자',
    description: '실수 이후 흔들리지 않고 3연속 정답으로 회복',
  },
  boss_slayer: {
    id: 'boss_slayer',
    iconImage: 'images/textbook/u3_fusion_insulator.webp',
    title: '단원 보스 격파자',
    description: '단원 최종 보스 문항을 한 번에 돌파',
  },
  bold_scientist: {
    id: 'bold_scientist',
    iconImage: 'images/game/char_penguin_fox.webp',
    title: '확신의 승부사',
    description: '정독 후 확신 부스트(×1.6)를 3회 이상 성공',
  },
};

function normalizeShort(text: string): string {
  return text.trim().replace(/\s+/g, '').toLowerCase();
}

export function evaluateDescriptiveEffort(
  question: Question,
  rawText: string
): {
  status: 'nonsense' | 'great' | 'good';
  reason?: string;
  matchedKeywords: number;
} {
  const text = rawText.trim();
  const nonsenseReason = detectNonsenseSubjective(text, 'descriptive', question.prompt);
  if (nonsenseReason) {
    return { status: 'nonsense', reason: nonsenseReason, matchedKeywords: 0 };
  }

  const compact = text.replace(/\s+/g, '').toLowerCase();
  const keywords = question.rubric?.keywords ?? [];
  let matched = 0;
  for (const kw of keywords) {
    const cleanKw = kw.replace(/\s+/g, '').toLowerCase();
    if (cleanKw && compact.includes(cleanKw)) {
      matched++;
    }
  }

  if (matched >= 1 && compact.length >= 14) {
    return { status: 'great', matchedKeywords: matched };
  }
  return { status: 'good', matchedKeywords: matched };
}

export function evaluateGameAnswer(params: {
  state: GameSessionState;
  question: Question;
  response: string | number | null;
  elapsedSeconds: number;
  allQuestions: Question[];
  answeredIdsAfterThis: Set<string>;
  isBossStage?: boolean;
  confidenceBoost?: boolean;
  useShieldGuard?: boolean;
  useDoubleSurge?: boolean;
}): { nextState: GameSessionState; outcome: QuestionOutcome } {
  const {
    state,
    question,
    response,
    elapsedSeconds,
    allQuestions,
    answeredIdsAfterThis,
    isBossStage = false,
    confidenceBoost = false,
    useShieldGuard = false,
    useDoubleSurge = false,
  } = params;
  const { rushSeconds, focusSeconds } = getFocusTimingRules(question.type);
  const wasRushed = elapsedSeconds < rushSeconds;
  const wasFocused = elapsedSeconds >= focusSeconds;
  const effectiveBoost = confidenceBoost && wasFocused;
  const effectiveDouble = useDoubleSurge && state.doubleSurgeCharges > 0 && !wasRushed;
  const effectiveShieldGuard = useShieldGuard && state.shieldGuardCharges > 0;

  const prevRp = state.rp;
  const prevCombo = state.combo;
  const prevShields = state.shields;

  let kind: QuestionOutcomeKind;
  let isPositive = false;
  let isCriticalLoss = false;
  let shieldBlocked = false;
  let baseRp = 0;
  let multiplier = 1.0;
  let focusBonus = 0;
  let rpDelta = 0;
  let newCombo = prevCombo;
  let shieldDelta = 0;
  let headline = '';
  let detail = '';

  let nextShieldGuardCharges = state.shieldGuardCharges;
  let nextDoubleSurgeCharges = effectiveDouble
    ? Math.max(0, state.doubleSurgeCharges - 1)
    : state.doubleSurgeCharges;
  let nextBossesDefeated = state.bossesDefeated;
  let nextConfidenceWins = state.confidenceWins;

  let nextFocusedCount = state.focusedCount + (wasFocused ? 1 : 0);
  let nextFocusedStreak = wasFocused ? state.focusedStreak + 1 : 0;
  let nextRushedCount = state.rushedCount + (wasRushed ? 1 : 0);
  let nextCorrectCount = state.correctCount;
  let nextWrongCount = state.wrongCount;
  let nextDescGoodCount = state.descriptiveGoodCount;
  let nextHadWrongBefore = state.hadWrongBefore;
  let nextPostWrongStreak = state.postWrongStreak;
  const nextUnitWrongCounts = { ...state.unitWrongCounts };

  if (question.type === 'descriptive') {
    const text = typeof response === 'string' ? response : '';
    const effort = evaluateDescriptiveEffort(question, text);

    if (effort.status === 'nonsense') {
      kind = 'nonsense_penalty';
      isPositive = false;
      isCriticalLoss = true;
      const loss = Math.min(prevRp, Math.max(500, Math.round(prevRp * 0.45)));
      rpDelta = -loss;
      newCombo = 0;
      shieldDelta = prevShields > 0 ? -1 : 0;
      nextWrongCount += 1;
      nextHadWrongBefore = true;
      nextPostWrongStreak = 0;
      nextUnitWrongCounts[question.unitNumber] =
        (nextUnitWrongCounts[question.unitNumber] ?? 0) + 1;
      headline = '서술 내용이 충분하지 않아요!';
      detail = `탐구 설명이 부족해 대량 에너지(-${loss} RP) 손실 및 콤보가 초기화되었습니다. 다음 문항은 배운 과학 원리를 담아 자세히 써 보세요.`;
    } else if (wasRushed) {
      kind = 'correct_rushed';
      isPositive = true;
      baseRp = 60;
      rpDelta = 60;
      newCombo = prevCombo;
      nextDescGoodCount += 1;
      headline = '서술 제출 완료 (조금 서둘렀어요)';
      detail =
        '답안은 안전하게 접수되었지만 너무 빠르게 제출해 콤보 보너스가 적용되지 않았습니다. 천천히 생각할수록 큰 점수를 얻어요!';
    } else {
      isPositive = true;
      newCombo = prevCombo + 1;
      multiplier = getComboMultiplier(newCombo);
      baseRp = effort.status === 'great' ? 200 : 160;
      focusBonus = wasFocused ? 60 : 0;
      rpDelta = Math.round(baseRp * multiplier) + focusBonus;
      kind = effort.status === 'great' ? 'descriptive_great' : 'descriptive_good';
      nextCorrectCount += 1;
      nextDescGoodCount += 1;
      if (nextHadWrongBefore) nextPostWrongStreak += 1;
      if (newCombo > 0 && newCombo % 3 === 0 && prevShields < MAX_SHIELD_CORES) {
        shieldDelta = 1;
      }
      headline =
        effort.status === 'great'
          ? '훌륭한 과학 탐구 보고서!'
          : '성실한 서술 답안 접수 완료!';
      detail =
        effort.status === 'great'
          ? '핵심 과학 개념을 담아 정성껏 작성했습니다! (최종 채점은 선생님이 확인합니다)'
          : '자신의 생각을 차분히 잘 정리했습니다! (최종 채점은 선생님이 확인합니다)';
    }
  } else {
    let isCorrect = false;
    let shortNonsenseReason: string | null = null;

    if (question.type === 'multiple_choice' || question.type === 'true_false') {
      isCorrect = typeof response === 'number' && response === question.answer;
    } else if (question.type === 'short_answer') {
      const text = typeof response === 'string' ? response : '';
      shortNonsenseReason = detectNonsenseSubjective(text, 'short_answer', question.prompt);
      const norm = normalizeShort(text);
      const accepted = (question.acceptedAnswers ?? []).map(normalizeShort);
      isCorrect = norm.length > 0 && accepted.includes(norm);
    }

    if (shortNonsenseReason && !isCorrect) {
      kind = 'nonsense_penalty';
      isPositive = false;
      isCriticalLoss = true;
      const loss = Math.min(prevRp, Math.max(480, Math.round(prevRp * 0.45)));
      rpDelta = -loss;
      newCombo = 0;
      shieldDelta = prevShields > 0 ? -1 : 0;
      nextWrongCount += 1;
      nextHadWrongBefore = true;
      nextPostWrongStreak = 0;
      nextUnitWrongCounts[question.unitNumber] =
        (nextUnitWrongCounts[question.unitNumber] ?? 0) + 1;
      headline = '오답! 탐구 에너지 대폭 손실';
      detail = `정답이 맞지 않아 치명적인 점수 손실(-${loss} RP)과 콤보 붕괴가 발생했습니다.`;
    } else if (isCorrect) {
      isPositive = true;
      nextCorrectCount += 1;

      if (wasRushed) {
        kind = 'correct_rushed';
        baseRp = 40;
        multiplier = 1.0;
        focusBonus = 0;
        rpDelta = 40;
        newCombo = prevCombo;
        headline = '정답이지만 너무 빨리 눌렀어요!';
        detail =
          '빨리 찍는 것에는 보너스가 없습니다. 문제를 끝까지 정독하면 콤보 배수와 정독 보너스로 훨씬 큰 점수를 얻어요!';
      } else {
        newCombo = prevCombo + 1;
        multiplier = getComboMultiplier(newCombo);
        baseRp = 150;
        focusBonus = wasFocused ? 50 : 0;
        rpDelta = Math.round(baseRp * multiplier) + focusBonus;
        kind = wasFocused ? 'correct_focused' : 'correct_normal';
        if (nextHadWrongBefore) nextPostWrongStreak += 1;
        if (newCombo > 0 && newCombo % 3 === 0 && prevShields < MAX_SHIELD_CORES) {
          shieldDelta = 1;
        }
        headline =
          newCombo >= 5
            ? `${newCombo}연속 과학 천재 피버!`
            : newCombo >= 3
              ? `${newCombo}연속 집중 정답!`
              : wasFocused
                ? '정독 집중 정답!'
                : '정확한 정답!';
        detail = wasFocused
          ? `문제를 꼼꼼히 읽고 정확히 해결했습니다! (×${multiplier} 배수 + 정독 보너스 +${focusBonus} RP)`
          : `정확히 해결했습니다! (×${multiplier} 배수 적용)`;
      }
    } else {
      isPositive = false;
      isCriticalLoss = true;
      nextWrongCount += 1;
      nextHadWrongBefore = true;
      nextPostWrongStreak = 0;
      nextUnitWrongCounts[question.unitNumber] =
        (nextUnitWrongCounts[question.unitNumber] ?? 0) + 1;
      newCombo = 0;
      shieldDelta = prevShields > 0 ? -1 : 0;

      if (wasRushed) {
        kind = 'wrong_rushed';
        const rawLoss = Math.max(450, Math.round(prevRp * 0.45));
        const loss = Math.min(prevRp, rawLoss);
        rpDelta = -loss;
        headline = '성급한 찍기 치명타!';
        detail =
          prevCombo >= 2
            ? `${elapsedSeconds}초 만에 서둘러 답해 치명적 손실(-${loss} RP)과 ${prevCombo}연속 콤보가 모두 무너졌습니다! 다음 문제는 꼭 끝까지 읽고 풀어 보세요.`
            : `${elapsedSeconds}초 만에 성급히 찍어 -${loss} RP가 날아갔습니다! 천천히 정독하는 것이 고득점의 핵심입니다.`;
      } else {
        kind = 'wrong_normal';
        const rawLoss = Math.max(350, Math.round(prevRp * 0.35));
        const loss = Math.min(prevRp, rawLoss);
        rpDelta = -loss;
        headline = prevCombo >= 3 ? `${prevCombo}연속 콤보 붕괴!` : '오답! 탐구 에너지 대폭 손실';
        detail = `-${loss} RP 손실 및 에너지 코어 1칸 파손! 과학 핵심 노트를 확인하고 다음 문항에 집중해 보세요.`;
      }
    }
  }

  if (isPositive && kind !== 'correct_rushed') {
    if (effectiveBoost) {
      rpDelta = Math.round(rpDelta * 1.6);
      nextConfidenceWins += 1;
      headline = `확신 부스트 대성공! (${headline})`;
    }
    if (effectiveDouble) {
      rpDelta = Math.round(rpDelta * 2);
      headline = `2배 피버 폭발! ${headline}`;
    }
    if (newCombo > 0 && newCombo % 3 === 0 && nextDoubleSurgeCharges < 2) {
      nextDoubleSurgeCharges += 1;
    }
    if (newCombo > 0 && newCombo % 5 === 0 && nextShieldGuardCharges < 2) {
      nextShieldGuardCharges += 1;
    }
  } else if (isCriticalLoss) {
    if (effectiveShieldGuard) {
      shieldBlocked = true;
      isCriticalLoss = false;
      rpDelta = 0;
      newCombo = prevCombo;
      shieldDelta = 0;
      nextShieldGuardCharges = Math.max(0, nextShieldGuardCharges - 1);
      headline = '에너지 방패 방어 성공!';
      detail =
        prevCombo >= 1
          ? `오답 충격을 방패가 완벽히 흡수해 RP 손실과 ${prevCombo}연속 콤보를 지켜냈습니다! 과학 핵심 노트를 확인해 보세요.`
          : '오답 충격을 에너지 방패가 막아내어 RP 손실을 0으로 방어했습니다!';
    } else if (effectiveBoost) {
      const brutalLoss = Math.min(prevRp, Math.max(550, Math.round(prevRp * 0.55)));
      rpDelta = -brutalLoss;
      headline = '확신 부스트 역풍! 초대형 손실!';
      detail = `확신 베팅 실패로 -${brutalLoss} RP(-55%)가 날아가고 콤보가 붕괴했습니다! 확실할 때만 부스트를 사용해 보세요.`;
    }
  }

  let bossBonus = 0;
  let bossDefeated: UnitBossInfo | undefined;
  if (isBossStage && isPositive && kind !== 'correct_rushed') {
    const boss = UNIT_BOSSES[question.unitNumber] ?? UNIT_BOSSES[1];
    bossBonus = boss.rewardRp;
    bossDefeated = boss;
    nextBossesDefeated += 1;
  }

  let newRp = Math.max(0, prevRp + rpDelta + bossBonus);
  const newShields = Math.max(0, Math.min(MAX_SHIELD_CORES, prevShields + shieldDelta));

  let unitBonus = 0;
  let unitCleared: QuestionOutcome['unitCleared'];
  const nextCompletedUnits = [...state.completedUnitNumbers];
  const unitQuestions = allQuestions.filter((q) => q.unitNumber === question.unitNumber);
  const allUnitAnswered =
    unitQuestions.length > 0 && unitQuestions.every((q) => answeredIdsAfterThis.has(q.id));

  if (allUnitAnswered && !nextCompletedUnits.includes(question.unitNumber)) {
    nextCompletedUnits.push(question.unitNumber);
    const perfect = (nextUnitWrongCounts[question.unitNumber] ?? 0) === 0;
    unitBonus = perfect ? 350 : 200;
    newRp += unitBonus;
    unitCleared = {
      unitNumber: question.unitNumber,
      perfect,
      bonusRp: unitBonus,
    };
  }

  const unlockedSet = new Set(state.unlockedBadgeIds);
  const newlyUnlockedBadges: GameBadge[] = [];
  const grantBadge = (id: string) => {
    if (!unlockedSet.has(id) && BADGE_CATALOG[id]) {
      unlockedSet.add(id);
      newlyUnlockedBadges.push(BADGE_CATALOG[id]);
    }
  };

  if (nextFocusedCount >= 5) grantBadge('careful_reader');
  if (newCombo >= 3) grantBadge('streak_3');
  if (newCombo >= 5) grantBadge('streak_5');
  if (newCombo >= 8) grantBadge('streak_8');
  if (unitCleared?.perfect) grantBadge('perfect_unit');
  if (kind === 'descriptive_great') grantBadge('thoughtful_writer');
  if (nextHadWrongBefore && nextPostWrongStreak >= 3) grantBadge('comeback');
  if (bossDefeated) grantBadge('boss_slayer');
  if (nextConfidenceWins >= 3) grantBadge('bold_scientist');

  const outcome: QuestionOutcome = {
    questionId: question.id,
    unitNumber: question.unitNumber,
    kind,
    isPositive,
    isCriticalLoss,
    shieldBlocked,
    usedConfidenceBoost: effectiveBoost,
    usedDoubleSurge: effectiveDouble,
    bossDefeated,
    bossBonus,
    rpDelta: rpDelta + bossBonus + unitBonus,
    baseRp,
    multiplier,
    focusBonus,
    unitBonus,
    newRp,
    prevCombo,
    newCombo,
    shieldDelta,
    newShields,
    elapsedSeconds,
    wasFocused,
    wasRushed,
    headline,
    detail,
    unitCleared,
    newlyUnlockedBadges,
  };

  const nextState: GameSessionState = {
    rp: newRp,
    peakRp: Math.max(state.peakRp, newRp),
    combo: newCombo,
    maxCombo: Math.max(state.maxCombo, newCombo),
    shields: newShields,
    shieldGuardCharges: nextShieldGuardCharges,
    doubleSurgeCharges: nextDoubleSurgeCharges,
    bossesDefeated: nextBossesDefeated,
    confidenceWins: nextConfidenceWins,
    focusedCount: nextFocusedCount,
    focusedStreak: nextFocusedStreak,
    rushedCount: nextRushedCount,
    correctCount: nextCorrectCount,
    wrongCount: nextWrongCount,
    descriptiveGoodCount: nextDescGoodCount,
    hadWrongBefore: nextHadWrongBefore,
    postWrongStreak: nextPostWrongStreak,
    integrityPenaltyCount: state.integrityPenaltyCount,
    unitWrongCounts: nextUnitWrongCounts,
    completedUnitNumbers: nextCompletedUnits,
    unlockedBadgeIds: Array.from(unlockedSet),
    outcomes: {
      ...state.outcomes,
      [question.id]: outcome,
    },
  };

  return { nextState, outcome };
}

export function applyIntegrityGamePenalty(state: GameSessionState): {
  nextState: GameSessionState;
  penaltyRp: number;
} {
  const penaltyRp = Math.min(state.rp, 200);
  return {
    penaltyRp,
    nextState: {
      ...state,
      rp: Math.max(0, state.rp - penaltyRp),
      combo: 0,
      integrityPenaltyCount: state.integrityPenaltyCount + 1,
    },
  };
}

export function getCharacterDialogue(params: {
  outcome: QuestionOutcome | null;
  isBossStage: boolean;
  isFocusedReady: boolean;
  isStillRushing: boolean;
  combo: number;
  confidenceBoost: boolean;
  useShieldGuard: boolean;
}): string {
  const {
    outcome,
    isBossStage,
    isFocusedReady,
    isStillRushing,
    combo,
    confidenceBoost,
    useShieldGuard,
  } = params;

  if (outcome) {
    if (outcome.bossDefeated) return '우와! 단원 보스를 한 방에 격파했어! 진짜 과학 천재야!';
    if (outcome.shieldBlocked) return '휴, 에너지 방패가 콤보를 지켜줬어! 다음엔 꼭 맞히자!';
    if (outcome.isCriticalLoss) return '앗, 아깝다! 핵심 노트를 확인하고 바로 만회하자!';
    if (outcome.kind === 'correct_rushed') return '정답이지만 너무 서둘렀어. 다음엔 정독 보너스까지 챙기자!';
    if (outcome.newCombo >= 5) return `대단해! ${outcome.newCombo}연속 피버! 아무도 못 막아!`;
    if (outcome.newCombo >= 3) return `좋아! ${outcome.newCombo}연속 집중 콤보가 이어지고 있어!`;
    return '정확해! 차분하게 읽고 푸는 실력이 최고야!';
  }

  if (isBossStage) {
    return isFocusedReady
      ? '단원 최종 보스야! 정독 완료했으니 자신 있게 한 방에 돌파하자!'
      : '단원 최종 보스 등장! 끝까지 꼼꼼히 읽고 공략해 봐!';
  }
  if (confidenceBoost) {
    return '확신 부스트 장착 완료! 맞히면 대박, 틀리면 큰 손실이니 한 번 더 확인해!';
  }
  if (useShieldGuard) {
    return '에너지 방패 가동 중! 안심되지만 그래도 끝까지 집중해 보자!';
  }
  if (isStillRushing) {
    return '서두르지 마! 문제 속 과학 단서를 끝까지 읽으면 큰 점수를 얻어!';
  }
  if (isFocusedReady) {
    return combo >= 3
      ? `정독 완료! ${combo}연속 콤보를 이어갈 준비가 됐어!`
      : '정독 완료! 이제 원버튼 액션을 발동해 보자!';
  }
  return '좋아, 핵심 개념을 떠올리며 차근차근 생각해 보자!';
}

export function getScientistRank(state: GameSessionState, totalQuestions: number): {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  subtitle: string;
  iconImage: string;
  gradient: string;
} {
  const accuracy = totalQuestions > 0 ? state.correctCount / totalQuestions : 0;
  if (state.rp >= 5200 || (accuracy >= 0.9 && state.wrongCount <= 1)) {
    return {
      grade: 'S',
      title: '수석 과학 연구원',
      subtitle: '압도적인 정독 집중력과 흔들리지 않는 정확도로 실험실을 완벽히 이끌었습니다!',
      iconImage: 'images/game/char_trio.webp',
      gradient: 'from-amber-400 via-yellow-500 to-orange-500',
    };
  }
  if (state.rp >= 3200 || accuracy >= 0.75) {
    return {
      grade: 'A',
      title: '정밀 실험 마스터',
      subtitle: '문제를 차분히 분석하고 높은 정확도로 탐구 미션을 훌륭히 완수했습니다!',
      iconImage: 'images/game/char_sieve_girl.webp',
      gradient: 'from-indigo-500 via-blue-500 to-cyan-500',
    };
  }
  if (state.rp >= 1600 || accuracy >= 0.55) {
    return {
      grade: 'B',
      title: '성실 탐구 대원',
      subtitle: '끝까지 포기하지 않고 집중해 과학 탐구를 마무리했습니다!',
      iconImage: 'images/game/char_stove_kid.webp',
      gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    };
  }
  return {
    grade: 'C',
    title: '새싹 과학자',
    subtitle: '도전 완료! 틀렸던 과학 핵심 노트를 다시 떠올리면 다음엔 훨씬 더 높이 오를 수 있어요!',
    iconImage: 'images/game/char_bird.webp',
    gradient: 'from-slate-500 via-slate-600 to-slate-700',
  };
}
