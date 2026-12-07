import { achievementLevels, getStandardDescription } from '../data/curriculum';
import { detectNonsenseSubjective } from './integrityMonitor';
import type { GradedAnswer, Question, StandardSummaryItem } from '../types';

function normalizeShortAnswer(value: string): string {
  return value.trim().replace(/\s+/g, '').toLowerCase();
}

function normalizeTextForKeyword(value: string): string {
  return value
    .toLowerCase()
    .replace(/[.,!?'"()[\]{}:;~·\-_/]/g, ' ')
    .replace(/\s+/g, '');
}

/**
 * 초등 5-2 과학(혼합물·날씨·열) 핵심어 동의어/어간 사전
 * 학생이 교과서 용어를 약간 풀어서 써도 공정하게 키워드를 인식합니다.
 */
const SCIENCE_KEYWORD_SYNONYMS: Record<string, string[]> = {
  '섞이지 않': ['섞이지않', '안섞', '층이나뉘', '층이생', '분리되'],
  '녹지 않': ['녹지않', '안녹', '물에안녹', '가라앉'],
  '위층': ['위에뜨', '위로뜨', '위에있', '떠있', '위쪽'],
  '얇': ['얇게', '얇은', '퍼져', '넓게퍼'],
  '스포이트': ['빨아들', '스포이드'],
  '흡착포': ['기름종이', '흡수포', '기름만흡수'],
  '자석': ['자성', '철에붙', '끌어당'],
  '거름': ['거름종이', '걸러', '거르', '깔때기', '여과'],
  '증발': ['끓여', '끓이', '가열', '말려', '말리', '날아가', '증발접시'],
  '체': ['체로', '구멍', '알갱이크기', '크기차이'],
  '용해': ['녹아', '녹여', '녹이', '물에녹'],
  '응결': ['물방울', '이슬', '식어', '차가운표면', '맺히', '맺혀'],
  '구름': ['하늘높이', '물방울과얼음', '상승'],
  '안개': ['지표면', '땅가까이', '낮은곳'],
  '습도': ['건습구', '수증기양', '습한정도', '젖은'],
  '고기압': ['기압이높', '기압높', '높은기압', '공기가무거'],
  '저기압': ['기압이낮', '기압낮', '낮은기압', '공기가가벼'],
  '바람': ['공기이동', '공기가이동', '해풍', '육풍', '고기압에서저기압'],
  '전도': ['고체', '직접전달', '따라전달', '금속', '구리판', '열이퍼'],
  '대류': ['액체', '기체', '위로올라가', '아래로내려', '순환', '데워진'],
  '복사': ['직접전달', '태양열', '공기없이', '빛처럼', '열기'],
  '단열': ['열을막', '열이동막', '보온', '보냉', '스티로폼', '이중창', '공기층', '단열재'],
  '온도계': ['눈높이', '눈금', '알코올온도계', '적외선온도계'],
  '열': ['온도가높은', '높은곳에서낮은', '따뜻한곳에서차가운'],
};

function matchesScienceKeyword(compactAnswer: string, rawKeyword: string): boolean {
  const kwNorm = normalizeTextForKeyword(rawKeyword);
  if (!kwNorm) return false;
  if (compactAnswer.includes(kwNorm)) return true;

  // Check synonym dictionary (both exact key & substring key matches)
  for (const [dictKey, aliases] of Object.entries(SCIENCE_KEYWORD_SYNONYMS)) {
    const dictNorm = normalizeTextForKeyword(dictKey);
    if (kwNorm === dictNorm || kwNorm.includes(dictNorm) || dictNorm.includes(kwNorm)) {
      if (compactAnswer.includes(dictNorm)) return true;
      if (aliases.some((alias) => compactAnswer.includes(normalizeTextForKeyword(alias)))) {
        return true;
      }
    }
  }

  // If keyword has multiple words separated by spaces, check if all substantial tokens (>=2 chars) appear
  const parts = rawKeyword
    .trim()
    .split(/\s+/)
    .map((p) => normalizeTextForKeyword(p))
    .filter((p) => p.length >= 2);
  if (parts.length >= 2 && parts.every((p) => compactAnswer.includes(p))) {
    return true;
  }

  return false;
}

export interface DescriptiveAutoGradeResult {
  earnedPoints: number;
  isCorrect: boolean;
  matchedKeywords: string[];
  missingKeywords: string[];
  reason: string;
}

/**
 * 서술형 문항 키워드 중심 자동 채점 엔진
 */
export function gradeDescriptiveByKeywords(
  question: Question,
  rawText: string
): DescriptiveAutoGradeResult {
  const text = rawText.trim();
  const compact = normalizeTextForKeyword(text);
  const keywords = question.rubric?.keywords ?? [];

  if (!text || compact.length < 4) {
    return {
      earnedPoints: 0,
      isCorrect: false,
      matchedKeywords: [],
      missingKeywords: [...keywords],
      reason: '답안 미작성 (0점)',
    };
  }

  if (detectNonsenseSubjective(text, 'descriptive', question.prompt)) {
    return {
      earnedPoints: 0,
      isCorrect: false,
      matchedKeywords: [],
      missingKeywords: [...keywords],
      reason: '무성의·비정상 응답 감지 (0점)',
    };
  }

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];
  for (const kw of keywords) {
    if (matchesScienceKeyword(compact, kw)) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  const totalKw = keywords.length;
  const maxPts = question.points;

  if (totalKw === 0) {
    // Fallback if a custom descriptive question has no keywords configured
    const score = compact.length >= 20 ? maxPts : compact.length >= 10 ? Math.round(maxPts * 0.6) : Math.round(maxPts * 0.3);
    return {
      earnedPoints: score,
      isCorrect: score / Math.max(1, maxPts) >= 0.7,
      matchedKeywords: [],
      missingKeywords: [],
      reason: `서술 길이 기반 자동 채점 (${score}/${maxPts}점)`,
    };
  }

  const ratio = matchedKeywords.length / totalKw;
  let earnedPoints = 0;
  let reason = '';

  if (ratio >= 0.7 || (matchedKeywords.length >= 3 && compact.length >= 14)) {
    earnedPoints = maxPts;
    reason = `핵심 키워드 ${matchedKeywords.length}/${totalKw}개 포함 (만점)`;
  } else if (ratio >= 0.45 || (matchedKeywords.length >= 2 && compact.length >= 10)) {
    earnedPoints = Math.max(1, Math.round(maxPts * 0.75));
    reason = `핵심 키워드 ${matchedKeywords.length}/${totalKw}개 포함 (부분 점수 75%)`;
  } else if (matchedKeywords.length >= 1) {
    earnedPoints = Math.max(1, Math.round(maxPts * 0.5));
    reason = `핵심 키워드 ${matchedKeywords.length}/${totalKw}개 포함 (부분 점수 50%)`;
  } else if (compact.length >= 18) {
    earnedPoints = Math.max(1, Math.round(maxPts * 0.2));
    reason = `핵심 키워드 미포함 · 성실 서술 기본 점수 (20%)`;
  } else {
    earnedPoints = 0;
    reason = `핵심 키워드 0/${totalKw}개 포함 (0점)`;
  }

  const isCorrect = maxPts > 0 && earnedPoints / maxPts >= 0.7;

  return {
    earnedPoints,
    isCorrect,
    matchedKeywords,
    missingKeywords,
    reason,
  };
}

export function getAchievementLevelLabel(percentage: number): string {
  const sorted = [...achievementLevels].sort((a, b) => b.minPercent - a.minPercent);
  const found = sorted.find((level) => percentage >= level.minPercent);
  return found ? found.label : '노력 요함';
}

export function gradeSubmission(
  questions: Question[],
  rawResponses: Record<string, string | number>,
  options?: { autoGradeDescriptive?: boolean }
): {
  answers: GradedAnswer[];
  totalScore: number;
  maxScore: number;
  percentage: number;
  achievementLevel: string;
  unitScores: Record<number, string>;
  standardSummary: Record<string, StandardSummaryItem>;
  gradingStatus: string;
} {
  const autoGradeDescriptive = options?.autoGradeDescriptive ?? true;
  let hasDescriptivePending = false;
  let hasAutoGradedDescriptive = false;

  const answers: GradedAnswer[] = questions.map((q) => {
    const resp = rawResponses[q.id] ?? null;

    if (q.type === 'multiple_choice' || q.type === 'true_false') {
      const isCorrect = typeof resp === 'number' && resp === q.answer;
      return {
        questionId: q.id,
        unitNumber: q.unitNumber,
        standardCode: q.standardCode,
        type: q.type,
        studentResponse: resp,
        earnedPoints: isCorrect ? q.points : 0,
        maxPoints: q.points,
        isCorrect,
        recordTag: q.recordTag,
      };
    }

    if (q.type === 'short_answer') {
      const text = typeof resp === 'string' ? resp : '';
      const normalized = normalizeShortAnswer(text);
      const accepted = (q.acceptedAnswers ?? []).map(normalizeShortAnswer);
      const isCorrect = normalized.length > 0 && accepted.includes(normalized);
      return {
        questionId: q.id,
        unitNumber: q.unitNumber,
        standardCode: q.standardCode,
        type: q.type,
        studentResponse: text,
        earnedPoints: isCorrect ? q.points : 0,
        maxPoints: q.points,
        isCorrect,
        recordTag: q.recordTag,
      };
    }

    // Descriptive question
    const text = typeof resp === 'string' ? resp.trim() : '';
    if (autoGradeDescriptive) {
      hasAutoGradedDescriptive = true;
      const auto = gradeDescriptiveByKeywords(q, text);
      return {
        questionId: q.id,
        unitNumber: q.unitNumber,
        standardCode: q.standardCode,
        type: q.type,
        studentResponse: text,
        earnedPoints: auto.earnedPoints,
        maxPoints: q.points,
        isCorrect: auto.isCorrect,
        recordTag: q.recordTag,
        matchedKeywords: auto.matchedKeywords,
        missingKeywords: auto.missingKeywords,
        autoGradedReason: auto.reason,
      };
    }

    hasDescriptivePending = true;
    return {
      questionId: q.id,
      unitNumber: q.unitNumber,
      standardCode: q.standardCode,
      type: q.type,
      studentResponse: text,
      earnedPoints: 0,
      maxPoints: q.points,
      isCorrect: null,
      recordTag: q.recordTag,
    };
  });

  const status = hasDescriptivePending
    ? '서술형채점대기'
    : hasAutoGradedDescriptive
      ? '키워드자동채점완료'
      : '자동채점완료';

  return summarizeGradedAnswers(answers, status);
}

export function summarizeGradedAnswers(
  answers: GradedAnswer[],
  gradingStatus: string
): {
  answers: GradedAnswer[];
  totalScore: number;
  maxScore: number;
  percentage: number;
  achievementLevel: string;
  unitScores: Record<number, string>;
  standardSummary: Record<string, StandardSummaryItem>;
  gradingStatus: string;
} {
  let totalScore = 0;
  let maxScore = 0;

  const unitTotals: Record<number, { earned: number; max: number }> = {
    1: { earned: 0, max: 0 },
    2: { earned: 0, max: 0 },
    3: { earned: 0, max: 0 },
  };

  const standardSummary: Record<string, StandardSummaryItem> = {};

  for (const ans of answers) {
    totalScore += ans.earnedPoints;
    maxScore += ans.maxPoints;

    if (!unitTotals[ans.unitNumber]) {
      unitTotals[ans.unitNumber] = { earned: 0, max: 0 };
    }
    unitTotals[ans.unitNumber].earned += ans.earnedPoints;
    unitTotals[ans.unitNumber].max += ans.maxPoints;

    if (!standardSummary[ans.standardCode]) {
      standardSummary[ans.standardCode] = {
        code: ans.standardCode,
        unitNumber: ans.unitNumber,
        description: getStandardDescription(ans.standardCode),
        earnedPoints: 0,
        maxPoints: 0,
        percent: 0,
        achievedTags: [],
        missedTags: [],
      };
    }

    const std = standardSummary[ans.standardCode];
    std.earnedPoints += ans.earnedPoints;
    std.maxPoints += ans.maxPoints;

    const achieved =
      ans.isCorrect === true || (ans.maxPoints > 0 && ans.earnedPoints / ans.maxPoints >= 0.7);
    if (achieved) {
      if (!std.achievedTags.includes(ans.recordTag)) std.achievedTags.push(ans.recordTag);
    } else if (ans.isCorrect === false || ans.earnedPoints < ans.maxPoints) {
      if (!std.missedTags.includes(ans.recordTag)) std.missedTags.push(ans.recordTag);
    }
  }

  for (const code of Object.keys(standardSummary)) {
    const std = standardSummary[code];
    std.percent = std.maxPoints > 0 ? Math.round((std.earnedPoints / std.maxPoints) * 100) : 0;
  }

  const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  const achievementLevel = getAchievementLevelLabel(percentage);

  const unitScores: Record<number, string> = {};
  for (const u of [1, 2, 3]) {
    const t = unitTotals[u];
    unitScores[u] = t.max > 0 ? `${t.earned}/${t.max}` : '-';
  }

  return {
    answers,
    totalScore,
    maxScore,
    percentage,
    achievementLevel,
    unitScores,
    standardSummary,
    gradingStatus,
  };
}
