import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import { computeNextSetDifficulty, getDifficultyLabel } from '../lib/personalizedExam';
import type { DifficultyMode, ExamConfig, Question, Submission } from '../types';

interface WrongAnswerReviewPanelProps {
  submission: Submission;
  questions: Question[];
  examConfig: ExamConfig;
  currentSetIndex: number; // 0-based
  currentDifficulty: DifficultyMode;
  retryIds: string[];
  onStartNextSet?: () => void;
  compact?: boolean;
}

export function WrongAnswerReviewPanel({
  submission,
  questions,
  examConfig,
  currentSetIndex,
  currentDifficulty,
  retryIds,
  onStartNextSet,
  compact = false,
}: WrongAnswerReviewPanelProps) {
  const qMap = new Map<string, Question>(questions.map((q) => [q.id, q]));
  const retrySet = new Set(retryIds);

  const wrongItems = submission.answers.filter((ans) => {
    if (ans.type === 'descriptive') {
      return ans.earnedPoints < ans.maxPoints;
    }
    return ans.isCorrect === false;
  });

  const hasNextSet = currentSetIndex + 1 < examConfig.totalSets;
  const nextDifficultyInfo = examConfig.adaptiveDifficulty
    ? computeNextSetDifficulty(currentDifficulty, submission.percentage)
    : {
        next: currentDifficulty,
        direction: 'same' as const,
        reason: `다음 세트도 ${getDifficultyLabel(currentDifficulty)} 난이도로 이어집니다.`,
      };

  const levelColor =
    submission.achievementLevel === '잘함'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : submission.achievementLevel === '보통'
        ? 'bg-blue-100 text-blue-800 border-blue-300'
        : 'bg-amber-100 text-amber-800 border-amber-300';

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* 1. Official Final Score Card (when enabled by teacher) */}
      {examConfig.showScoreToStudent && (
        <div className="rounded-2xl border-2 border-blue-200 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-4 text-left shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-blue-600" />
              <span className="text-sm font-extrabold text-slate-900">
                {examConfig.totalSets > 1
                  ? `${currentSetIndex + 1}세트 평가 결과`
                  : '최종 평가 점수 확인'}
              </span>
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800">
                {getDifficultyLabel(currentDifficulty)}
              </span>
            </div>
            <span className={`rounded-full border px-3 py-0.5 text-xs font-black ${levelColor}`}>
              성취수준: {submission.achievementLevel}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-4xl font-black text-blue-700">
                {submission.totalScore}
              </span>
              <span className="text-base font-bold text-slate-500">
                / {submission.maxScore}점 ({submission.percentage}%)
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              {[1, 2, 3].map((u) => {
                const scoreStr = submission.unitScores[u];
                if (!scoreStr || scoreStr === '-') return null;
                return (
                  <span
                    key={u}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-slate-700"
                  >
                    {u}단원 {scoreStr}
                  </span>
                );
              })}
            </div>
          </div>

          <p className="mt-2 text-[11px] text-slate-500">
            채점 상태:{' '}
            <strong className="text-slate-700">{submission.gradingStatus}</strong>
            {submission.gradingStatus === '키워드자동채점완료' &&
              ' (서술형 핵심 과학 키워드 기반 즉시 채점 반영)'}
          </p>
        </div>
      )}

      {/* 2. Next-Set Smart Transition Card (when multi-set has remaining sets) */}
      {hasNextSet && onStartNextSet && (
        <div className="rounded-2xl border-2 border-indigo-300 bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 p-4 text-left text-white shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-xs font-black">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              세트 {currentSetIndex + 1} / {examConfig.totalSets} 완료 · 다음 세트 준비!
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-bold">
              {nextDifficultyInfo.direction === 'up' ? (
                <TrendingUp className="h-3.5 w-3.5 text-amber-300" />
              ) : nextDifficultyInfo.direction === 'down' ? (
                <TrendingDown className="h-3.5 w-3.5 text-cyan-200" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-emerald-300" />
              )}
              다음 난이도: {getDifficultyLabel(nextDifficultyInfo.next)}
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-white/95">
            {nextDifficultyInfo.reason}
          </p>

          {examConfig.smartWrongRetry && wrongItems.length > 0 && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-black/25 px-2.5 py-1 text-[11px] font-bold text-amber-200">
              <RefreshCw className="h-3.5 w-3.5" />
              방금 틀린 {wrongItems.length}문항이 다음 세트에 스마트 복습 문제로 자동 포함됩니다!
            </p>
          )}

          <button
            type="button"
            onClick={onStartNextSet}
            className="arcade-btn-3d font-arcade mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-amber-700 bg-gradient-to-r from-amber-300 to-yellow-400 px-5 py-3 text-base text-slate-950 shadow-lg transition hover:brightness-105"
          >
            <span>
              {currentSetIndex + 2}세트 도전하기 ({examConfig.questionsPerSet}문항)
            </span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* 3. Wrong-Question Explanation Note (when enabled by teacher) */}
      {examConfig.showWrongExplanations && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 text-left">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
              <BookOpen className="h-4 w-4 text-indigo-600" />
              틀린 문제 오답 해설 노트 ({wrongItems.length}문항)
            </p>
            {wrongItems.length > 0 && (
              <span className="text-[11px] font-semibold text-slate-500">
                핵심 원리를 확인해 보세요
              </span>
            )}
          </div>

          {wrongItems.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              완벽합니다! 이번 세트에서 틀린 문항이 하나도 없습니다.
            </div>
          ) : (
            <div className={`space-y-2.5 overflow-y-auto pr-1 ${compact ? 'max-h-56' : 'max-h-80'}`}>
              {wrongItems.map((ans) => {
                const q = qMap.get(ans.questionId);
                if (!q) return null;

                let studentAnswerText = '미응답';
                if (
                  (q.type === 'multiple_choice' || q.type === 'true_false') &&
                  typeof ans.studentResponse === 'number' &&
                  q.choices
                ) {
                  studentAnswerText = q.choices[ans.studentResponse] ?? String(ans.studentResponse + 1);
                } else if (typeof ans.studentResponse === 'string' && ans.studentResponse.trim()) {
                  studentAnswerText = ans.studentResponse.trim();
                }

                let correctAnswerText = '';
                if (
                  (q.type === 'multiple_choice' || q.type === 'true_false') &&
                  typeof q.answer === 'number' &&
                  q.choices
                ) {
                  correctAnswerText = q.choices[q.answer] ?? '';
                } else if (q.type === 'short_answer' && q.acceptedAnswers?.length) {
                  correctAnswerText = q.acceptedAnswers[0];
                } else if (q.type === 'descriptive' && q.rubric?.sampleAnswer) {
                  correctAnswerText = q.rubric.sampleAnswer;
                }

                return (
                  <div
                    key={ans.questionId}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-black text-rose-700">
                          <XCircle className="h-3 w-3" />
                          {ans.earnedPoints}/{ans.maxPoints}점
                        </span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                          {getUnitTitle(q.unitNumber)} · 난이도 {q.difficulty}
                        </span>
                        {retrySet.has(q.id) && (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            복습 문항
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="mt-1.5 font-bold leading-snug text-slate-900">{q.prompt}</p>

                    <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <div className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-900">
                        <span className="font-extrabold">내 답안: </span>
                        {studentAnswerText}
                      </div>
                      {correctAnswerText && (
                        <div className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-900">
                          <span className="font-extrabold">
                            {q.type === 'descriptive' ? '모범 답안: ' : '정답: '}
                          </span>
                          {correctAnswerText}
                        </div>
                      )}
                    </div>

                    {/* Descriptive Keyword Auto-Grade Chips */}
                    {q.type === 'descriptive' &&
                      ((ans.matchedKeywords?.length ?? 0) > 0 ||
                        (ans.missingKeywords?.length ?? 0) > 0) && (
                        <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px]">
                          {ans.matchedKeywords?.map((kw) => (
                            <span
                              key={`m-${kw}`}
                              className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800"
                            >
                              ✓ {kw}
                            </span>
                          ))}
                          {ans.missingKeywords?.map((kw) => (
                            <span
                              key={`x-${kw}`}
                              className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800"
                            >
                              보완 키워드: {kw}
                            </span>
                          ))}
                        </div>
                      )}

                    {q.explanation && (
                      <p className="mt-2 rounded-lg bg-blue-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700">
                        <strong className="text-blue-700">해설: </strong>
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
