import type { DifficultyMode, Question } from '../types';

/**
 * FNV-1a 32-bit string hash -> deterministic seed from studentCode + setIndex
 */
function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const ALL_STANDARDS = [
  '6과05-01',
  '6과05-02',
  '6과05-03',
  '6과06-01',
  '6과06-02',
  '6과06-03',
  '6과07-01',
  '6과07-02',
  '6과07-03',
  '6과07-04',
];

const UNIT_STANDARDS: Record<number, string[]> = {
  1: ['6과05-01', '6과05-02', '6과05-03'],
  2: ['6과06-01', '6과06-02', '6과06-03'],
  3: ['6과07-01', '6과07-02', '6과07-03', '6과07-04'],
};

export function getDifficultyLabel(mode: DifficultyMode): string {
  if (mode === '하') return '기초 집중 (하)';
  if (mode === '중') return '기본 표준 (중)';
  if (mode === '상') return '심화 도전 (상)';
  return '균형 혼합 (하·중·상)';
}

/**
 * 이전 세트 점수(%)에 따라 다음 세트 난이도를 자동 결정합니다.
 */
export function computeNextSetDifficulty(
  current: DifficultyMode,
  prevPercentage: number
): { next: DifficultyMode; direction: 'up' | 'same' | 'down'; reason: string } {
  if (prevPercentage >= 80) {
    if (current === '하') {
      return {
        next: '중',
        direction: 'up',
        reason: `이전 세트 ${prevPercentage}점 우수! 다음 세트는 기본(중) 난이도로 자동 상승합니다.`,
      };
    }
    return {
      next: '상',
      direction: current === '상' ? 'same' : 'up',
      reason:
        current === '상'
          ? `이전 세트 ${prevPercentage}점 최고 수준! 심화(상) 도전을 유지합니다.`
          : `이전 세트 ${prevPercentage}점 우수! 다음 세트는 심화(상) 난이도로 자동 상승합니다.`,
    };
  }

  if (prevPercentage >= 50) {
    return {
      next: '중',
      direction: current === '하' ? 'up' : current === '상' ? 'down' : 'same',
      reason: `이전 세트 ${prevPercentage}점 달성! 다음 세트는 기본(중) 난이도로 실력을 다집니다.`,
    };
  }

  if (current === '상') {
    return {
      next: '중',
      direction: 'down',
      reason: `이전 세트 ${prevPercentage}점 · 다음 세트는 기본(중) 난이도로 조절해 핵심 개념을 보완합니다.`,
    };
  }
  return {
    next: '하',
    direction: current === '하' ? 'same' : 'down',
    reason: `이전 세트 ${prevPercentage}점 · 다음 세트는 기초(하) 난이도로 핵심 원리를 탄탄히 익힙니다.`,
  };
}

function getDifficultyTargets(
  count: number,
  mode: DifficultyMode
): Record<'하' | '중' | '상', number> {
  if (mode === '하') {
    const low = Math.round(count * 0.7);
    const mid = Math.round(count * 0.25);
    return { 하: low, 중: mid, 상: Math.max(0, count - low - mid) };
  }
  if (mode === '중') {
    const mid = Math.round(count * 0.6);
    const low = Math.round(count * 0.2);
    return { 하: low, 중: mid, 상: Math.max(0, count - low - mid) };
  }
  if (mode === '상') {
    const high = Math.round(count * 0.7);
    const mid = Math.round(count * 0.25);
    return { 하: Math.max(0, count - high - mid), 중: mid, 상: high };
  }
  // mixed
  const low = Math.round(count * 0.3);
  const mid = Math.round(count * 0.4);
  return { 하: low, 중: mid, 상: Math.max(0, count - low - mid) };
}

function normalizePointsTo100(questions: Question[]): Question[] {
  if (questions.length === 0) return questions;
  const copy = questions.map((q) => ({ ...q }));

  // Assign base relative weights: descriptive = 2x, short_answer = 1.35x, mc/tf = 1x
  const rawWeights = copy.map((q) =>
    q.type === 'descriptive' ? 2.0 : q.type === 'short_answer' ? 1.35 : 1.0
  );
  const weightSum = rawWeights.reduce((a, b) => a + b, 0);

  copy.forEach((q, idx) => {
    q.points = Math.max(1, Math.round((rawWeights[idx] / weightSum) * 100));
  });

  // Adjust remainder cleanly to hit EXACTLY 100 points
  let diff = 100 - copy.reduce((s, q) => s + q.points, 0);
  if (diff !== 0) {
    const order = [...copy].sort((a, b) => {
      const aScore = (a.type === 'descriptive' ? 3 : a.type === 'short_answer' ? 2 : 1) + (a.difficulty === '상' ? 0.5 : 0);
      const bScore = (b.type === 'descriptive' ? 3 : b.type === 'short_answer' ? 2 : 1) + (b.difficulty === '상' ? 0.5 : 0);
      return diff > 0 ? bScore - aScore : aScore - bScore;
    });
    const step = diff > 0 ? 1 : -1;
    let remaining = Math.abs(diff);
    for (let i = 0; remaining > 0 && order.length > 0; i++) {
      const target = order[i % order.length];
      if (step < 0 && target.points <= 1) continue;
      target.points += step;
      remaining--;
    }
  }

  return copy;
}

export interface AdaptiveSetExamOptions {
  allQuestions: Question[];
  presetMode: 'personalized' | 'personalized_unit' | 'fixed';
  unitNumber?: number;
  fixedQuestionIds?: string[];
  studentCode: string;
  setIndex: number; // 0-based
  questionsPerSet: number;
  difficultyMode: DifficultyMode;
  retryQuestionIds?: string[];
  excludeMasteredIds?: string[];
  excludeDescriptive?: boolean;
}

export interface AdaptiveSetExamResult {
  questions: Question[];
  retryIds: string[];
}

/**
 * 세트 수·세트당 문항 수·난이도(하/중/상/혼합)·스마트 오답 재출제를 통합 지원하는 스마트 출제 엔진
 */
export function buildAdaptiveSetExam(options: AdaptiveSetExamOptions): AdaptiveSetExamResult {
  const {
    allQuestions,
    presetMode,
    unitNumber,
    fixedQuestionIds = [],
    studentCode,
    setIndex,
    questionsPerSet,
    difficultyMode,
    retryQuestionIds = [],
    excludeMasteredIds = [],
    excludeDescriptive = false,
  } = options;

  const targetCount = Math.max(3, Math.min(30, questionsPerSet));
  const questionMap = new Map<string, Question>(allQuestions.map((q) => [q.id, q]));

  // Exact fixed preset shortcut for Set 1 with default 20 & mixed & no retries (unless game mode excludes descriptive)
  if (
    !excludeDescriptive &&
    presetMode === 'fixed' &&
    setIndex === 0 &&
    difficultyMode === 'mixed' &&
    retryQuestionIds.length === 0 &&
    fixedQuestionIds.length === targetCount
  ) {
    const fixedList = fixedQuestionIds
      .map((id) => questionMap.get(id))
      .filter((q): q is Question => Boolean(q));
    if (fixedList.length === targetCount) {
      return { questions: normalizePointsTo100(fixedList), retryIds: [] };
    }
  }

  const seed = hashString(
    `sci-5-2-smart-v3:${studentCode.trim() || 'preview'}:set${setIndex}:u${unitNumber ?? 0}:${difficultyMode}`
  );
  const rng = createRng(seed);

  const unitFilteredPool =
    presetMode === 'personalized_unit' && unitNumber
      ? allQuestions.filter((q) => q.unitNumber === unitNumber)
      : allQuestions;
  const scopePool = excludeDescriptive
    ? unitFilteredPool.filter((q) => q.type !== 'descriptive')
    : unitFilteredPool;

  const standards =
    presetMode === 'personalized_unit' && unitNumber
      ? (UNIT_STANDARDS[unitNumber] ?? ALL_STANDARDS)
      : ALL_STANDARDS;

  const masteredSet = new Set<string>(excludeMasteredIds);
  const usedIds = new Set<string>();
  const picked: Question[] = [];
  const appliedRetryIds: string[] = [];

  // 1) Smart Wrong-Question Retry injection (up to 45% of the set slots)
  const maxRetries = Math.min(
    retryQuestionIds.length,
    Math.max(1, Math.floor(targetCount * 0.45))
  );
  const validRetries = seededShuffle(
    retryQuestionIds
      .map((id) => questionMap.get(id))
      .filter((q): q is Question => {
        if (!q) return false;
        if (excludeDescriptive && q.type === 'descriptive') return false;
        if (presetMode === 'personalized_unit' && unitNumber && q.unitNumber !== unitNumber) {
          return false;
        }
        return true;
      }),
    rng
  );

  for (const rq of validRetries) {
    if (appliedRetryIds.length >= maxRetries) break;
    if (usedIds.has(rq.id)) continue;
    picked.push({ ...rq });
    usedIds.add(rq.id);
    appliedRetryIds.push(rq.id);
  }

  // Remaining slots to fill from fresh questions
  const remainingSlots = Math.max(0, targetCount - picked.length);
  if (remainingSlots > 0) {
    // Prefer unseen (not mastered) questions first, fall back to full scopePool if exhausted
    const freshPool = scopePool.filter((q) => !usedIds.has(q.id) && !masteredSet.has(q.id));
    const fallbackPool = scopePool.filter((q) => !usedIds.has(q.id));
    const activePool = freshPool.length >= remainingSlots ? freshPool : fallbackPool;

    // Desired descriptive count proportional to set size (0 when game mode excludes descriptive)
    const desiredDescTotal = excludeDescriptive
      ? 0
      : targetCount >= 25
        ? 4
        : targetCount >= 18
          ? 3
          : targetCount >= 12
            ? 2
            : 1;
    const existingDesc = picked.filter((q) => q.type === 'descriptive').length;
    const needDesc = Math.max(0, desiredDescTotal - existingDesc);

    // Desired short_answer count (~15%)
    const desiredShortTotal = targetCount >= 25 ? 4 : targetCount >= 18 ? 3 : targetCount >= 10 ? 2 : 1;
    const existingShort = picked.filter((q) => q.type === 'short_answer').length;
    const needShort = Math.max(0, desiredShortTotal - existingShort);

    const diffTargets = getDifficultyTargets(remainingSlots, difficultyMode);
    const diffCounts: Record<'하' | '중' | '상', number> = { 하: 0, 중: 0, 상: 0 };

    const pickBestCandidate = (candidates: Question[]): Question | undefined => {
      if (candidates.length === 0) return undefined;
      // Score each candidate by how much we still need its difficulty bucket
      const shuffled = seededShuffle(candidates, rng);
      shuffled.sort((a, b) => {
        const aKey = (a.difficulty === '하' || a.difficulty === '중' || a.difficulty === '상'
          ? a.difficulty
          : '중') as '하' | '중' | '상';
        const bKey = (b.difficulty === '하' || b.difficulty === '중' || b.difficulty === '상'
          ? b.difficulty
          : '중') as '하' | '중' | '상';
        const aNeed = diffTargets[aKey] - diffCounts[aKey];
        const bNeed = diffTargets[bKey] - diffCounts[bKey];
        return bNeed - aNeed;
      });
      return shuffled[0];
    };

    const acceptQuestion = (q: Question) => {
      picked.push({ ...q });
      usedIds.add(q.id);
      const dKey = (q.difficulty === '하' || q.difficulty === '중' || q.difficulty === '상'
        ? q.difficulty
        : '중') as '하' | '중' | '상';
      diffCounts[dKey]++;
    };

    // 2) Pick descriptive questions spread across units/standards
    const shuffledStdsForDesc = seededShuffle(standards, rng);
    let descAdded = 0;
    for (const std of shuffledStdsForDesc) {
      if (descAdded >= needDesc || picked.length >= targetCount) break;
      const cands = activePool.filter(
        (q) => q.type === 'descriptive' && q.standardCode === std && !usedIds.has(q.id)
      );
      const chosen = pickBestCandidate(cands);
      if (chosen) {
        acceptQuestion(chosen);
        descAdded++;
      }
    }

    // 3) Pick short_answer questions spread across standards
    const shuffledStdsForShort = seededShuffle(standards, rng);
    let shortAdded = 0;
    for (const std of shuffledStdsForShort) {
      if (shortAdded >= needShort || picked.length >= targetCount) break;
      const cands = activePool.filter(
        (q) => q.type === 'short_answer' && q.standardCode === std && !usedIds.has(q.id)
      );
      const chosen = pickBestCandidate(cands);
      if (chosen) {
        acceptQuestion(chosen);
        shortAdded++;
      }
    }

    // 4) Round-robin across all standards to ensure balanced curriculum coverage
    let roundSafety = 0;
    while (picked.length < targetCount && roundSafety < 40) {
      roundSafety++;
      let progressed = false;
      for (const std of seededShuffle(standards, rng)) {
        if (picked.length >= targetCount) break;
        const cands = activePool.filter(
          (q) =>
            q.standardCode === std &&
            q.type !== 'descriptive' &&
            !usedIds.has(q.id)
        );
        const chosen = pickBestCandidate(cands);
        if (chosen) {
          acceptQuestion(chosen);
          progressed = true;
        }
      }
      if (!progressed) break;
    }

    // 5) Final fallback fill from any remaining unused questions in scopePool
    if (picked.length < targetCount) {
      const leftovers = seededShuffle(
        scopePool.filter((q) => !usedIds.has(q.id)),
        rng
      );
      for (const q of leftovers) {
        if (picked.length >= targetCount) break;
        acceptQuestion(q);
      }
    }
  }

  // Progressive difficulty ramp: Easy(하) -> Medium(중) -> Hard(상), with descriptive climax near the end
  const diffRank = (d?: string) => (d === '하' ? 0 : d === '상' ? 2 : 1);
  picked.sort((a, b) => {
    const da = diffRank(a.difficulty);
    const db = diffRank(b.difficulty);
    if (da !== db) return da - db;
    const aDesc = a.type === 'descriptive' ? 1 : 0;
    const bDesc = b.type === 'descriptive' ? 1 : 0;
    if (aDesc !== bDesc) return aDesc - bDesc;
    if (a.unitNumber !== b.unitNumber) return a.unitNumber - b.unitNumber;
    return a.standardCode.localeCompare(b.standardCode);
  });

  return {
    questions: normalizePointsTo100(picked),
    retryIds: appliedRetryIds,
  };
}

/**
 * Legacy helper kept for backward compatibility
 */
export function buildPersonalizedExam20(
  allQuestions: Question[],
  studentCode: string
): Question[] {
  return buildAdaptiveSetExam({
    allQuestions,
    presetMode: 'personalized',
    studentCode,
    setIndex: 0,
    questionsPerSet: 20,
    difficultyMode: 'mixed',
  }).questions;
}

export function buildPersonalizedUnitExam20(
  allQuestions: Question[],
  unitNumber: number,
  studentCode: string
): Question[] {
  return buildAdaptiveSetExam({
    allQuestions,
    presetMode: 'personalized_unit',
    unitNumber,
    studentCode,
    setIndex: 0,
    questionsPerSet: 20,
    difficultyMode: 'mixed',
  }).questions;
}
