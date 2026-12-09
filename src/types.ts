export type QuestionType = 'multiple_choice' | 'true_false' | 'short_answer' | 'descriptive';

export type EvaluationCategory = '지식·이해' | '과정·기능' | '가치·태도';

export type DifficultyMode = 'mixed' | '하' | '중' | '상';

export interface ExamConfig {
  totalSets: number;
  questionsPerSet: number;
  initialDifficulty: DifficultyMode;
  adaptiveDifficulty: boolean;
  smartWrongRetry: boolean;
  showScoreToStudent: boolean;
  showWrongExplanations: boolean;
  autoGradeDescriptive: boolean;
}

export const DEFAULT_EXAM_CONFIG: ExamConfig = {
  totalSets: 1,
  questionsPerSet: 20,
  initialDifficulty: 'mixed',
  adaptiveDifficulty: true,
  smartWrongRetry: true,
  showScoreToStudent: true,
  showWrongExplanations: true,
  autoGradeDescriptive: true,
};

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
  scoringGuide?: string;
}

export interface Question {
  id: string;
  unitNumber: number;
  standardCode: string;
  category?: EvaluationCategory;
  type: QuestionType;
  points: number;
  difficulty: string;
  rubricLevelTarget?: string;
  prompt: string;
  image?: string | null;
  imageCaption?: string;
  choices?: string[];
  answer?: number;
  acceptedAnswers?: string[];
  explanation?: string;
  rubric?: DescriptiveRubric;
  recordTag: string;
  linkedCommentIds?: string[];
  inDefaultExam?: boolean;
}

export interface ExamPreset {
  id: string;
  title: string;
  description: string;
  mode?: 'personalized' | 'personalized_unit' | 'fixed';
  unitNumber?: number;
  questionIds: string[];
}

export interface QuestionBankData {
  version: string;
  examTitle: string;
  curriculum: string;
  presets: ExamPreset[];
  questions: Question[];
}

export interface CommentEntry {
  id: string;
  unitNumber: number;
  standardCode: string;
  level: '상' | '중' | '하';
  levelLabel: '잘함' | '보통' | '노력 요함';
  category: EvaluationCategory;
  text: string;
  sourceFile: string;
  keywords: string[];
}

export interface RubricLevelDetail {
  label: string;
  scoreRange: string;
  criteria: string;
  linkedCommentIds: string[];
}

export interface RubricStandardItem {
  unitNumber: number;
  unitTitle: string;
  domain: string;
  standardCode: string;
  standardDescription: string;
  evaluationElements: string[];
  categoryFocus: Record<EvaluationCategory, string>;
  levels: Record<'상' | '중' | '하', RubricLevelDetail>;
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
  matchedKeywords?: string[];
  missingKeywords?: string[];
  autoGradedReason?: string;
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

export interface IntegrityFlag {
  code:
    | 'tab_switch'
    | 'paste_attempt'
    | 'fast_submit'
    | 'same_choice_spam'
    | 'subjective_nonsense'
    | 'duplicate_submission'
    | 'similar_descriptive';
  severity: 'warn' | 'high';
  message: string;
  questionId?: string;
}

export interface IntegrityTelemetry {
  startedAt: string;
  durationSeconds: number;
  avgSecondsPerQuestion: number;
  tabSwitchCount: number;
  totalAwaySeconds: number;
  pasteAttemptCount: number;
  sameChoiceRatio: number;
  nonsenseQuestionIds: string[];
  riskLevel: 'normal' | 'caution' | 'high';
  flags: IntegrityFlag[];
}

export type GameSummaryThemeId =
  | 'dice_board'
  | 'dungeon_crawl'
  | 'tower_defense'
  | 'deck_builder'
  | 'island_survival'
  | 'pvp_arena'
  | 'rhythm'
  | 'jump'
  | 'tower'
  | 'rocket';

export interface GameSummary {
  rp: number;
  maxCombo: number;
  bossesDefeated: number;
  themeId: GameSummaryThemeId;
  rankGrade: 'S' | 'A' | 'B' | 'C';
  focusRate: number;
}

export interface LeaderboardEntry {
  submissionId: string;
  updatedAt: string;
  className: string;
  studentNumber: string;
  displayName: string;
  rp: number;
  maxCombo: number;
  bossesDefeated: number;
  themeId: GameSummaryThemeId;
  rankGrade: 'S' | 'A' | 'B' | 'C';
  focusRate: number;
  isLive?: boolean;
  progressCurrent?: number;
  progressTotal?: number;
  liveStatus?: 'playing' | 'finished';
  lastSeenMs?: number;
}

export type PvpAvatarId = 'knight' | 'mage' | 'ranger' | 'alchemist';
export type PvpStance = 'attack' | 'defend' | 'overload';

export interface PvpPlayerState {
  studentKey: string;
  className: string;
  studentNumber: string;
  displayName: string;
  avatarId: PvpAvatarId;
  hp: number;
  maxHp: number;
  shield: number;
  energy: number;
  score: number;
  streak: number;
  maxStreak: number;
  answeredCount: number;
  correctCount: number;
  finishedQuestions: boolean;
  lastActionAtMs: number;
}

export interface PvpBattleEvent {
  seq: number;
  atMs: number;
  actorSide: 'host' | 'guest';
  kind:
    | 'start'
    | 'answer_attack'
    | 'answer_shield'
    | 'answer_overload'
    | 'answer_miss'
    | 'ultimate'
    | 'finish_questions';
  damage?: number;
  shieldGain?: number;
  healGain?: number;
  text: string;
}

export interface PvpRoom {
  roomCode: string;
  className: string;
  presetId: string;
  questionIds: string[];
  status: 'waiting' | 'playing' | 'finished';
  createdAtMs: number;
  updatedAtMs: number;
  startedAtMs: number | null;
  winnerSide: 'host' | 'guest' | 'draw' | null;
  winReason: string;
  host: PvpPlayerState;
  guest: PvpPlayerState | null;
  events: PvpBattleEvent[];
}

export interface SavedHeroProfile {
  characterKey: string; // e.g. "5-3-12"
  grade: number;
  classNumber: number;
  studentNumber: number;
  displayName: string;
  nickname: string;
  heroClass: PvpAvatarId;
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  gold: number;
  maxFloor: number;
  clearCount: number;
  bestScore: number;
  rankGrade: 'S' | 'A' | 'B' | 'C';
  boons: string[];
  promotionId?: string;
  awakeningId?: string;
  equippedWeapon?: string;
  equippedArmor?: string;
  savedAt: string;
}

export interface SubmissionSetInfo {
  setNumber: number;
  totalSets: number;
  questionsPerSet: number;
  difficultyMode: DifficultyMode;
  retryQuestionCount: number;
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
  integrity?: IntegrityTelemetry;
  gameSummary?: GameSummary;
  setInfo?: SubmissionSetInfo;
  source?: 'sheets' | 'local';
}

export interface AchievementLevelRule {
  id: string;
  label: string;
  minPercent: number;
}

export type AiProvider = 'gemini' | 'antigravity_custom' | 'openai';

export interface TeacherSettings {
  googleScriptUrl: string;
  teacherPin: string;
  examAccessCode: string;
  aiProvider: AiProvider;
  geminiApiKey: string;
  geminiModel: string;
  customApiBaseUrl: string;
  customApiKey: string;
  customModel: string;
  openaiApiKey: string;
  openaiModel: string;
  chatbotInstructions: string;
  chatbotKnowledge: string;
  targetSentences: number;
  targetMaxBytes: number;
  batchSize: number;
}
