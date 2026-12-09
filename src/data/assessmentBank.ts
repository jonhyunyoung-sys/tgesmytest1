import commentDbJson from '../../data/comment-db.json';
import questionBankJson from '../../data/question-bank.json';
import rubricJson from '../../data/rubric.json';
import {
  buildAdaptiveSetExam,
  buildPersonalizedExam20,
  buildPersonalizedUnitExam20,
  type AdaptiveSetExamResult,
} from '../lib/personalizedExam';
import type {
  CommentEntry,
  DifficultyMode,
  Question,
  QuestionBankData,
  RubricStandardItem,
  StandardSummaryItem,
} from '../types';

export const bundledQuestionBank: QuestionBankData = questionBankJson as QuestionBankData;
export let questionBank: QuestionBankData = bundledQuestionBank;
export const commentDatabase: CommentEntry[] = commentDbJson.comments as CommentEntry[];
export const rubricStandards: RubricStandardItem[] =
  rubricJson.standards as RubricStandardItem[];

let questionMap = new Map<string, Question>(
  questionBank.questions.map((q) => [q.id, q])
);
let activeBankSource: 'bundled' | 'private_sheets' = 'bundled';

const commentMap = new Map<string, CommentEntry>(
  commentDatabase.map((c) => [c.id, c])
);
const rubricMap = new Map<string, RubricStandardItem>(
  rubricStandards.map((r) => [r.standardCode, r])
);

/**
 * 비공개 Google Sheets 문항은행에서 불러온 데이터로 런타임 문제은행 교체
 */
export function setRuntimeQuestionBank(bank: QuestionBankData): void {
  if (!bank || !Array.isArray(bank.questions) || bank.questions.length === 0) {
    return;
  }
  // Prevent an older, smaller Google Sheets snapshot from downgrading a newly expanded bundled bank
  if (bank.questions.length < bundledQuestionBank.questions.length) {
    return;
  }
  questionBank = bank;
  questionMap = new Map<string, Question>(bank.questions.map((q) => [q.id, q]));
  activeBankSource = 'private_sheets';
}

export function getActiveBankSource(): 'bundled' | 'private_sheets' {
  return activeBankSource;
}

export function getQuestionById(id: string): Question | undefined {
  return questionMap.get(id);
}

export function getPresetById(presetId: string) {
  const normalizedId =
    presetId === 'all_180' || presetId === 'all_210' ? 'all_600' : presetId;
  return (
    questionBank.presets.find((p) => p.id === normalizedId) ?? questionBank.presets[0]
  );
}

export function getPresetQuestions(presetId: string, studentCode = ''): Question[] {
  const preset = getPresetById(presetId);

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

export function getAdaptiveSetQuestions(params: {
  presetId: string;
  studentCode: string;
  setIndex: number;
  questionsPerSet: number;
  difficultyMode: DifficultyMode;
  retryQuestionIds?: string[];
  excludeMasteredIds?: string[];
  excludeDescriptive?: boolean;
}): AdaptiveSetExamResult {
  const preset = getPresetById(params.presetId);
  return buildAdaptiveSetExam({
    allQuestions: questionBank.questions,
    presetMode: preset.mode ?? 'personalized',
    unitNumber: preset.unitNumber,
    fixedQuestionIds: preset.questionIds,
    studentCode: params.studentCode,
    setIndex: params.setIndex,
    questionsPerSet: params.questionsPerSet,
    difficultyMode: params.difficultyMode,
    retryQuestionIds: params.retryQuestionIds,
    excludeMasteredIds: params.excludeMasteredIds,
    excludeDescriptive: params.excludeDescriptive,
  });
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
