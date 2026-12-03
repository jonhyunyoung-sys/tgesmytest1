import { useMemo, useState } from 'react';
import { CheckCircle2, FlaskConical, Send, BookOpen, Layers } from 'lucide-react';
import { getPresetQuestions, questionBank } from '../data/assessmentBank';
import { getUnitTitle } from '../data/curriculum';
import { gradeSubmission } from '../lib/grading';
import { formatStudentCode } from '../lib/recordGenerator';
import { submitExamToSheets } from '../lib/sheetsApi';
import type { Submission } from '../types';

interface StudentExamViewProps {
  googleScriptUrl: string;
  onSubmitted: (submission: Submission) => void;
}

export function StudentExamView({ googleScriptUrl, onSubmitted }: StudentExamViewProps) {
  const [step, setStep] = useState<'info' | 'exam' | 'done'>('info');
  const [presetId, setPresetId] = useState<string>('personalized_20');
  const [className, setClassName] = useState('5-1');
  const [studentNumber, setStudentNumber] = useState('');
  const [studentName, setStudentName] = useState('');
  const [responses, setResponses] = useState<Record<string, string | number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<Submission | null>(null);

  const selectedPreset = useMemo(
    () => questionBank.presets.find((p) => p.id === presetId) ?? questionBank.presets[0],
    [presetId]
  );

  const studentCode = useMemo(
    () => formatStudentCode(className, studentNumber || '01'),
    [className, studentNumber]
  );

  const questions = useMemo(
    () => getPresetQuestions(presetId, studentCode),
    [presetId, studentCode]
  );
  const totalPossiblePoints = useMemo(
    () => questions.reduce((acc, q) => acc + q.points, 0),
    [questions]
  );

  const answeredCount = questions.filter((q) => {
    const val = responses[q.id];
    if (typeof val === 'number') return true;
    return typeof val === 'string' && val.trim().length > 0;
  }).length;

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim() || !studentNumber.trim() || !studentName.trim()) {
      setErrorMessage('학반, 번호, 이름을 모두 입력해 주세요.');
      return;
    }
    setErrorMessage('');
    setResponses({});
    setStep('exam');
  };

  const handleSubmit = async () => {
    const unanswered = questions.filter((q) => {
      const val = responses[q.id];
      if (typeof val === 'number') return false;
      return !(typeof val === 'string' && val.trim().length > 0);
    });

    if (unanswered.length > 0) {
      const confirmSubmit = window.confirm(
        `아직 답을 적지 않은 문항이 ${unanswered.length}개 있습니다. 그래도 제출할까요?`
      );
      if (!confirmSubmit) return;
    }

    setSubmitting(true);
    setErrorMessage('');

    const graded = gradeSubmission(questions, responses);
    const submission: Submission = {
      submissionId: `SUB-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      submittedAt: new Date().toLocaleString('ko-KR'),
      className: className.trim(),
      studentNumber: studentNumber.trim(),
      studentName: studentName.trim(),
      studentCode: formatStudentCode(className, studentNumber),
      ...graded,
      record: null,
      source: googleScriptUrl ? 'sheets' : 'local',
    };

    const result = await submitExamToSheets(googleScriptUrl, submission);
    setSubmitting(false);

    const finalSubmission: Submission = {
      ...submission,
      submissionId: result.submissionId || submission.submissionId,
      submittedAt: result.submittedAt || submission.submittedAt,
    };

    onSubmitted(finalSubmission);
    setSubmittedRecord(finalSubmission);
    if (!result.ok && result.error) {
      setErrorMessage(result.error);
    }
    setStep('done');
  };

  if (step === 'info') {
    return (
      <div className="mx-auto max-w-xl">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-600">
              <FlaskConical className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-blue-600">
                아이스크림 미디어 · 2022 개정 교육과정
              </p>
              <h1 className="text-xl font-bold text-slate-900">{questionBank.examTitle}</h1>
            </div>
          </div>

          <div className="mb-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
            <p className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
              <BookOpen className="h-4 w-4 text-blue-600" />
              평가 범위 및 안내
            </p>
            <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
              <li>1단원. 혼합물의 분리 / 2단원. 날씨와 우리 생활 / 3단원. 열과 우리 생활</li>
              <li>
                선택 세트: <strong>{selectedPreset.title}</strong> (총 {questions.length}문항 ·{' '}
                {totalPossiblePoints}점 만점)
              </li>
              <li>모든 문항을 차근차근 읽고 답을 작성한 뒤 마지막에 제출 버튼을 눌러 주세요.</li>
            </ul>
          </div>

          <form onSubmit={handleStart} className="space-y-4">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <Layers className="h-4 w-4 text-slate-500" />
                평가 시험지 선택
              </label>
              <select
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
              >
                {questionBank.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">{selectedPreset.description}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">학반</label>
                <input
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="예: 5-1"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">번호</label>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={studentNumber}
                  onChange={(e) => setStudentNumber(e.target.value)}
                  placeholder="예: 12"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">이름</label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="이름을 입력하세요"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            {errorMessage && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 py-3 text-base font-bold text-white shadow-xs transition hover:bg-blue-700"
            >
              시험 시작하기
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (step === 'done' && submittedRecord) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">시험 제출이 완료되었습니다!</h2>
        <p className="mt-2 text-sm text-slate-600">
          {submittedRecord.className} {submittedRecord.studentNumber}번 {submittedRecord.studentName}{' '}
          학생의 답안이 안전하게 저장되었습니다.
        </p>

        {errorMessage && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-800">
            {errorMessage}
          </div>
        )}

        <div className="mt-6 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
          <p>제출 시각: {submittedRecord.submittedAt}</p>
          <p className="mt-1">
            저장 경로:{' '}
            {googleScriptUrl ? 'Google Sheets 자동 제출 완료' : '로컬 테스트 저장소에 저장됨'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setResponses({});
            setStudentNumber('');
            setStudentName('');
            setErrorMessage('');
            setStep('info');
          }}
          className="mt-6 rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          처음 화면으로
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* 상단 진행 상태 바 */}
      <div className="sticky top-16 z-20 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs backdrop-blur-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-slate-800">
            {className} {studentNumber}번 {studentName} ·{' '}
            <span className="text-xs font-normal text-slate-500">{selectedPreset.title}</span>
          </span>
          <span className="font-medium text-blue-600">
            진행률: {answeredCount} / {questions.length} 문항
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-600 transition-all"
            style={{ width: `${Math.round((answeredCount / questions.length) * 100)}%` }}
          />
        </div>
      </div>

      {/* 문항 목록 */}
      {questions.map((q, index) => (
        <article
          key={q.id}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white">
              문항 {index + 1}
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              {getUnitTitle(q.unitNumber)}
            </span>
            <span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
              {q.type === 'multiple_choice'
                ? '객관식'
                : q.type === 'true_false'
                  ? 'O/X'
                  : q.type === 'short_answer'
                    ? '단답형'
                    : '서술형'}
            </span>
            <span className="ml-auto text-xs text-slate-400">배점 {q.points}점</span>
          </div>

          <h3 className="mb-4 text-base leading-relaxed font-semibold text-slate-900">
            {q.prompt}
          </h3>

          {q.image && (
            <img
              src={q.image}
              alt={`문항 ${index + 1} 참고 자료`}
              className="mb-4 max-h-64 rounded-xl border border-slate-200 object-contain"
            />
          )}

          {q.type === 'multiple_choice' && q.choices && (
            <div className="space-y-2.5">
              {q.choices.map((choice, cIdx) => {
                const selected = responses[q.id] === cIdx;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setResponses((prev) => ({ ...prev, [q.id]: cIdx }))}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                      selected
                        ? 'border-blue-600 bg-blue-50 font-semibold text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {cIdx + 1}
                    </span>
                    <span>{choice}</span>
                  </button>
                );
              })}
            </div>
          )}

          {q.type === 'true_false' && q.choices && (
            <div className="grid grid-cols-2 gap-3">
              {q.choices.map((choice, cIdx) => {
                const selected = responses[q.id] === cIdx;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setResponses((prev) => ({ ...prev, [q.id]: cIdx }))}
                    className={`rounded-xl border px-4 py-4 text-center text-base font-bold transition ${
                      selected
                        ? cIdx === 0
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-rose-600 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
          )}

          {q.type === 'short_answer' && (
            <input
              type="text"
              value={String(responses[q.id] ?? '')}
              onChange={(e) => setResponses((prev) => ({ ...prev, [q.id]: e.target.value }))}
              placeholder="정답을 입력하세요"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          )}

          {q.type === 'descriptive' && (
            <textarea
              rows={4}
              value={String(responses[q.id] ?? '')}
              onChange={(e) => setResponses((prev) => ({ ...prev, [q.id]: e.target.value }))}
              placeholder="배운 과학 개념을 넣어 자신의 생각을 자세히 써 보세요."
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-relaxed focus:border-blue-500 focus:outline-none"
            />
          )}
        </article>
      ))}

      {/* 제출 버튼 */}
      <div className="flex justify-end pb-8">
        <button
          type="button"
          disabled={submitting}
          onClick={handleSubmit}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
        >
          <Send className="h-5 w-5" />
          {submitting ? '제출하는 중...' : '시험지 제출하기'}
        </button>
      </div>
    </div>
  );
}
