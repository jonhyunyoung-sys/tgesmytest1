/**
 * 5학년 2학기 과학 교과 평가 웹앱 - Google Apps Script 백엔드
 *
 * 역할:
 * 1. 학생 시험 제출 저장 (action: "submit")
 * 2. 교사용 전체 응시 결과 조회 (action: "list", teacherPin 필요)
 * 3. 교사용 교과학습발달사항 저장/업데이트 (action: "save_record", teacherPin 필요)
 * 4. 교사용 서술형 수동 채점 점수 반영 (action: "update_score", teacherPin 필요)
 *
 * 보안 설정:
 * 아래 TEACHER_PIN 값을 선생님이 원하시는 비밀번호로 변경한 뒤 웹 앱으로 배포하세요.
 */

const TEACHER_PIN = '5200'; // 반드시 원하시는 교사 비밀번호로 변경하세요!
const SHEET_SUBMISSIONS = '응시결과';
const SHEET_RECORDS = '교과학습발달사항';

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
      return jsonResponse({ ok: true, message: 'Science 5-2 Exam API is running.' });
    }

    if (action === 'list') {
      if (params.teacherPin !== TEACHER_PIN) {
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
        'SUB-' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 1000);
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

      return jsonResponse({ ok: true, submissionId: submissionId, submittedAt: now });
    }

    if (action === 'save_record') {
      if (body.teacherPin !== TEACHER_PIN) {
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
      if (body.teacherPin !== TEACHER_PIN) {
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
