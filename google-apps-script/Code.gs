/**
 * 5학년 2학기 과학 교과 평가 웹앱 - Google Apps Script 백엔드 (v3.2)
 *
 * 역할:
 * 1. 학생 시험 제출 저장 (POST action: "submit") + 게임 모드 시 리더보드 자동 기록
 * 2. 교사용 전체 응시 결과 조회 (GET action: "list", teacherPin 필요)
 * 3. 교사용 교과학습발달사항 저장/업데이트 (POST action: "save_record", teacherPin 필요)
 * 4. 교사용 서술형 수동 채점 점수 반영 (POST action: "update_score", teacherPin 필요)
 * 5. [v2.0] 수업 입장 코드 검증 & 비공개 문항은행 로딩 (GET action: "get_exam", accessCode 필요)
 * 6. [v2.0] 수업 입장 코드 실시간 변경 (POST action: "set_access_code", teacherPin 필요)
 * 7. [v2.0] 비공개 문항은행 시트 업로드/청크 분할 저장 (POST action: "upload_bank", teacherPin 필요)
 * 8. [v3.0] 실시간 라이브 리더보드 (GET "leaderboard", POST "live_heartbeat")
 * 9. [v3.0] 학생 1:1 실시간 PvP 대전 (GET "pvp_list" / "pvp_state", POST "pvp_create" / "pvp_join" / "pvp_action")
 * 10. [v3.1] 클리어 캐릭터 저장/불러오기 (POST "save_character" / "load_character" · 학년+반+번호+4자리 비밀번호)
 *
 * 보안 설정:
 * 아래 TEACHER_PIN 값을 교사 대시보드 연동 설정의 '교사 PIN'과 동일하게 맞춘 뒤 배포하세요.
 */

const TEACHER_PIN = '5200'; // 교사 대시보드 연동 설정의 교사 PIN과 동일하게 맞추세요!
const DEFAULT_ACCESS_CODE = '5201'; // 초기 수업 입장 코드 (교사 QR 배포 모달에서 언제든 변경 가능)
const BANK_CHUNK_SIZE = 40000; // Google Sheets 셀당 최대 50,000자 제한 안전 마진

const SHEET_SUBMISSIONS = '응시결과';
const SHEET_RECORDS = '교과학습발달사항';
const SHEET_SETTINGS = '설정';
const SHEET_BANK = '문항은행';
const SHEET_LEADERBOARD = '리더보드';
const SHEET_CHARACTERS = '캐릭터저장소';

const CACHE_TTL_SECONDS = 21600; // 6시간
const LIVE_PRUNE_MS = 900000; // 15분 미활동 시 캐시 정리
const LIVE_ACTIVE_WINDOW_MS = 90000; // 90초 이내 하트비트를 실시간 접속자로 표시
const CACHE_LIVE_PLAYERS = 'LIVE_PLAYERS_V3';
const CACHE_PVP_INDEX = 'PVP_ROOMS_INDEX_V3';
const CACHE_PVP_PREFIX = 'PVP_ROOM_V3_';

function normalizeCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function isValidTeacherPin(pin) {
  return String(pin || '').trim() === String(TEACHER_PIN).trim();
}

function getOrCreateSheet(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSubmissionsSheet() {
  return getOrCreateSheet(SHEET_SUBMISSIONS, [
    '제출ID',
    '제출시각',
    '학반',
    '번호',
    '이름',
    '총점',
    '만점',
    '정답률(%)',
    '성취수준',
    '1단원점수',
    '2단원점수',
    '3단원점수',
    '성취기준요약JSON',
    '문항별응답JSON',
    '채점상태',
  ]);
}

function getRecordsSheet() {
  return getOrCreateSheet(SHEET_RECORDS, [
    '제출ID',
    '업데이트시각',
    '학반',
    '번호',
    '이름',
    '성취수준',
    '교과학습발달사항',
    '생성방식',
  ]);
}

function getSettingsSheet() {
  const sheet = getOrCreateSheet(SHEET_SETTINGS, ['키', '값', '업데이트시각']);
  const rows = sheet.getDataRange().getValues();
  let hasCode = false;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === 'accessCode') {
      hasCode = true;
      break;
    }
  }
  if (!hasCode) {
    const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    sheet.appendRow(['accessCode', DEFAULT_ACCESS_CODE, now]);
  }
  return sheet;
}

function getBankSheet() {
  return getOrCreateSheet(SHEET_BANK, ['청크번호', '데이터JSON', '업데이트시각']);
}

function getCharactersSheet() {
  return getOrCreateSheet(SHEET_CHARACTERS, [
    '캐릭터키',
    '업데이트시각',
    '학반',
    '번호',
    '표시이름',
    '비밀번호해시',
    '캐릭터JSON',
  ]);
}

function normalizeClassNameValue(raw) {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return Utilities.formatDate(raw, 'Asia/Seoul', 'M-d');
  }
  const s = String(raw || '').trim();
  if (!s) return '';
  const exact = s.match(/^(\d{1,2})\s*[-·]\s*(\d{1,2})$/);
  if (exact) return Number(exact[1]) + '-' + Number(exact[2]);
  const ko = s.match(/^(\d{1,2})\s*학년\s*(\d{1,2})\s*반?$/);
  if (ko) return Number(ko[1]) + '-' + Number(ko[2]);
  const jsDate = s.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+\d{4}\b/i);
  if (jsDate) {
    const monMap = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    const mon = monMap[jsDate[1].toLowerCase()];
    if (mon) return mon + '-' + Number(jsDate[2]);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) return Utilities.formatDate(d, 'Asia/Seoul', 'M-d');
  }
  const ymd = s.match(/^\d{4}\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\.?$/);
  if (ymd) return Number(ymd[1]) + '-' + Number(ymd[2]);
  return s;
}

function parseClassSortKey(cls) {
  const s = normalizeClassNameValue(cls);
  const m = s.match(/(\d+)\D+(\d+)/);
  if (m) return [Number(m[1]), Number(m[2])];
  const n = Number(s.replace(/\D/g, ''));
  return [5, isNaN(n) || n <= 0 ? 999 : n];
}

function compareSubmissionRows(a, b) {
  const ka = parseClassSortKey(a.className);
  const kb = parseClassSortKey(b.className);
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1] - kb[1];
  const clsCmp = String(a.className || '').localeCompare(String(b.className || ''));
  if (clsCmp !== 0) return clsCmp;
  const na = Number(a.studentNumber) || 999;
  const nb = Number(b.studentNumber) || 999;
  if (na !== nb) return na - nb;
  return String(a.studentName || '').localeCompare(String(b.studentName || ''));
}

function buildBankQuestionMap() {
  const map = {};
  try {
    const bank = readPrivateBankFromSheet();
    if (bank && Array.isArray(bank.questions)) {
      for (let i = 0; i < bank.questions.length; i++) {
        const q = bank.questions[i];
        if (q && q.id) map[q.id] = q;
      }
    }
  } catch (err) {}
  return map;
}

function formatWrongSummaryFromAnswers(answers, bankMap) {
  const circled = ['①', '②', '③', '④', '⑤'];
  const wrongParts = [];
  for (let i = 0; i < answers.length; i++) {
    const ans = answers[i];
    if (!ans) continue;
    const isWrong =
      ans.type === 'descriptive'
        ? Number(ans.earnedPoints || 0) < Number(ans.maxPoints || 0)
        : ans.isCorrect === false;
    if (!isWrong) continue;

    const q = bankMap[ans.questionId];
    let studentTxt = '미응답';
    const rawResp = ans.studentResponse;
    if (
      q &&
      (q.type === 'multiple_choice' || q.type === 'true_false') &&
      rawResp !== null &&
      rawResp !== undefined &&
      rawResp !== ''
    ) {
      const cIdx = Number(rawResp);
      if (!isNaN(cIdx) && q.choices && q.choices[cIdx] !== undefined) {
        studentTxt =
          q.type === 'multiple_choice'
            ? (circled[cIdx] || cIdx + 1 + '번') + ' ' + q.choices[cIdx]
            : q.choices[cIdx];
      } else {
        studentTxt = String(rawResp);
      }
    } else if (rawResp !== null && rawResp !== undefined && String(rawResp).trim() !== '') {
      studentTxt = String(rawResp).trim();
    }

    let correctTxt = '';
    if (q) {
      if (q.type === 'multiple_choice' && typeof q.answer === 'number' && q.choices && q.choices[q.answer]) {
        correctTxt = (circled[q.answer] || q.answer + 1 + '번') + ' ' + q.choices[q.answer];
      } else if (q.type === 'true_false' && typeof q.answer === 'number' && q.choices && q.choices[q.answer]) {
        correctTxt = q.choices[q.answer];
      } else if (q.type === 'short_answer' && q.acceptedAnswers && q.acceptedAnswers.length > 0) {
        correctTxt = q.acceptedAnswers[0];
      } else if (q.rubric && q.rubric.keywords && q.rubric.keywords.length > 0) {
        correctTxt = q.rubric.keywords.join(', ');
      }
    }

    const promptHead = q && q.prompt ? '[' + String(q.prompt).replace(/\s+/g, ' ').slice(0, 24) + '…] ' : '';
    wrongParts.push(
      ans.questionId +
        ' ' +
        promptHead +
        '(학생:' +
        studentTxt +
        (correctTxt ? ' / 정답:' + correctTxt : '') +
        ')'
    );
  }
  return {
    wrongCount: wrongParts.length,
    summaryText: wrongParts.length === 0 ? '없음(만점)' : wrongParts.join(' | '),
  };
}

function sanitizeSheetTabName(raw) {
  return String(raw || '미지정')
    .replace(/[\[\]\*\?\/\\:]/g, '_')
    .trim()
    .slice(0, 30);
}

function writeSortedGradeSheet(sheetName, headers, rowValues) {
  const sheet = getOrCreateSheet(sheetName, headers);
  sheet.clearContents();
  sheet.appendRow(headers);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.setFrozenRows(1);
  if (rowValues.length > 0) {
    sheet.getRange(2, 1, rowValues.length, 1).setNumberFormat('@');
    sheet.getRange(2, 1, rowValues.length, headers.length).setValues(rowValues);
  }
}

function rebuildClassGradeSheets() {
  const subSheet = getSubmissionsSheet();
  const rawRows = subSheet.getDataRange().getValues();
  if (rawRows.length <= 1) return;

  const bankMap = buildBankQuestionMap();
  const parsed = [];
  for (let i = 1; i < rawRows.length; i++) {
    const r = rawRows[i];
    if (!r[0]) continue;
    let answers = [];
    try {
      answers = JSON.parse(r[13] || '[]');
    } catch (err) {}
    const wrong = formatWrongSummaryFromAnswers(answers, bankMap);
    parsed.push({
      className: normalizeClassNameValue(r[2]) || '미지정',
      studentNumber: String(r[3] || ''),
      studentName: String(r[4] || ''),
      totalScore: Number(r[5] || 0),
      maxScore: Number(r[6] || 0),
      percentage: Number(r[7] || 0),
      achievementLevel: String(r[8] || ''),
      u1: r[9] || '-',
      u2: r[10] || '-',
      u3: r[11] || '-',
      wrongCount: wrong.wrongCount,
      wrongSummary: wrong.summaryText,
      gradingStatus: String(r[14] || '자동채점완료'),
      submittedAt: String(r[1] || ''),
    });
  }

  parsed.sort(compareSubmissionRows);
  const headers = [
    '학반',
    '번호',
    '이름',
    '총점',
    '만점',
    '정답률(%)',
    '성취수준',
    '1단원점수',
    '2단원점수',
    '3단원점수',
    '틀린문항수',
    '틀린문제·학생답안',
    '채점상태',
    '제출시각',
  ];

  const toRow = function (item) {
    return [
      item.className,
      item.studentNumber,
      item.studentName,
      item.totalScore,
      item.maxScore,
      item.percentage,
      item.achievementLevel,
      item.u1,
      item.u2,
      item.u3,
      item.wrongCount,
      item.wrongSummary,
      item.gradingStatus,
      item.submittedAt,
    ];
  };

  writeSortedGradeSheet('반별성적표', headers, parsed.map(toRow));

  const byClass = {};
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i];
    const cls = item.className || '미지정';
    if (!byClass[cls]) byClass[cls] = [];
    byClass[cls].push(toRow(item));
  }
  const classKeys = Object.keys(byClass);
  for (let c = 0; c < classKeys.length; c++) {
    const cls = classKeys[c];
    writeSortedGradeSheet('성적_' + sanitizeSheetTabName(cls), headers, byClass[cls]);
  }
}

function hashCharacterPin(charKey, pin4) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    'SCI52_HERO_' + String(charKey || '').trim() + '_' + String(pin4 || '').trim()
  );
  let hex = '';
  for (let i = 0; i < digest.length; i++) {
    const b = (digest[i] + 256) % 256;
    hex += ('0' + b.toString(16)).slice(-2);
  }
  return hex;
}

function getLeaderboardSheet() {
  return getOrCreateSheet(SHEET_LEADERBOARD, [
    '제출ID',
    '기록시각',
    '학반',
    '번호',
    '표시이름',
    '탐구에너지RP',
    '최고콤보',
    '보스격파',
    '게임테마',
    '과학자랭크',
    '정독률(%)',
  ]);
}

function maskDisplayName(rawName) {
  const s = String(rawName || '').trim();
  if (!s) return '탐구대원';
  if (s.length === 1) return s;
  if (s.length === 2) return s.charAt(0) + '○';
  return s.charAt(0) + '○'.repeat(s.length - 2) + s.charAt(s.length - 1);
}

function upsertLeaderboardEntry(submissionId, now, className, studentNumber, studentName, gameSummary) {
  if (!gameSummary || typeof gameSummary.rp !== 'number') return;
  const sheet = getLeaderboardSheet();
  const rows = sheet.getDataRange().getValues();
  const cls = normalizeClassNameValue(className);
  const num = String(studentNumber || '').trim();
  const masked = maskDisplayName(studentName);
  const rp = Math.max(0, Math.round(Number(gameSummary.rp || 0)));
  const maxCombo = Math.max(0, Math.round(Number(gameSummary.maxCombo || 0)));
  const bossesDefeated = Math.max(0, Math.round(Number(gameSummary.bossesDefeated || 0)));
  const themeId = String(gameSummary.themeId || 'rhythm');
  const rankGrade = String(gameSummary.rankGrade || 'C');
  const focusRate = Math.max(0, Math.min(100, Math.round(Number(gameSummary.focusRate || 0))));

  // 같은 학반+번호 학생이 재응시한 경우 최고 RP 기록을 유지·갱신
  for (let i = 1; i < rows.length; i++) {
    if (normalizeClassNameValue(rows[i][2]) === cls && String(rows[i][3]).trim() === num) {
      const prevRp = Number(rows[i][5] || 0);
      if (rp >= prevRp) {
        sheet.getRange(i + 1, 3).setNumberFormat('@');
        sheet.getRange(i + 1, 1, 1, 11).setValues([
          [submissionId, now, cls, num, masked, rp, maxCombo, bossesDefeated, themeId, rankGrade, focusRate],
        ]);
      }
      return;
    }
  }

  const nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 3).setNumberFormat('@');
  sheet.getRange(nextRow, 1, 1, 11).setValues([
    [
      submissionId,
      now,
      cls,
      num,
      masked,
      rp,
      maxCombo,
      bossesDefeated,
      themeId,
      rankGrade,
      focusRate,
    ],
  ]);
}

function readLeaderboardEntries() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_LEADERBOARD);
  if (!sheet) return [];
  const rows = sheet.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0]) continue;
    list.push({
      submissionId: String(r[0]),
      updatedAt: String(r[1] || ''),
      className: normalizeClassNameValue(r[2]),
      studentNumber: String(r[3] || ''),
      displayName: String(r[4] || '탐구대원'),
      rp: Number(r[5] || 0),
      maxCombo: Number(r[6] || 0),
      bossesDefeated: Number(r[7] || 0),
      themeId: String(r[8] || 'rhythm'),
      rankGrade: String(r[9] || 'C'),
      focusRate: Number(r[10] || 0),
    });
  }
  list.sort(function (a, b) {
    if (b.rp !== a.rp) return b.rp - a.rp;
    if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
    return b.bossesDefeated - a.bossesDefeated;
  });
  return list;
}

/* ============================
 * v3.0 LIVE CACHE & PVP HELPERS
 * ============================ */

function readLivePlayersMap() {
  try {
    const cache = CacheService.getScriptCache();
    const raw = cache.get(CACHE_LIVE_PLAYERS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const nowMs = Date.now();
    const clean = {};
    const keys = Object.keys(parsed);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const item = parsed[k];
      if (item && nowMs - Number(item.lastSeenMs || 0) <= LIVE_PRUNE_MS) {
        clean[k] = item;
      }
    }
    return clean;
  } catch (err) {
    return {};
  }
}

function writeLivePlayersMap(map) {
  try {
    const cache = CacheService.getScriptCache();
    cache.put(CACHE_LIVE_PLAYERS, JSON.stringify(map || {}), CACHE_TTL_SECONDS);
  } catch (err) {}
}

function buildMergedLeaderboard() {
  const sheetEntries = readLeaderboardEntries();
  const liveMap = readLivePlayersMap();
  const nowMs = Date.now();
  const mergedMap = {};

  for (let i = 0; i < sheetEntries.length; i++) {
    const s = sheetEntries[i];
    const key = String(s.className).trim() + '-' + String(s.studentNumber).trim();
    mergedMap[key] = s;
  }

  let liveCount = 0;
  const liveKeys = Object.keys(liveMap);
  for (let i = 0; i < liveKeys.length; i++) {
    const key = liveKeys[i];
    const live = liveMap[key];
    if (!live) continue;
    const isCurrentlyLive = nowMs - Number(live.lastSeenMs || 0) <= LIVE_ACTIVE_WINDOW_MS;
    if (isCurrentlyLive) liveCount += 1;

    const existing = mergedMap[key];
    if (!existing) {
      mergedMap[key] = {
        submissionId: 'LIVE-' + key,
        updatedAt: live.updatedAt || '',
        className: live.className,
        studentNumber: live.studentNumber,
        displayName: live.displayName,
        rp: Number(live.rp || 0),
        maxCombo: Number(live.maxCombo || 0),
        bossesDefeated: Number(live.bossesDefeated || 0),
        themeId: live.themeId || 'dice_board',
        rankGrade: live.rankGrade || 'C',
        focusRate: Number(live.focusRate || 100),
        isLive: isCurrentlyLive,
        progressCurrent: Number(live.progressCurrent || 0),
        progressTotal: Number(live.progressTotal || 0),
        liveStatus: live.liveStatus || 'playing',
        lastSeenMs: Number(live.lastSeenMs || nowMs),
      };
    } else {
      const liveRp = Number(live.rp || 0);
      const useLiveStats = liveRp >= Number(existing.rp || 0);
      mergedMap[key] = {
        submissionId: existing.submissionId,
        updatedAt: useLiveStats ? live.updatedAt || existing.updatedAt : existing.updatedAt,
        className: existing.className,
        studentNumber: existing.studentNumber,
        displayName: existing.displayName || live.displayName,
        rp: useLiveStats ? liveRp : existing.rp,
        maxCombo: useLiveStats ? Math.max(Number(existing.maxCombo || 0), Number(live.maxCombo || 0)) : existing.maxCombo,
        bossesDefeated: useLiveStats
          ? Math.max(Number(existing.bossesDefeated || 0), Number(live.bossesDefeated || 0))
          : existing.bossesDefeated,
        themeId: isCurrentlyLive || useLiveStats ? live.themeId || existing.themeId : existing.themeId,
        rankGrade: useLiveStats ? live.rankGrade || existing.rankGrade : existing.rankGrade,
        focusRate: existing.focusRate,
        isLive: isCurrentlyLive,
        progressCurrent: Number(live.progressCurrent || 0),
        progressTotal: Number(live.progressTotal || 0),
        liveStatus: live.liveStatus || 'playing',
        lastSeenMs: Number(live.lastSeenMs || nowMs),
      };
    }
  }

  const list = [];
  const allKeys = Object.keys(mergedMap);
  for (let i = 0; i < allKeys.length; i++) {
    list.push(mergedMap[allKeys[i]]);
  }
  list.sort(function (a, b) {
    if (b.rp !== a.rp) return b.rp - a.rp;
    if (b.maxCombo !== a.maxCombo) return b.maxCombo - a.maxCombo;
    return b.bossesDefeated - a.bossesDefeated;
  });

  return {
    entries: list,
    liveCount: liveCount,
    serverTimeMs: nowMs,
  };
}

function readPvpIndex() {
  try {
    const cache = CacheService.getScriptCache();
    const raw = cache.get(CACHE_PVP_INDEX);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (err) {
    return [];
  }
}

function writePvpIndex(codes) {
  try {
    const cache = CacheService.getScriptCache();
    cache.put(CACHE_PVP_INDEX, JSON.stringify((codes || []).slice(-40)), CACHE_TTL_SECONDS);
  } catch (err) {}
}

function readPvpRoom(code) {
  try {
    const clean = String(code || '').trim();
    if (!clean) return null;
    const cache = CacheService.getScriptCache();
    const raw = cache.get(CACHE_PVP_PREFIX + clean);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function writePvpRoom(room) {
  try {
    const cache = CacheService.getScriptCache();
    cache.put(CACHE_PVP_PREFIX + room.roomCode, JSON.stringify(room), CACHE_TTL_SECONDS);
  } catch (err) {}
}

function generateRoomCode(existingSet) {
  for (let i = 0; i < 40; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!existingSet[code]) return code;
  }
  return String(1000 + (Date.now() % 9000));
}

function listActivePvpRooms(classNameFilter) {
  const index = readPvpIndex();
  const nowMs = Date.now();
  const activeRooms = [];
  const nextIndex = [];
  const seen = {};
  const filterCls = String(classNameFilter || '').trim();

  for (let i = 0; i < index.length; i++) {
    const code = String(index[i] || '').trim();
    if (!code || seen[code]) continue;
    seen[code] = true;
    const room = readPvpRoom(code);
    if (!room) continue;
    if (nowMs - Number(room.updatedAtMs || room.createdAtMs || 0) > LIVE_PRUNE_MS) continue;
    nextIndex.push(code);
    if (filterCls && String(room.className || '').trim() !== filterCls) continue;
    activeRooms.push(room);
  }

  if (nextIndex.length !== index.length) {
    writePvpIndex(nextIndex);
  }

  activeRooms.sort(function (a, b) {
    return Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0);
  });
  return activeRooms;
}

/* ============================
 * SETTINGS / BANK / EXAM
 * ============================ */

function getActiveAccessCode() {
  const sheet = getSettingsSheet();
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === 'accessCode' && String(rows[i][1] || '').trim()) {
      return normalizeCode(rows[i][1]);
    }
  }
  return normalizeCode(DEFAULT_ACCESS_CODE);
}

function setActiveAccessCode(nextCode) {
  const clean = normalizeCode(nextCode);
  const sheet = getSettingsSheet();
  const rows = sheet.getDataRange().getValues();
  const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');

  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === 'accessCode') {
      sheet.getRange(i + 1, 2, 1, 2).setValues([[clean, now]]);
      return { accessCode: clean, updatedAt: now };
    }
  }
  sheet.appendRow(['accessCode', clean, now]);
  return { accessCode: clean, updatedAt: now };
}

function readPrivateBankFromSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_BANK);
  if (!sheet) return null;

  const rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return null;

  const chunks = [];
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][1]) {
      chunks.push({ idx: Number(rows[i][0] || i), text: String(rows[i][1]) });
    }
  }
  if (chunks.length === 0) return null;

  chunks.sort(function (a, b) {
    return a.idx - b.idx;
  });
  const combined = chunks
    .map(function (c) {
      return c.text;
    })
    .join('');

  try {
    return JSON.parse(combined);
  } catch (err) {
    return null;
  }
}

function writePrivateBankToSheet(bankJsonStr) {
  const sheet = getBankSheet();
  const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');

  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, 3).clearContent();
  }

  const rowsToWrite = [];
  for (let offset = 0, idx = 1; offset < bankJsonStr.length; offset += BANK_CHUNK_SIZE, idx++) {
    rowsToWrite.push([idx, bankJsonStr.substring(offset, offset + BANK_CHUNK_SIZE), now]);
  }

  if (rowsToWrite.length > 0) {
    sheet.getRange(2, 1, rowsToWrite.length, 3).setValues(rowsToWrite);
  }
  return { chunkCount: rowsToWrite.length, updatedAt: now };
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function verifyStudentAccessCode(rawCode) {
  const entered = normalizeCode(rawCode);
  const expected = getActiveAccessCode();
  return Boolean(entered && entered === expected);
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || 'health';

    if (action === 'health') {
      const bank = readPrivateBankFromSheet();
      return jsonResponse({
        ok: true,
        version: '3.2',
        accessCodeEnabled: true,
        hasPrivateBank: Boolean(bank),
        leaderboardEnabled: true,
        realtimeEnabled: true,
        pvpEnabled: true,
        characterSaveEnabled: true,
        classGradeSheetsEnabled: true,
        message: 'Science 5-2 Exam API v3.2 is running.',
      });
    }

    if (action === 'leaderboard') {
      if (!verifyStudentAccessCode(params.accessCode)) {
        return jsonResponse({
          ok: false,
          invalidCode: true,
          error: '수업 입장 코드 확인 후 리더보드를 볼 수 있습니다.',
        });
      }
      const merged = buildMergedLeaderboard();
      return jsonResponse({
        ok: true,
        entries: merged.entries,
        liveCount: merged.liveCount,
        serverTimeMs: merged.serverTimeMs,
      });
    }

    if (action === 'pvp_list') {
      if (!verifyStudentAccessCode(params.accessCode)) {
        return jsonResponse({
          ok: false,
          invalidCode: true,
          error: '수업 입장 코드 확인 후 대전 목록을 볼 수 있습니다.',
        });
      }
      return jsonResponse({
        ok: true,
        rooms: listActivePvpRooms(params.className || ''),
        serverTimeMs: Date.now(),
      });
    }

    if (action === 'pvp_state') {
      if (!verifyStudentAccessCode(params.accessCode)) {
        return jsonResponse({
          ok: false,
          invalidCode: true,
          error: '수업 입장 코드가 올바르지 않습니다.',
        });
      }
      const code = String(params.roomCode || '').trim();
      const room = readPvpRoom(code);
      if (!room) {
        return jsonResponse({
          ok: false,
          notFound: true,
          error: '해당 대전 방(' + code + ')을 찾을 수 없거나 만료되었습니다.',
        });
      }
      return jsonResponse({
        ok: true,
        room: room,
        serverTimeMs: Date.now(),
      });
    }

    if (action === 'get_exam') {
      if (!verifyStudentAccessCode(params.accessCode)) {
        return jsonResponse({
          ok: false,
          invalidCode: true,
          error: '입장 코드가 올바르지 않습니다. 선생님께 최신 입장 코드를 확인해 주세요.',
        });
      }

      const bank = readPrivateBankFromSheet();
      return jsonResponse({
        ok: true,
        verified: true,
        hasPrivateBank: Boolean(bank),
        bank: bank,
      });
    }

    if (action === 'list') {
      if (!isValidTeacherPin(params.teacherPin)) {
        return jsonResponse({ ok: false, error: '교사 비밀번호가 올바르지 않습니다.' });
      }

      const subSheet = getSubmissionsSheet();
      const subRows = subSheet.getDataRange().getValues();
      const recSheet = getRecordsSheet();
      const recRows = recSheet.getDataRange().getValues();

      const recordMap = {};
      for (let i = 1; i < recRows.length; i++) {
        const row = recRows[i];
        if (!row[0]) continue;
        recordMap[row[0]] = {
          updatedAt: row[1],
          recordText: row[6],
          generationMethod: row[7],
        };
      }

      const submissions = [];
      for (let i = 1; i < subRows.length; i++) {
        const r = subRows[i];
        if (!r[0]) continue;
        let standardSummary = {};
        let answers = [];
        try {
          standardSummary = JSON.parse(r[12] || '{}');
        } catch (err) {}
        try {
          answers = JSON.parse(r[13] || '[]');
        } catch (err) {}

        submissions.push({
          submissionId: r[0],
          submittedAt: r[1],
          className: normalizeClassNameValue(r[2]),
          studentNumber: String(r[3]),
          studentName: String(r[4]),
          totalScore: Number(r[5]),
          maxScore: Number(r[6]),
          percentage: Number(r[7]),
          achievementLevel: String(r[8]),
          unitScores: {
            1: r[9],
            2: r[10],
            3: r[11],
          },
          standardSummary: standardSummary,
          answers: answers,
          gradingStatus: String(r[14] || '자동채점완료'),
          record: recordMap[r[0]] || null,
        });
      }

      return jsonResponse({ ok: true, submissions: submissions });
    }

    return jsonResponse({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    const action = body.action || 'submit';

    if (action === 'submit') {
      const sheet = getSubmissionsSheet();
      const submissionId =
        body.submissionId ||
        'SUB-' +
          Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd-HHmmss') +
          '-' +
          Math.floor(Math.random() * 1000);
      const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');

      const unitScores = body.unitScores || {};
      const subClass = normalizeClassNameValue(body.className || '');
      const nextSubRow = sheet.getLastRow() + 1;
      sheet.getRange(nextSubRow, 3).setNumberFormat('@');
      sheet.getRange(nextSubRow, 1, 1, 15).setValues([
        [
          submissionId,
          now,
          subClass,
          body.studentNumber || '',
          body.studentName || '',
          Number(body.totalScore || 0),
          Number(body.maxScore || 0),
          Number(body.percentage || 0),
          body.achievementLevel || '',
          unitScores[1] || unitScores['1'] || '',
          unitScores[2] || unitScores['2'] || '',
          unitScores[3] || unitScores['3'] || '',
          JSON.stringify(body.standardSummary || {}),
          JSON.stringify(body.answers || []),
          body.gradingStatus || '자동채점완료',
        ],
      ]);

      if (body.gameSummary) {
        try {
          upsertLeaderboardEntry(
            submissionId,
            now,
            body.className,
            body.studentNumber,
            body.studentName,
            body.gameSummary
          );
        } catch (err) {}
      }

      try {
        rebuildClassGradeSheets();
      } catch (err) {}

      return jsonResponse({ ok: true, submissionId: submissionId, submittedAt: now });
    }

    if (action === 'live_heartbeat') {
      if (!verifyStudentAccessCode(body.accessCode)) {
        return jsonResponse({ ok: false, invalidCode: true, error: '입장 코드가 올바르지 않습니다.' });
      }
      const lock = LockService.getScriptLock();
      lock.waitLock(3000);
      try {
        const cls = String(body.className || '').trim();
        const num = String(body.studentNumber || '').trim();
        const key = cls + '-' + num;
        const map = readLivePlayersMap();
        const nowMs = Date.now();
        const nowStr = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');

        map[key] = {
          className: cls,
          studentNumber: num,
          displayName: maskDisplayName(body.studentName),
          themeId: String(body.themeId || 'dice_board'),
          rp: Math.max(0, Math.round(Number(body.rp || 0))),
          maxCombo: Math.max(0, Math.round(Number(body.maxCombo || 0))),
          bossesDefeated: Math.max(0, Math.round(Number(body.bossesDefeated || 0))),
          rankGrade: String(body.rankGrade || 'C'),
          focusRate: 100,
          progressCurrent: Math.max(0, Math.round(Number(body.progressCurrent || 0))),
          progressTotal: Math.max(0, Math.round(Number(body.progressTotal || 0))),
          liveStatus: body.liveStatus === 'finished' ? 'finished' : 'playing',
          lastSeenMs: nowMs,
          updatedAt: nowStr,
        };
        writeLivePlayersMap(map);
        const merged = buildMergedLeaderboard();
        return jsonResponse({
          ok: true,
          entries: merged.entries,
          liveCount: merged.liveCount,
          serverTimeMs: merged.serverTimeMs,
        });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'pvp_create') {
      if (!verifyStudentAccessCode(body.accessCode)) {
        return jsonResponse({ ok: false, invalidCode: true, error: '입장 코드가 올바르지 않습니다.' });
      }
      const lock = LockService.getScriptLock();
      lock.waitLock(3000);
      try {
        const index = readPvpIndex();
        const existingSet = {};
        for (let i = 0; i < index.length; i++) {
          existingSet[String(index[i])] = true;
        }
        const roomCode = generateRoomCode(existingSet);
        const nowMs = Date.now();
        const cls = String(body.className || '').trim();
        const num = String(body.studentNumber || '').trim();
        const studentKey = cls + '-' + num;

        const room = {
          roomCode: roomCode,
          className: cls,
          presetId: String(body.presetId || 'personalized_20'),
          questionIds: Array.isArray(body.questionIds) ? body.questionIds : [],
          status: 'waiting',
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
          startedAtMs: null,
          winnerSide: null,
          winReason: '',
          host: {
            studentKey: studentKey,
            className: cls,
            studentNumber: num,
            displayName: maskDisplayName(body.studentName),
            avatarId: String(body.avatarId || 'knight'),
            hp: 120,
            maxHp: 120,
            shield: 0,
            energy: 0,
            score: 0,
            streak: 0,
            maxStreak: 0,
            answeredCount: 0,
            correctCount: 0,
            finishedQuestions: false,
            lastActionAtMs: nowMs,
          },
          guest: null,
          events: [],
        };

        writePvpRoom(room);
        index.push(roomCode);
        writePvpIndex(index);

        return jsonResponse({ ok: true, room: room, serverTimeMs: nowMs });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'pvp_join') {
      if (!verifyStudentAccessCode(body.accessCode)) {
        return jsonResponse({ ok: false, invalidCode: true, error: '입장 코드가 올바르지 않습니다.' });
      }
      const lock = LockService.getScriptLock();
      lock.waitLock(3000);
      try {
        const code = String(body.roomCode || '').trim();
        const room = readPvpRoom(code);
        if (!room) {
          return jsonResponse({ ok: false, error: '해당 방 코드(' + code + ')를 찾을 수 없습니다.' });
        }
        const cls = String(body.className || '').trim();
        const num = String(body.studentNumber || '').trim();
        const studentKey = cls + '-' + num;
        const nowMs = Date.now();

        if (room.host && room.host.studentKey === studentKey) {
          return jsonResponse({ ok: true, room: room, serverTimeMs: nowMs });
        }
        if (room.guest && room.guest.studentKey === studentKey) {
          return jsonResponse({ ok: true, room: room, serverTimeMs: nowMs });
        }
        if (room.status !== 'waiting' || room.guest) {
          return jsonResponse({ ok: false, error: '이미 다른 학생이 대전 중인 방입니다.' });
        }

        const guestName = maskDisplayName(body.studentName);
        room.guest = {
          studentKey: studentKey,
          className: cls,
          studentNumber: num,
          displayName: guestName,
          avatarId: String(body.avatarId || 'mage'),
          hp: 120,
          maxHp: 120,
          shield: 0,
          energy: 0,
          score: 0,
          streak: 0,
          maxStreak: 0,
          answeredCount: 0,
          correctCount: 0,
          finishedQuestions: false,
          lastActionAtMs: nowMs,
        };
        room.status = 'playing';
        room.startedAtMs = nowMs;
        room.updatedAtMs = nowMs;
        room.events = [
          {
            seq: 1,
            atMs: nowMs,
            actorSide: 'guest',
            kind: 'start',
            text: guestName + ' 님이 대전에 참가했습니다!',
          },
        ];

        writePvpRoom(room);
        return jsonResponse({ ok: true, room: room, serverTimeMs: nowMs });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'pvp_action') {
      if (!verifyStudentAccessCode(body.accessCode)) {
        return jsonResponse({ ok: false, invalidCode: true, error: '입장 코드가 올바르지 않습니다.' });
      }
      const lock = LockService.getScriptLock();
      lock.waitLock(3000);
      try {
        const code = String(body.roomCode || '').trim();
        const side = body.side === 'guest' ? 'guest' : 'host';
        const room = readPvpRoom(code);
        if (!room) {
          return jsonResponse({ ok: false, error: '대전 방을 찾을 수 없습니다.' });
        }
        const nowMs = Date.now();
        if (room.status !== 'playing' || !room.guest) {
          return jsonResponse({ ok: true, room: room, serverTimeMs: nowMs });
        }

        const actor = side === 'host' ? room.host : room.guest;
        const opp = side === 'host' ? room.guest : room.host;
        const kind = String(body.kind || 'answer_attack');
        const damage = Math.max(0, Math.round(Number(body.damage || 0)));
        const shieldGain = Math.max(0, Math.round(Number(body.shieldGain || 0)));
        const healGain = Math.max(0, Math.round(Number(body.healGain || 0)));
        const selfDamage = Math.max(0, Math.round(Number(body.selfDamage || 0)));
        const energyGain = Math.max(0, Math.round(Number(body.energyGain || 0)));
        const scoreDelta = Math.max(0, Math.round(Number(body.scoreDelta || 0)));

        if (kind === 'finish_questions') {
          actor.finishedQuestions = true;
        } else if (kind === 'ultimate') {
          actor.energy = 0;
          actor.score += scoreDelta;
          actor.shield += shieldGain;
          actor.hp = Math.min(actor.maxHp, Math.max(0, actor.hp + healGain - selfDamage));
        } else {
          actor.answeredCount += 1;
          if (Boolean(body.isCorrect)) {
            actor.correctCount += 1;
            actor.streak += 1;
            actor.maxStreak = Math.max(actor.maxStreak, actor.streak);
          } else {
            actor.streak = 0;
          }
          actor.score += scoreDelta;
          actor.shield += shieldGain;
          actor.hp = Math.min(actor.maxHp, Math.max(0, actor.hp + healGain - selfDamage));
          actor.energy = Math.min(100, actor.energy + energyGain);
        }
        actor.lastActionAtMs = nowMs;

        if (damage > 0) {
          const absorbed = Math.min(opp.shield, damage);
          opp.shield = Math.max(0, opp.shield - absorbed);
          const remainingDmg = damage - absorbed;
          opp.hp = Math.max(0, opp.hp - remainingDmg);
        }

        const prevEvents = Array.isArray(room.events) ? room.events : [];
        const prevSeq = prevEvents.length > 0 ? Number(prevEvents[prevEvents.length - 1].seq || 0) : 0;
        const nextEvent = {
          seq: prevSeq + 1,
          atMs: nowMs,
          actorSide: side,
          kind: kind,
          damage: damage,
          shieldGain: shieldGain,
          healGain: healGain,
          text: String(body.text || actor.displayName + ' 행동 완료'),
        };
        room.events = prevEvents.concat([nextEvent]).slice(-15);
        room.updatedAtMs = nowMs;

        if (opp.hp <= 0) {
          room.status = 'finished';
          room.winnerSide = side;
          room.winReason = 'KO 승리!';
        } else if (actor.hp <= 0) {
          room.status = 'finished';
          room.winnerSide = side === 'host' ? 'guest' : 'host';
          room.winReason = '폭주 역류 KO!';
        } else if (room.host.finishedQuestions && room.guest.finishedQuestions) {
          room.status = 'finished';
          if (room.host.hp > room.guest.hp) {
            room.winnerSide = 'host';
          } else if (room.guest.hp > room.host.hp) {
            room.winnerSide = 'guest';
          } else if (room.host.score > room.guest.score) {
            room.winnerSide = 'host';
          } else if (room.guest.score > room.host.score) {
            room.winnerSide = 'guest';
          } else {
            room.winnerSide = 'draw';
          }
          room.winReason = '전체 문항 완료 판정!';
        }

        writePvpRoom(room);
        return jsonResponse({ ok: true, room: room, serverTimeMs: nowMs });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'save_character') {
      if (!verifyStudentAccessCode(body.accessCode)) {
        return jsonResponse({ ok: false, invalidCode: true, error: '입장 코드가 올바르지 않습니다.' });
      }
      const charKey = String(body.characterKey || '').trim();
      const pin4 = String(body.pin || '').trim();
      if (!charKey) {
        return jsonResponse({ ok: false, error: '캐릭터 식별 키(학년-반-번호)가 필요합니다.' });
      }
      if (!/^\d{4}$/.test(pin4)) {
        return jsonResponse({ ok: false, error: '비밀번호는 숫자 4자리로 입력해 주세요.' });
      }
      const lock = LockService.getScriptLock();
      lock.waitLock(3000);
      try {
        const sheet = getCharactersSheet();
        const rows = sheet.getDataRange().getValues();
        const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
        const pinHash = hashCharacterPin(charKey, pin4);
        const charObj = body.character || {};
        const clsStr = normalizeClassNameValue((charObj.grade || 5) + '-' + (charObj.classNumber || 1));
        const numStr = String(charObj.studentNumber || '');
        const masked = maskDisplayName(charObj.displayName || charObj.nickname || '탐구대원');
        charObj.savedAt = now;
        const jsonStr = JSON.stringify(charObj);

        for (let i = 1; i < rows.length; i++) {
          if (String(rows[i][0]).trim() === charKey) {
            sheet.getRange(i + 1, 3).setNumberFormat('@');
            sheet.getRange(i + 1, 1, 1, 7).setValues([
              [charKey, now, clsStr, numStr, masked, pinHash, jsonStr],
            ]);
            return jsonResponse({ ok: true, savedAt: now, characterKey: charKey });
          }
        }
        const nextCharRow = sheet.getLastRow() + 1;
        sheet.getRange(nextCharRow, 3).setNumberFormat('@');
        sheet.getRange(nextCharRow, 1, 1, 7).setValues([
          [charKey, now, clsStr, numStr, masked, pinHash, jsonStr],
        ]);
        return jsonResponse({ ok: true, savedAt: now, characterKey: charKey });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'load_character') {
      if (!verifyStudentAccessCode(body.accessCode)) {
        return jsonResponse({ ok: false, invalidCode: true, error: '입장 코드가 올바르지 않습니다.' });
      }
      const charKey = String(body.characterKey || '').trim();
      const pin4 = String(body.pin || '').trim();
      if (!charKey || !/^\d{4}$/.test(pin4)) {
        return jsonResponse({ ok: false, error: '학년·반·번호와 비밀번호 4자리를 정확히 입력해 주세요.' });
      }
      const sheet = getCharactersSheet();
      const rows = sheet.getDataRange().getValues();
      const pinHash = hashCharacterPin(charKey, pin4);
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]).trim() === charKey) {
          if (String(rows[i][5]).trim() !== pinHash) {
            return jsonResponse({
              ok: false,
              invalidPin: true,
              error: '비밀번호 4자리가 일치하지 않습니다.',
            });
          }
          try {
            const parsed = JSON.parse(String(rows[i][6] || '{}'));
            return jsonResponse({ ok: true, character: parsed });
          } catch (err) {
            return jsonResponse({ ok: false, error: '저장된 캐릭터 데이터를 읽지 못했습니다.' });
          }
        }
      }
      return jsonResponse({
        ok: false,
        notFound: true,
        error: '저장된 캐릭터가 없습니다. 먼저 게임을 클리어하고 캐릭터를 저장해 보세요!',
      });
    }

    if (action === 'set_access_code') {
      if (!isValidTeacherPin(body.teacherPin)) {
        return jsonResponse({ ok: false, error: '교사 비밀번호가 올바르지 않습니다.' });
      }
      const nextCode = normalizeCode(body.accessCode);
      if (nextCode.length < 3) {
        return jsonResponse({ ok: false, error: '입장 코드는 3자리 이상 입력해 주세요.' });
      }
      const saved = setActiveAccessCode(nextCode);
      return jsonResponse({
        ok: true,
        accessCode: saved.accessCode,
        updatedAt: saved.updatedAt,
      });
    }

    if (action === 'upload_bank') {
      if (!isValidTeacherPin(body.teacherPin)) {
        return jsonResponse({ ok: false, error: '교사 비밀번호가 올바르지 않습니다.' });
      }
      const bankJsonStr =
        typeof body.bankJson === 'string' ? body.bankJson : JSON.stringify(body.bank || {});
      if (!bankJsonStr || bankJsonStr.length < 20) {
        return jsonResponse({ ok: false, error: '유효한 문항은행 데이터가 아닙니다.' });
      }
      const written = writePrivateBankToSheet(bankJsonStr);
      return jsonResponse({
        ok: true,
        totalQuestions: Number(body.totalQuestions || 0),
        chunkCount: written.chunkCount,
        updatedAt: written.updatedAt,
      });
    }

    if (action === 'save_record') {
      if (!isValidTeacherPin(body.teacherPin)) {
        return jsonResponse({ ok: false, error: '교사 비밀번호가 올바르지 않습니다.' });
      }
      const sheet = getRecordsSheet();
      const rows = sheet.getDataRange().getValues();
      const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');

      let updated = false;
      const recCls = normalizeClassNameValue(body.className || '');
      for (let i = 1; i < rows.length; i++) {
        if (rows[i][0] === body.submissionId) {
          sheet.getRange(i + 1, 3).setNumberFormat('@');
          sheet.getRange(i + 1, 2, 1, 7).setValues([
            [
              now,
              recCls || normalizeClassNameValue(rows[i][2]),
              body.studentNumber || rows[i][3],
              body.studentName || rows[i][4],
              body.achievementLevel || rows[i][5],
              body.recordText || '',
              body.generationMethod || 'hybrid',
            ],
          ]);
          updated = true;
          break;
        }
      }

      if (!updated) {
        const nextRecRow = sheet.getLastRow() + 1;
        sheet.getRange(nextRecRow, 3).setNumberFormat('@');
        sheet.getRange(nextRecRow, 1, 1, 8).setValues([
          [
            body.submissionId,
            now,
            recCls,
            body.studentNumber || '',
            body.studentName || '',
            body.achievementLevel || '',
            body.recordText || '',
            body.generationMethod || 'hybrid',
          ],
        ]);
      }

      return jsonResponse({ ok: true, updatedAt: now });
    }

    if (action === 'update_score') {
      if (!isValidTeacherPin(body.teacherPin)) {
        return jsonResponse({ ok: false, error: '교사 비밀번호가 올바르지 않습니다.' });
      }
      const sheet = getSubmissionsSheet();
      const rows = sheet.getDataRange().getValues();
      const unitScores = body.unitScores || {};

      for (let i = 1; i < rows.length; i++) {
        if (rows[i][0] === body.submissionId) {
          sheet.getRange(i + 1, 6, 1, 10).setValues([
            [
              Number(body.totalScore || 0),
              Number(body.maxScore || 0),
              Number(body.percentage || 0),
              body.achievementLevel || '',
              unitScores[1] || unitScores['1'] || '',
              unitScores[2] || unitScores['2'] || '',
              unitScores[3] || unitScores['3'] || '',
              JSON.stringify(body.standardSummary || {}),
              JSON.stringify(body.answers || []),
              body.gradingStatus || '교사채점완료',
            ],
          ]);
          try {
            rebuildClassGradeSheets();
          } catch (err) {}
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: '해당 제출 ID를 찾을 수 없습니다.' });
    }

    if (action === 'rebuild_class_sheets') {
      if (!isValidTeacherPin(body.teacherPin)) {
        return jsonResponse({ ok: false, error: '교사 비밀번호가 올바르지 않습니다.' });
      }
      rebuildClassGradeSheets();
      return jsonResponse({ ok: true, message: '반별성적표 및 학급별 성적 시트를 재정렬했습니다.' });
    }

    return jsonResponse({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
