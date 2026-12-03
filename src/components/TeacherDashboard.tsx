import { useMemo, useState } from 'react';
import {
  RefreshCw,
  Settings,
  Copy,
  Sparkles,
  Download,
  Save,
  Check,
  Users,
  ClipboardList,
  AlertTriangle,
  FileSpreadsheet,
  ShieldCheck,
  CheckCircle2,
  BookMarked,
  Plus,
  Wand2,
  QrCode,
  LogOut,
  ShieldAlert,
  Clock,
  CloudUpload,
} from 'lucide-react';
import {
  bundledQuestionBank,
  getQuestionById,
  getRecommendedCommentsForStudent,
} from '../data/assessmentBank';
import { summarizeGradedAnswers } from '../lib/grading';
import {
  auditCrossStudentIntegrity,
  formatDurationKorean,
} from '../lib/integrityMonitor';
import {
  analyzeRecordText,
  buildBatchChatbotPrompt,
  buildSingleChatbotPrompt,
  chunkSubmissions,
  exportRecordsToCsv,
  exportRecordsToXlsx,
  generateRecordViaAI,
  getAiProviderLabel,
  getStudentCode,
} from '../lib/recordGenerator';
import {
  fetchSubmissionsFromSheets,
  saveRecordToSheets,
  updateScoreInSheets,
  uploadQuestionBankToSheets,
} from '../lib/sheetsApi';
import {
  auditGlobalUniqueness,
  generateUniqueRecordsForAll,
} from '../lib/uniqueRecordEngine';
import type { Submission, TeacherSettings } from '../types';

interface TeacherDashboardProps {
  submissions: Submission[];
  setSubmissions: React.Dispatch<React.SetStateAction<Submission[]>>;
  settings: TeacherSettings;
  onOpenSettings: () => void;
  onOpenQrDeploy: () => void;
  onLockDashboard: () => void;
}

export function TeacherDashboard({
  submissions,
  setSubmissions,
  settings,
  onOpenSettings,
  onOpenQrDeploy,
  onLockDashboard,
}: TeacherDashboardProps) {
  const [selectedId, setSelectedId] = useState<string>(submissions[0]?.submissionId ?? '');
  const [syncing, setSyncing] = useState(false);
  const [uploadingBank, setUploadingBank] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [showCommentDb, setShowCommentDb] = useState<boolean>(true);
  const [filterMode, setFilterMode] = useState<'all' | 'flagged'>('all');
  const [statusBanner, setStatusBanner] = useState<{ type: 'info' | 'error'; text: string } | null>(
    null
  );
  const [recordDrafts, setRecordDrafts] = useState<Record<string, string>>({});
  const [reviewStates, setReviewStates] = useState<Record<string, 'draft' | 'approved'>>({});

  const selected =
    submissions.find((s) => s.submissionId === selectedId) ?? submissions[0] ?? null;

  const currentRecordText = selected
    ? (recordDrafts[selected.submissionId] ?? selected.record?.recordText ?? '')
    : '';

  const currentReviewStatus: 'draft' | 'approved' = selected
    ? (reviewStates[selected.submissionId] ?? selected.record?.reviewStatus ?? 'draft')
    : 'draft';

  const currentMetrics = useMemo(
    () => analyzeRecordText(currentRecordText, settings.targetMaxBytes),
    [currentRecordText, settings.targetMaxBytes]
  );

  const uniquenessReport = useMemo(
    () => auditGlobalUniqueness(submissions, recordDrafts),
    [submissions, recordDrafts]
  );
  const duplicateIds = uniquenessReport.duplicateSubmissionIds;

  const crossStudentFlags = useMemo(
    () => auditCrossStudentIntegrity(submissions),
    [submissions]
  );

  const combinedFlagsBySub = useMemo(() => {
    const map: Record<string, { risk: 'normal' | 'caution' | 'high'; flags: NonNullable<Submission['integrity']>['flags'] }> = {};
    for (const s of submissions) {
      const ownFlags = s.integrity?.flags ?? [];
      const crossFlags = crossStudentFlags[s.submissionId] ?? [];
      const allFlags = [...ownFlags, ...crossFlags];
      const hasHigh = allFlags.some((f) => f.severity === 'high');
      const risk = hasHigh ? 'high' : allFlags.length > 0 ? 'caution' : 'normal';
      map[s.submissionId] = { risk, flags: allFlags };
    }
    return map;
  }, [submissions, crossStudentFlags]);

  const flaggedCount = useMemo(
    () =>
      submissions.filter((s) => (combinedFlagsBySub[s.submissionId]?.flags.length ?? 0) > 0)
        .length,
    [submissions, combinedFlagsBySub]
  );

  const visibleSubmissions = useMemo(
    () =>
      filterMode === 'flagged'
        ? submissions.filter((s) => (combinedFlagsBySub[s.submissionId]?.flags.length ?? 0) > 0)
        : submissions,
    [submissions, filterMode, combinedFlagsBySub]
  );

  const selectedIntegrityInfo = selected ? combinedFlagsBySub[selected.submissionId] : null;

  const batches = useMemo(
    () => chunkSubmissions(submissions, settings.batchSize || 4),
    [submissions, settings.batchSize]
  );

  const recommendedComments = useMemo(
    () => (selected ? getRecommendedCommentsForStudent(selected.standardSummary) : []),
    [selected]
  );

  const showNotice = (text: string, type: 'info' | 'error' = 'info') => {
    setStatusBanner({ type, text });
  };

  const handleBatchGenerateUniqueDrafts = () => {
    if (submissions.length === 0) return;
    const generatedMap = generateUniqueRecordsForAll(submissions, recordDrafts, false);
    const nextDrafts: Record<string, string> = { ...recordDrafts };
    let newlyFilled = 0;
    for (const [subId, item] of Object.entries(generatedMap)) {
      const hadExisting = Boolean(
        (recordDrafts[subId] ?? submissions.find((s) => s.submissionId === subId)?.record?.recordText ?? '').trim()
      );
      if (!hadExisting) newlyFilled++;
      nextDrafts[subId] = item.fullText;
    }
    setRecordDrafts(nextDrafts);
    const audit = auditGlobalUniqueness(submissions, nextDrafts);
    showNotice(
      `총 ${submissions.length}명 중 미작성 ${newlyFilled}명의 단원별 1문장(총 3문장) 무중복 초안을 생성했습니다. (전체 문단 중복: ${audit.fullRecordDuplicates}건 / 단원 문장 중복: ${audit.unitSentenceDuplicates}건)`
    );
  };

  const handleAppendComment = (textToAdd: string) => {
    if (!selected) return;
    const prev = currentRecordText.trim();
    const next = prev ? `${prev} ${textToAdd}` : textToAdd;
    setRecordDrafts((d) => ({ ...d, [selected.submissionId]: next }));
    setReviewStates((r) => ({ ...r, [selected.submissionId]: 'draft' }));
  };

  const handleSyncSheets = async () => {
    setSyncing(true);
    setStatusBanner(null);
    const res = await fetchSubmissionsFromSheets(settings.googleScriptUrl, settings.teacherPin);
    setSyncing(false);

    if (!res.ok) {
      const msg = res.error || 'Google Sheets 동기화에 실패했습니다.';
      const pinHint = msg.includes('비밀번호')
        ? ' → 우측 상단 [연동 설정]에서 "Google Sheets 교사 비밀번호"가 Apps Script Code.gs 상단의 TEACHER_PIN(기본값 5200)과 일치하는지 확인해 주세요.'
        : '';
      showNotice(`${msg}${pinHint}`, 'error');
      return;
    }

    const list = res.submissions ?? [];
    setSubmissions(list);
    if (list.length > 0 && !list.some((s) => s.submissionId === selectedId)) {
      setSelectedId(list[0].submissionId);
    }
    showNotice(`Google Sheets에서 ${list.length}명의 응시 결과를 불러왔습니다.`);
  };

  const handleUploadBankToSheets = async () => {
    setUploadingBank(true);
    setStatusBanner(null);
    const res = await uploadQuestionBankToSheets(
      settings.googleScriptUrl,
      settings.teacherPin,
      bundledQuestionBank
    );
    setUploadingBank(false);

    if (!res.ok) {
      showNotice(
        res.error || '비공개 문항은행 시트 동기화에 실패했습니다.',
        'error'
      );
      return;
    }

    showNotice(
      `비공개 Google 시트 '문항은행' 탭에 총 ${res.totalQuestions || bundledQuestionBank.questions.length}문항을 안전하게 분할 저장했습니다 (${res.chunkCount || 1}개 청크). 이제 올바른 입장 코드를 입력한 학생에게만 시트 문항이 전달됩니다.`
    );
  };

  const handleCopyText = async (key: string, text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showNotice(
      `${label}을(를) 복사했습니다. (실명 제외 · 학생코드 + 루브릭 추천 평어 포함 — ChatGPT·Gemini·Antigravity 채팅에 바로 붙여넣으세요.)`
    );
    setTimeout(() => setCopiedKey(''), 2000);
  };

  const handleGenerateApi = async () => {
    if (!selected) return;
    setGenerating(true);
    setStatusBanner(null);
    try {
      const otherTexts = submissions
        .filter((s) => s.submissionId !== selected.submissionId)
        .map((s) => (recordDrafts[s.submissionId] ?? s.record?.recordText ?? '').trim())
        .filter(Boolean);

      const generated = await generateRecordViaAI(selected, settings, otherTexts);
      setRecordDrafts((prev) => ({ ...prev, [selected.submissionId]: generated }));
      setReviewStates((prev) => ({ ...prev, [selected.submissionId]: 'draft' }));
      showNotice(
        `[${getAiProviderLabel(settings.aiProvider)}] ${getStudentCode(selected)} 검토용 초안을 생성했습니다. 실제 수행과 일치하는지 확인 후 '교사 검토 완료'로 저장해 주세요.`
      );
    } catch (err) {
      showNotice(String(err), 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveRecord = async (overrideReview?: 'draft' | 'approved') => {
    if (!selected) return;
    const statusToSave = overrideReview ?? currentReviewStatus;
    setSavingRecord(true);
    const method = settings.openaiApiKey ? 'hybrid' : 'prompt_copy';
    const res = await saveRecordToSheets(
      settings.googleScriptUrl,
      settings.teacherPin,
      selected,
      currentRecordText,
      method,
      statusToSave
    );
    setSavingRecord(false);

    if (!res.ok) {
      showNotice(res.error || '저장에 실패했습니다.', 'error');
      return;
    }

    setReviewStates((prev) => ({ ...prev, [selected.submissionId]: statusToSave }));
    setSubmissions((prev) =>
      prev.map((s) =>
        s.submissionId === selected.submissionId
          ? {
              ...s,
              record: {
                updatedAt: res.updatedAt || new Date().toLocaleString('ko-KR'),
                recordText: currentRecordText,
                generationMethod: method,
                reviewStatus: statusToSave,
              },
            }
          : s
      )
    );
    showNotice(
      `${getStudentCode(selected)} (${selected.studentName}) 학생의 평어가 [${
        statusToSave === 'approved' ? '교사 검토 완료' : '검토용 초안'
      }] 상태로 저장되었습니다.`
    );
  };

  const handleManualScoreChange = async (questionId: string, points: number) => {
    if (!selected) return;
    const nextAnswers = selected.answers.map((ans) =>
      ans.questionId === questionId
        ? {
            ...ans,
            earnedPoints: points,
            isCorrect: points >= ans.maxPoints * 0.7,
          }
        : ans
    );
    const updatedSummary = summarizeGradedAnswers(nextAnswers, '교사채점완료');
    const updatedSubmission: Submission = {
      ...selected,
      ...updatedSummary,
    };

    setSubmissions((prev) =>
      prev.map((s) => (s.submissionId === selected.submissionId ? updatedSubmission : s))
    );

    const res = await updateScoreInSheets(
      settings.googleScriptUrl,
      settings.teacherPin,
      updatedSubmission
    );
    if (!res.ok && res.error) {
      showNotice(res.error, 'error');
    } else {
      showNotice('서술형 채점 점수가 반영되었습니다.');
    }
  };

  return (
    <div className="space-y-5">
      {/* 상단 툴바 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            교사 대시보드 · 교과학습발달상황(성취수준 및 특기사항)
          </h1>
          <p className="text-xs text-slate-500">
            방식 1 (Google Sheets:{' '}
            <span
              className={
                settings.googleScriptUrl ? 'font-semibold text-emerald-600' : 'text-amber-600'
              }
            >
              {settings.googleScriptUrl ? '연결됨' : '미설정 · 로컬 테스트'}
            </span>
            ) · 방식 C (210문항 은행 · 210명 단원별 무중복 평어 엔진 연동)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQrDeploy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <QrCode className="h-3.5 w-3.5" />
            시험지 QR 배포
          </button>

          <button
            type="button"
            onClick={handleUploadBankToSheets}
            disabled={uploadingBank || !settings.googleScriptUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
            title="210문항 전체를 비공개 Google Sheets 문항은행 탭에 업로드합니다"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            {uploadingBank ? '문항 업로드 중...' : '비공개 시트 문항 동기화'}
          </button>

          <button
            type="button"
            onClick={handleSyncSheets}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            시트 불러오기
          </button>

          <button
            type="button"
            disabled={submissions.length === 0}
            onClick={handleBatchGenerateUniqueDrafts}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Wand2 className="h-3.5 w-3.5" />
            단원별 1문장 무중복 일괄 생성
          </button>

          <button
            type="button"
            disabled={submissions.length === 0}
            onClick={() => exportRecordsToXlsx(submissions, recordDrafts, settings)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            엑셀(.xlsx 3시트)
          </button>

          <button
            type="button"
            disabled={submissions.length === 0}
            onClick={() => exportRecordsToCsv(submissions, recordDrafts)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Settings className="h-3.5 w-3.5" />
            연동 설정
          </button>

          <button
            type="button"
            onClick={onLockDashboard}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
            title="교사 대시보드 잠금"
          >
            <LogOut className="h-3.5 w-3.5" />
            잠금
          </button>
        </div>
      </div>

      {/* 챗봇 지침 [8] 권장 3~5명 묶음 분할 복사 바 */}
      {submissions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/60 px-4 py-2.5 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-violet-900">
            <ShieldCheck className="h-4 w-4 text-violet-600" />
            AI 챗봇용 분할 복사 (ChatGPT·Gemini·Antigravity · 실명 제외 · {settings.batchSize}명씩
            묶음):
          </span>
          {batches.map((batch, idx) => {
            const start = idx * settings.batchSize + 1;
            const end = start + batch.length - 1;
            const label = `묶음 ${idx + 1} (${start}~${end}번째)`;
            const key = `batch-${idx}`;
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  handleCopyText(key, buildBatchChatbotPrompt(batch, settings, label), label)
                }
                className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-white px-2.5 py-1 font-semibold text-violet-700 hover:bg-violet-100"
              >
                {copiedKey === key ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {label}
              </button>
            );
          })}
        </div>
      )}

      {statusBanner && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            statusBanner.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-blue-200 bg-blue-50 text-blue-800'
          }`}
        >
          {statusBanner.type === 'error' && <AlertTriangle className="h-4 w-4 shrink-0" />}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {submissions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">아직 수집된 응시 결과가 없습니다.</p>
          <p className="mt-1 text-xs text-slate-500">
            상단에서 <strong>학생 응시</strong>로 테스트 답안을 제출해 보시거나,{' '}
            <strong>연동 설정</strong>에서 Google Apps Script URL을 연결한 뒤{' '}
            <strong>시트 불러오기</strong>를 눌러 주세요.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* 왼쪽: 학생 목록 */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
              <h2 className="text-sm font-bold text-slate-800">응시 학생 ({submissions.length}명)</h2>
              {uniquenessReport.totalWritten > 0 && (
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    uniquenessReport.unitSentenceDuplicates > 0 ||
                    uniquenessReport.fullRecordDuplicates > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {uniquenessReport.unitSentenceDuplicates > 0 ||
                  uniquenessReport.fullRecordDuplicates > 0
                    ? `중복 감지 (단원 ${uniquenessReport.unitSentenceDuplicates}건)`
                    : `단원·전체 중복 0건`}
                </span>
              )}
            </div>

            {/* 전체 / 컨닝·찍기 의심 필터 */}
            <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`rounded-lg py-1.5 font-semibold transition ${
                  filterMode === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                전체 ({submissions.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('flagged')}
                className={`rounded-lg py-1.5 font-semibold transition ${
                  filterMode === 'flagged'
                    ? 'bg-white text-red-700 shadow-2xs'
                    : 'text-slate-600 hover:text-red-700'
                }`}
              >
                컨닝·찍기 의심 ({flaggedCount})
              </button>
            </div>

            <div className="max-h-[640px] space-y-2 overflow-y-auto pr-1">
              {visibleSubmissions.map((sub) => {
                const active = selected?.submissionId === sub.submissionId;
                const code = getStudentCode(sub);
                const text = (recordDrafts[sub.submissionId] ?? sub.record?.recordText ?? '').trim();
                const review =
                  reviewStates[sub.submissionId] ?? sub.record?.reviewStatus ?? 'draft';
                const isDup = duplicateIds.has(sub.submissionId);
                const integrityInfo = combinedFlagsBySub[sub.submissionId];

                return (
                  <button
                    key={sub.submissionId}
                    type="button"
                    onClick={() => setSelectedId(sub.submissionId)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-blue-600 bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        <span className="mr-1.5 rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                          {code}
                        </span>
                        {sub.studentName}
                      </span>
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {sub.percentage}% · {sub.achievementLevel}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <span>
                          {sub.totalScore}/{sub.maxScore}점
                        </span>
                        {integrityInfo && integrityInfo.risk !== 'normal' && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              integrityInfo.risk === 'high'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {integrityInfo.risk === 'high' ? '의심' : '주의'}{' '}
                            {integrityInfo.flags.length}건
                          </span>
                        )}
                      </span>
                      <span
                        className={
                          isDup
                            ? 'font-semibold text-amber-600'
                            : !text
                              ? 'text-slate-400'
                              : review === 'approved'
                                ? 'font-semibold text-emerald-600'
                                : 'font-semibold text-blue-600'
                        }
                      >
                        {isDup
                          ? '문장 중복 확인'
                          : !text
                            ? '미작성'
                            : review === 'approved'
                              ? '검토완료'
                              : '초안작성'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* 오른쪽: 학생 상세 분석 + 응시 성실도/컨닝 분석 + 루브릭 추천 평어 DB + 하이브리드 평어 생성 */}
          {selected && (
            <section className="space-y-5 lg:col-span-8">
              {/* 응시 성실도 및 컨닝/주관식 찍기 분석 카드 */}
              <div
                className={`rounded-2xl border p-4 shadow-xs ${
                  selectedIntegrityInfo?.risk === 'high'
                    ? 'border-red-200 bg-red-50/70'
                    : selectedIntegrityInfo?.risk === 'caution'
                      ? 'border-amber-200 bg-amber-50/70'
                      : 'border-emerald-200 bg-emerald-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert
                      className={`h-4 w-4 ${
                        selectedIntegrityInfo?.risk === 'high'
                          ? 'text-red-600'
                          : selectedIntegrityInfo?.risk === 'caution'
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                      }`}
                    />
                    <h3 className="text-xs font-bold text-slate-900">
                      응시 성실도 · 컨닝/주관식 찍기 진단:{' '}
                      <span
                        className={
                          selectedIntegrityInfo?.risk === 'high'
                            ? 'text-red-700'
                            : selectedIntegrityInfo?.risk === 'caution'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }
                      >
                        {selectedIntegrityInfo?.risk === 'high'
                          ? `확인 필요 (${selectedIntegrityInfo.flags.length}건)`
                          : selectedIntegrityInfo?.risk === 'caution'
                            ? `주의 (${selectedIntegrityInfo.flags.length}건)`
                            : '정상 응시'}
                      </span>
                    </h3>
                  </div>

                  {selected.integrity && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        소요: <strong>{formatDurationKorean(selected.integrity.durationSeconds)}</strong>{' '}
                        (문항당 {selected.integrity.avgSecondsPerQuestion}초)
                      </span>
                      <span>
                        화면 이탈:{' '}
                        <strong>
                          {selected.integrity.tabSwitchCount}회 ({selected.integrity.totalAwaySeconds}초)
                        </strong>
                      </span>
                      <span>
                        붙여넣기 시도: <strong>{selected.integrity.pasteAttemptCount}회</strong>
                      </span>
                    </div>
                  )}
                </div>

                {selectedIntegrityInfo && selectedIntegrityInfo.flags.length > 0 && (
                  <ul className="mt-2.5 space-y-1 text-xs">
                    {selectedIntegrityInfo.flags.map((f, i) => (
                      <li
                        key={`${f.code}-${i}`}
                        className={`flex items-start gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 ${
                          f.severity === 'high' ? 'font-semibold text-red-700' : 'text-amber-800'
                        }`}
                      >
                        <span>{f.severity === 'high' ? '🚨' : '⚠️'}</span>
                        <span>{f.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 성취기준 분석 카드 */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      <span className="mr-2 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-sm text-slate-700">
                        {getStudentCode(selected)}
                      </span>
                      {selected.studentName}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      제출 시각: {selected.submittedAt} (AI 프롬프트/API에는 학생코드만 전송)
                    </p>
                  </div>
                  <div className="flex gap-2 text-xs font-semibold">
                    <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-blue-700">
                      1단원: {selected.unitScores[1] ?? '-'}
                    </span>
                    <span className="rounded-lg bg-cyan-50 px-2.5 py-1 text-cyan-700">
                      2단원: {selected.unitScores[2] ?? '-'}
                    </span>
                    <span className="rounded-lg bg-orange-50 px-2.5 py-1 text-orange-700">
                      3단원: {selected.unitScores[3] ?? '-'}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {Object.values(selected.standardSummary).map((std) => (
                    <div
                      key={std.code}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>
                          [{std.code}] {std.description}
                        </span>
                        <span className="shrink-0 pl-2 text-blue-700">
                          {std.earnedPoints}/{std.maxPoints}점 ({std.percent}%)
                        </span>
                      </div>
                      {(std.achievedTags.length > 0 || std.missedTags.length > 0) && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {std.achievedTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] text-emerald-800"
                            >
                              ✓ {tag}
                            </span>
                          ))}
                          {std.missedTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-800"
                            >
                              △ {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* 서술형 수동 채점 */}
                {selected.answers.some((a) => a.type === 'descriptive') && (
                  <div className="mt-4 border-t border-slate-200 pt-4">
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <ClipboardList className="h-4 w-4 text-blue-600" />
                      서술형 문항 확인 및 루브릭 채점
                    </h3>
                    <div className="space-y-2.5">
                      {selected.answers
                        .filter((a) => a.type === 'descriptive')
                        .map((ans) => {
                          const qDef = getQuestionById(ans.questionId);
                          return (
                            <div
                              key={ans.questionId}
                              className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                            >
                              <p className="font-semibold text-slate-800">
                                {ans.questionId} ({ans.standardCode}) — 학생 답안:
                              </p>
                              <p className="mt-1 rounded-lg bg-slate-50 p-2 text-slate-700">
                                {String(ans.studentResponse || '(미작성)')}
                              </p>
                              {qDef?.rubric && (
                                <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-500">
                                  <p>
                                    <strong>예시 답안:</strong> {qDef.rubric.sampleAnswer}
                                  </p>
                                  {qDef.rubric.scoringGuide && (
                                    <p className="text-blue-700">
                                      <strong>채점 루브릭:</strong> {qDef.rubric.scoringGuide}
                                    </p>
                                  )}
                                </div>
                              )}
                              <div className="mt-2 flex items-center gap-2">
                                <span className="text-slate-600">부여 점수:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={ans.maxPoints}
                                  value={ans.earnedPoints}
                                  onChange={(e) =>
                                    handleManualScoreChange(
                                      ans.questionId,
                                      Math.min(
                                        ans.maxPoints,
                                        Math.max(0, Number(e.target.value) || 0)
                                      )
                                    )
                                  }
                                  className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                />
                                <span className="text-slate-400">/ {ans.maxPoints}점</span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* 루브릭 연계 선별 평어 DB 자동 추천 패널 */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BookMarked className="h-4 w-4 text-emerald-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      루브릭 연계 맞춤 평어 DB 추천 (클릭 시 아래 본문에 즉시 삽입)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCommentDb((v) => !v)}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    {showCommentDb ? '접기' : '펼치기'}
                  </button>
                </div>

                {showCommentDb && (
                  <div className="mt-3 max-h-72 space-y-3 overflow-y-auto pr-1">
                    {recommendedComments.map((rec) => (
                      <div
                        key={rec.standardCode}
                        className="rounded-xl border border-slate-100 bg-slate-50/80 p-3"
                      >
                        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-800">[{rec.standardCode}]</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              rec.level === '상'
                                ? 'bg-emerald-100 text-emerald-800'
                                : rec.level === '중'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {rec.levelLabel}({rec.level}) · {rec.percent}%
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {rec.comments.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-start justify-between gap-2 rounded-lg border border-slate-200/80 bg-white p-2 text-xs"
                            >
                              <div className="leading-relaxed text-slate-700">
                                <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {c.category}
                                </span>
                                {c.text}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAppendComment(c.text)}
                                className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                              >
                                <Plus className="h-3 w-3" />
                                삽입
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 하이브리드 교과학습발달상황 생성 카드 (방식 C) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      교과학습발달상황 생성기 (2026 성취수준 및 특기사항 · 방식 C)
                    </h3>
                    <p className="text-xs text-slate-500">
                      학생코드({getStudentCode(selected)}) 기준 · 실명 미포함 · 루브릭 추천 평어
                      자동 포함
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          selected.submissionId,
                          buildSingleChatbotPrompt(selected, settings),
                          `${getStudentCode(selected)} 챗봇 프롬프트`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                    >
                      {copiedKey === selected.submissionId ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      AI 챗봇용 복사
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateApi}
                      disabled={generating}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {generating
                        ? '초안 생성 중...'
                        : `${getAiProviderLabel(settings.aiProvider)}로 생성`}
                    </button>
                  </div>
                </div>

                {duplicateIds.has(selected.submissionId) && (
                  <div className="mb-2.5 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    다른 학생과 완전히 일치하는 문장이 감지되었습니다. 사실 근거는 유지하되 어순이나
                    표현을 자연스럽게 변주해 주세요.
                  </div>
                )}

                <textarea
                  rows={5}
                  value={currentRecordText}
                  onChange={(e) => {
                    setRecordDrafts((prev) => ({
                      ...prev,
                      [selected.submissionId]: e.target.value,
                    }));
                  }}
                  placeholder="위 루브릭 평어 DB에서 문장을 삽입하거나, 'AI 챗봇용 복사' / 'Gemini·Antigravity·OpenAI API로 생성'을 눌러 교과학습발달사항을 작성하세요."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                />

                {/* 2026 초등 기재요령(p.150) 검산 결과 바 */}
                <div className="mt-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      문장 수:{' '}
                      <strong className="text-slate-900">{currentMetrics.sentences}문장</strong>{' '}
                      (목표 {settings.targetSentences}문장)
                    </span>
                    <span>
                      공백 포함 글자 수:{' '}
                      <strong className="text-slate-900">{currentMetrics.charsWithSpaces}자</strong>
                    </span>
                    <span>
                      2026 나이스 바이트:{' '}
                      <strong
                        className={
                          currentMetrics.withinByteTarget ? 'text-emerald-700' : 'text-red-600'
                        }
                      >
                        {currentMetrics.neisBytes} / {settings.targetMaxBytes} bytes
                      </strong>
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    계산 기준: 한글 3B · 영문/숫자/공백/줄바꿈 1B (2026 초등 기재요령 p.150 · 공식
                    글자수 제한 없음) | 최종 입력 전 실제 수행 일치·과장 여부를 교사가 직접 확인해
                    주세요 (2026 신설 초 p.19).
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={!currentRecordText.trim()}
                    onClick={() =>
                      handleSaveRecord(currentReviewStatus === 'approved' ? 'draft' : 'approved')
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                      currentReviewStatus === 'approved'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {currentReviewStatus === 'approved'
                      ? '교사 검토 완료(채택됨)'
                      : '교사 검토 완료로 표시'}
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!currentRecordText.trim()}
                      onClick={() =>
                        handleCopyText('record-text', currentRecordText, '순수 기재용 본문')
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      본문 복사
                    </button>
                    <button
                      type="button"
                      disabled={savingRecord || !currentRecordText.trim()}
                      onClick={() => handleSaveRecord()}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingRecord ? '저장 중...' : '저장하기'}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
