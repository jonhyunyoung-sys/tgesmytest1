import { achievementLevels, getStandardDescription } from '../data/curriculum';
import type { GradedAnswer, Question, StandardSummaryItem } from '../types';

function normalizeShortAnswer(value: string): string {
  return value.trim().replace(/\s+/g, '').toLowerCase();
}

export function getAchievementLevelLabel(percentage: number): string {
  const sorted = [...achievementLevels].sort((a, b) => b.minPercent - a.minPercent);
  const found = sorted.find((level) => percentage >= level.minPercent);
  return found ? found.label : '노력 요함';
}

export function gradeSubmission(
  questions: Question[],
  rawResponses: Record<string, string | number>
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
  let hasDescriptivePending = false;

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

    // Descriptive question: keyword hint check, but defaults to teacher review
    hasDescriptivePending = true;
    const text = typeof resp === 'string' ? resp.trim() : '';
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

  return summarizeGradedAnswers(
    answers,
    hasDescriptivePending ? '서술형채점대기' : '자동채점완료'
  );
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
