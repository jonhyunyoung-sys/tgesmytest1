export type QuestionType = 'multiple_choice' | 'short_answer' | 'descriptive';

export interface AchievementStandard {
  code: string;
  description: string;
  keywords: string[];
}

export interface CurriculumUnit {
  unitNumber: number;
  id: string;
  title: string;
  domain: string;
  standards: AchievementStandard[];
}

export interface CurriculumData {
  curriculumVersion: string;
  grade: number;
  semester: number;
  subject: string;
  publisher: string;
  scope: string;
  units: CurriculumUnit[];
}

export interface DescriptiveRubric {
  keywords: string[];
  sampleAnswer: string;
}

export interface Question {
  id: string;
  unitNumber: number;
  standardCode: string;
  type: QuestionType;
  points: number;
  difficulty: string;
  prompt: string;
  image?: string | null;
  choices?: string[];
  answer?: number;
  acceptedAnswers?: string[];
  explanation?: string;
  rubric?: DescriptiveRubric;
  recordTag: string;
}

export interface ExamData {
  examTitle: string;
  questions: Question[];
}

export interface GradedAnswer {
  questionId: string;
  unitNumber: number;
  standardCode: string;
  type: QuestionType;
  studentResponse: string | number | null;
  earnedPoints: number;
  maxPoints: number;
  isCorrect: boolean | null;
  recordTag: string;
}

export interface StandardSummaryItem {
  code: string;
  unitNumber: number;
  description: string;
  earnedPoints: number;
  maxPoints: number;
  percent: number;
  achievedTags: string[];
  missedTags: string[];
}

export interface SavedRecord {
  updatedAt: string;
  recordText: string;
  generationMethod: 'prompt_copy' | 'api_direct' | 'manual' | 'hybrid';
  reviewStatus?: 'draft' | 'approved';
}

export interface Submission {
  submissionId: string;
  submittedAt: string;
  className: string;
  studentNumber: string;
  studentName: string;
  studentCode?: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  achievementLevel: string;
  unitScores: Record<number, string>;
  standardSummary: Record<string, StandardSummaryItem>;
  answers: GradedAnswer[];
  gradingStatus: string;
  record: SavedRecord | null;
  source?: 'sheets' | 'local';
}

export interface AchievementLevelRule {
  id: string;
  label: string;
  minPercent: number;
}

export interface TeacherSettings {
  googleScriptUrl: string;
  teacherPin: string;
  openaiApiKey: string;
  openaiModel: string;
  chatbotInstructions: string;
  chatbotKnowledge: string;
  targetSentences: number;
  targetMaxBytes: number;
  batchSize: number;
}
