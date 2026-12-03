import commentDbJson from '../../data/comment-db.json';
import questionBankJson from '../../data/question-bank.json';
import rubricJson from '../../data/rubric.json';
import {
  buildPersonalizedExam20,
  buildPersonalizedUnitExam20,
} from '../lib/personalizedExam';
import type {
  CommentEntry,
  Question,
  QuestionBankData,
  RubricStandardItem,
  StandardSummaryItem,
} from '../types';

export const questionBank: QuestionBankData = questionBankJson as QuestionBankData;
export const commentDatabase: CommentEntry[] = commentDbJson.comments as CommentEntry[];
export const rubricStandards: RubricStandardItem[] =
  rubricJson.standards as RubricStandardItem[];

const questionMap = new Map<string, Question>(
  questionBank.questions.map((q) => [q.id, q])
);
const commentMap = new Map<string, CommentEntry>(
  commentDatabase.map((c) => [c.id, c])
);
const rubricMap = new Map<string, RubricStandardItem>(
  rubricStandards.map((r) => [r.standardCode, r])
);

export function getQuestionById(id: string): Question | undefined {
  return questionMap.get(id);
}

export function getPresetQuestions(presetId: string, studentCode = ''): Question[] {
  const preset =
    questionBank.presets.find((p) => p.id === presetId) ?? questionBank.presets[0];

  if (preset.mode === 'personalized') {
    return buildPersonalizedExam20(questionBank.questions, studentCode);
  }
  if (preset.mode === 'personalized_unit' && preset.unitNumber) {
    return buildPersonalizedUnitExam20(
      questionBank.questions,
      preset.unitNumber,
      studentCode
    );
  }

  return preset.questionIds
    .map((id) => questionMap.get(id))
    .filter((q): q is Question => Boolean(q));
}

export function getRubricLevelFromPercent(percent: number): '상' | '중' | '하' {
  if (percent >= 80) return '상';
  if (percent >= 50) return '중';
  return '하';
}

export interface RecommendedStandardComments {
  standardCode: string;
  unitNumber: number;
  percent: number;
  level: '상' | '중' | '하';
  levelLabel: string;
  rubricCriteria: string;
  comments: CommentEntry[];
}

export function getRecommendedCommentsForStudent(
  standardSummary: Record<string, StandardSummaryItem>
): RecommendedStandardComments[] {
  const items = Object.values(standardSummary).sort((a, b) =>
    a.code.localeCompare(b.code)
  );

  return items.map((std) => {
    const level = getRubricLevelFromPercent(std.percent);
    const rubric = rubricMap.get(std.code);
    const levelDetail = rubric?.levels[level];
    const matchedComments = (levelDetail?.linkedCommentIds ?? [])
      .map((id) => commentMap.get(id))
      .filter((c): c is CommentEntry => Boolean(c));

    return {
      standardCode: std.code,
      unitNumber: std.unitNumber,
      percent: std.percent,
      level,
      levelLabel:
        levelDetail?.label ?? (level === '상' ? '잘함' : level === '중' ? '보통' : '노력 요함'),
      rubricCriteria: levelDetail?.criteria ?? std.description,
      comments: matchedComments,
    };
  });
}
