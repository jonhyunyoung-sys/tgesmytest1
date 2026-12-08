import type {
  GameSummaryThemeId,
  IntegrityTelemetry,
  LeaderboardEntry,
  PvpAvatarId,
  PvpBattleEvent,
  PvpRoom,
  QuestionBankData,
  SavedHeroProfile,
  SavedRecord,
  StandardSummaryItem,
  Submission,
} from '../types';

const LOCAL_SUBMISSIONS_KEY = 'science_5_2_local_submissions_v1';
const LOCAL_LEADERBOARD_KEY = 'science_5_2_local_leaderboard_v1';

const ENG_MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/**
 * Google Sheets가 "5-1", "5-3" 같은 학반 문자열을 날짜(Date/ISO)로 자동 변환한 경우에도
 * 원래 학년-반("5-1", "5-3") 문자열로 복원합니다.
 */
export function normalizeClassName(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';

  const exactHyphen = s.match(/^(\d{1,2})\s*[-·]\s*(\d{1,2})$/);
  if (exactHyphen) return `${Number(exactHyphen[1])}-${Number(exactHyphen[2])}`;

  const koreanGradeClass = s.match(/^(\d{1,2})\s*학년\s*(\d{1,2})\s*반?$/);
  if (koreanGradeClass) return `${Number(koreanGradeClass[1])}-${Number(koreanGradeClass[2])}`;

  const singleClass = s.match(/^(\d{1,2})\s*반$/);
  if (singleClass) return `${Number(singleClass[1])}반`;

  // JS Date.prototype.toString(): "Fri May 01 2026 00:00:00 GMT+0900 (...)"
  const jsDate = s.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+\d{4}\b/i);
  if (jsDate) {
    const mon = ENG_MONTH_MAP[jsDate[1].toLowerCase()];
    const day = Number(jsDate[2]);
    if (mon && day >= 1 && day <= 31) return `${mon}-${day}`;
  }

  // ISO datetime string from JSON serialization of Sheets Date cells ("2026-04-30T15:00:00.000Z" -> KST 5-1)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      const kst = new Date(parsed.getTime() + 9 * 60 * 60 * 1000);
      return `${kst.getUTCMonth() + 1}-${kst.getUTCDate()}`;
    }
  }

  // Plain date string ("2026-05-01", "2026. 5. 1.", "2026/05/01")
  const ymd = s.match(/^\d{4}\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\.?$/);
  if (ymd) {
    return `${Number(ymd[1])}-${Number(ymd[2])}`;
  }

  // Korean month-day string ("5월 1일")
  const mdKo = s.match(/^(\d{1,2})\s*월\s*(\d{1,2})\s*일$/);
  if (mdKo) {
    return `${Number(mdKo[1])}-${Number(mdKo[2])}`;
  }

  return s;
}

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
    return parsed
      .map((item) => ({ ...item, className: normalizeClassName(item.className) }))
      .sort((a, b) => {
        if (b.rp !== a.rp) return b.rp - a.rp;
        if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
        return b.bossesDefeated - a.bossesDefeated;
      });
  } catch {
    return [];
  }
}

export function saveLocalLeaderboardEntry(entry: LeaderboardEntry): LeaderboardEntry[] {
  const cleanEntry: LeaderboardEntry = {
    ...entry,
    className: normalizeClassName(entry.className),
  };
  const list = loadLocalLeaderboard();
  const idx = list.findIndex(
    (item) =>
      normalizeClassName(item.className) === cleanEntry.className &&
      item.studentNumber.trim() === cleanEntry.studentNumber.trim()
  );
  if (idx >= 0) {
    if (cleanEntry.rp >= list[idx].rp) {
      list[idx] = cleanEntry;
    }
  } else {
    list.push(cleanEntry);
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
    className: normalizeClassName(rawSub.className),
    standardSummary: cleanSummary,
    integrity: rawSub.integrity ?? embedded,
  };
}

export function loadLocalSubmissions(): Submission[] {
  try {
    const raw = localStorage.getItem(LOCAL_SUBMISSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Submission[];
    return Array.isArray(parsed)
      ? parsed.map((s) => ({ ...s, className: normalizeClassName(s.className) }))
      : [];
  } catch {
    return [];
  }
}

export function saveLocalSubmission(submission: Submission): void {
  const cleanSub: Submission = {
    ...submission,
    className: normalizeClassName(submission.className),
  };
  const existing = loadLocalSubmissions();
  const idx = existing.findIndex((s) => s.submissionId === cleanSub.submissionId);
  if (idx >= 0) {
    existing[idx] = cleanSub;
  } else {
    existing.unshift(cleanSub);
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

function isUnsupportedError(err?: string): boolean {
  return Boolean(err && err.includes('알 수 없는 요청'));
}

function mergeLeaderboardEntries(
  serverEntries: LeaderboardEntry[],
  localFallback: LeaderboardEntry[]
): LeaderboardEntry[] {
  const mergedMap = new Map<string, LeaderboardEntry>();
  for (const item of serverEntries) {
    mergedMap.set(`${item.className.trim()}-${item.studentNumber.trim()}`, item);
  }
  for (const item of localFallback) {
    const k = `${item.className.trim()}-${item.studentNumber.trim()}`;
    const existing = mergedMap.get(k);
    if (!existing) {
      mergedMap.set(k, item);
    } else if (existing.isLive) {
      if (item.rp > existing.rp) {
        mergedMap.set(k, { ...existing, rp: item.rp });
      }
    } else if (item.rp > existing.rp) {
      mergedMap.set(k, item);
    }
  }
  return Array.from(mergedMap.values()).sort((a, b) => {
    if (b.rp !== a.rp) return b.rp - a.rp;
    if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
    return b.bossesDefeated - a.bossesDefeated;
  });
}

export async function fetchLeaderboardFromSheets(
  scriptUrl: string,
  accessCode: string
): Promise<{
  ok: boolean;
  entries: LeaderboardEntry[];
  liveCount?: number;
  serverTimeMs?: number;
  source: 'sheets' | 'local';
  unsupported?: boolean;
  error?: string;
}> {
  const localFallback = loadLocalLeaderboard();

  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: true, entries: localFallback, liveCount: 0, source: 'local' };
  }

  try {
    const url = new URL(scriptUrl.trim());
    url.searchParams.set('action', 'leaderboard');
    url.searchParams.set('accessCode', accessCode.trim());

    const res = await fetch(url.toString(), { method: 'GET' });
    const data = (await res.json()) as {
      ok: boolean;
      entries?: LeaderboardEntry[];
      liveCount?: number;
      serverTimeMs?: number;
      error?: string;
    };

    if (!data.ok && isUnsupportedError(data.error)) {
      return {
        ok: true,
        entries: localFallback,
        liveCount: 0,
        source: 'local',
        unsupported: true,
      };
    }

    if (!data.ok) {
      return {
        ok: false,
        entries: localFallback,
        liveCount: 0,
        source: 'local',
        error: data.error || '리더보드를 불러오지 못했습니다.',
      };
    }

    const serverEntries = (Array.isArray(data.entries) ? data.entries : []).map((entry) => ({
      ...entry,
      className: normalizeClassName(entry.className),
    }));
    const merged = mergeLeaderboardEntries(serverEntries, localFallback);

    return {
      ok: true,
      entries: merged,
      liveCount: typeof data.liveCount === 'number' ? data.liveCount : merged.filter((e) => e.isLive).length,
      serverTimeMs: data.serverTimeMs,
      source: 'sheets',
    };
  } catch {
    return {
      ok: true,
      entries: localFallback,
      liveCount: 0,
      source: 'local',
    };
  }
}

export async function sendLiveHeartbeat(
  scriptUrl: string,
  accessCode: string,
  payload: {
    className: string;
    studentNumber: string;
    studentName: string;
    themeId: GameSummaryThemeId;
    rp: number;
    maxCombo: number;
    bossesDefeated: number;
    rankGrade: 'S' | 'A' | 'B' | 'C';
    progressCurrent: number;
    progressTotal: number;
    liveStatus?: 'playing' | 'finished';
  }
): Promise<{
  ok: boolean;
  entries: LeaderboardEntry[];
  liveCount: number;
  source: 'sheets' | 'local';
  unsupported?: boolean;
}> {
  const nowStr = new Date().toLocaleTimeString('ko-KR');
  const localUpdated = saveLocalLeaderboardEntry({
    submissionId: `LIVE-${payload.className}-${payload.studentNumber}`,
    updatedAt: nowStr,
    className: payload.className,
    studentNumber: payload.studentNumber,
    displayName: maskDisplayName(payload.studentName),
    rp: Math.max(0, Math.round(payload.rp)),
    maxCombo: Math.max(0, Math.round(payload.maxCombo)),
    bossesDefeated: Math.max(0, Math.round(payload.bossesDefeated)),
    themeId: payload.themeId,
    rankGrade: payload.rankGrade,
    focusRate: 100,
    isLive: true,
    progressCurrent: payload.progressCurrent,
    progressTotal: payload.progressTotal,
    liveStatus: payload.liveStatus ?? 'playing',
    lastSeenMs: Date.now(),
  });

  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: true, entries: localUpdated, liveCount: 1, source: 'local' };
  }

  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'live_heartbeat',
        accessCode: accessCode.trim(),
        ...payload,
      }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      entries?: LeaderboardEntry[];
      liveCount?: number;
      error?: string;
    };
    if (!data.ok && isUnsupportedError(data.error)) {
      return { ok: true, entries: localUpdated, liveCount: 1, source: 'local', unsupported: true };
    }
    if (!data.ok) {
      return { ok: false, entries: localUpdated, liveCount: 1, source: 'local' };
    }
    const serverEntries = Array.isArray(data.entries) ? data.entries : [];
    const merged = mergeLeaderboardEntries(serverEntries, localUpdated);
    return {
      ok: true,
      entries: merged,
      liveCount: typeof data.liveCount === 'number' ? data.liveCount : merged.filter((e) => e.isLive).length,
      source: 'sheets',
    };
  } catch {
    return { ok: true, entries: localUpdated, liveCount: 1, source: 'local' };
  }
}

export async function fetchPvpRooms(
  scriptUrl: string,
  accessCode: string,
  className?: string
): Promise<{ ok: boolean; rooms: PvpRoom[]; unsupported?: boolean; error?: string }> {
  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: false, rooms: [], unsupported: true, error: 'Google Apps Script URL이 필요합니다.' };
  }
  try {
    const url = new URL(scriptUrl.trim());
    url.searchParams.set('action', 'pvp_list');
    url.searchParams.set('accessCode', accessCode.trim());
    if (className?.trim()) url.searchParams.set('className', className.trim());

    const res = await fetch(url.toString(), { method: 'GET' });
    const data = (await res.json()) as {
      ok: boolean;
      rooms?: PvpRoom[];
      error?: string;
    };
    if (!data.ok && isUnsupportedError(data.error)) {
      return { ok: false, rooms: [], unsupported: true, error: data.error };
    }
    return {
      ok: Boolean(data.ok),
      rooms: Array.isArray(data.rooms) ? data.rooms : [],
      error: data.error,
    };
  } catch (err) {
    return { ok: false, rooms: [], error: String(err) };
  }
}

export async function createPvpRoom(
  scriptUrl: string,
  accessCode: string,
  payload: {
    className: string;
    studentNumber: string;
    studentName: string;
    avatarId: PvpAvatarId;
    presetId: string;
    questionIds: string[];
  }
): Promise<{ ok: boolean; room?: PvpRoom; unsupported?: boolean; error?: string }> {
  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: false, unsupported: true, error: 'Apps Script 연결이 필요합니다.' };
  }
  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'pvp_create',
        accessCode: accessCode.trim(),
        ...payload,
      }),
    });
    const data = (await res.json()) as { ok: boolean; room?: PvpRoom; error?: string };
    if (!data.ok && isUnsupportedError(data.error)) {
      return { ok: false, unsupported: true, error: data.error };
    }
    return data;
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

export async function joinPvpRoom(
  scriptUrl: string,
  accessCode: string,
  payload: {
    roomCode: string;
    className: string;
    studentNumber: string;
    studentName: string;
    avatarId: PvpAvatarId;
  }
): Promise<{ ok: boolean; room?: PvpRoom; unsupported?: boolean; error?: string }> {
  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: false, unsupported: true, error: 'Apps Script 연결이 필요합니다.' };
  }
  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'pvp_join',
        accessCode: accessCode.trim(),
        ...payload,
      }),
    });
    const data = (await res.json()) as { ok: boolean; room?: PvpRoom; error?: string };
    if (!data.ok && isUnsupportedError(data.error)) {
      return { ok: false, unsupported: true, error: data.error };
    }
    return data;
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

export async function fetchPvpRoomState(
  scriptUrl: string,
  accessCode: string,
  roomCode: string
): Promise<{ ok: boolean; room?: PvpRoom; notFound?: boolean; unsupported?: boolean; error?: string }> {
  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: false, unsupported: true, error: 'Apps Script 연결이 필요합니다.' };
  }
  try {
    const url = new URL(scriptUrl.trim());
    url.searchParams.set('action', 'pvp_state');
    url.searchParams.set('accessCode', accessCode.trim());
    url.searchParams.set('roomCode', roomCode.trim());

    const res = await fetch(url.toString(), { method: 'GET' });
    const data = (await res.json()) as {
      ok: boolean;
      room?: PvpRoom;
      notFound?: boolean;
      error?: string;
    };
    if (!data.ok && isUnsupportedError(data.error)) {
      return { ok: false, unsupported: true, error: data.error };
    }
    return data;
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

export async function sendPvpAction(
  scriptUrl: string,
  accessCode: string,
  payload: {
    roomCode: string;
    side: 'host' | 'guest';
    kind: PvpBattleEvent['kind'];
    isCorrect?: boolean;
    damage?: number;
    shieldGain?: number;
    healGain?: number;
    selfDamage?: number;
    energyGain?: number;
    scoreDelta?: number;
    text: string;
  }
): Promise<{ ok: boolean; room?: PvpRoom; unsupported?: boolean; error?: string }> {
  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: false, unsupported: true, error: 'Apps Script 연결이 필요합니다.' };
  }
  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'pvp_action',
        accessCode: accessCode.trim(),
        ...payload,
      }),
    });
    const data = (await res.json()) as { ok: boolean; room?: PvpRoom; error?: string };
    if (!data.ok && isUnsupportedError(data.error)) {
      return { ok: false, unsupported: true, error: data.error };
    }
    return data;
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

const LOCAL_SAVED_HEROES_KEY = 'science_5_2_saved_heroes_v1';

export function buildCharacterKey(grade: number, classNumber: number, studentNumber: number): string {
  return `${Math.round(grade)}-${Math.round(classNumber)}-${Math.round(studentNumber)}`;
}

export function parseClassToGradeAndRoom(className: string): { grade: number; classNumber: number } {
  const normalized = normalizeClassName(className);
  const m = normalized.match(/(\d+)\D+(\d+)/);
  if (m) {
    return {
      grade: Math.max(1, Math.min(6, Number(m[1]) || 5)),
      classNumber: Math.max(1, Math.min(20, Number(m[2]) || 1)),
    };
  }
  return { grade: 5, classNumber: 1 };
}

function hashPinLocal(charKey: string, pin4: string): string {
  const input = `SCI52_HERO_${charKey.trim()}_${pin4.trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

interface LocalHeroRecord {
  pinHash: string;
  profile: SavedHeroProfile;
}

function loadLocalHeroMap(): Record<string, LocalHeroRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_SAVED_HEROES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalHeroRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveHeroCharacter(
  scriptUrl: string,
  accessCode: string,
  pin4: string,
  profile: SavedHeroProfile
): Promise<{
  ok: boolean;
  source: 'sheets' | 'local';
  savedAt?: string;
  unsupported?: boolean;
  error?: string;
}> {
  if (!/^\d{4}$/.test(pin4.trim())) {
    return { ok: false, source: 'local', error: '비밀번호는 숫자 4자리로 입력해 주세요.' };
  }

  const savedAt = new Date().toLocaleString('ko-KR');
  const nextProfile: SavedHeroProfile = {
    ...profile,
    displayName: maskDisplayName(profile.displayName),
    savedAt,
  };

  try {
    const map = loadLocalHeroMap();
    map[profile.characterKey] = {
      pinHash: hashPinLocal(profile.characterKey, pin4),
      profile: nextProfile,
    };
    localStorage.setItem(LOCAL_SAVED_HEROES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }

  if (!scriptUrl.trim() || !accessCode.trim()) {
    return { ok: true, source: 'local', savedAt };
  }

  try {
    const res = await fetch(scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'save_character',
        accessCode: accessCode.trim(),
        characterKey: profile.characterKey,
        pin: pin4.trim(),
        character: nextProfile,
      }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      savedAt?: string;
      error?: string;
    };
    if (!data.ok && isUnsupportedError(data.error)) {
      return { ok: true, source: 'local', savedAt, unsupported: true };
    }
    if (!data.ok) {
      return { ok: true, source: 'local', savedAt, error: data.error };
    }
    return { ok: true, source: 'sheets', savedAt: data.savedAt || savedAt };
  } catch {
    return { ok: true, source: 'local', savedAt };
  }
}

export async function loadHeroCharacter(
  scriptUrl: string,
  accessCode: string,
  params: { grade: number; classNumber: number; studentNumber: number; pin4: string }
): Promise<{
  ok: boolean;
  character?: SavedHeroProfile;
  source?: 'sheets' | 'local';
  invalidPin?: boolean;
  notFound?: boolean;
  error?: string;
}> {
  if (!/^\d{4}$/.test(params.pin4.trim())) {
    return { ok: false, error: '비밀번호 4자리 숫자를 입력해 주세요.' };
  }
  const charKey = buildCharacterKey(params.grade, params.classNumber, params.studentNumber);

  if (scriptUrl.trim() && accessCode.trim()) {
    try {
      const res = await fetch(scriptUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'load_character',
          accessCode: accessCode.trim(),
          characterKey: charKey,
          pin: params.pin4.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        character?: SavedHeroProfile;
        invalidPin?: boolean;
        notFound?: boolean;
        error?: string;
      };
      if (data.ok && data.character) {
        return { ok: true, character: data.character, source: 'sheets' };
      }
      if (data.invalidPin) {
        return {
          ok: false,
          invalidPin: true,
          error: data.error || '비밀번호 4자리가 일치하지 않습니다.',
        };
      }
      if (data.error && !isUnsupportedError(data.error) && !data.notFound) {
        return { ok: false, error: data.error };
      }
    } catch {
      // fall back to localStorage
    }
  }

  const localMap = loadLocalHeroMap();
  const entry = localMap[charKey];
  if (!entry) {
    return {
      ok: false,
      notFound: true,
      error: '저장된 캐릭터가 없습니다. 먼저 게임을 클리어하고 캐릭터를 저장해 보세요!',
    };
  }
  if (entry.pinHash !== hashPinLocal(charKey, params.pin4)) {
    return {
      ok: false,
      invalidPin: true,
      error: '비밀번호 4자리가 일치하지 않습니다.',
    };
  }
  return { ok: true, character: entry.profile, source: 'local' };
}
