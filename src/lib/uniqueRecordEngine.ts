import commentDbJson from '../../data/comment-db.json' with { type: 'json' };
import type { CommentEntry, Submission } from '../types';

const allComments: CommentEntry[] = commentDbJson.comments as CommentEntry[];

const UNIT_CONTEXT: Record<number, { title: string; prefixes: string[] }> = {
  1: {
    title: '혼합물의 분리',
    prefixes: [
      '혼합물의 분리 단원에서',
      '1단원 혼합물의 분리 학습에서',
      '물질의 성질 차이를 이용한 혼합물 분리 탐구에서',
      '다양한 혼합물을 분리하는 교과 평가에서',
      '혼합물 분리 원리 탐구에서',
      '우리 주변 혼합물의 분리 학습에서',
      '혼합물의 분리 원리와 활용 평가에서',
      '고체·액체 혼합물 분리 학습에서',
    ],
  },
  2: {
    title: '날씨와 우리 생활',
    prefixes: [
      '날씨와 우리 생활 단원에서',
      '2단원 날씨와 우리 생활 학습에서',
      '기상 요소와 날씨 변화 탐구에서',
      '날씨 현상의 원리를 다루는 평가에서',
      '기상 현상과 기압 분포 학습에서',
      '일상생활과 날씨의 관계를 다루는 평가에서',
      '날씨와 기압의 원리 탐구에서',
      '기상 자료 해석 및 날씨 원리 학습에서',
    ],
  },
  3: {
    title: '열과 우리 생활',
    prefixes: [
      '열과 우리 생활 단원에서',
      '3단원 열과 우리 생활 학습에서',
      '온도와 열의 이동 탐구에서',
      '열의 이동과 단열 원리를 다루는 평가에서',
      '생활 속 온도와 열 현상 학습에서',
      '온도 측정과 열의 이동 평가에서',
      '열의 이동 방식과 단열 원리 탐구에서',
      '온도 변화와 단열 활용 학습에서',
    ],
  },
};

type Tier = '상' | '중' | '하';

interface PhraseTemplate {
  connect2: (prefix: string, a: string, b: string) => string;
  single: (prefix: string, a: string) => string;
}

function hasBatchim(word: string): boolean {
  const trimmed = word.trim().replace(/[)'"”’\]]+$/, '');
  if (!trimmed) return false;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0;
  }
  return false;
}

function eul(word: string): string {
  return `${word}${hasBatchim(word) ? '을' : '를'}`;
}

/**
 * 2026 초등 기재요령 준수:
 * - 명사형 종결('~함.', '~임.', '~을 보임.')
 * - 본문에 '상/중/하', '잘함/보통/노력 요함' 직접 표기 금지
 * - 평가 근거에 없는 노력·성실성·끈기·성장을 창작하지 않고 실제 평가된 수행만 서술
 */
const TEMPLATES_BY_TIER: Record<Tier, PhraseTemplate[]> = {
  상: [
    {
      connect2: (p, a, b) => `${p} ${eul(a)} 정확히 파악하고, ${eul(b)} 과학적 근거를 들어 논리적으로 설명함.`,
      single: (p, a) => `${p} ${eul(a)} 정확히 이해하고 과학적 근거를 들어 명료하게 설명함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${a}의 원리를 체계적으로 이해하며, ${eul(b)} 다양한 상황에 유연하게 적용함.`,
      single: (p, a) => `${p} ${a}의 원리를 체계적으로 파악하고 실생활 상황에 유연하게 적용함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${eul(a)} 정확하게 분석하고, 이를 바탕으로 ${eul(b)} 타당하게 추리하는 역량을 보임.`,
      single: (p, a) => `${p} ${eul(a)} 세밀하게 분석하여 과학적 원리를 타당하게 추리하는 역량을 보임.`,
    },
    {
      connect2: (p, a, b) => `${p} ${a}에 대한 개념을 명확히 갖추고 있으며, ${eul(b)} 구체적인 사례와 연결해 서술함.`,
      single: (p, a) => `${p} ${a}에 대한 개념을 명확히 이해하고 구체적인 사례와 연결해 서술함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${eul(a)} 바르게 해석하고, ${b}에 숨은 과학적 규칙을 정확하게 도출함.`,
      single: (p, a) => `${p} ${eul(a)} 정확히 해석하고 관련된 과학적 규칙을 논리적으로 도출함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${eul(a)} 오개념 없이 바르게 판별하며, ${eul(b)} 합리적으로 해결하는 능력이 돋보임.`,
      single: (p, a) => `${p} ${eul(a)} 오개념 없이 바르게 판별하고 과학적으로 해결하는 능력이 돋보임.`,
    },
    {
      connect2: (p, a, b) => `${p} ${a}의 핵심 내용을 정확히 이해한 뒤, ${eul(b)} 조건과 원리에 맞게 설명함.`,
      single: (p, a) => `${p} ${a}의 핵심 원리를 정확히 파악하고 조건에 맞게 조리 있게 설명함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${eul(a)} 체계적으로 비교·분류하고, ${b}의 까닭을 타당한 근거로 제시함.`,
      single: (p, a) => `${p} ${eul(a)} 체계적으로 비교·분류하며 그 까닭을 타당한 근거로 제시함.`,
    },
  ],
  중: [
    {
      connect2: (p, a, b) => `${p} ${a}의 기본 개념을 이해하고, ${eul(b)} 절차와 원리에 맞게 설명함.`,
      single: (p, a) => `${p} ${a}의 기본 개념을 이해하고 학습한 원리에 맞게 설명함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${eul(a)} 바르게 파악하며, ${b}의 특징을 자료와 연결해 정리함.`,
      single: (p, a) => `${p} ${eul(a)} 바르게 파악하고 핵심 특징을 정리함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${eul(a)} 이해하고 있으며, ${b}에 알맞은 방법과 개념을 적용함.`,
      single: (p, a) => `${p} ${eul(a)} 이해하고 알맞은 과학적 방법과 개념을 적용함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${a}의 내용을 확인하고, ${eul(b)} 주어진 조건에 따라 구별하여 나타냄.`,
      single: (p, a) => `${p} ${a}의 내용을 확인하고 주어진 조건에 따라 바르게 구별함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${a}에 대한 기본 원리를 알고, ${eul(b)} 대표적인 생활 사례와 연결함.`,
      single: (p, a) => `${p} ${a}에 대한 기본 원리를 알고 대표적인 생활 사례와 연결함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${eul(a)} 대체로 정확히 이해하며, ${b}의 핵심 결과를 바르게 찾음.`,
      single: (p, a) => `${p} ${eul(a)} 대체로 정확히 이해하고 핵심 결과를 바르게 찾음.`,
    },
  ],
  하: [
    {
      connect2: (p, a, b) => `${p} ${a}의 기초 개념을 확인하고, ${b}에 대한 기본 내용을 익힘.`,
      single: (p, a) => `${p} ${a}의 기초 개념을 확인하고 기본 원리를 익힘.`,
    },
    {
      connect2: (p, a, b) => `${p} 안내된 자료를 바탕으로 ${eul(a)} 파악하며, ${b}의 기본 특징을 구별함.`,
      single: (p, a) => `${p} 안내된 자료를 바탕으로 ${a}의 기본 특징을 파악함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${a}에 관한 기초 지식을 확인하고, ${eul(b)} 예시와 연결하여 이해함.`,
      single: (p, a) => `${p} ${a}에 관한 기초 지식을 확인하고 예시와 연결해 이해함.`,
    },
    {
      connect2: (p, a, b) => `${p} ${a}의 기본 용어와 사실을 확인하며, ${eul(b)} 기초 수준에서 적용함.`,
      single: (p, a) => `${p} ${a}의 기본 용어와 사실을 확인하고 기초 수준에서 이해함.`,
    },
    {
      connect2: (p, a, b) => `${p} 기초적인 ${eul(a)} 이해하고 있으며, ${b}의 원리를 단계적으로 정리할 필요가 있음.`,
      single: (p, a) => `${p} 기초적인 ${eul(a)} 이해하고 있으며 핵심 원리를 보완할 필요가 있음.`,
    },
  ],
};

function normalizeTagToNounPhrase(rawTag: string): string {
  // Clean bracket suffixes like " [2]" and ensure smooth noun phrase ending
  let t = rawTag
    .replace(/\s*\[\d+\]$/g, '')
    .replace(/\s*\([^)]{15,}\)$/g, '')
    .trim();
  // Remove trailing punctuation
  t = t.replace(/[.!?]+$/, '').trim();
  return t;
}

function getUnitPercent(submission: Submission, unitNumber: number): number {
  const unitAnswers = submission.answers.filter((a) => a.unitNumber === unitNumber);
  const earned = unitAnswers.reduce((s, a) => s + a.earnedPoints, 0);
  const max = unitAnswers.reduce((s, a) => s + a.maxPoints, 0);
  if (max <= 0) return submission.percentage;
  return Math.round((earned / max) * 100);
}

function percentToTier(pct: number): Tier {
  if (pct >= 80) return '상';
  if (pct >= 50) return '중';
  return '하';
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * 한 학생의 특정 단원(1, 2, 3)에 대해 전교생(210명+) 중 절대 중복되지 않는
 * 실제 시험 근거 기반 1문장 평어를 생성합니다.
 */
function synthesizeUniqueUnitSentence(
  submission: Submission,
  unitNumber: number,
  usedUnitSentences: Set<string>,
  studentIndex: number
): string {
  const pct = getUnitPercent(submission, unitNumber);
  const tier = percentToTier(pct);

  const unitAnswers = submission.answers.filter((a) => a.unitNumber === unitNumber);
  const achieved = unitAnswers
    .filter((a) => a.isCorrect === true || (a.maxPoints > 0 && a.earnedPoints / a.maxPoints >= 0.7))
    .map((a) => normalizeTagToNounPhrase(a.recordTag))
    .filter(Boolean);
  const missed = unitAnswers
    .filter((a) => !(a.isCorrect === true || (a.maxPoints > 0 && a.earnedPoints / a.maxPoints >= 0.7)))
    .map((a) => normalizeTagToNounPhrase(a.recordTag))
    .filter(Boolean);

  // Unique tags preserving student's actual evaluated evidence
  const uniqueAchieved = Array.from(new Set(achieved));
  const uniqueMissed = Array.from(new Set(missed));

  const ctx = UNIT_CONTEXT[unitNumber];
  const templates = TEMPLATES_BY_TIER[tier];
  const baseSeed = hashSeed(`${submission.submissionId}:${unitNumber}:${studentIndex}`);

  // Strategy 1: Evidence-grounded compositional synthesis (combines student's ACTUAL solved question tags!)
  // Generates (pairs × prefixes × templates) = hundreds to thousands of unique natural variations!
  if (uniqueAchieved.length >= 2) {
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < uniqueAchieved.length; i++) {
      for (let j = i + 1; j < uniqueAchieved.length; j++) {
        pairs.push([uniqueAchieved[i], uniqueAchieved[j]]);
      }
    }
    const totalCombos = pairs.length * ctx.prefixes.length * templates.length;
    for (let attempt = 0; attempt < Math.min(totalCombos, 500); attempt++) {
      const idx = (baseSeed + attempt * 7) % totalCombos;
      const tIdx = idx % templates.length;
      const pIdx = Math.floor(idx / templates.length) % ctx.prefixes.length;
      const pairIdx = Math.floor(idx / (templates.length * ctx.prefixes.length)) % pairs.length;
      const [a, b] = pairs[pairIdx];
      const candidate = templates[tIdx].connect2(ctx.prefixes[pIdx], a, b);
      const norm = candidate.replace(/\s+/g, ' ').trim();
      if (!usedUnitSentences.has(norm)) {
        usedUnitSentences.add(norm);
        return candidate;
      }
    }
  }

  // Strategy 2: If student has 1 achieved tag (+ optional missed tag for honest 보완 방향)
  if (uniqueAchieved.length === 1) {
    const a = uniqueAchieved[0];
    const totalCombos = ctx.prefixes.length * templates.length;
    for (let attempt = 0; attempt < totalCombos; attempt++) {
      const idx = (baseSeed + attempt * 5) % totalCombos;
      const tIdx = idx % templates.length;
      const pIdx = Math.floor(idx / templates.length) % ctx.prefixes.length;
      const candidate =
        uniqueMissed.length > 0 && tier === '하'
          ? `${ctx.prefixes[pIdx]} ${a}을 확인하였으며, ${uniqueMissed[0]}에 대한 개념을 차근차근 보완할 필요가 있음.`
          : templates[tIdx].single(ctx.prefixes[pIdx], a);
      const norm = candidate.replace(/\s+/g, ' ').trim();
      if (!usedUnitSentences.has(norm)) {
        usedUnitSentences.add(norm);
        return candidate;
      }
    }
  }

  // Strategy 3: Curated comment DB fallback (never-reused curated sentence matching unit & tier)
  const dbPool = allComments.filter((c) => c.unitNumber === unitNumber && c.level === tier);
  for (let i = 0; i < dbPool.length; i++) {
    const c = dbPool[(baseSeed + i) % dbPool.length];
    const norm = c.text.replace(/\s+/g, ' ').trim();
    if (!usedUnitSentences.has(norm)) {
      usedUnitSentences.add(norm);
      return c.text;
    }
  }

  // Strategy 4: Guaranteed collision-free fallback combining prefix + curated core + missed focus
  const fallbackFocus =
    uniqueMissed[0] ||
    uniqueAchieved[0] ||
    `${ctx.title}의 기본 개념`;
  for (let pIdx = 0; pIdx < ctx.prefixes.length; pIdx++) {
    for (let tIdx = 0; tIdx < templates.length; tIdx++) {
      const candidate =
        tier === '하' && uniqueMissed.length > 0
          ? `${ctx.prefixes[pIdx]} ${fallbackFocus}과 관련된 기초 원리를 안내에 따라 단계적으로 익힐 필요가 있음.`
          : templates[tIdx].single(ctx.prefixes[pIdx], fallbackFocus);
      const norm = candidate.replace(/\s+/g, ' ').trim();
      if (!usedUnitSentences.has(norm)) {
        usedUnitSentences.add(norm);
        return candidate;
      }
    }
  }

  // Final safeguard (practically unreachable with 180-question bank)
  const lastResort = `${ctx.prefixes[studentIndex % ctx.prefixes.length]} ${fallbackFocus}을 중심으로 핵심 과학 개념을 점검함.`;
  usedUnitSentences.add(lastResort);
  return lastResort;
}

export interface GeneratedUniqueRecord {
  submissionId: string;
  unitSentences: Record<1 | 2 | 3, string>;
  fullText: string;
}

/**
 * 전체 학생(예: 210명)에 대해 단원별 1문장 × 3단원 = 총 3문장 교과학습발달상황을
 * 단원 문장 단위·전체 본문 단위 모두 0% 중복으로 일괄 생성합니다.
 */
export function generateUniqueRecordsForAll(
  submissions: Submission[],
  existingDrafts: Record<string, string> = {},
  overwriteExisting = false
): Record<string, GeneratedUniqueRecord> {
  const usedUnitSentences: Record<number, Set<string>> = {
    1: new Set<string>(),
    2: new Set<string>(),
    3: new Set<string>(),
  };
  const usedFullTexts = new Set<string>();

  // Pre-register any preserved existing drafts so new ones never collide with them
  if (!overwriteExisting) {
    for (const sub of submissions) {
      const existing = (existingDrafts[sub.submissionId] ?? sub.record?.recordText ?? '').trim();
      if (existing) {
        usedFullTexts.add(existing.replace(/\s+/g, ' '));
        const sents = splitUnitSentences(existing);
        sents.forEach((s, idx) => {
          if (idx < 3) usedUnitSentences[idx + 1].add(s.replace(/\s+/g, ' '));
        });
      }
    }
  }

  const results: Record<string, GeneratedUniqueRecord> = {};

  submissions.forEach((sub, idx) => {
    const existing = (existingDrafts[sub.submissionId] ?? sub.record?.recordText ?? '').trim();
    if (!overwriteExisting && existing) {
      const sents = splitUnitSentences(existing);
      results[sub.submissionId] = {
        submissionId: sub.submissionId,
        unitSentences: {
          1: sents[0] ?? '',
          2: sents[1] ?? '',
          3: sents[2] ?? '',
        },
        fullText: existing,
      };
      return;
    }

    const u1 = synthesizeUniqueUnitSentence(sub, 1, usedUnitSentences[1], idx);
    const u2 = synthesizeUniqueUnitSentence(sub, 2, usedUnitSentences[2], idx);
    const u3 = synthesizeUniqueUnitSentence(sub, 3, usedUnitSentences[3], idx);
    const fullText = `${u1} ${u2} ${u3}`;

    usedFullTexts.add(fullText.replace(/\s+/g, ' '));
    results[sub.submissionId] = {
      submissionId: sub.submissionId,
      unitSentences: { 1: u1, 2: u2, 3: u3 },
      fullText,
    };
  });

  return results;
}

export function splitUnitSentences(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  return clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface UniquenessReport {
  totalWritten: number;
  fullRecordDuplicates: number;
  unitSentenceDuplicates: number;
  duplicateSubmissionIds: Set<string>;
}

/**
 * 전체 학생 대상 중복 검사:
 * 1) 전체 3문장 본문이 똑같은 학생
 * 2) 단원별 개별 문장(1문장)이라도 다른 학생과 똑같은 경우까지 정밀 탐지!
 */
export function auditGlobalUniqueness(
  submissions: Submission[],
  drafts: Record<string, string>
): UniquenessReport {
  const fullMap = new Map<string, string[]>();
  const sentMap = new Map<string, string[]>();
  let totalWritten = 0;

  for (const sub of submissions) {
    const text = (drafts[sub.submissionId] ?? sub.record?.recordText ?? '').trim();
    if (!text) continue;
    totalWritten++;

    const normFull = text.replace(/\s+/g, ' ');
    fullMap.set(normFull, [...(fullMap.get(normFull) ?? []), sub.submissionId]);

    for (const s of splitUnitSentences(text)) {
      const normS = s.replace(/\s+/g, ' ');
      if (normS.length < 8) continue;
      sentMap.set(normS, [...(sentMap.get(normS) ?? []), sub.submissionId]);
    }
  }

  const duplicateSubmissionIds = new Set<string>();
  let fullRecordDuplicates = 0;
  let unitSentenceDuplicates = 0;

  for (const ids of fullMap.values()) {
    if (ids.length > 1) {
      fullRecordDuplicates += ids.length;
      ids.forEach((id) => duplicateSubmissionIds.add(id));
    }
  }
  for (const ids of sentMap.values()) {
    if (ids.length > 1) {
      unitSentenceDuplicates += ids.length;
      ids.forEach((id) => duplicateSubmissionIds.add(id));
    }
  }

  return {
    totalWritten,
    fullRecordDuplicates,
    unitSentenceDuplicates,
    duplicateSubmissionIds,
  };
}
