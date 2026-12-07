/**
 * 5학년 2학기 과학 교과 평가 웹앱 - Google Apps Script 백엔드 (v2.1)
 *
 * 역할:
 * 1. 학생 시험 제출 저장 (POST action: "submit") + 게임 모드 시 리더보드 자동 기록
 * 2. 교사용 전체 응시 결과 조회 (GET action: "list", teacherPin 필요)
 * 3. 교사용 교과학습발달사항 저장/업데이트 (POST action: "save_record", teacherPin 필요)
 * 4. 교사용 서술형 수동 채점 점수 반영 (POST action: "update_score", teacherPin 필요)
 * 5. [v2.0] 수업 입장 코드 검증 & 비공개 문항은행 로딩 (GET action: "get_exam", accessCode 필요)
 * 6. [v2.0] 수업 입장 코드 실시간 변경 (POST action: "set_access_code", teacherPin 필요)
 * 7. [v2.0] 비공개 문항은행 시트 업로드/청크 분할 저장 (POST action: "upload_bank", teacherPin 필요)
 * 8. [v2.1 신규] 게임 명예의 전당 리더보드 조회 (GET action: "leaderboard", accessCode 필요 · 실명 마스킹 & 게임 RP 전용)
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
  const cls = String(className || '').trim();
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
    if (String(rows[i][2]).trim() === cls && String(rows[i][3]).trim() === num) {
      const prevRp = Number(rows[i][5] || 0);
      if (rp >= prevRp) {
        sheet.getRange(i + 1, 1, 1, 11).setValues([
          [submissionId, now, cls, num, masked, rp, maxCombo, bossesDefeated, themeId, rankGrade, focusRate],
        ]);
      }
      return;
    }
  }

  sheet.appendRow([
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
      className: String(r[2] || ''),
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

  // 기존 데이터 행 초기화 (헤더 유지)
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

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || 'health';

    if (action === 'health') {
      const bank = readPrivateBankFromSheet();
      return jsonResponse({
        ok: true,
        version: '2.1',
        accessCodeEnabled: true,
        hasPrivateBank: Boolean(bank),
        leaderboardEnabled: true,
        message: 'Science 5-2 Exam API v2.1 is running.',
      });
    }

    if (action === 'leaderboard') {
      const entered = normalizeCode(params.accessCode);
      const expected = getActiveAccessCode();
      if (!entered || entered !== expected) {
        return jsonResponse({
          ok: false,
          invalidCode: true,
          error: '수업 입장 코드 확인 후 리더보드를 볼 수 있습니다.',
        });
      }
      return jsonResponse({
        ok: true,
        entries: readLeaderboardEntries(),
      });
    }

    if (action === 'get_exam') {
      const entered = normalizeCode(params.accessCode);
      const expected = getActiveAccessCode();
      if (!entered || entered !== expected) {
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
          className: String(r[2]),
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
      sheet.appendRow([
        submissionId,
        now,
        body.className || '',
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

      return jsonResponse({ ok: true, submissionId: submissionId, submittedAt: now });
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
      for (let i = 1; i < rows.length; i++) {
        if (rows[i][0] === body.submissionId) {
          sheet.getRange(i + 1, 2, 1, 7).setValues([
            [
              now,
              body.className || rows[i][2],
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
        sheet.appendRow([
          body.submissionId,
          now,
          body.className || '',
          body.studentNumber || '',
          body.studentName || '',
          body.achievementLevel || '',
          body.recordText || '',
          body.generationMethod || 'hybrid',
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
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: '해당 제출 ID를 찾을 수 없습니다.' });
    }

    return jsonResponse({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
