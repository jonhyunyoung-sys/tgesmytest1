import type {
  IntegrityTelemetry,
  LeaderboardEntry,
  QuestionBankData,
  SavedRecord,
  StandardSummaryItem,
  Submission,
} from '../types';

const LOCAL_SUBMISSIONS_KEY = 'science_5_2_local_submissions_v1';
const LOCAL_LEADERBOARD_KEY = 'science_5_2_local_leaderboard_v1';

export function maskDisplayName(rawName: string): string {
  const s = rawName.trim();
  if (!s) return '탐구대원';
  if (s.length === 1) return s;
  if (s.length === 2) return `${s[0]}○`;
  return `${s[0]}${'○'.repeat(s.length - 2)}${s[s.length - 1]}`;
}

export function loadLocalLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => {
      if (b.rp !== a.rp) return b.rp - a.rp;
      if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
      return b.bossesDefeated - a.bossesDefeated;
    });
  } catch {
    return [];
  }
}

export function saveLocalLeaderboardEntry(entry: LeaderboardEntry): LeaderboardEntry[] {
  const list = loadLocalLeaderboard();
  const idx = list.findIndex(
    (item) =>
      item.className.trim() === entry.className.trim() &&
      item.studentNumber.trim() === entry.studentNumber.trim()
  );
  if (idx >= 0) {
    if (entry.rp >= list[idx].rp) {
      list[idx] = entry;
    }
  } else {
    list.push(entry);
  }
  list.sort((a, b) => {
    if (b.rp !== a.rp) return b.rp - a.rp;
    if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
    return b.bossesDefeated - a.bossesDefeated;
  });
  localStorage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(list));
  return list;
}

function packStandardSummaryWithIntegrity(
  standardSummary: Record<string, StandardSummaryItem>,
  integrity?: IntegrityTelemetry
): Record<string, unknown> {
  if (!integrity) return { ...standardSummary };
  return {
    ...standardSummary,
    __integrity: integrity,
  };
}

function unpackSubmissionIntegrity(rawSub: Submission): Submission {
  const rawSummary = (rawSub.standardSummary || {}) as Record<string, unknown>;
  const embedded = rawSummary.__integrity as IntegrityTelemetry | undefined;
  const cleanSummary: Record<string, StandardSummaryItem> = {};
  for (const [k, v] of Object.entries(rawSummary)) {
    if (k === '__integrity') continue;
    cleanSummary[k] = v as StandardSummaryItem;
  }
  return {
    ...rawSub,
    standardSummary: cleanSummary,
    integrity: rawSub.integrity ?? embedded,
  };
}

export function loadLocalSubmissions(): Submission[] {
  try {
    const raw = localStorage.getItem(LOCAL_SUBMISSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Submission[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalSubmission(submission: Submission): void {
  const existing = loadLocalSubmissions();
  const idx = existing.findIndex((s) => s.submissionId === submission.submissionId);
  if (idx >= 0) {
    existing[idx] = submission;
  } else {
    existing.unshift(submission);
  }
  localStorage.setItem(LOCAL_SUBMISSIONS_KEY, JSON.stringify(existing));
}

export function updateLocalSubmissionRecord(
  submissionId: string,
  record: SavedRecord
): void {
  const existing = loadLocalSubmissions();
  const idx = existing.findIndex((s) => s.submissionId === submissionId);
  if (idx >= 0) {
    existing[idx] = { ...existing[idx], record };
    localStorage.setItem(LOCAL_SUBMISSIONS_KEY, JSON.stringify(existing));
  }
}

export async function submitExamToSheets(
  scriptUrl: string,
  submission: Submission
): Promise<{ ok: boolean; submissionId?: string; submittedAt?: string; error?: string }> {
  // Always back up locally first
  saveLocalSubmission({ ...submission, source: 'local' });
  if (submission.gameSummary) {
    saveLocalLeaderboardEntry({
      submissionId: submission.submissionId,
      updatedAt: submission.submittedAt,
      className: submission.className,
      studentNumber: submission.studentNumber,
      displayName: maskDisplayName(submission.studentName),
      rp: submission.gameSummary.rp,
      maxCombo: submission.gameSummary.maxCombo,
      bossesDefeated: submission.gameSummary.bossesDefeated,
      themeId: submission.gameSummary.themeId,
      rankGrade: submission.gameSummary.rankGrade,
      focusRate: submission.gameSummary.focusRate,
    });
  }

  if (!scriptUrl.trim()) {
    return {
      ok: true,
      submissionId: submission.submissionId,
      submittedAt: submission.submittedAt,
    };
  }

  try {
    // Use text/plain to avoid CORS preflight failures with Google Apps Script Web Apps
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'submit',
        ...submission,
        standardSummary: packStandardSummaryWithIntegrity(
          submission.standardSummary,
          submission.integrity
        ),
      }),
    });

    const data = (await res.json()) as {
      ok: boolean;
      submissionId?: string;
      submittedAt?: string;
      error?: string;
    };
    return data;
  } catch (err) {
    return {
      ok: false,
      error: `Google Sheets 전송 실패(로컬에는 백업됨): ${String(err)}`,
    };
  }
}

export async function fetchSubmissionsFromSheets(
  scriptUrl: string,
  teacherPin: string
): Promise<{ ok: boolean; submissions?: Submission[]; error?: string }> {
  if (!scriptUrl.trim()) {
    return { ok: false, error: 'Google Apps Script 웹 앱 URL이 설정되지 않았습니다.' };
  }

  try {
    const url = new URL(scriptUrl.trim());
    url.searchParams.set('action', 'list');
    url.searchParams.set('teacherPin', teacherPin.trim());

    const res = await fetch(url.toString(), { method: 'GET' });
    const data = (await res.json()) as {
      ok: boolean;
      submissions?: Submission[];
      error?: string;
    };

    if (!data.ok) {
      return { ok: false, error: data.error || '결과를 불러오지 못했습니다.' };
    }

    const withSource = (data.submissions ?? []).map((s) => ({
      ...unpackSubmissionIntegrity(s),
      source: 'sheets' as const,
    }));
    return { ok: true, submissions: withSource };
  } catch (err) {
    return { ok: false, error: `Google Sheets 연결 오류: ${String(err)}` };
  }
}

export async function saveRecordToSheets(
  scriptUrl: string,
  teacherPin: string,
  submission: Submission,
  recordText: string,
  generationMethod: SavedRecord['generationMethod'],
  reviewStatus: SavedRecord['reviewStatus'] = 'draft'
): Promise<{ ok: boolean; updatedAt?: string; error?: string }> {
  const now = new Date().toLocaleString('ko-KR');
  updateLocalSubmissionRecord(submission.submissionId, {
    updatedAt: now,
    recordText,
    generationMethod,
    reviewStatus,
  });

  if (!scriptUrl.trim()) {
    return { ok: true, updatedAt: now };
  }

  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'save_record',
        teacherPin: teacherPin.trim(),
        submissionId: submission.submissionId,
        className: submission.className,
        studentNumber: submission.studentNumber,
        studentName: submission.studentName,
        achievementLevel: submission.achievementLevel,
        recordText,
        generationMethod: `${generationMethod}/${reviewStatus}`,
      }),
    });
    return (await res.json()) as { ok: boolean; updatedAt?: string; error?: string };
  } catch (err) {
    return { ok: false, error: `Google Sheets 저장 실패: ${String(err)}` };
  }
}

export async function updateScoreInSheets(
  scriptUrl: string,
  teacherPin: string,
  submission: Submission
): Promise<{ ok: boolean; error?: string }> {
  saveLocalSubmission(submission);

  if (!scriptUrl.trim()) {
    return { ok: true };
  }

  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'update_score',
        teacherPin: teacherPin.trim(),
        submissionId: submission.submissionId,
        totalScore: submission.totalScore,
        maxScore: submission.maxScore,
        percentage: submission.percentage,
        achievementLevel: submission.achievementLevel,
        unitScores: submission.unitScores,
        standardSummary: packStandardSummaryWithIntegrity(
          submission.standardSummary,
          submission.integrity
        ),
        answers: submission.answers,
        gradingStatus: submission.gradingStatus,
      }),
    });
    return (await res.json()) as { ok: boolean; error?: string };
  } catch (err) {
    return { ok: false, error: `점수 반영 실패: ${String(err)}` };
  }
}

export async function fetchExamBankFromSheets(
  scriptUrl: string,
  accessCode: string
): Promise<{
  ok: boolean;
  verified?: boolean;
  invalidCode?: boolean;
  unsupported?: boolean;
  hasPrivateBank?: boolean;
  bank?: QuestionBankData | null;
  error?: string;
}> {
  if (!scriptUrl.trim()) {
    return { ok: false, unsupported: true, error: 'Apps Script URL 미설정' };
  }

  try {
    const url = new URL(scriptUrl.trim());
    url.searchParams.set('action', 'get_exam');
    url.searchParams.set('accessCode', accessCode.trim());

    const res = await fetch(url.toString(), { method: 'GET' });
    const data = (await res.json()) as {
      ok: boolean;
      verified?: boolean;
      invalidCode?: boolean;
      hasPrivateBank?: boolean;
      bank?: QuestionBankData | null;
      error?: string;
    };

    if (!data.ok && data.error && data.error.includes('알 수 없는 요청')) {
      return { ok: false, unsupported: true, error: data.error };
    }
    return data;
  } catch (err) {
    return {
      ok: false,
      unsupported: true,
      error: `서버 입장 코드 확인 중 연결 오류: ${String(err)}`,
    };
  }
}

export async function setAccessCodeInSheets(
  scriptUrl: string,
  teacherPin: string,
  accessCode: string
): Promise<{ ok: boolean; accessCode?: string; updatedAt?: string; unsupported?: boolean; error?: string }> {
  if (!scriptUrl.trim()) {
    return { ok: false, error: 'Google Apps Script 웹 앱 URL이 설정되지 않았습니다.' };
  }

  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'set_access_code',
        teacherPin: teacherPin.trim(),
        accessCode: accessCode.trim(),
      }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      accessCode?: string;
      updatedAt?: string;
      error?: string;
    };
    if (!data.ok && data.error && data.error.includes('알 수 없는 요청')) {
      return {
        ok: false,
        unsupported: true,
        error: 'Apps Script가 구버전입니다. Code.gs 최신 코드를 붙여넣고 새 버전으로 배포해 주세요.',
      };
    }
    return data;
  } catch (err) {
    return { ok: false, error: `입장 코드 시트 적용 실패: ${String(err)}` };
  }
}

export async function uploadQuestionBankToSheets(
  scriptUrl: string,
  teacherPin: string,
  bank: QuestionBankData
): Promise<{
  ok: boolean;
  totalQuestions?: number;
  chunkCount?: number;
  updatedAt?: string;
  unsupported?: boolean;
  error?: string;
}> {
  if (!scriptUrl.trim()) {
    return { ok: false, error: 'Google Apps Script 웹 앱 URL이 설정되지 않았습니다.' };
  }

  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'upload_bank',
        teacherPin: teacherPin.trim(),
        totalQuestions: bank.questions.length,
        bankJson: JSON.stringify(bank),
      }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      totalQuestions?: number;
      chunkCount?: number;
      updatedAt?: string;
      error?: string;
    };
    if (!data.ok && data.error && data.error.includes('알 수 없는 요청')) {
      return {
        ok: false,
        unsupported: true,
        error: 'Apps Script가 구버전입니다. Code.gs 최신 코드를 붙여넣고 새 버전으로 배포해 주세요.',
      };
    }
    return data;
  } catch (err) {
    return { ok: false, error: `문항 은행 시트 업로드 실패: ${String(err)}` };
  }
}

export async function fetchLeaderboardFromSheets(
  scriptUrl: string,
  accessCode: string
): Promise<{
  ok: boolean;
  entries: LeaderboardEntry[];
  source: 'sheets' | 'local';
  unsupported?: boolean;
  error?: string;
}> {
  const localFallback = loadLocalLeaderboard();

  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: true, entries: localFallback, source: 'local' };
  }

  try {
    const url = new URL(scriptUrl.trim());
    url.searchParams.set('action', 'leaderboard');
    url.searchParams.set('accessCode', accessCode.trim());

    const res = await fetch(url.toString(), { method: 'GET' });
    const data = (await res.json()) as {
      ok: boolean;
      entries?: LeaderboardEntry[];
      error?: string;
    };

    if (!data.ok && data.error && data.error.includes('알 수 없는 요청')) {
      return {
        ok: true,
        entries: localFallback,
        source: 'local',
        unsupported: true,
      };
    }

    if (!data.ok) {
      return {
        ok: false,
        entries: localFallback,
        source: 'local',
        error: data.error || '리더보드를 불러오지 못했습니다.',
      };
    }

    // Merge server entries with any brand-new local entry not yet reflected
    const serverEntries = Array.isArray(data.entries) ? data.entries : [];
    const mergedMap = new Map<string, LeaderboardEntry>();
    for (const item of serverEntries) {
      mergedMap.set(`${item.className}-${item.studentNumber}`, item);
    }
    for (const item of localFallback) {
      const k = `${item.className}-${item.studentNumber}`;
      const existing = mergedMap.get(k);
      if (!existing || item.rp > existing.rp) {
        mergedMap.set(k, item);
      }
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) => {
      if (b.rp !== a.rp) return b.rp - a.rp;
      if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
      return b.bossesDefeated - a.bossesDefeated;
    });

    return { ok: true, entries: merged, source: 'sheets' };
  } catch {
    return {
      ok: true,
      entries: localFallback,
      source: 'local',
    };
  }
}
