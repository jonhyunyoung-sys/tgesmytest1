import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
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
  Loader2,
  Square,
  GraduationCap,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ListChecks,
  MoreHorizontal,
  X,
  XCircle,
  FileEdit,
  Eye,
} from 'lucide-react';
import {
  bundledQuestionBank,
  getQuestionById,
  getRecommendedCommentsForStudent,
} from '../data/assessmentBank';
import { getUnitTitle } from '../data/curriculum';
import { gradeDescriptiveByKeywords, summarizeGradedAnswers } from '../lib/grading';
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
  normalizeClassName,
  saveRecordToSheets,
  updateScoreInSheets,
  uploadQuestionBankToSheets,
} from '../lib/sheetsApi';
import {
  auditGlobalUniqueness,
  generateUniqueRecordsForAll,
} from '../lib/uniqueRecordEngine';
import type { GradedAnswer, Question, Submission, TeacherSettings } from '../types';

interface TeacherDashboardProps {
  submissions: Submission[];
  setSubmissions: React.Dispatch<React.SetStateAction<Submission[]>>;
  settings: TeacherSettings;
  onOpenSettings: () => void;
  onOpenQrDeploy: () => void;
  onLockDashboard: () => void;
}

type DetailTab = 'record' | 'grading' | 'integrity';
type StudentFilter = 'all' | 'unwritten' | 'flagged';

function parseClassParts(cls: string): [number, number] {
  const normalized = normalizeClassName(cls);
  const m = normalized.match(/(\d+)\D+(\d+)/);
  if (m) return [Number(m[1]), Number(m[2])];
  const n = Number(normalized.replace(/\D/g, ''));
  return [5, Number.isFinite(n) ? n : 999];
}

function compareClassName(a: string, b: string): number {
  const na = normalizeClassName(a);
  const nb = normalizeClassName(b);
  const [ga, ca] = parseClassParts(na);
  const [gb, cb] = parseClassParts(nb);
  if (ga !== gb) return ga - gb;
  if (ca !== cb) return ca - cb;
  return na.localeCompare(nb);
}

function formatClassDisplay(cls: string): string {
  const normalized = normalizeClassName(cls);
  const m = normalized.match(/^(\d+)-(\d+)$/);
  return m ? `${m[1]}학년 ${m[2]}반` : normalized || '미지정';
}

function formatClassShort(cls: string): string {
  const normalized = normalizeClassName(cls);
  const m = normalized.match(/^(\d+)-(\d+)$/);
  return m ? `${m[1]}-${m[2]}` : normalized || '미지정';
}

function compareStudentOrder(a: Submission, b: Submission): number {
  const clsDiff = compareClassName(a.className, b.className);
  if (clsDiff !== 0) return clsDiff;
  const na = Number(a.studentNumber) || 999;
  const nb = Number(b.studentNumber) || 999;
  if (na !== nb) return na - nb;
  return a.studentName.localeCompare(b.studentName, 'ko');
}

const CIRCLED_NUMS = ['①', '②', '③', '④', '⑤'];

function isWrongOrPartialAnswer(ans: GradedAnswer): boolean {
  return ans.type === 'descriptive' ? ans.earnedPoints < ans.maxPoints : ans.isCorrect === false;
}

function formatStudentAnswerDisplay(ans: GradedAnswer, q?: Question): string {
  if (
    ans.studentResponse === null ||
    ans.studentResponse === undefined ||
    String(ans.studentResponse).trim() === ''
  ) {
    return '미응답';
  }
  if (q && (q.type === 'multiple_choice' || q.type === 'true_false')) {
    const idx =
      typeof ans.studentResponse === 'number' ? ans.studentResponse : Number(ans.studentResponse);
    if (Number.isInteger(idx) && q.choices && q.choices[idx] !== undefined) {
      return q.type === 'multiple_choice'
        ? `${CIRCLED_NUMS[idx] ?? `${idx + 1}번`} ${q.choices[idx]}`
        : q.choices[idx];
    }
  }
  return String(ans.studentResponse).trim();
}

function formatCorrectAnswerDisplay(q?: Question): string {
  if (!q) return '-';
  if (q.type === 'multiple_choice' && typeof q.answer === 'number' && q.choices?.[q.answer]) {
    return `${CIRCLED_NUMS[q.answer] ?? `${q.answer + 1}번`} ${q.choices[q.answer]}`;
  }
  if (q.type === 'true_false' && typeof q.answer === 'number' && q.choices?.[q.answer]) {
    return q.choices[q.answer];
  }
  if (q.type === 'short_answer' && q.acceptedAnswers?.length) {
    return q.acceptedAnswers.length > 1
      ? `${q.acceptedAnswers[0]} 외 ${q.acceptedAnswers.length - 1}개`
      : q.acceptedAnswers[0];
  }
  if (q.type === 'descriptive') {
    return (
      q.rubric?.sampleAnswer ||
      (q.rubric?.keywords?.length ? `핵심어: ${q.rubric.keywords.join(', ')}` : '교사 확인')
    );
  }
  return '-';
}

function formatCompactSubmittedAt(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '-';
  const m = s.match(/^\d{4}-(\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
  if (m) return `${m[1]} ${m[2]}`;
  return s.slice(0, 16);
}

export function TeacherDashboard({
  submissions,
  setSubmissions,
  settings,
  onOpenSettings,
  onOpenQrDeploy,
  onLockDashboard,
}: TeacherDashboardProps) {
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string>(submissions[0]?.submissionId ?? '');
  const [detailTab, setDetailTab] = useState<DetailTab>('record');
  const [viewMode, setViewMode] = useState<'class_scores' | 'student_workspace'>('class_scores');
  const [expandedWrongIds, setExpandedWrongIds] = useState<Record<string, boolean>>({});
  const [answerViewFilter, setAnswerViewFilter] = useState<'wrong' | 'all'>('wrong');
  const [filterMode, setFilterMode] = useState<StudentFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showBatchCopyDrawer, setShowBatchCopyDrawer] = useState<boolean>(false);
  const [showMoreTools, setShowMoreTools] = useState<boolean>(false);
  const [showCommentDb, setShowCommentDb] = useState<boolean>(false);

  const [syncing, setSyncing] = useState(false);
  const [uploadingBank, setUploadingBank] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [batchAiProgress, setBatchAiProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [batchSaveProgress, setBatchSaveProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const stopBatchRef = useRef<boolean>(false);
  const moreToolsRef = useRef<HTMLDivElement | null>(null);
  const [savingRecord, setSavingRecord] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<{ type: 'info' | 'error'; text: string } | null>(
    null
  );
  const [recordDrafts, setRecordDrafts] = useState<Record<string, string>>({});
  const [reviewStates, setReviewStates] = useState<Record<string, 'draft' | 'approved'>>({});

  // Close "더보기" popover on outside click
  useEffect(() => {
    if (!showMoreTools) return;
    const onDocClick = (e: MouseEvent) => {
      if (moreToolsRef.current && !moreToolsRef.current.contains(e.target as Node)) {
        setShowMoreTools(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showMoreTools]);

  // 반별 목록 및 요약 통계 (자연 정렬: 5-1, 5-2, ..., 5-10)
  const classTabs = useMemo(() => {
    const map = new Map<string, Submission[]>();
    for (const s of submissions) {
      const cls = normalizeClassName(s.className) || '미지정';
      const arr = map.get(cls) ?? [];
      arr.push(s);
      map.set(cls, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => compareClassName(a, b))
      .map(([className, list]) => {
        const writtenCount = list.filter((s) =>
          Boolean((recordDrafts[s.submissionId] ?? s.record?.recordText ?? '').trim())
        ).length;
        const avgPct =
          list.length > 0
            ? Math.round(list.reduce((acc, s) => acc + s.percentage, 0) / list.length)
            : 0;
        return { className, count: list.length, writtenCount, avgPct };
      });
  }, [submissions, recordDrafts]);

  const effectiveClass =
    selectedClass === 'all' || classTabs.some((t) => t.className === selectedClass)
      ? selectedClass
      : 'all';

  const activeScopeLabel =
    effectiveClass === 'all' ? '전체 학급' : formatClassDisplay(effectiveClass);

  // 현재 선택된 반(또는 전체)의 학생 목록 (학년반 -> 출석번호 오름차순 정렬)
  const scopedSubmissions = useMemo(() => {
    const filtered =
      effectiveClass === 'all'
        ? submissions
        : submissions.filter((s) => (normalizeClassName(s.className) || '미지정') === effectiveClass);
    return [...filtered].sort(compareStudentOrder);
  }, [submissions, effectiveClass]);

  const scopeStats = useMemo(() => {
    const total = scopedSubmissions.length;
    const written = scopedSubmissions.filter((s) =>
      Boolean((recordDrafts[s.submissionId] ?? s.record?.recordText ?? '').trim())
    ).length;
    const approved = scopedSubmissions.filter((s) => {
      const txt = (recordDrafts[s.submissionId] ?? s.record?.recordText ?? '').trim();
      const st = reviewStates[s.submissionId] ?? s.record?.reviewStatus ?? 'draft';
      return Boolean(txt) && st === 'approved';
    }).length;
    const avgPct =
      total > 0
        ? Math.round(scopedSubmissions.reduce((acc, s) => acc + s.percentage, 0) / total)
        : 0;
    const highCount = scopedSubmissions.filter((s) => s.achievementLevel === '잘함').length;
    const midCount = scopedSubmissions.filter((s) => s.achievementLevel === '보통').length;
    const lowCount = total - highCount - midCount;
    return { total, written, approved, unwritten: total - written, avgPct, highCount, midCount, lowCount };
  }, [scopedSubmissions, recordDrafts, reviewStates]);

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
    const map: Record<
      string,
      { risk: 'normal' | 'caution' | 'high'; flags: NonNullable<Submission['integrity']>['flags'] }
    > = {};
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
      scopedSubmissions.filter(
        (s) => (combinedFlagsBySub[s.submissionId]?.flags.length ?? 0) > 0
      ).length,
    [scopedSubmissions, combinedFlagsBySub]
  );

  const visibleSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedSubmissions.filter((s) => {
      if (filterMode === 'flagged') {
        if ((combinedFlagsBySub[s.submissionId]?.flags.length ?? 0) === 0) return false;
      } else if (filterMode === 'unwritten') {
        const txt = (recordDrafts[s.submissionId] ?? s.record?.recordText ?? '').trim();
        if (txt) return false;
      }

      if (q) {
        const code = getStudentCode(s).toLowerCase();
        const name = s.studentName.toLowerCase();
        const num = String(s.studentNumber).toLowerCase();
        if (!code.includes(q) && !name.includes(q) && !num.includes(q)) return false;
      }
      return true;
    });
  }, [scopedSubmissions, filterMode, searchQuery, combinedFlagsBySub, recordDrafts]);

  const groupedVisibleByClass = useMemo(() => {
    const map = new Map<string, Submission[]>();
    for (const s of visibleSubmissions) {
      const cls = normalizeClassName(s.className) || '미지정';
      const arr = map.get(cls) ?? [];
      arr.push(s);
      map.set(cls, arr);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => compareClassName(a, b))
      .map(([clsName, list]) => {
        const sortedStudents = [...list].sort(compareStudentOrder);
        const avgPct =
          sortedStudents.length > 0
            ? Math.round(
                sortedStudents.reduce((acc, s) => acc + s.percentage, 0) / sortedStudents.length
              )
            : 0;
        const wrongTotal = sortedStudents.reduce(
          (acc, s) => acc + s.answers.filter(isWrongOrPartialAnswer).length,
          0
        );
        return { className: clsName, students: sortedStudents, avgPct, wrongTotal };
      });
  }, [visibleSubmissions]);

  const toggleWrongRow = (submissionId: string) => {
    setExpandedWrongIds((prev) => ({ ...prev, [submissionId]: !prev[submissionId] }));
  };

  const toggleAllWrongRowsForClass = (students: Submission[], open: boolean) => {
    setExpandedWrongIds((prev) => {
      const next = { ...prev };
      for (const s of students) next[s.submissionId] = open;
      return next;
    });
  };

  const openStudentWorkspace = (submissionId: string, tab: DetailTab = 'record') => {
    setSelectedId(submissionId);
    setDetailTab(tab);
    setViewMode('student_workspace');
  };

  const selected =
    visibleSubmissions.find((s) => s.submissionId === selectedId) ??
    scopedSubmissions.find((s) => s.submissionId === selectedId) ??
    visibleSubmissions[0] ??
    scopedSubmissions[0] ??
    null;

  const selectedVisibleIndex = selected
    ? visibleSubmissions.findIndex((s) => s.submissionId === selected.submissionId)
    : -1;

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

  const selectedIntegrityInfo = selected ? combinedFlagsBySub[selected.submissionId] : null;

  const descriptiveAnswers = useMemo(
    () => (selected ? selected.answers.filter((a) => a.type === 'descriptive') : []),
    [selected]
  );

  const ungradedDescriptiveCount = useMemo(
    () =>
      descriptiveAnswers.filter(
        (a) =>
          a.earnedPoints === 0 &&
          typeof a.studentResponse === 'string' &&
          a.studentResponse.trim().length > 0 &&
          selected?.gradingStatus === '서술형채점대기'
      ).length,
    [descriptiveAnswers, selected?.gradingStatus]
  );

  const batches = useMemo(
    () => chunkSubmissions(scopedSubmissions, settings.batchSize || 4),
    [scopedSubmissions, settings.batchSize]
  );

  const recommendedComments = useMemo(
    () => (selected ? getRecommendedCommentsForStudent(selected.standardSummary) : []),
    [selected]
  );

  const showNotice = (text: string, type: 'info' | 'error' = 'info') => {
    setStatusBanner({ type, text });
  };

  const handleSelectPrevNext = (delta: -1 | 1) => {
    if (visibleSubmissions.length === 0) return;
    const baseIdx = selectedVisibleIndex >= 0 ? selectedVisibleIndex : 0;
    const nextIdx = baseIdx + delta;
    if (nextIdx >= 0 && nextIdx < visibleSubmissions.length) {
      setSelectedId(visibleSubmissions[nextIdx].submissionId);
    }
  };

  const handleBatchGenerateUniqueDrafts = () => {
    if (scopedSubmissions.length === 0) return;
    const scopedIds = new Set(scopedSubmissions.map((s) => s.submissionId));
    const generatedMap = generateUniqueRecordsForAll(submissions, recordDrafts, false);
    const nextDrafts: Record<string, string> = { ...recordDrafts };
    let newlyFilled = 0;
    for (const [subId, item] of Object.entries(generatedMap)) {
      if (!scopedIds.has(subId)) continue;
      const hadExisting = Boolean(
        (
          recordDrafts[subId] ??
          submissions.find((s) => s.submissionId === subId)?.record?.recordText ??
          ''
        ).trim()
      );
      if (!hadExisting) {
        newlyFilled++;
        nextDrafts[subId] = item.fullText;
      }
    }
    setRecordDrafts(nextDrafts);
    const audit = auditGlobalUniqueness(submissions, nextDrafts);
    showNotice(
      `[${activeScopeLabel}] 미작성 ${newlyFilled}명의 무중복 초안을 생성했습니다. (전교 중복 ${audit.fullRecordDuplicates}건 · 단원 중복 ${audit.unitSentenceDuplicates}건)`
    );
  };

  const handleBatchGenerateWithAI = async () => {
    if (scopedSubmissions.length === 0 || batchAiProgress) return;

    let targets = scopedSubmissions.filter(
      (s) => !(recordDrafts[s.submissionId] ?? s.record?.recordText ?? '').trim()
    );
    if (targets.length === 0) {
      const overwrite = window.confirm(
        `${activeScopeLabel}의 모든 학생(${scopedSubmissions.length}명)에 이미 작성된 평어가 있습니다. ${getAiProviderLabel(settings.aiProvider)}로 전체를 새로 다시 생성할까요?`
      );
      if (!overwrite) return;
      targets = [...scopedSubmissions];
    }

    stopBatchRef.current = false;
    setStatusBanner(null);

    const workingDrafts: Record<string, string> = { ...recordDrafts };
    let successCount = 0;
    let failCount = 0;
    let lastError = '';

    for (let i = 0; i < targets.length; i++) {
      if (stopBatchRef.current) break;
      const student = targets[i];
      const code = getStudentCode(student);
      setBatchAiProgress({
        current: i + 1,
        total: targets.length,
        label: `${code} ${student.studentName}`,
      });

      const otherTexts = submissions
        .filter((s) => s.submissionId !== student.submissionId)
        .map((s) => (workingDrafts[s.submissionId] ?? s.record?.recordText ?? '').trim())
        .filter(Boolean);

      try {
        const generated = await generateRecordViaAI(student, settings, otherTexts);
        workingDrafts[student.submissionId] = generated;
        setRecordDrafts((prev) => ({ ...prev, [student.submissionId]: generated }));
        setReviewStates((prev) => ({ ...prev, [student.submissionId]: 'draft' }));
        successCount++;
      } catch (err) {
        failCount++;
        lastError = String(err);
        if (i === 0 && targets.length > 1) {
          break;
        }
      }
    }

    const wasStopped = stopBatchRef.current;
    setBatchAiProgress(null);

    if (failCount > 0 && successCount === 0) {
      showNotice(
        `[${getAiProviderLabel(settings.aiProvider)}] 일괄 생성 실패: ${lastError}`,
        'error'
      );
      return;
    }

    const audit = auditGlobalUniqueness(submissions, workingDrafts);
    showNotice(
      `[${activeScopeLabel} · ${getAiProviderLabel(settings.aiProvider)}] ${
        wasStopped ? '중단됨 — ' : ''
      }총 ${successCount}명 평어 생성 완료${
        failCount > 0 ? ` (실패 ${failCount}명)` : ''
      } · 전교 중복 ${audit.fullRecordDuplicates}건. 검토 후 '시트 일괄 저장'을 눌러 보관하세요.`
    );
  };

  const handleBatchSaveRecordsToSheets = async () => {
    if (batchSaveProgress) return;
    const toSave = scopedSubmissions.filter((s) =>
      Boolean((recordDrafts[s.submissionId] ?? s.record?.recordText ?? '').trim())
    );
    if (toSave.length === 0) {
      showNotice(`${activeScopeLabel}에 저장할 작성된 평어가 아직 없습니다.`, 'error');
      return;
    }

    setStatusBanner(null);
    let savedCount = 0;
    let failedCount = 0;
    let lastError = '';

    for (let i = 0; i < toSave.length; i++) {
      const sub = toSave[i];
      setBatchSaveProgress({ current: i + 1, total: toSave.length });
      const text = (recordDrafts[sub.submissionId] ?? sub.record?.recordText ?? '').trim();
      const reviewStatus = reviewStates[sub.submissionId] ?? sub.record?.reviewStatus ?? 'draft';

      const res = await saveRecordToSheets(
        settings.googleScriptUrl,
        settings.teacherPin,
        sub,
        text,
        'hybrid',
        reviewStatus
      );
      if (res.ok) {
        savedCount++;
        const updatedAt = res.updatedAt || new Date().toLocaleString('ko-KR');
        setSubmissions((prev) =>
          prev.map((item) =>
            item.submissionId === sub.submissionId
              ? {
                  ...item,
                  record: {
                    updatedAt,
                    recordText: text,
                    generationMethod: 'hybrid',
                    reviewStatus,
                  },
                }
              : item
          )
        );
      } else {
        failedCount++;
        lastError = res.error || '저장 오류';
        if (i === 0 && toSave.length > 1) break;
      }
    }

    setBatchSaveProgress(null);
    if (failedCount > 0 && savedCount === 0) {
      showNotice(`시트 일괄 저장 실패: ${lastError}`, 'error');
    } else {
      showNotice(
        `[${activeScopeLabel}] ${savedCount}명의 교과학습발달사항을 Google Sheets에 일괄 저장했습니다.${
          failedCount > 0 ? ` (실패 ${failedCount}명: ${lastError})` : ''
        }`
      );
    }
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
        ? ' → 우측 상단 [설정]에서 교사 비밀번호가 Apps Script와 일치하는지 확인해 주세요.'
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
    setShowMoreTools(false);
    setUploadingBank(true);
    setStatusBanner(null);
    const res = await uploadQuestionBankToSheets(
      settings.googleScriptUrl,
      settings.teacherPin,
      bundledQuestionBank
    );
    setUploadingBank(false);

    if (!res.ok) {
      showNotice(res.error || '비공개 문항은행 시트 동기화에 실패했습니다.', 'error');
      return;
    }

    showNotice(
      `비공개 Google 시트 '문항은행' 탭에 총 ${res.totalQuestions || bundledQuestionBank.questions.length}문항을 동기화했습니다 (${res.chunkCount || 1}개 청크).`
    );
  };

  const handleCopyText = async (key: string, text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showNotice(`${label}을(를) 클립보드에 복사했습니다.`);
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
        `[${getAiProviderLabel(settings.aiProvider)}] ${getStudentCode(selected)} 평어 초안을 생성했습니다.`
      );
    } catch (err) {
      showNotice(String(err), 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveRecord = async (
    overrideReview?: 'draft' | 'approved',
    moveNextAfter = false
  ) => {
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
      `${getStudentCode(selected)} ${selected.studentName} 평어 저장 완료 (${
        statusToSave === 'approved' ? '검토 완료' : '초안'
      })`
    );
    if (moveNextAfter) {
      handleSelectPrevNext(1);
    }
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
      showNotice(`서술형 점수(${points}점)가 즉시 반영되었습니다.`);
    }
  };

  const handleAutoGradeDescriptiveForSelected = async () => {
    if (!selected) return;
    let gradedCount = 0;
    const nextAnswers = selected.answers.map((ans) => {
      if (ans.type !== 'descriptive') return ans;
      const qDef = getQuestionById(ans.questionId);
      if (!qDef) return ans;
      const auto = gradeDescriptiveByKeywords(
        { ...qDef, points: ans.maxPoints },
        String(ans.studentResponse ?? '')
      );
      gradedCount += 1;
      return {
        ...ans,
        earnedPoints: auto.earnedPoints,
        isCorrect: auto.isCorrect,
        matchedKeywords: auto.matchedKeywords,
        missingKeywords: auto.missingKeywords,
        autoGradedReason: auto.reason,
      };
    });

    if (gradedCount === 0) return;

    const updatedSummary = summarizeGradedAnswers(nextAnswers, '키워드자동채점완료');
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
      showNotice(
        `서술형 ${gradedCount}문항을 키워드 중심으로 자동 채점해 반영했습니다. (총점 ${updatedSubmission.totalScore}/${updatedSubmission.maxScore}점)`
      );
    }
  };

  const writtenPct =
    scopeStats.total > 0 ? Math.round((scopeStats.written / scopeStats.total) * 100) : 0;
  const bytePct = Math.min(
    100,
    Math.round((currentMetrics.neisBytes / Math.max(1, settings.targetMaxBytes)) * 100)
  );

  return (
    <div className="space-y-4 pb-10">
      {/* 1. 정돈된 상단 헤더: 핵심 액션 4개만 노출 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-2xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
              5-2 과학 평가 관리
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                settings.googleScriptUrl
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  settings.googleScriptUrl ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {settings.googleScriptUrl ? 'Google Sheets 연결됨' : '로컬 테스트 모드'}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              {bundledQuestionBank.questions.length}문항 은행
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            시험 QR 배포부터 학급별 채점 · AI 평어 생성 · 나이스 바이트 검산까지 한곳에서 관리합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenQrDeploy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-blue-700"
          >
            <QrCode className="h-4 w-4" />
            시험지 QR 배포
          </button>

          <button
            type="button"
            onClick={handleSyncSheets}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            시트 불러오기
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <Settings className="h-3.5 w-3.5" />
            설정
          </button>

          <button
            type="button"
            onClick={onLockDashboard}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            title="교사 대시보드 잠금"
          >
            <LogOut className="h-3.5 w-3.5" />
            잠금
          </button>
        </div>
      </div>

      {/* 알림 배너 (닫기 가능) */}
      {statusBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            statusBanner.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-blue-200 bg-blue-50/90 text-blue-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'error' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="rounded-md p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
            aria-label="알림 닫기"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* AI 평어 일괄 생성 진행 바 */}
      {batchAiProgress && (
        <div className="rounded-2xl border border-violet-300 bg-violet-50 p-4 shadow-2xs">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-violet-900">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
              [{activeScopeLabel} · {getAiProviderLabel(settings.aiProvider)}] 평어 일괄 생성 중...{' '}
              {batchAiProgress.current} / {batchAiProgress.total}명 ({batchAiProgress.label})
            </span>
            <button
              type="button"
              onClick={() => {
                stopBatchRef.current = true;
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <Square className="h-3 w-3 fill-current" />
              중단
            </button>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-violet-200">
            <div
              className="h-full rounded-full bg-violet-600 transition-all duration-300"
              style={{
                width: `${Math.round((batchAiProgress.current / batchAiProgress.total) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}

      {submissions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-bold text-slate-800">아직 불러온 응시 결과가 없습니다.</p>
          <p className="mt-1.5 text-xs text-slate-500">
            상단의 <strong>시트 불러오기</strong>를 눌러 학생 답안을 가져오거나,{' '}
            <strong>시험지 QR 배포</strong>로 평가를 시작하세요.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={handleSyncSheets}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              시트 불러오기
            </button>
            <button
              type="button"
              onClick={onOpenQrDeploy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <QrCode className="h-3.5 w-3.5" />
              QR 배포 열기
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 2. 학급 선택 + 핵심 KPI 요약 + 일괄 작업 워크플로 카드 */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            {/* 학급 탭 줄 */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-3.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-bold text-slate-500">
                <GraduationCap className="h-4 w-4 text-slate-400" />
                학급
              </span>
              <button
                type="button"
                onClick={() => setSelectedClass('all')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  effectiveClass === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                전체 <span className="ml-0.5 opacity-80">{submissions.length}</span>
              </button>
              {classTabs.map((tab) => {
                const active = effectiveClass === tab.className;
                const doneAll = tab.count > 0 && tab.writtenCount === tab.count;
                return (
                  <button
                    key={tab.className}
                    type="button"
                    onClick={() => setSelectedClass(tab.className)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    <span>{formatClassShort(tab.className)}반</span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : doneAll
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-white text-slate-500'
                      }`}
                    >
                      {tab.writtenCount}/{tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* KPI 4칸 요약 */}
            <div className="mt-3.5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">{activeScopeLabel} 응시</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-lg font-extrabold text-slate-900">
                    {scopeStats.total}명
                  </span>
                  <span className="text-xs font-semibold text-blue-600">
                    평균 {scopeStats.avgPct}%
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>평어 작성 진행률</span>
                  <span className="font-bold text-slate-700">{writtenPct}%</span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-lg font-extrabold text-slate-900">
                    {scopeStats.written}/{scopeStats.total}
                  </span>
                  {uniquenessReport.totalWritten > 0 && (
                    <span
                      className={`text-[11px] font-bold ${
                        uniquenessReport.unitSentenceDuplicates > 0 ||
                        uniquenessReport.fullRecordDuplicates > 0
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {uniquenessReport.unitSentenceDuplicates > 0 ||
                      uniquenessReport.fullRecordDuplicates > 0
                        ? `중복 ${uniquenessReport.unitSentenceDuplicates}건`
                        : '무중복 확인'}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${writtenPct}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">성취수준 분포</p>
                <div className="mt-1.5 flex items-center gap-2 text-xs font-bold">
                  <span className="text-emerald-700">잘함 {scopeStats.highCount}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-blue-700">보통 {scopeStats.midCount}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-amber-700">노력 {scopeStats.lowCount}</span>
                </div>
                <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-slate-200">
                  {scopeStats.total > 0 && (
                    <>
                      <div
                        className="bg-emerald-500"
                        style={{ width: `${(scopeStats.highCount / scopeStats.total) * 100}%` }}
                      />
                      <div
                        className="bg-blue-500"
                        style={{ width: `${(scopeStats.midCount / scopeStats.total) * 100}%` }}
                      />
                      <div
                        className="bg-amber-400"
                        style={{ width: `${(scopeStats.lowCount / scopeStats.total) * 100}%` }}
                      />
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setFilterMode((prev) => (prev === 'flagged' ? 'all' : 'flagged'))
                }
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  filterMode === 'flagged'
                    ? 'border-red-300 bg-red-50'
                    : flaggedCount > 0
                      ? 'border-amber-200 bg-amber-50/60 hover:bg-amber-50'
                      : 'border-slate-100 bg-slate-50/70 hover:bg-slate-100/70'
                }`}
              >
                <p className="text-[11px] font-semibold text-slate-500">응시 성실도 확인 필요</p>
                <div className="mt-1 flex items-baseline justify-between">
                  <span
                    className={`text-lg font-extrabold ${
                      flaggedCount > 0 ? 'text-red-600' : 'text-emerald-600'
                    }`}
                  >
                    {flaggedCount}명
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {filterMode === 'flagged' ? '필터 해제' : flaggedCount > 0 ? '클릭해 보기' : '전원 정상'}
                  </span>
                </div>
              </button>
            </div>

            {/* 학급 일괄 작업 바: 생성 · 저장 · 내보내기 그룹화 */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-400">
                  {activeScopeLabel} 일괄 작업
                </span>
                <button
                  type="button"
                  disabled={scopedSubmissions.length === 0 || Boolean(batchAiProgress)}
                  onClick={handleBatchGenerateWithAI}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-violet-700 disabled:opacity-50"
                >
                  {batchAiProgress ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {batchAiProgress
                    ? `생성 중 (${batchAiProgress.current}/${batchAiProgress.total})`
                    : `${getAiProviderLabel(settings.aiProvider)} 일괄 생성`}
                </button>

                <button
                  type="button"
                  disabled={scopedSubmissions.length === 0 || Boolean(batchAiProgress)}
                  onClick={handleBatchGenerateUniqueDrafts}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  무중복 즉시 초안
                </button>

                <button
                  type="button"
                  onClick={() => setShowBatchCopyDrawer((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    showBatchCopyDrawer
                      ? 'border-violet-300 bg-violet-50 text-violet-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Copy className="h-3.5 w-3.5" />
                  챗봇 분할 복사
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      showBatchCopyDrawer ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={scopeStats.written === 0 || Boolean(batchSaveProgress)}
                  onClick={handleBatchSaveRecordsToSheets}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {batchSaveProgress ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {batchSaveProgress
                    ? `저장 중 (${batchSaveProgress.current}/${batchSaveProgress.total})`
                    : `시트 일괄 저장 (${scopeStats.written})`}
                </button>

                <button
                  type="button"
                  disabled={scopedSubmissions.length === 0}
                  onClick={() =>
                    exportRecordsToXlsx(scopedSubmissions, recordDrafts, settings, effectiveClass)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  엑셀(.xlsx)
                </button>

                {/* 자주 쓰지 않는 도구 (CSV / 비공개 문항은행 동기화)는 더보기 메뉴로 정돈 */}
                <div className="relative" ref={moreToolsRef}>
                  <button
                    type="button"
                    onClick={() => setShowMoreTools((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                    title="추가 도구"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                    더보기
                  </button>

                  {showMoreTools && (
                    <div className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                      <button
                        type="button"
                        disabled={scopedSubmissions.length === 0}
                        onClick={() => {
                          setShowMoreTools(false);
                          exportRecordsToCsv(scopedSubmissions, recordDrafts, effectiveClass);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5 text-slate-500" />
                        CSV 파일로 내보내기
                      </button>
                      <button
                        type="button"
                        disabled={uploadingBank || !settings.googleScriptUrl}
                        onClick={handleUploadBankToSheets}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                      >
                        <CloudUpload className="h-3.5 w-3.5 text-teal-600" />
                        {uploadingBank
                          ? '문항 업로드 중...'
                          : `비공개 시트 문항 동기화 (${bundledQuestionBank.questions.length})`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 접이식 챗봇 분할 복사 패널 */}
            {showBatchCopyDrawer && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50/60 px-3.5 py-2.5 text-xs">
                <span className="mr-1 inline-flex items-center gap-1 font-semibold text-violet-900">
                  <ShieldCheck className="h-3.5 w-3.5 text-violet-600" />
                  실명 제외 {settings.batchSize}명씩 묶음:
                </span>
                {batches.map((batch, idx) => {
                  const start = idx * settings.batchSize + 1;
                  const end = start + batch.length - 1;
                  const label = `묶음 ${idx + 1} (${start}~${end}번)`;
                  const key = `batch-${effectiveClass}-${idx}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          key,
                          buildBatchChatbotPrompt(batch, settings, `${activeScopeLabel} ${label}`),
                          `${activeScopeLabel} ${label}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-white px-2.5 py-1 font-semibold text-violet-700 hover:bg-violet-100"
                    >
                      {copiedKey === key ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2.5 메인 보기 전환 + 빠른 검색 바 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-4 py-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode('class_scores')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
                  viewMode === 'class_scores'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ListChecks className="h-4 w-4 text-blue-600" />
                반별 성적 · 오답 일람표
              </button>
              <button
                type="button"
                onClick={() => setViewMode('student_workspace')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
                  viewMode === 'student_workspace'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileEdit className="h-4 w-4 text-emerald-600" />
                학생별 평어 · 개별 채점
              </button>
            </div>

            {viewMode === 'class_scores' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-56">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="반, 번호 또는 이름 검색..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-7 pl-8 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  학반 · 번호 오름차순 · 제출 시각은 맨 오른쪽
                </span>
              </div>
            )}
          </div>

          {viewMode === 'class_scores' ? (
            <div className="space-y-4">
              {groupedVisibleByClass.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-xs text-slate-500">
                  조건에 맞는 학생 성적이 없습니다.
                </div>
              ) : (
                groupedVisibleByClass.map((group) => {
                  const anyExpanded = group.students.some((s) => expandedWrongIds[s.submissionId]);
                  return (
                    <div
                      key={group.className}
                      className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
                            {formatClassDisplay(group.className)}
                          </span>
                          <span className="text-xs font-bold text-slate-700">
                            {group.students.length}명 · 평균 {group.avgPct}%
                          </span>
                          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                            반 누적 오답 {group.wrongTotal}문항
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            toggleAllWrongRowsForClass(group.students, !anyExpanded)
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          {anyExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              오답 모두 접기
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              오답 모두 펼치기
                            </>
                          )}
                        </button>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold text-slate-600">
                              <th className="px-3 py-2.5">학반</th>
                              <th className="px-3 py-2.5">번호</th>
                              <th className="px-3 py-2.5">이름</th>
                              <th className="px-3 py-2.5">점수 / 정답률</th>
                              <th className="px-3 py-2.5">성취수준</th>
                              <th className="px-3 py-2.5">단원별 점수</th>
                              <th className="px-3 py-2.5">틀린 문제 · 체크한 답</th>
                              <th className="px-3 py-2.5">평어 / 채점</th>
                              <th className="px-3 py-2.5 text-right">제출 시각</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {group.students.map((sub) => {
                              const wrongList = sub.answers
                                .map((ans, idx) => ({
                                  ans,
                                  idx,
                                  q: getQuestionById(ans.questionId),
                                }))
                                .filter(({ ans }) => isWrongOrPartialAnswer(ans));
                              const isExpanded = Boolean(expandedWrongIds[sub.submissionId]);
                              const integrityInfo = combinedFlagsBySub[sub.submissionId];

                              return (
                                <Fragment key={sub.submissionId}>
                                  <tr
                                    className={`transition hover:bg-slate-50/90 ${
                                      isExpanded ? 'bg-rose-50/35' : ''
                                    }`}
                                  >
                                    <td className="px-3 py-2.5 font-mono font-bold text-slate-700">
                                      {formatClassShort(sub.className)}반
                                    </td>
                                    <td className="px-3 py-2.5 font-mono font-bold text-slate-800">
                                      {sub.studentNumber}번
                                    </td>
                                    <td className="px-3 py-2.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-extrabold text-slate-900">
                                          {sub.studentName}
                                        </span>
                                        {integrityInfo && integrityInfo.risk !== 'normal' && (
                                          <span
                                            className={`h-2 w-2 rounded-full ${
                                              integrityInfo.risk === 'high'
                                                ? 'bg-red-500'
                                                : 'bg-amber-400'
                                            }`}
                                            title={`성실도 확인 ${integrityInfo.flags.length}건`}
                                          />
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-3 py-2.5 font-mono font-extrabold text-slate-900">
                                      {sub.totalScore}/{sub.maxScore}점{' '}
                                      <span className="text-blue-700">({sub.percentage}%)</span>
                                    </td>
                                    <td className="px-3 py-2.5">
                                      <span
                                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                          sub.achievementLevel === '잘함'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : sub.achievementLevel === '보통'
                                              ? 'bg-blue-100 text-blue-800'
                                              : 'bg-amber-100 text-amber-800'
                                        }`}
                                      >
                                        {sub.achievementLevel}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2.5">
                                      <div className="flex items-center gap-1 text-[11px] font-semibold">
                                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700">
                                          1:{sub.unitScores[1] ?? '-'}
                                        </span>
                                        <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-cyan-700">
                                          2:{sub.unitScores[2] ?? '-'}
                                        </span>
                                        <span className="rounded bg-orange-50 px-1.5 py-0.5 text-orange-700">
                                          3:{sub.unitScores[3] ?? '-'}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="px-3 py-2.5">
                                      {wrongList.length === 0 ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                                          <CheckCircle2 className="h-3.5 w-3.5" />
                                          만점 (오답 없음)
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => toggleWrongRow(sub.submissionId)}
                                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold transition ${
                                            isExpanded
                                              ? 'border-rose-400 bg-rose-600 text-white'
                                              : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                          }`}
                                        >
                                          <XCircle className="h-3.5 w-3.5" />
                                          오답 {wrongList.length}문항 {isExpanded ? '접기 ▴' : '확인 ▾'}
                                        </button>
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5">
                                      <button
                                        type="button"
                                        onClick={() => openStudentWorkspace(sub.submissionId, 'record')}
                                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-blue-400 hover:text-blue-700"
                                      >
                                        평어·채점 →
                                      </button>
                                    </td>
                                    <td
                                      className="px-3 py-2.5 text-right font-mono text-[11px] text-slate-400"
                                      title={sub.submittedAt}
                                    >
                                      {formatCompactSubmittedAt(sub.submittedAt)}
                                    </td>
                                  </tr>

                                  {isExpanded && wrongList.length > 0 && (
                                    <tr className="bg-slate-50/90">
                                      <td colSpan={9} className="px-4 py-3">
                                        <div className="space-y-2">
                                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                                            <span>
                                              {formatClassShort(sub.className)}반 {sub.studentNumber}번{' '}
                                              {sub.studentName} · 틀린/부분점수 {wrongList.length}문항 상세
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                openStudentWorkspace(sub.submissionId, 'integrity')
                                              }
                                              className="text-blue-600 hover:underline"
                                            >
                                              전체 답안·해설 보기 →
                                            </button>
                                          </div>
                                          <div className="grid gap-2 md:grid-cols-2">
                                            {wrongList.map(({ ans, idx, q }) => (
                                              <div
                                                key={ans.questionId}
                                                className="rounded-xl border border-rose-200/80 bg-white p-3 shadow-2xs"
                                              >
                                                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                                                  <span className="font-extrabold text-rose-700">
                                                    문항 #{idx + 1} ({ans.questionId}) ·{' '}
                                                    {q ? getUnitTitle(q.unitNumber) : `${ans.unitNumber}단원`}
                                                  </span>
                                                  <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono font-bold text-rose-800">
                                                    {ans.earnedPoints}/{ans.maxPoints}점
                                                  </span>
                                                </div>
                                                <p className="mt-1.5 text-xs font-bold leading-snug text-slate-900">
                                                  {q?.prompt ?? `문항 ${ans.questionId}`}
                                                </p>
                                                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                                                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5">
                                                    <p className="text-[10px] font-bold text-rose-600">
                                                      학생이 체크·입력한 답
                                                    </p>
                                                    <p className="mt-0.5 text-xs font-extrabold text-rose-900">
                                                      {formatStudentAnswerDisplay(ans, q)}
                                                    </p>
                                                  </div>
                                                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5">
                                                    <p className="text-[10px] font-bold text-emerald-700">
                                                      정답 / 모범답안
                                                    </p>
                                                    <p className="mt-0.5 text-xs font-extrabold text-emerald-900">
                                                      {formatCorrectAnswerDisplay(q)}
                                                    </p>
                                                  </div>
                                                </div>
                                                {q?.explanation && (
                                                  <p className="mt-1.5 text-[11px] text-slate-500">
                                                    해설: {q.explanation}
                                                  </p>
                                                )}
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      </td>
                                    </tr>
                                  )}
                                </Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            /* 3. 메인 2단 작업 공간 (좌: 학생 목록 / 우: 탭형 집중 작업 공간) */
            <div className="grid gap-4 lg:grid-cols-12">
            {/* 왼쪽: 검색 + 3단 필터 + 학생 명단 */}
            <aside className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs lg:col-span-4">
              {/* 빠른 검색 */}
              <div className="relative mb-2.5">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="이름 또는 번호 검색..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-8 pl-8 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* 3단 상태 필터 */}
              <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`rounded-lg py-1.5 font-bold transition ${
                    filterMode === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  전체 ({scopedSubmissions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('unwritten')}
                  className={`rounded-lg py-1.5 font-bold transition ${
                    filterMode === 'unwritten'
                      ? 'bg-white text-blue-700 shadow-2xs'
                      : 'text-slate-600 hover:text-blue-700'
                  }`}
                >
                  미작성 ({scopeStats.unwritten})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('flagged')}
                  className={`rounded-lg py-1.5 font-bold transition ${
                    filterMode === 'flagged'
                      ? 'bg-white text-red-700 shadow-2xs'
                      : 'text-slate-600 hover:text-red-700'
                  }`}
                >
                  의심 ({flaggedCount})
                </button>
              </div>

              {/* 학생 명단 */}
              <div className="max-h-[620px] space-y-1.5 overflow-y-auto pr-1">
                {visibleSubmissions.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    조건에 맞는 학생이 없습니다.
                  </p>
                ) : (
                  visibleSubmissions.map((sub) => {
                    const active = selected?.submissionId === sub.submissionId;
                    const code = getStudentCode(sub);
                    const text = (
                      recordDrafts[sub.submissionId] ??
                      sub.record?.recordText ??
                      ''
                    ).trim();
                    const review =
                      reviewStates[sub.submissionId] ?? sub.record?.reviewStatus ?? 'draft';
                    const isDup = duplicateIds.has(sub.submissionId);
                    const integrityInfo = combinedFlagsBySub[sub.submissionId];

                    return (
                      <button
                        key={sub.submissionId}
                        type="button"
                        onClick={() => setSelectedId(sub.submissionId)}
                        className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                          active
                            ? 'border-blue-600 bg-blue-50/75 shadow-2xs'
                            : 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                              {code}
                            </span>
                            <span className="truncate text-sm font-bold text-slate-900">
                              {sub.studentName}
                            </span>
                            {integrityInfo && integrityInfo.risk !== 'normal' && (
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  integrityInfo.risk === 'high' ? 'bg-red-500' : 'bg-amber-400'
                                }`}
                                title={`확인 필요 ${integrityInfo.flags.length}건`}
                              />
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                              sub.achievementLevel === '잘함'
                                ? 'bg-emerald-50 text-emerald-700'
                                : sub.achievementLevel === '보통'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {sub.percentage}%
                          </span>
                        </div>

                        <div className="mt-1 flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">
                            {sub.totalScore}/{sub.maxScore}점 · 오답{' '}
                            {sub.answers.filter(isWrongOrPartialAnswer).length}문항
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-semibold ${
                                isDup
                                  ? 'text-amber-600'
                                  : !text
                                    ? 'text-slate-400'
                                    : review === 'approved'
                                      ? 'text-emerald-600'
                                      : 'text-blue-600'
                              }`}
                            >
                              {isDup
                                ? '중복확인'
                                : !text
                                  ? '미작성'
                                  : review === 'approved'
                                    ? '검토완료'
                                    : '초안'}
                            </span>
                            <span
                              className="font-mono text-[10px] text-slate-400"
                              title={sub.submittedAt}
                            >
                              {formatCompactSubmittedAt(sub.submittedAt)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* 오른쪽: 선택된 학생 통합 카드 (3개 탭으로 깔끔히 분리) */}
            {selected && (
              <section className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs lg:col-span-8">
                {/* 학생 요약 헤더 + 이전/다음 탐색 */}
                <div className="border-b border-slate-100 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                          {getStudentCode(selected)}
                        </span>
                        <h2 className="text-lg font-extrabold text-slate-900">
                          {selected.studentName}
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            selected.achievementLevel === '잘함'
                              ? 'bg-emerald-100 text-emerald-800'
                              : selected.achievementLevel === '보통'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {selected.totalScore}/{selected.maxScore}점 ({selected.percentage}% ·{' '}
                          {selected.achievementLevel})
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                          1단원 {selected.unitScores[1] ?? '-'}
                        </span>
                        <span className="rounded-md bg-cyan-50 px-2 py-0.5 font-semibold text-cyan-700">
                          2단원 {selected.unitScores[2] ?? '-'}
                        </span>
                        <span className="rounded-md bg-orange-50 px-2 py-0.5 font-semibold text-orange-700">
                          3단원 {selected.unitScores[3] ?? '-'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailTab('integrity');
                            setAnswerViewFilter('wrong');
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <XCircle className="h-3 w-3" />
                          오답 {selected.answers.filter(isWrongOrPartialAnswer).length}문항
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailTab('integrity')}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition ${
                            selectedIntegrityInfo?.risk === 'high'
                              ? 'bg-red-100 text-red-700 hover:bg-red-200'
                              : selectedIntegrityInfo?.risk === 'caution'
                                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          <ShieldAlert className="h-3 w-3" />
                          {selectedIntegrityInfo?.risk === 'high'
                            ? `성실도 확인 필요 (${selectedIntegrityInfo.flags.length}건)`
                            : selectedIntegrityInfo?.risk === 'caution'
                              ? `주의 (${selectedIntegrityInfo.flags.length}건)`
                              : '정상 응시'}
                        </button>
                        <span className="text-[11px] text-slate-400">
                          · 제출 {formatCompactSubmittedAt(selected.submittedAt)}
                        </span>
                      </div>
                    </div>

                    {/* 이전 / 다음 학생 버튼 */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={selectedVisibleIndex <= 0}
                        onClick={() => handleSelectPrevNext(-1)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-35"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        이전
                      </button>
                      <span className="px-1.5 font-mono text-[11px] font-semibold text-slate-400">
                        {selectedVisibleIndex >= 0 ? selectedVisibleIndex + 1 : 1}/
                        {Math.max(1, visibleSubmissions.length)}
                      </span>
                      <button
                        type="button"
                        disabled={
                          selectedVisibleIndex < 0 ||
                          selectedVisibleIndex >= visibleSubmissions.length - 1
                        }
                        onClick={() => handleSelectPrevNext(1)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-35"
                      >
                        다음
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 3개 직관적 워크스페이스 탭 */}
                  <div className="mt-4 flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setDetailTab('record')}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                        detailTab === 'record'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileEdit className="h-3.5 w-3.5 text-blue-600" />
                      평어 작성 · AI 생성
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('grading')}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                        detailTab === 'grading'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ClipboardList className="h-3.5 w-3.5 text-emerald-600" />
                      서술형 채점 · 성취기준
                      {ungradedDescriptiveCount > 0 && (
                        <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          {ungradedDescriptiveCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('integrity')}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                        detailTab === 'integrity'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5 text-slate-600" />
                      응시 성실도 · 답안
                      {selectedIntegrityInfo && selectedIntegrityInfo.flags.length > 0 && (
                        <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          {selectedIntegrityInfo.flags.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {/* TAB 1: 평어 작성 · AI 생성 (기본 화면) */}
                {detailTab === 'record' && (
                  <div className="space-y-4 p-5">
                    {/* 생성 툴바 */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleGenerateApi}
                          disabled={generating}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-blue-700 disabled:opacity-50"
                        >
                          {generating ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          {generating
                            ? '초안 생성 중...'
                            : `${getAiProviderLabel(settings.aiProvider)}로 생성`}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              selected.submissionId,
                              buildSingleChatbotPrompt(selected, settings),
                              `${getStudentCode(selected)} AI 챗봇 프롬프트`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-700 transition hover:bg-violet-100"
                        >
                          {copiedKey === selected.submissionId ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          챗봇용 프롬프트 복사
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowCommentDb((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          showCommentDb
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <BookMarked className="h-3.5 w-3.5 text-emerald-600" />
                        추천 평어 DB {showCommentDb ? '접기' : '열기'}
                      </button>
                    </div>

                    {duplicateIds.has(selected.submissionId) && (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                        다른 학생과 동일한 문장이 있습니다. 어순이나 표현을 자연스럽게 변주해 주세요.
                      </div>
                    )}

                    {/* 평어 입력 에디터 */}
                    <textarea
                      rows={6}
                      value={currentRecordText}
                      onChange={(e) => {
                        setRecordDrafts((prev) => ({
                          ...prev,
                          [selected.submissionId]: e.target.value,
                        }));
                      }}
                      placeholder="상단 [AI로 생성] 또는 [추천 평어 DB]를 눌러 교과학습발달사항 초안을 만들고 바로 다듬어 보세요."
                      className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-sm leading-relaxed text-slate-800 transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                    />

                    {/* 2026 나이스 바이트 시각 게이지 */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-4 text-slate-600">
                          <span>
                            문장{' '}
                            <strong className="text-slate-900">
                              {currentMetrics.sentences}
                            </strong>
                            /{settings.targetSentences}
                          </span>
                          <span>
                            글자{' '}
                            <strong className="text-slate-900">
                              {currentMetrics.charsWithSpaces}자
                            </strong>
                          </span>
                          <span>
                            나이스 바이트{' '}
                            <strong
                              className={
                                currentMetrics.withinByteTarget
                                  ? 'text-emerald-700'
                                  : 'text-red-600'
                              }
                            >
                              {currentMetrics.neisBytes} / {settings.targetMaxBytes}B
                            </strong>
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          한글 3B · 공백/영문 1B
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-all ${
                            currentMetrics.withinByteTarget ? 'bg-emerald-500' : 'bg-red-500'
                          }`}
                          style={{ width: `${bytePct}%` }}
                        />
                      </div>
                    </div>

                    {/* 하단 저장 / 검토 / 다음 학생 버튼 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!currentRecordText.trim()}
                        onClick={() =>
                          handleSaveRecord(
                            currentReviewStatus === 'approved' ? 'draft' : 'approved'
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition disabled:opacity-45 ${
                          currentReviewStatus === 'approved'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {currentReviewStatus === 'approved'
                          ? '검토 완료됨'
                          : '검토 완료로 표시'}
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!currentRecordText.trim()}
                          onClick={() =>
                            handleCopyText('record-text', currentRecordText, '기재용 본문')
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
                        >
                          {copiedKey === 'record-text' ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          본문 복사
                        </button>

                        <button
                          type="button"
                          disabled={savingRecord || !currentRecordText.trim()}
                          onClick={() => handleSaveRecord()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-45"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {savingRecord ? '저장 중...' : '저장'}
                        </button>

                        {selectedVisibleIndex >= 0 &&
                          selectedVisibleIndex < visibleSubmissions.length - 1 && (
                            <button
                              type="button"
                              disabled={savingRecord || !currentRecordText.trim()}
                              onClick={() => handleSaveRecord('approved', true)}
                              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-slate-800 disabled:opacity-45"
                            >
                              저장 후 다음
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                      </div>
                    </div>

                    {/* 접이식 추천 평어 DB 패널 */}
                    {showCommentDb && (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4">
                        <p className="mb-2.5 text-xs font-bold text-emerald-900">
                          학생 성취수준 맞춤 추천 평어 (클릭하면 위 본문에 바로 추가됩니다)
                        </p>
                        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                          {recommendedComments.map((rec) => (
                            <div
                              key={rec.standardCode}
                              className="rounded-xl border border-slate-200/70 bg-white p-3"
                            >
                              <div className="mb-1.5 flex items-center gap-2 text-xs">
                                <span className="font-bold text-slate-800">
                                  [{rec.standardCode}]
                                </span>
                                <span
                                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                    rec.level === '상'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : rec.level === '중'
                                        ? 'bg-blue-100 text-blue-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {rec.levelLabel} · {rec.percent}%
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                {rec.comments.map((c) => (
                                  <div
                                    key={c.id}
                                    className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs"
                                  >
                                    <p className="leading-relaxed text-slate-700">
                                      <span className="mr-1.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                        {c.category}
                                      </span>
                                      {c.text}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => handleAppendComment(c.text)}
                                      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700"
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
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: 서술형 빠른 채점 · 성취기준 달성도 */}
                {detailTab === 'grading' && (
                  <div className="space-y-5 p-5">
                    {/* 서술형 빠른 채점 */}
                    {descriptiveAnswers.length > 0 && (
                      <div>
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                            <ClipboardList className="h-4 w-4 text-blue-600" />
                            서술형 문항 빠른 채점 ({descriptiveAnswers.length}문항)
                          </h3>
                          <button
                            type="button"
                            onClick={handleAutoGradeDescriptiveForSelected}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-emerald-700"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                            키워드 자동 채점 일괄 적용
                          </button>
                        </div>
                        <div className="space-y-3">
                          {descriptiveAnswers.map((ans) => {
                            const qDef = getQuestionById(ans.questionId);
                            const liveAnalysis = qDef
                              ? gradeDescriptiveByKeywords(
                                  { ...qDef, points: ans.maxPoints },
                                  String(ans.studentResponse ?? '')
                                )
                              : null;
                            const matchedKws =
                              ans.matchedKeywords ?? liveAnalysis?.matchedKeywords ?? [];
                            const missingKws =
                              ans.missingKeywords ?? liveAnalysis?.missingKeywords ?? [];
                            const autoReason = ans.autoGradedReason ?? liveAnalysis?.reason;
                            const quickScores =
                              ans.maxPoints === 8
                                ? [0, 2, 4, 6, 8]
                                : [0, Math.round(ans.maxPoints / 2), ans.maxPoints];

                            return (
                              <div
                                key={ans.questionId}
                                className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900">
                                    {ans.questionId} · [{ans.standardCode}]
                                    {qDef?.difficulty ? ` · 난이도 ${qDef.difficulty}` : ''}
                                  </span>
                                  <span className="rounded-md bg-blue-100 px-2 py-0.5 font-bold text-blue-800">
                                    현재 {ans.earnedPoints} / {ans.maxPoints}점
                                  </span>
                                </div>
                                {qDef?.prompt && (
                                  <p className="mt-1.5 text-slate-600">{qDef.prompt}</p>
                                )}
                                <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 text-sm leading-relaxed font-medium text-slate-800">
                                  {String(ans.studentResponse || '(미작성)')}
                                </div>
                                {(matchedKws.length > 0 || missingKws.length > 0 || autoReason) && (
                                  <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[11px]">
                                    {autoReason && (
                                      <p className="mb-1 font-bold text-emerald-900">
                                        키워드 분석 추천: {autoReason}
                                        {liveAnalysis
                                          ? ` (추천 ${liveAnalysis.earnedPoints}점)`
                                          : ''}
                                      </p>
                                    )}
                                    <div className="flex flex-wrap gap-1">
                                      {matchedKws.map((kw) => (
                                        <span
                                          key={`mk-${kw}`}
                                          className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800"
                                        >
                                          ✓ {kw}
                                        </span>
                                      ))}
                                      {missingKws.map((kw) => (
                                        <span
                                          key={`xk-${kw}`}
                                          className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                                        >
                                          미포함: {kw}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {qDef?.rubric && (
                                  <div className="mt-2 space-y-1 rounded-xl bg-blue-50/60 px-3 py-2 text-[11px] text-slate-600">
                                    <p>
                                      <strong className="text-slate-800">예시 답안:</strong>{' '}
                                      {qDef.rubric.sampleAnswer}
                                    </p>
                                    {qDef.rubric.scoringGuide && (
                                      <p className="text-blue-800">
                                        <strong>채점 기준:</strong> {qDef.rubric.scoringGuide}
                                      </p>
                                    )}
                                  </div>
                                )}

                                {/* 원클릭 빠른 점수 버튼 + 직접 입력 */}
                                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                  <span className="mr-1 text-[11px] font-bold text-slate-500">
                                    빠른 점수 부여:
                                  </span>
                                  {quickScores.map((pt) => (
                                    <button
                                      key={pt}
                                      type="button"
                                      onClick={() => handleManualScoreChange(ans.questionId, pt)}
                                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                                        ans.earnedPoints === pt
                                          ? 'border-blue-600 bg-blue-600 text-white'
                                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50'
                                      }`}
                                    >
                                      {pt}점
                                    </button>
                                  ))}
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
                                    className="ml-auto w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold"
                                  />
                                  <span className="text-[11px] text-slate-400">
                                    / {ans.maxPoints}점
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 성취기준별 달성도 */}
                    <div>
                      <h3 className="mb-3 text-xs font-extrabold text-slate-800">
                        성취기준별 달성도 분석
                      </h3>
                      <div className="space-y-2">
                        {Object.values(selected.standardSummary).map((std) => (
                          <div
                            key={std.code}
                            className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 font-semibold text-slate-800">
                              <span>
                                <span className="mr-1.5 font-mono text-blue-700">
                                  [{std.code}]
                                </span>
                                {std.description}
                              </span>
                              <span className="shrink-0 font-bold text-slate-900">
                                {std.earnedPoints}/{std.maxPoints}점 ({std.percent}%)
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full rounded-full ${
                                  std.percent >= 80
                                    ? 'bg-emerald-500'
                                    : std.percent >= 50
                                      ? 'bg-blue-500'
                                      : 'bg-amber-400'
                                }`}
                                style={{ width: `${std.percent}%` }}
                              />
                            </div>
                            {(std.achievedTags.length > 0 || std.missedTags.length > 0) && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {std.achievedTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-md bg-emerald-100/80 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                                  >
                                    ✓ {tag}
                                  </span>
                                ))}
                                {std.missedTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-md bg-amber-100/80 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                                  >
                                    △ {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: 응시 성실도 · 전체 답안 열람 */}
                {detailTab === 'integrity' && (
                  <div className="space-y-4 p-5">
                    {/* 성실도 지표 3칸 */}
                    <div
                      className={`rounded-2xl border p-4 ${
                        selectedIntegrityInfo?.risk === 'high'
                          ? 'border-red-200 bg-red-50/70'
                          : selectedIntegrityInfo?.risk === 'caution'
                            ? 'border-amber-200 bg-amber-50/70'
                            : 'border-emerald-200 bg-emerald-50/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                          <ShieldAlert
                            className={`h-4 w-4 ${
                              selectedIntegrityInfo?.risk === 'high'
                                ? 'text-red-600'
                                : selectedIntegrityInfo?.risk === 'caution'
                                  ? 'text-amber-600'
                                  : 'text-emerald-600'
                            }`}
                          />
                          {selectedIntegrityInfo?.risk === 'high'
                            ? `확인 필요 (${selectedIntegrityInfo.flags.length}건 감지)`
                            : selectedIntegrityInfo?.risk === 'caution'
                              ? `주의 사항 (${selectedIntegrityInfo.flags.length}건)`
                              : '정상 응시 기록'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          제출 시각: {selected.submittedAt}
                        </span>
                      </div>

                      {selected.integrity && (
                        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="rounded-xl bg-white/80 p-2.5">
                            <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" />
                              총 소요 시간
                            </p>
                            <p className="mt-0.5 font-bold text-slate-900">
                              {formatDurationKorean(selected.integrity.durationSeconds)}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              문항당 {selected.integrity.avgSecondsPerQuestion}초
                            </p>
                          </div>
                          <div className="rounded-xl bg-white/80 p-2.5">
                            <p className="text-[11px] text-slate-500">화면 이탈</p>
                            <p className="mt-0.5 font-bold text-slate-900">
                              {selected.integrity.tabSwitchCount}회
                            </p>
                            <p className="text-[10px] text-slate-400">
                              총 {selected.integrity.totalAwaySeconds}초
                            </p>
                          </div>
                          <div className="rounded-xl bg-white/80 p-2.5">
                            <p className="text-[11px] text-slate-500">붙여넣기 시도</p>
                            <p className="mt-0.5 font-bold text-slate-900">
                              {selected.integrity.pasteAttemptCount}회
                            </p>
                            <p className="text-[10px] text-slate-400">자동 차단 기록</p>
                          </div>
                        </div>
                      )}

                      {selectedIntegrityInfo && selectedIntegrityInfo.flags.length > 0 && (
                        <ul className="mt-3 space-y-1.5 text-xs">
                          {selectedIntegrityInfo.flags.map((f, i) => (
                            <li
                              key={`${f.code}-${i}`}
                              className={`flex items-start gap-1.5 rounded-xl bg-white px-3 py-2 ${
                                f.severity === 'high'
                                  ? 'font-bold text-red-700'
                                  : 'font-medium text-amber-800'
                              }`}
                            >
                              <span>{f.severity === 'high' ? '🚨' : '⚠️'}</span>
                              <span>{f.message}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* 문항별 정오표 & 틀린 문제·체크한 답 즉시 확인 */}
                    <div>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-extrabold text-slate-800">
                          문제 및 학생 체크 답안 확인 ({selected.answers.length}문항)
                        </h3>
                        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                          <button
                            type="button"
                            onClick={() => setAnswerViewFilter('wrong')}
                            className={`rounded-md px-2.5 py-1 transition ${
                              answerViewFilter === 'wrong'
                                ? 'bg-white text-rose-700 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            틀린 문제만 ({selected.answers.filter(isWrongOrPartialAnswer).length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setAnswerViewFilter('all')}
                            className={`rounded-md px-2.5 py-1 transition ${
                              answerViewFilter === 'all'
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            전체 ({selected.answers.length})
                          </button>
                        </div>
                      </div>

                      {(() => {
                        const rows = selected.answers
                          .map((ans, idx) => ({
                            ans,
                            idx,
                            q: getQuestionById(ans.questionId),
                            isWrong: isWrongOrPartialAnswer(ans),
                          }))
                          .filter((item) => answerViewFilter === 'all' || item.isWrong);

                        if (rows.length === 0) {
                          return (
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
                              틀린 문제가 없습니다! 모든 문항을 맞혔습니다.
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-2.5">
                            {rows.map(({ ans, idx, q, isWrong }) => (
                              <div
                                key={ans.questionId}
                                className={`rounded-xl border p-3.5 text-xs shadow-2xs ${
                                  isWrong
                                    ? 'border-rose-200 bg-rose-50/40'
                                    : 'border-slate-200 bg-white'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-extrabold text-slate-800">
                                    문항 #{idx + 1} · {ans.questionId} ({ans.standardCode})
                                    {q ? ` · ${getUnitTitle(q.unitNumber)}` : ''}
                                  </span>
                                  <span
                                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                                      !isWrong
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-rose-100 text-rose-700'
                                    }`}
                                  >
                                    {ans.earnedPoints}/{ans.maxPoints}점
                                  </span>
                                </div>
                                <p className="mt-1.5 font-bold leading-snug text-slate-900">
                                  {q?.prompt ?? `문항 ${ans.questionId}`}
                                </p>
                                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                  <div
                                    className={`rounded-lg border px-2.5 py-1.5 ${
                                      isWrong
                                        ? 'border-rose-200 bg-white'
                                        : 'border-emerald-200 bg-emerald-50/60'
                                    }`}
                                  >
                                    <p
                                      className={`text-[10px] font-bold ${
                                        isWrong ? 'text-rose-600' : 'text-emerald-700'
                                      }`}
                                    >
                                      학생이 체크·입력한 답
                                    </p>
                                    <p className="mt-0.5 font-extrabold text-slate-900">
                                      {formatStudentAnswerDisplay(ans, q)}
                                    </p>
                                  </div>
                                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5">
                                    <p className="text-[10px] font-bold text-emerald-700">
                                      정답 / 모범답안
                                    </p>
                                    <p className="mt-0.5 font-extrabold text-emerald-950">
                                      {formatCorrectAnswerDisplay(q)}
                                    </p>
                                  </div>
                                </div>
                                {(ans.autoGradedReason || q?.explanation) && (
                                  <p className="mt-1.5 text-[11px] text-slate-500">
                                    {ans.autoGradedReason ? `[자동채점] ${ans.autoGradedReason} · ` : ''}
                                    {q?.explanation}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
          )}
        </>
      )}
    </div>
  );
}
