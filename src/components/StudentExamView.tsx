import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Send,
  BookOpen,
  Lock,
  ZoomIn,
  X,
  ShieldAlert,
  KeyRound,
  ShieldCheck,
  Loader2,
  Gamepad2,
  ClipboardList,
  Sparkles,
} from 'lucide-react';
import {
  getActiveBankSource,
  getPresetById,
  getPresetQuestions,
  questionBank,
  setRuntimeQuestionBank,
} from '../data/assessmentBank';
import { getUnitTitle } from '../data/curriculum';
import {
  DEFAULT_EXAM_ACCESS_CODE,
  normalizeAccessCode,
  verifyQrAccessToken,
} from '../lib/accessCode';
import {
  GAME_THEME_LIST,
  GAME_THEMES,
  type ExamPlayMode,
  type GameSessionState,
  type GameThemeId,
} from '../lib/gamificationEngine';
import { gradeSubmission } from '../lib/grading';
import { evaluateSubmissionIntegrity } from '../lib/integrityMonitor';
import { formatStudentCode } from '../lib/recordGenerator';
import { fetchExamBankFromSheets, submitExamToSheets } from '../lib/sheetsApi';
import type { Submission } from '../types';
import { GamifiedCompletionView, GamifiedExamStage } from './GamifiedExamStage';

const CLASS_OPTIONS = Array.from({ length: 10 }, (_, i) => `5-${i + 1}`);
const NUMBER_OPTIONS = Array.from({ length: 35 }, (_, i) => String(i + 1));

interface StudentExamViewProps {
  googleScriptUrl: string;
  presetId: string;
  lockedClassName?: string;
  lockedExamMode?: ExamPlayMode;
  lockedGameTheme?: GameThemeId;
  initialAccessCode?: string;
  initialAccessToken?: string;
  expectedAccessCode?: string;
  onSubmitted: (submission: Submission) => void;
}

export function StudentExamView({
  googleScriptUrl,
  presetId,
  lockedClassName,
  lockedExamMode,
  lockedGameTheme,
  initialAccessCode,
  initialAccessToken,
  expectedAccessCode,
  onSubmitted,
}: StudentExamViewProps) {
  const [step, setStep] = useState<'info' | 'exam' | 'done'>('info');
  const [playMode, setPlayMode] = useState<ExamPlayMode>(lockedExamMode ?? 'game');
  const [selectedGameTheme, setSelectedGameTheme] = useState<GameThemeId>(
    lockedGameTheme ?? 'rhythm'
  );
  const [completedGameState, setCompletedGameState] = useState<GameSessionState | null>(null);
  const [integrityPenaltySignal, setIntegrityPenaltySignal] = useState(0);
  const [accessCodeInput, setAccessCodeInput] = useState(
    initialAccessCode ? normalizeAccessCode(initialAccessCode) : ''
  );
  const [accessVerified, setAccessVerified] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(Boolean(initialAccessCode));
  const [accessError, setAccessError] = useState('');
  const [autoEnteredViaQr, setAutoEnteredViaQr] = useState(false);
  const [bankVersion, setBankVersion] = useState(0);

  const isClassLocked = Boolean(lockedClassName && CLASS_OPTIONS.includes(lockedClassName));
  const [className, setClassName] = useState(isClassLocked ? lockedClassName! : '');
  const [studentNumber, setStudentNumber] = useState('');
  const [studentName, setStudentName] = useState('');
  const [responses, setResponses] = useState<Record<string, string | number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<Submission | null>(null);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; caption: string } | null>(null);

  const verifyAccessCode = useCallback(
    async (rawCode: string, fromQr = false) => {
      const normalized = normalizeAccessCode(rawCode);
      if (!normalized) {
        setAccessError('선생님이 안내한 수업 입장 코드를 입력해 주세요.');
        setAccessVerified(false);
        return;
      }

      setVerifyingCode(true);
      setAccessError('');

      const res = await fetchExamBankFromSheets(googleScriptUrl, normalized);
      setVerifyingCode(false);

      if (res.ok && res.verified) {
        if (res.bank) {
          setRuntimeQuestionBank(res.bank);
          setBankVersion((v) => v + 1);
        }
        setAccessCodeInput(normalized);
        setAccessVerified(true);
        setAutoEnteredViaQr(fromQr);
        return;
      }

      if (res.invalidCode) {
        setAccessVerified(false);
        setAutoEnteredViaQr(false);
        setAccessError(
          res.error || '입장 코드가 올바르지 않습니다. 선생님께 최신 입장 코드를 확인해 주세요.'
        );
        return;
      }

      // Graceful fallback when Apps Script v2 has not yet been re-deployed or offline
      const expectedNorm = normalizeAccessCode(
        expectedAccessCode || DEFAULT_EXAM_ACCESS_CODE
      );
      const tokenMatches = verifyQrAccessToken(presetId, normalized, initialAccessToken);

      if (tokenMatches || normalized === expectedNorm) {
        setAccessCodeInput(normalized);
        setAccessVerified(true);
        setAutoEnteredViaQr(fromQr);
      } else {
        setAccessVerified(false);
        setAutoEnteredViaQr(false);
        setAccessError('입장 코드가 올바르지 않습니다. 선생님께 입장 코드를 확인해 주세요.');
      }
    },
    [googleScriptUrl, expectedAccessCode, presetId, initialAccessToken]
  );

  useEffect(() => {
    if (initialAccessCode) {
      void verifyAccessCode(initialAccessCode, true);
    }
  }, [initialAccessCode, verifyAccessCode]);

  // 응시 성실도·부정행위 감지 상태
  const startedAtMsRef = useRef<number>(Date.now());
  const startedAtIsoRef = useRef<string>(new Date().toISOString());
  const awayStartMsRef = useRef<number | null>(null);
  const totalAwayMsRef = useRef<number>(0);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [pasteAttemptCount, setPasteAttemptCount] = useState(0);
  const [integrityWarning, setIntegrityWarning] = useState('');

  // 시험 진행 중에만 화면 이탈 / 탭 전환 감지
  useEffect(() => {
    if (step !== 'exam') return;

    const recordLeave = () => {
      if (awayStartMsRef.current === null) {
        awayStartMsRef.current = Date.now();
        setTabSwitchCount((prev) => {
          const next = prev + 1;
          setIntegrityWarning(
            `시험 화면을 벗어난 기록이 감지되었습니다 (${next}회). 검색이나 다른 앱 사용은 선생님께 자동 기록됩니다.`
          );
          return next;
        });
        setIntegrityPenaltySignal((prev) => prev + 1);
      }
    };

    const recordReturn = () => {
      if (awayStartMsRef.current !== null) {
        totalAwayMsRef.current += Date.now() - awayStartMsRef.current;
        awayStartMsRef.current = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        recordLeave();
      } else {
        recordReturn();
      }
    };

    const onBlur = () => recordLeave();
    const onFocus = () => recordReturn();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [step]);

  const selectedPreset = useMemo(() => {
    void bankVersion;
    return getPresetById(presetId);
  }, [presetId, bankVersion]);

  const studentCode = useMemo(
    () => formatStudentCode(className || '5-1', studentNumber || '01'),
    [className, studentNumber]
  );

  const questions = useMemo(() => {
    void bankVersion;
    return getPresetQuestions(selectedPreset.id, studentCode);
  }, [selectedPreset.id, studentCode, bankVersion]);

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
    if (!className) {
      setErrorMessage('학년반을 선택해 주세요.');
      return;
    }
    if (!studentNumber) {
      setErrorMessage('출석번호를 선택해 주세요.');
      return;
    }
    if (!studentName.trim()) {
      setErrorMessage('이름을 입력해 주세요.');
      return;
    }
    setErrorMessage('');
    setResponses({});
    setCompletedGameState(null);
    setIntegrityPenaltySignal(0);
    startedAtMsRef.current = Date.now();
    startedAtIsoRef.current = new Date().toISOString();
    awayStartMsRef.current = null;
    totalAwayMsRef.current = 0;
    setTabSwitchCount(0);
    setPasteAttemptCount(0);
    setIntegrityWarning('');
    setStep('exam');
  };

  const handleBlockedPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    setPasteAttemptCount((prev) => {
      const next = prev + 1;
      setIntegrityWarning(
        `복사·붙여넣기는 사용할 수 없습니다 (시도 ${next}회 기록됨). 자신의 생각으로 직접 입력해 주세요.`
      );
      return next;
    });
    setIntegrityPenaltySignal((prev) => prev + 1);
  };

  const submitCurrentExam = async (skipUnansweredConfirm = false, finalGame?: GameSessionState) => {
    if (!skipUnansweredConfirm) {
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
    }

    setSubmitting(true);
    setErrorMessage('');
    if (finalGame) {
      setCompletedGameState(finalGame);
    }

    const graded = gradeSubmission(questions, responses);
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtMsRef.current) / 1000));
    const totalAwaySeconds = Math.round(totalAwayMsRef.current / 1000);
    const promptByQuestionId: Record<string, string> = {};
    for (const q of questions) promptByQuestionId[q.id] = q.prompt;

    const integrity = evaluateSubmissionIntegrity({
      startedAtIso: startedAtIsoRef.current,
      durationSeconds,
      tabSwitchCount,
      totalAwaySeconds,
      pasteAttemptCount,
      answers: graded.answers,
      promptByQuestionId,
    });

    const submission: Submission = {
      submissionId: `SUB-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      submittedAt: new Date().toLocaleString('ko-KR'),
      className: className.trim(),
      studentNumber: studentNumber.trim(),
      studentName: studentName.trim(),
      studentCode: formatStudentCode(className, studentNumber),
      ...graded,
      integrity,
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

  const handleSubmit = async () => {
    await submitCurrentExam(false);
  };

  if (step === 'info') {
    return (
      <div className="mx-auto max-w-xl">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-blue-50 via-indigo-50/70 to-amber-50/70 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
                <FlaskConical className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold text-blue-600">
                  아이스크림 미디어 · 2022 개정 교육과정
                </p>
                <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                  {questionBank.examTitle}
                </h1>
              </div>
            </div>
            <div className="hidden items-end gap-1 sm:flex">
              <img
                src="images/game/char_boy.webp"
                alt="교과서 소년 캐릭터"
                className="animate-arcade-bob h-14 w-auto object-contain drop-shadow-xs"
              />
              <img
                src="images/game/char_girl.webp"
                alt="교과서 소녀 캐릭터"
                className="animate-arcade-bob h-14 w-auto object-contain drop-shadow-xs"
                style={{ animationDelay: '0.35s' }}
              />
            </div>
          </div>

          <div className="mb-5 grid grid-cols-3 gap-2">
            {[
              { img: 'images/textbook/u1_filter_setup.webp', label: '1. 혼합물의 분리' },
              { img: 'images/textbook/u2_sat_mixed.webp', label: '2. 날씨와 우리 생활' },
              { img: 'images/textbook/u3_copper_straight.webp', label: '3. 열과 우리 생활' },
            ].map((item) => (
              <div
                key={item.label}
                className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-center"
              >
                <img
                  src={item.img}
                  alt={item.label}
                  className="h-20 w-full object-cover"
                />
                <p className="truncate px-1.5 py-1 text-[11px] font-semibold text-slate-700">
                  {item.label}
                </p>
              </div>
            ))}
          </div>

          {!accessVerified ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verifyAccessCode(accessCodeInput, false);
              }}
              className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/50 p-5"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">수업 입장 코드 확인</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    외부 접속을 막기 위해 수업 입장 코드가 필요합니다. 선생님이 칠판에 띄워 주신
                    QR 코드를 스캔하거나 입장 코드를 입력해 주세요.
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  수업 입장 코드
                </label>
                <input
                  type="text"
                  value={accessCodeInput}
                  disabled={verifyingCode}
                  onChange={(e) => {
                    setAccessCodeInput(e.target.value.toUpperCase());
                    setAccessError('');
                  }}
                  placeholder="예: 5201"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center font-mono text-lg font-extrabold tracking-[0.25em] text-slate-900 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
                />
              </div>

              {accessError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {accessError}
                </p>
              )}

              <button
                type="submit"
                disabled={verifyingCode}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
              >
                {verifyingCode ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    입장 코드 확인 중...
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4" />
                    입장 코드 확인하고 계속하기
                  </>
                )}
              </button>
            </form>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>
                    수업 입장 코드 <strong className="font-mono">[{accessCodeInput}]</strong>{' '}
                    {autoEnteredViaQr ? 'QR 자동 입력·확인 완료' : '확인 완료'}
                  </span>
                  {getActiveBankSource() === 'private_sheets' && (
                    <span className="rounded-full bg-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                      비공개 시트 문항 연결됨
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAccessVerified(false);
                    setAutoEnteredViaQr(false);
                    setAccessError('');
                  }}
                  className="text-[11px] font-medium text-emerald-700 underline hover:text-emerald-900"
                >
                  코드 변경
                </button>
              </div>

              <div className="mb-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
                <p className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
                  <BookOpen className="h-4 w-4 text-blue-600" />
                  배정된 시험지 안내
                </p>
                <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-900">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <span>{selectedPreset.title}</span>
                  {isClassLocked && (
                    <span className="ml-auto rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {className.replace('-', '학년 ')}반
                    </span>
                  )}
                </div>
                <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-600">
                  <li>1단원. 혼합물의 분리 / 2단원. 날씨와 우리 생활 / 3단원. 열과 우리 생활</li>
                  <li>
                    총 <strong>{questions.length}문항</strong> ({totalPossiblePoints}점 만점)
                  </li>
                  <li>
                    {isClassLocked
                      ? `${className.replace('-', '학년 ')}반이 자동 배정되었습니다. 출석번호와 이름만 입력하고 시험을 시작하세요.`
                      : '학반과 출석번호를 정확히 선택하고 이름을 적은 뒤 시험을 시작하세요.'}
                  </li>
                </ul>
              </div>

              {/* 응시 모드 선택 / 안내 */}
              <div className="mb-5 space-y-2.5">
                {!lockedExamMode && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPlayMode('game')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${
                        playMode === 'game'
                          ? 'border-amber-500 bg-amber-50 text-amber-900 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Gamepad2 className="h-4 w-4 text-amber-600" />
                      게이미피케이션 모드
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayMode('standard')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${
                        playMode === 'standard'
                          ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <ClipboardList className="h-4 w-4 text-blue-600" />
                      일반 평가 모드
                    </button>
                  </div>
                )}

                {playMode === 'game' && (
                  <div className="space-y-3">
                    {/* 4-Mode Textbook One-Button Game Theme Picker */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-extrabold text-slate-800">
                          {lockedGameTheme
                            ? '🎮 선생님이 지정한 게임 테마'
                            : '🎮 원버튼 게임 테마를 골라 보세요! (정답 시 동작 · 오답 시 불발)'}
                        </p>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                          {GAME_THEMES[selectedGameTheme].badgeEmoji}{' '}
                          {GAME_THEMES[selectedGameTheme].shortName}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {GAME_THEME_LIST.filter(
                          (t) => !lockedGameTheme || t.id === lockedGameTheme
                        ).map((t) => {
                          const active = selectedGameTheme === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              disabled={Boolean(lockedGameTheme)}
                              onClick={() => setSelectedGameTheme(t.id)}
                              className={`group relative overflow-hidden rounded-2xl border-2 text-left transition ${
                                active
                                  ? `${t.ringColor} ring-2 ring-amber-200 shadow-md`
                                  : 'border-slate-200 opacity-85 hover:opacity-100'
                              } ${lockedGameTheme ? 'col-span-2' : ''}`}
                            >
                              <div className="relative h-20 w-full overflow-hidden bg-slate-900">
                                <img
                                  src={t.previewBg}
                                  alt={t.name}
                                  className="h-full w-full object-cover opacity-55 transition duration-300 group-hover:scale-105"
                                />
                                <div
                                  className={`absolute inset-0 bg-gradient-to-r ${t.accentGradient} opacity-55`}
                                />
                                <img
                                  src={t.heroImage}
                                  alt={t.name}
                                  className="absolute right-2 bottom-1 h-16 w-auto object-contain drop-shadow-md transition-transform group-hover:-translate-y-1"
                                />
                                <div className="relative z-10 p-2.5 text-white">
                                  <span className="inline-block rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-extrabold backdrop-blur-xs">
                                    {t.badgeEmoji} {t.shortName}
                                  </span>
                                  <p className="mt-1 text-xs font-black drop-shadow-xs">
                                    {t.name}
                                  </p>
                                </div>
                              </div>
                              <div className="bg-white px-2.5 py-2">
                                <p className="line-clamp-2 text-[10px] leading-snug font-medium text-slate-600">
                                  {t.tagline}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50/60 to-orange-50 p-3.5 text-xs text-amber-950">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-amber-900">
                        <Sparkles className="h-4 w-4 text-amber-600" />
                        집중 미션 핵심 규칙
                      </p>
                      <ul className="space-y-1 leading-relaxed font-medium text-amber-950/90">
                        <li>
                          💎 <strong>시작 에너지 1,000 RP</strong> · 정독 후 연속 정답 시 최대{' '}
                          <strong>×2.5배 콤보 피버</strong> & 교과서 캐릭터 액션 발동!
                        </li>
                        <li>
                          💥 <strong>찍기·오답 시 동작 실패 + -35% ~ -45% 치명적 점수 손실</strong>{' '}
                          + 콤보 초기화!
                        </li>
                        <li>
                          📖 <strong>빨리 푸는 보너스는 없습니다.</strong> 천천히 끝까지 읽고
                          정확히 푸세요!
                        </li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleStart} className="space-y-4">
                {isClassLocked ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        출석번호
                      </label>
                      <select
                        value={studentNumber}
                        onChange={(e) => setStudentNumber(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">출석번호 선택</option>
                        {NUMBER_OPTIONS.map((num) => (
                          <option key={num} value={num}>
                            {num}번
                          </option>
                        ))}
                      </select>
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
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">
                          학년반
                        </label>
                        <select
                          value={className}
                          onChange={(e) => setClassName(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                        >
                          <option value="">학년반 선택</option>
                          {CLASS_OPTIONS.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls.replace('-', '학년 ')}반 ({cls})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">
                          출석번호
                        </label>
                        <select
                          value={studentNumber}
                          onChange={(e) => setStudentNumber(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
                        >
                          <option value="">출석번호 선택</option>
                          {NUMBER_OPTIONS.map((num) => (
                            <option key={num} value={num}>
                              {num}번
                            </option>
                          ))}
                        </select>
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
                  </>
                )}

                {errorMessage && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  className={`w-full rounded-xl py-3.5 text-base font-extrabold text-white shadow-sm transition ${
                    playMode === 'game'
                      ? `bg-gradient-to-r ${GAME_THEMES[selectedGameTheme].accentGradient} hover:brightness-110`
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {playMode === 'game'
                    ? `${GAME_THEMES[selectedGameTheme].badgeEmoji} ${GAME_THEMES[selectedGameTheme].name} 시작하기!`
                    : '시험 시작하기'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  if (step === 'done' && submittedRecord) {
    const handleResetToStart = () => {
      setResponses({});
      setStudentNumber('');
      setStudentName('');
      setErrorMessage('');
      setCompletedGameState(null);
      setStep('info');
    };

    if (playMode === 'game' && completedGameState) {
      return (
        <GamifiedCompletionView
          gameTheme={selectedGameTheme}
          submission={submittedRecord}
          gameState={completedGameState}
          totalQuestions={questions.length}
          googleScriptUrl={googleScriptUrl}
          errorMessage={errorMessage}
          onRestart={handleResetToStart}
        />
      );
    }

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
          onClick={handleResetToStart}
          className="mt-6 rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          처음 화면으로
        </button>
      </div>
    );
  }

  const imageZoomLightbox = zoomedImage && (
    <div
      onClick={() => setZoomedImage(null)}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
      >
        <button
          type="button"
          onClick={() => setZoomedImage(null)}
          className="absolute top-3 right-3 rounded-full bg-slate-900/80 p-1.5 text-white hover:bg-slate-900"
          aria-label="닫기"
        >
          <X className="h-5 w-5" />
        </button>
        <img
          src={zoomedImage.src}
          alt={zoomedImage.caption}
          className="max-h-[78vh] w-full rounded-xl object-contain"
        />
        <p className="mt-2 text-center text-xs font-semibold text-slate-700">
          {zoomedImage.caption}
        </p>
      </div>
    </div>
  );

  if (playMode === 'game') {
    return (
      <>
        <GamifiedExamStage
          gameTheme={selectedGameTheme}
          className={className}
          studentNumber={studentNumber}
          studentName={studentName}
          presetTitle={selectedPreset.title}
          questions={questions}
          responses={responses}
          setResponses={setResponses}
          integrityWarning={integrityWarning}
          integrityPenaltySignal={integrityPenaltySignal}
          submitting={submitting}
          onBlockedPaste={handleBlockedPaste}
          onZoomImage={setZoomedImage}
          onComplete={(finalGame) => {
            void submitCurrentExam(true, finalGame);
          }}
        />
        {imageZoomLightbox}
      </>
    );
  }

  return (
    <div
      className="mx-auto max-w-3xl space-y-6"
      onContextMenu={(e) => e.preventDefault()}
    >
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
        {integrityWarning && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{integrityWarning}</span>
          </div>
        )}
      </div>

      {/* 문항 목록 */}
      {questions.map((q, index) => (
        <article
          key={q.id}
          onCopy={(e) => e.preventDefault()}
          className="select-none rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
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
            <div className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80">
              <button
                type="button"
                onClick={() =>
                  setZoomedImage({
                    src: q.image!,
                    caption: q.imageCaption || `문항 ${index + 1} 교과서 참고 자료`,
                  })
                }
                className="group relative flex w-full flex-col items-center p-3 text-left transition hover:bg-slate-100/70"
              >
                <img
                  src={q.image}
                  alt={q.imageCaption || `문항 ${index + 1} 참고 자료`}
                  loading="lazy"
                  className="max-h-64 rounded-xl bg-white object-contain shadow-2xs transition group-hover:scale-[1.01]"
                />
                <div className="mt-2 flex w-full items-center justify-between px-1 text-[11px] text-slate-500">
                  <span className="font-medium text-slate-600">
                    {q.imageCaption || '교과서 참고 자료'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-semibold text-blue-600 shadow-2xs">
                    <ZoomIn className="h-3 w-3" />
                    크게 보기
                  </span>
                </div>
              </button>
            </div>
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
              onPaste={handleBlockedPaste}
              onDrop={(e) => e.preventDefault()}
              onChange={(e) => setResponses((prev) => ({ ...prev, [q.id]: e.target.value }))}
              placeholder="정답을 직접 입력하세요 (붙여넣기 불가)"
              className="select-text w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          )}

          {q.type === 'descriptive' && (
            <textarea
              rows={4}
              value={String(responses[q.id] ?? '')}
              onPaste={handleBlockedPaste}
              onDrop={(e) => e.preventDefault()}
              onChange={(e) => setResponses((prev) => ({ ...prev, [q.id]: e.target.value }))}
              placeholder="배운 과학 개념을 넣어 자신의 생각을 직접 자세히 써 보세요. (복사·붙여넣기 불가)"
              className="select-text w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-relaxed focus:border-blue-500 focus:outline-none"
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

      {/* 이미지 확대 보기 라이트박스 */}
      {imageZoomLightbox}
    </div>
  );
}
