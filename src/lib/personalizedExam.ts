import type { Question } from '../types';

/**
 * FNV-1a 32-bit string hash -> deterministic seed from studentCode (e.g., "5-2-13")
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

/**
 * 600문항 은행에서 학생코드별로 공정한 20문항(정확히 100점 만점) 개별 시험지 추출:
 * - 10개 성취기준별 2문항씩 균형 배치 (총 20문항)
 * - 단원별 서술형 정확히 1문항씩 포함 (총 3문항, 각 8점 = 24점)
 * - 비서술형 17문항 (객관식·O/X·단답형 혼합, 난이도 하/중/상 균형):
 *   11문항 × 4점 + 6문항 × 5점 + 1문항 × 6점? -> 간단명료하게:
 *   비서술형 17문항: 14문항 × 4점(56점) + 2문항 × 6점(12점) + 1문항 × 8점? 아니, 더 공정하게!
 *   - 서술형 3문항: 각 8점 (총 24점)
 *   - 단답형/O·X/객관식 17문항:
 *     - 단답형 3문항(단원당 1문항): 각 6점 (총 18점)
 *     - 객관식/O·X 14문항: 12문항 × 4점(48점) + 2문항 × 5점(10점) = 58점
 *   => 24 + 18 + 58 = 정확히 100점 만점!
 */
export function buildPersonalizedExam20(
  allQuestions: Question[],
  studentCode: string
): Question[] {
  const seed = hashString(`sci-5-2-exam-v2:${studentCode.trim() || 'preview'}`);
  const rng = createRng(seed);

  // Choose which standard in each unit gets the descriptive question & short_answer question
  const descStdByUnit: Record<number, string> = {
    1: UNIT_STANDARDS[1][Math.floor(rng() * UNIT_STANDARDS[1].length)],
    2: UNIT_STANDARDS[2][Math.floor(rng() * UNIT_STANDARDS[2].length)],
    3: UNIT_STANDARDS[3][Math.floor(rng() * UNIT_STANDARDS[3].length)],
  };

  const shortStdByUnit: Record<number, string> = {};
  for (const u of [1, 2, 3]) {
    const others = UNIT_STANDARDS[u].filter((s) => s !== descStdByUnit[u]);
    shortStdByUnit[u] = others[Math.floor(rng() * others.length)];
  }

  const picked: Question[] = [];
  const usedIds = new Set<string>();

  for (const std of ALL_STANDARDS) {
    const pool = allQuestions.filter((q) => q.standardCode === std);
    const unitNum = pool[0]?.unitNumber ?? 1;
    const stdPicked: Question[] = [];

    // 1) If this standard hosts the unit's descriptive question
    if (descStdByUnit[unitNum] === std) {
      const descPool = seededShuffle(
        pool.filter((q) => q.type === 'descriptive'),
        rng
      );
      if (descPool[0]) {
        stdPicked.push({ ...descPool[0], points: 8 });
        usedIds.add(descPool[0].id);
      }
    }

    // 2) If this standard hosts the unit's short_answer question
    if (shortStdByUnit[unitNum] === std && stdPicked.length < 2) {
      const saPool = seededShuffle(
        pool.filter((q) => q.type === 'short_answer' && !usedIds.has(q.id)),
        rng
      );
      if (saPool[0]) {
        stdPicked.push({ ...saPool[0], points: 6 });
        usedIds.add(saPool[0].id);
      }
    }

    // 3) Fill remaining slots (to 2 per standard) from non-descriptive questions with difficulty balance
    const nonDesc = seededShuffle(
      pool.filter((q) => q.type !== 'descriptive' && q.type !== 'short_answer' && !usedIds.has(q.id)),
      rng
    );

    // Prefer mixing (하/중) + (중/상)
    const easyMid = nonDesc.filter((q) => q.difficulty === '하' || q.difficulty === '중');
    const midHigh = nonDesc.filter((q) => q.difficulty === '상' || q.difficulty === '중');

    if (stdPicked.length < 2 && easyMid.length > 0) {
      const first = easyMid[0];
      stdPicked.push({ ...first, points: 4 });
      usedIds.add(first.id);
    }
    if (stdPicked.length < 2) {
      const next =
        midHigh.find((q) => !usedIds.has(q.id)) ??
        nonDesc.find((q) => !usedIds.has(q.id)) ??
        pool.find((q) => !usedIds.has(q.id));
      if (next) {
        stdPicked.push({ ...next, points: 4 });
        usedIds.add(next.id);
      }
    }

    picked.push(...stdPicked);
  }

  // Normalize points to EXACTLY 100 points by adjusting 2 high-difficulty non-descriptive questions (+1 each)
  let total = picked.reduce((s, q) => s + q.points, 0);
  if (total !== 100) {
    const diff = 100 - total;
    const candidates = picked.filter((q) => q.type !== 'descriptive' && q.type !== 'short_answer');
    // Prioritize 상 difficulty questions for 5-point weighting
    candidates.sort((a, b) => (a.difficulty === '상' ? -1 : b.difficulty === '상' ? 1 : 0));
    const step = diff > 0 ? 1 : -1;
    let remaining = Math.abs(diff);
    for (let i = 0; remaining > 0 && candidates.length > 0; i++) {
      const target = candidates[i % candidates.length];
      target.points += step;
      remaining--;
    }
  }

  // Sort cleanly by unit (1 -> 2 -> 3), keeping descriptive at the end of each unit
  picked.sort((a, b) => {
    if (a.unitNumber !== b.unitNumber) return a.unitNumber - b.unitNumber;
    const aDesc = a.type === 'descriptive' ? 1 : 0;
    const bDesc = b.type === 'descriptive' ? 1 : 0;
    if (aDesc !== bDesc) return aDesc - bDesc;
    return a.standardCode.localeCompare(b.standardCode);
  });

  return picked;
}

/**
 * 단원별 200문항 은행에서 학생코드별 20문항(정확히 100점 만점) 개별 추출
 */
export function buildPersonalizedUnitExam20(
  allQuestions: Question[],
  unitNumber: number,
  studentCode: string
): Question[] {
  const seed = hashString(`sci-5-2-unit-${unitNumber}:${studentCode.trim() || 'preview'}`);
  const rng = createRng(seed);
  const unitPool = allQuestions.filter((q) => q.unitNumber === unitNumber);
  const standards = UNIT_STANDARDS[unitNumber] ?? [];

  const picked: Question[] = [];
  const usedIds = new Set<string>();

  // Pick 2 descriptive questions total across the unit (10 pts each = 20 pts)
  const descPool = seededShuffle(
    unitPool.filter((q) => q.type === 'descriptive'),
    rng
  );
  for (const dq of descPool.slice(0, 2)) {
    picked.push({ ...dq, points: 10 });
    usedIds.add(dq.id);
  }

  // Pick 18 non-descriptive questions evenly across standards (4~5 pts -> exact 80 pts)
  const perStdTarget = Math.ceil(18 / Math.max(1, standards.length));
  for (const std of standards) {
    const stdPool = seededShuffle(
      unitPool.filter((q) => q.standardCode === std && q.type !== 'descriptive' && !usedIds.has(q.id)),
      rng
    );
    for (const q of stdPool.slice(0, perStdTarget)) {
      if (picked.length >= 20) break;
      picked.push({ ...q, points: 4 });
      usedIds.add(q.id);
    }
  }

  // Fill to 20 if needed
  for (const q of seededShuffle(unitPool.filter((x) => !usedIds.has(x.id)), rng)) {
    if (picked.length >= 20) break;
    picked.push({ ...q, points: 4 });
    usedIds.add(q.id);
  }

  // Normalize exact 100 points
  let remaining = 100 - picked.reduce((s, q) => s + q.points, 0);
  const nonDesc = picked.filter((q) => q.type !== 'descriptive');
  const step = remaining > 0 ? 1 : -1;
  remaining = Math.abs(remaining);
  for (let i = 0; remaining > 0 && nonDesc.length > 0; i++) {
    nonDesc[i % nonDesc.length].points += step;
    remaining--;
  }

  picked.sort((a, b) => {
    const aDesc = a.type === 'descriptive' ? 1 : 0;
    const bDesc = b.type === 'descriptive' ? 1 : 0;
    if (aDesc !== bDesc) return aDesc - bDesc;
    return a.standardCode.localeCompare(b.standardCode);
  });

  return picked;
}
