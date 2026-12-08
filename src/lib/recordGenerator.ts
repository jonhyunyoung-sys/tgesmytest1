import * as XLSX from 'xlsx';
import { getQuestionById, getRecommendedCommentsForStudent } from '../data/assessmentBank';
import {
  CHATBOT_INSTRUCTIONS_RAW,
  CHATBOT_KNOWLEDGE_SUMMARY_RAW,
} from '../data/chatbotKnowledge';
import { getUnitTitle } from '../data/curriculum';
import type { AiProvider, GradedAnswer, Question, Submission, TeacherSettings } from '../types';

export function formatStudentCode(className: string, studentNumber: string): string {
  const cleanClass = className.trim().replace(/\s+/g, '');
  const cleanNum = studentNumber.trim().padStart(2, '0');
  if (!cleanClass && !cleanNum) return '미지정';
  return `${cleanClass}-${cleanNum}`;
}

export function getStudentCode(submission: Submission): string {
  return submission.studentCode || formatStudentCode(submission.className, submission.studentNumber);
}

/**
 * 2026 초등 학교생활기록부 기재요령(p.150) 공식 바이트 기준:
 * - 한글(비ASCII) 1자 = 3 Byte
 * - 영문·숫자·일반 공백 1자 = 1 Byte
 * - 엔터(Enter, \n) = 1 Byte (\r\n은 1개의 엔터로 계산)
 */
export function countNeisBytes(text: string): number {
  const normalized = text.replace(/\r\n/g, '\n');
  let bytes = 0;
  for (const ch of normalized) {
    if (ch === '\n') {
      bytes += 1;
    } else {
      bytes += ch.charCodeAt(0) > 127 ? 3 : 1;
    }
  }
  return bytes;
}

/**
 * 날짜(2026.12.03.)나 소수점(36.5)의 마침표를 문장 끝으로 잘못 세지 않는 문장 수 계산
 */
export function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const masked = trimmed.replace(/(\d)\.(\d)/g, '$1_$2').replace(/(\d)\.\s*(?=\d)/g, '$1_ ');
  const parts = masked
    .split(/(?:[.!?]+(?:\s+|$)|\n+)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return parts.length;
}

export interface TextMetrics {
  sentences: number;
  charsWithSpaces: number;
  neisBytes: number;
  withinByteTarget: boolean;
}

export function analyzeRecordText(text: string, targetMaxBytes: number): TextMetrics {
  const clean = text.trim();
  const neisBytes = countNeisBytes(clean);
  return {
    sentences: countSentences(clean),
    charsWithSpaces: clean.length,
    neisBytes,
    withinByteTarget: targetMaxBytes <= 0 || neisBytes <= targetMaxBytes,
  };
}

function mapToThreeTierLevel(percentage: number): '상' | '중' | '하' {
  if (percentage >= 80) return '상';
  if (percentage >= 50) return '중';
  return '하';
}

/**
 * 개인정보 보호 원칙([1. 학생 식별 및 개인정보 보호]):
 * 외부 AI(ChatGPT 챗봇 / OpenAI API)에 전달할 데이터에는 실명을 절대 포함하지 않고
 * 학년-반-번호 학생코드(예: 5-2-13)만 포함합니다.
 */
export function formatStudentResultBlockForAI(submission: Submission): string {
  const code = getStudentCode(submission);
  const tier = mapToThreeTierLevel(submission.percentage);

  const lines: string[] = [
    `학생코드: ${code}`,
    `확인된 성취수준(참고용·본문 직접 표기 금지): ${tier} (${submission.achievementLevel}, ${submission.totalScore}/${submission.maxScore}점, ${submission.percentage}%)`,
    `단원별 점수: 1단원 혼합물의 분리(${submission.unitScores[1] ?? '-'}), 2단원 날씨와 우리 생활(${submission.unitScores[2] ?? '-'}), 3단원 열과 우리 생활(${submission.unitScores[3] ?? '-'})`,
    `성취기준별 실제 수행 근거:`,
  ];

  const standards = Object.values(submission.standardSummary).sort((a, b) =>
    a.code.localeCompare(b.code)
  );

  for (const std of standards) {
    const unitLabel = getUnitTitle(std.unitNumber);
    const strong = std.achievedTags.length > 0 ? `성취 확인: ${std.achievedTags.join(', ')}` : '';
    const weak = std.missedTags.length > 0 ? `보완 필요: ${std.missedTags.join(', ')}` : '';
    const detail = [strong, weak].filter(Boolean).join(' / ');
    lines.push(
      `- [${std.code}] (${unitLabel}) ${std.earnedPoints}/${std.maxPoints}점 (${std.percent}%) | ${detail || std.description}`
    );
  }

  const descriptiveAnswers = submission.answers.filter((a) => a.type === 'descriptive');
  if (descriptiveAnswers.length > 0) {
    lines.push(`서술형 실제 학생 응답:`);
    for (const ans of descriptiveAnswers) {
      lines.push(
        `- ${ans.questionId} [${ans.standardCode}] (${ans.earnedPoints}/${ans.maxPoints}점): "${String(ans.studentResponse || '(미작성)')}"`
      );
    }
  }

  // 루브릭 연계 선별 평어 DB 참고 문장 (실제 수행 근거에 맞게 조합·변주용)
  const recommendations = getRecommendedCommentsForStudent(submission.standardSummary);
  if (recommendations.length > 0) {
    lines.push(`루브릭 매칭 참고 평어 후보 (실제 평가 근거에 맞는 표현만 선별·자연스럽게 변주해 활용):`);
    for (const rec of recommendations) {
      const topSample = rec.comments[0];
      if (topSample) {
        lines.push(`- [${rec.standardCode} · ${rec.levelLabel}] (${topSample.category}) ${topSample.text}`);
      }
    }
  }

  return lines.join('\n');
}

export function buildSingleChatbotPrompt(
  submission: Submission,
  settings: TeacherSettings
): string {
  return [
    `항목: 교과학습발달상황 (성취수준 및 특기사항 / 학기말 교과별 평가 의견)`,
    `학교급/학년도/학년/교과: 초등학교 / 2026학년도 / 5학년 2학기 / 과학 (2022 개정 아이스크림 미디어 1~3단원)`,
    `구성 및 분량 요청: **단원별 1문장씩 총 3문장**(1단원 1문장 + 2단원 1문장 + 3단원 1문장), 공백 포함 ${settings.targetMaxBytes}바이트 이내 (한글 3바이트·영문/숫자/공백/줄바꿈 1바이트 기준으로 검산 포함)`,
    `작성 조건:`,
    `- 1단원(혼합물의 분리) 1문장, 2단원(날씨와 우리 생활) 1문장, 3단원(열과 우리 생활) 1문장으로 정확히 3문장 통합 서술`,
    `- 전교 210명 무중복 원칙: 아래 학생이 실제로 맞힌 세부 문항 근거를 살려 다른 학생과 단원 문장이 겹치지 않도록 구체적 개념·어순·명사형 종결('~함.', '~임.')을 자연스럽게 변주`,
    `- 성취수준 등급(상/중/하, 잘함/보통/노력 요함)을 본문에 직접 쓰지 말고, 평가 근거에 없는 노력·성실성·끈기·성장을 지어내지 말 것`,
    `- 순수 기재용 본문과 설명·검산 결과를 명확히 분리하여 출력`,
    ``,
    `[평가 근거]`,
    formatStudentResultBlockForAI(submission),
  ].join('\n');
}

export function buildBatchChatbotPrompt(
  submissions: Submission[],
  settings: TeacherSettings,
  batchLabel?: string
): string {
  const header = [
    `공통 항목: 교과학습발달상황 (성취수준 및 특기사항 / 학기말 교과별 평가 의견)`,
    `학교급/학년도/학년/교과: 초등학교 / 2026학년도 / 5학년 2학기 / 과학 (2022 개정 아이스크림 미디어 1~3단원)`,
    `대상: ${batchLabel ? `${batchLabel} — ` : ''}총 ${submissions.length}명 (실명 제외, 학년-반-번호 학생코드 기준)`,
    `구성 및 분량 요청: 학생당 **단원별 1문장씩 총 3문장**(1단원 1문장 + 2단원 1문장 + 3단원 1문장), ${settings.targetMaxBytes}바이트 이내`,
    `작성 조건:`,
    `- 전교 210명 무중복 원칙: 학생 간 전체 문단뿐 아니라 단원별 개별 문장도 절대 동일하지 않도록 각 학생이 맞힌 고유 세부 평가 근거를 반영해 어휘·문장 구조를 다양하게 변주`,
    `- 성취수준 등급(상/중/하)을 본문에 직접 쓰지 말고, 확인되지 않은 노력·성장을 지어내지 말 것`,
    `- 학생코드별로 [기재용 본문(3문장)]과 [문장 수/글자 수/바이트 검산]을 분리해 정리`,
    ``,
  ].join('\n');

  const body = submissions
    .map((s, idx) => `### ${idx + 1})\n${formatStudentResultBlockForAI(s)}`)
    .join('\n\n---\n\n');

  return `${header}${body}`;
}

export function chunkSubmissions<T>(items: T[], chunkSize: number): T[][] {
  const safeSize = Math.max(1, chunkSize);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

export function findDuplicateSubmissionIds(
  submissions: Submission[],
  drafts: Record<string, string>
): Set<string> {
  const textToIds = new Map<string, string[]>();
  for (const s of submissions) {
    const text = (drafts[s.submissionId] ?? s.record?.recordText ?? '').trim();
    if (!text) continue;
    const normalized = text.replace(/\s+/g, ' ');
    const arr = textToIds.get(normalized) ?? [];
    arr.push(s.submissionId);
    textToIds.set(normalized, arr);
  }

  const duplicates = new Set<string>();
  for (const ids of textToIds.values()) {
    if (ids.length > 1) {
      ids.forEach((id) => duplicates.add(id));
    }
  }
  return duplicates;
}

export function getAiProviderLabel(provider: AiProvider): string {
  if (provider === 'gemini') return 'Gemini API';
  if (provider === 'antigravity_custom') return 'Antigravity / 커스텀 API';
  return 'OpenAI API';
}

function buildSystemAndUserPrompts(
  submission: Submission,
  settings: TeacherSettings,
  existingTextsToAvoid: string[] = []
): { systemContent: string; userContent: string } {
  const systemContent = [
    settings.chatbotInstructions.trim() || CHATBOT_INSTRUCTIONS_RAW,
    `\n\n[2026 초등 기재요령 핵심 요약]\n${settings.chatbotKnowledge.trim() || CHATBOT_KNOWLEDGE_SUMMARY_RAW}`,
    `\n\n[웹앱 API 응답 형식 지시]\n순수 기재용 본문 텍스트만 출력하세요. 제목, 학생코드, 마크다운 기호, 부가 설명, 바이트 수 안내는 앱이 별도로 계산하므로 본문만 깔끔하게 반환하세요.`,
  ].join('');

  const avoidBlock =
    existingTextsToAvoid.length > 0
      ? `\n\n[표현 변주 참고 — 아래 기존 작성 문장과 완전히 동일한 표현은 피할 것]\n${existingTextsToAvoid
          .slice(0, 5)
          .map((t, i) => `${i + 1}. ${t}`)
          .join('\n')}`
      : '';

  const userContent = buildSingleChatbotPrompt(submission, settings) + avoidBlock;
  return { systemContent, userContent };
}

async function callGeminiApi(
  apiKey: string,
  model: string,
  systemContent: string,
  userContent: string
): Promise<string> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error(
      'Google Gemini API 키가 설정되어 있지 않습니다. 연동 설정에서 API 키(AIza...)를 입력해 주세요.'
    );
  }
  const safeModel = (model || 'gemini-2.5-flash').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    safeModel
  )}:generateContent?key=${encodeURIComponent(cleanKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemContent }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userContent }],
        },
      ],
      generationConfig: {
        temperature: 0.45,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API 오류 (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const content = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();

  if (!content) {
    throw new Error('Gemini API 응답에서 텍스트를 받지 못했습니다.');
  }
  return content;
}

async function callOpenAiCompatibleApi(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemContent: string,
  userContent: string,
  providerName: string,
  requireKey: boolean
): Promise<string> {
  const cleanKey = apiKey.trim();
  if (requireKey && !cleanKey) {
    throw new Error(
      `${providerName} 키가 설정되어 있지 않습니다. 연동 설정에서 API 키를 입력해 주세요.`
    );
  }
  const trimmedBase = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmedBase) {
    throw new Error(
      `${providerName} 엔드포인트 주소(Base URL)가 비어 있습니다. 연동 설정에서 주소를 입력해 주세요.`
    );
  }
  const endpoint = trimmedBase.endsWith('/chat/completions')
    ? trimmedBase
    : `${trimmedBase}/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (cleanKey) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: model.trim() || 'gpt-4o-mini',
      temperature: 0.45,
      messages: [
        { role: 'system', content: systemContent },
        { role: 'user', content: userContent },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`${providerName} 오류 (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const content =
    data.choices?.[0]?.message?.content?.trim() ||
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

  if (!content) {
    throw new Error(`${providerName} 응답에서 교과학습발달사항 텍스트를 받지 못했습니다.`);
  }
  return content;
}

export async function generateRecordViaAI(
  submission: Submission,
  settings: TeacherSettings,
  existingTextsToAvoid: string[] = []
): Promise<string> {
  const { systemContent, userContent } = buildSystemAndUserPrompts(
    submission,
    settings,
    existingTextsToAvoid
  );

  if (settings.aiProvider === 'gemini') {
    return callGeminiApi(
      settings.geminiApiKey,
      settings.geminiModel || 'gemini-2.5-flash',
      systemContent,
      userContent
    );
  }

  if (settings.aiProvider === 'antigravity_custom') {
    return callOpenAiCompatibleApi(
      settings.customApiBaseUrl,
      settings.customApiKey,
      settings.customModel || 'gemini-2.5-pro',
      systemContent,
      userContent,
      'Antigravity / 커스텀 API',
      false
    );
  }

  return callOpenAiCompatibleApi(
    'https://api.openai.com/v1',
    settings.openaiApiKey,
    settings.openaiModel || 'gpt-4o-mini',
    systemContent,
    userContent,
    'OpenAI API',
    true
  );
}

/** @deprecated 하위 호환용 별칭 — generateRecordViaAI 사용 */
export const generateRecordViaOpenAI = generateRecordViaAI;

export async function testAiApiConnection(
  settings: TeacherSettings
): Promise<{ ok: boolean; message: string }> {
  try {
    const sys = '간단히 한국어로 한 문장만 답하세요.';
    const usr = '연결 확인 테스트입니다. "연결 성공"이라고 답하세요.';
    let reply = '';

    if (settings.aiProvider === 'gemini') {
      reply = await callGeminiApi(
        settings.geminiApiKey,
        settings.geminiModel || 'gemini-2.5-flash',
        sys,
        usr
      );
    } else if (settings.aiProvider === 'antigravity_custom') {
      reply = await callOpenAiCompatibleApi(
        settings.customApiBaseUrl,
        settings.customApiKey,
        settings.customModel || 'gemini-2.5-pro',
        sys,
        usr,
        'Antigravity / 커스텀 API',
        false
      );
    } else {
      reply = await callOpenAiCompatibleApi(
        'https://api.openai.com/v1',
        settings.openaiApiKey,
        settings.openaiModel || 'gpt-4o-mini',
        sys,
        usr,
        'OpenAI API',
        true
      );
    }

    return {
      ok: true,
      message: `${getAiProviderLabel(settings.aiProvider)} 연결 성공! (응답: ${reply.slice(0, 40)})`,
    };
  } catch (err) {
    return {
      ok: false,
      message: String(err),
    };
  }
}

function sanitizeExcelFormula(value: string): string {
  if (/^[=+\-@]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

const EXPORT_CIRCLED = ['①', '②', '③', '④', '⑤'];

function compareByClassAndNumber(a: Submission, b: Submission): number {
  const parseCls = (cls: string): [number, number] => {
    const m = String(cls || '').match(/(\d+)\D+(\d+)/);
    if (m) return [Number(m[1]), Number(m[2])];
    const n = Number(String(cls || '').replace(/\D/g, ''));
    return [5, Number.isFinite(n) ? n : 999];
  };
  const [ga, ca] = parseCls(a.className);
  const [gb, cb] = parseCls(b.className);
  if (ga !== gb) return ga - gb;
  if (ca !== cb) return ca - cb;
  const na = Number(a.studentNumber) || 999;
  const nb = Number(b.studentNumber) || 999;
  if (na !== nb) return na - nb;
  return a.studentName.localeCompare(b.studentName, 'ko');
}

function formatAnswerForExport(ans: GradedAnswer, q?: Question): string {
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
        ? `${EXPORT_CIRCLED[idx] ?? `${idx + 1}번`} ${q.choices[idx]}`
        : q.choices[idx];
    }
  }
  return String(ans.studentResponse).trim();
}

function formatCorrectForExport(q?: Question): string {
  if (!q) return '-';
  if (q.type === 'multiple_choice' && typeof q.answer === 'number' && q.choices?.[q.answer]) {
    return `${EXPORT_CIRCLED[q.answer] ?? `${q.answer + 1}번`} ${q.choices[q.answer]}`;
  }
  if (q.type === 'true_false' && typeof q.answer === 'number' && q.choices?.[q.answer]) {
    return q.choices[q.answer];
  }
  if (q.type === 'short_answer' && q.acceptedAnswers?.length) {
    return q.acceptedAnswers[0];
  }
  if (q.type === 'descriptive') {
    return q.rubric?.sampleAnswer || (q.rubric?.keywords ?? []).join(', ') || '교사확인';
  }
  return '-';
}

function buildWrongExportInfo(sub: Submission) {
  const wrongItems = sub.answers
    .map((ans, idx) => ({
      ans,
      idx,
      q: getQuestionById(ans.questionId),
    }))
    .filter(({ ans }) =>
      ans.type === 'descriptive' ? ans.earnedPoints < ans.maxPoints : ans.isCorrect === false
    );

  const summary =
    wrongItems.length === 0
      ? '없음 (만점)'
      : wrongItems
          .map(({ ans, q }) => {
            const promptShort = (q?.prompt ?? ans.questionId).replace(/\s+/g, ' ').slice(0, 26);
            return `${ans.questionId}[${promptShort}…] (학생:${formatAnswerForExport(ans, q)} / 정답:${formatCorrectForExport(q)})`;
          })
          .join(' | ');

  return {
    wrongCount: wrongItems.length,
    summary,
    wrongItems,
  };
}

export function exportRecordsToXlsx(
  submissions: Submission[],
  drafts: Record<string, string>,
  settings: TeacherSettings,
  classLabel?: string
): void {
  const wb = XLSX.utils.book_new();
  const today = new Date().toISOString().slice(0, 10);
  const sorted = [...submissions].sort(compareByClassAndNumber);

  const classGradeRows = sorted.map((s) => {
    const wrong = buildWrongExportInfo(s);
    return {
      '학반': s.className,
      '번호': String(s.studentNumber),
      '이름': s.studentName || '',
      '총점': s.totalScore,
      '만점': s.maxScore,
      '정답률(%)': s.percentage,
      '성취수준': s.achievementLevel,
      '1단원': s.unitScores[1] ?? '-',
      '2단원': s.unitScores[2] ?? '-',
      '3단원': s.unitScores[3] ?? '-',
      '틀린문항수': wrong.wrongCount,
      '틀린문제·학생답안': sanitizeExcelFormula(wrong.summary),
      '채점상태': s.gradingStatus,
      '제출시각': s.submittedAt,
    };
  });

  const wsGrades = XLSX.utils.json_to_sheet(classGradeRows);
  wsGrades['!cols'] = [
    { wch: 8 },
    { wch: 7 },
    { wch: 12 },
    { wch: 8 },
    { wch: 8 },
    { wch: 11 },
    { wch: 10 },
    { wch: 9 },
    { wch: 9 },
    { wch: 9 },
    { wch: 11 },
    { wch: 68 },
    { wch: 16 },
    { wch: 20 },
  ];

  const wrongDetailRows: Record<string, string | number>[] = [];
  for (const s of sorted) {
    const wrong = buildWrongExportInfo(s);
    for (const { ans, q } of wrong.wrongItems) {
      wrongDetailRows.push({
        '학반': s.className,
        '번호': String(s.studentNumber),
        '이름': s.studentName || '',
        '문항ID': ans.questionId,
        '단원': q ? getUnitTitle(q.unitNumber) : `${ans.unitNumber}단원`,
        '문제': sanitizeExcelFormula(q?.prompt ?? ans.questionId),
        '학생이 체크한 답': sanitizeExcelFormula(formatAnswerForExport(ans, q)),
        '정답 / 모범답안': sanitizeExcelFormula(formatCorrectForExport(q)),
        '배점': `${ans.earnedPoints}/${ans.maxPoints}`,
        '제출시각': s.submittedAt,
      });
    }
  }
  const wsWrong = XLSX.utils.json_to_sheet(
    wrongDetailRows.length > 0
      ? wrongDetailRows
      : [{ '안내': '오답 문항이 없습니다.' }]
  );
  wsWrong['!cols'] = [
    { wch: 8 },
    { wch: 7 },
    { wch: 12 },
    { wch: 10 },
    { wch: 14 },
    { wch: 52 },
    { wch: 28 },
    { wch: 28 },
    { wch: 10 },
    { wch: 20 },
  ];

  const summaryRows = sorted.map((s) => {
    const code = getStudentCode(s);
    const text = (drafts[s.submissionId] ?? s.record?.recordText ?? '').trim();
    const reviewLabel =
      !text
        ? '미작성'
        : s.record?.reviewStatus === 'approved'
          ? '교사 검토 완료(채택)'
          : '검토 필요(초안)';
    return {
      '학반': s.className,
      '번호': String(s.studentNumber),
      '학생코드': code,
      '이름(교사확인용)': s.studentName || '',
      '교과학습발달상황(과학 5-2)': sanitizeExcelFormula(text),
      '검토 상태': reviewLabel,
    };
  });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 10 },
    { wch: 8 },
    { wch: 14 },
    { wch: 14 },
    { wch: 75 },
    { wch: 20 },
  ];

  for (let r = 1; r <= summaryRows.length; r++) {
    const codeCell = wsSummary[XLSX.utils.encode_cell({ r, c: 2 })];
    if (codeCell) codeCell.t = 's';
    const numCell = wsSummary[XLSX.utils.encode_cell({ r, c: 1 })];
    if (numCell) numCell.t = 's';
  }

  const detailRows = submissions.map((s) => {
    const code = getStudentCode(s);
    const text = (drafts[s.submissionId] ?? s.record?.recordText ?? '').trim();
    const metrics = analyzeRecordText(text, settings.targetMaxBytes);
    const status =
      !text
        ? '미작성'
        : s.record?.reviewStatus === 'approved'
          ? '채택(검토완료)'
          : '초안(검토필요)';
    return {
      '학생코드': code,
      '항목': '교과학습발달상황(성취수준 및 특기사항)',
      '교과·영역': '5-2 과학 (1~3단원)',
      '본문': sanitizeExcelFormula(text),
      '버전·채택 상태': status,
      '문장 수': metrics.sentences,
      '글자 수(공백포함)': metrics.charsWithSpaces,
      '바이트 수(2026기준)': metrics.neisBytes,
      '목표 분량 충족': !text ? '-' : metrics.withinByteTarget ? '충족' : '초과 확인 필요',
      '점수/성취수준': `${s.totalScore}/${s.maxScore} (${s.percentage}%, ${s.achievementLevel})`,
      '검토 사항': s.gradingStatus,
    };
  });

  const wsDetail = XLSX.utils.json_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 14 },
    { wch: 32 },
    { wch: 20 },
    { wch: 75 },
    { wch: 16 },
    { wch: 10 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 24 },
    { wch: 18 },
  ];
  for (let r = 1; r <= detailRows.length; r++) {
    const codeCell = wsDetail[XLSX.utils.encode_cell({ r, c: 0 })];
    if (codeCell) codeCell.t = 's';
  }

  const approvedCount = submissions.filter(
    (s) =>
      s.record?.reviewStatus === 'approved' &&
      (drafts[s.submissionId] ?? s.record?.recordText ?? '').trim()
  ).length;
  const writtenCount = submissions.filter((s) =>
    Boolean((drafts[s.submissionId] ?? s.record?.recordText ?? '').trim())
  ).length;

  const infoRows = [
    { '구분': '내보내기 일자', '내용': today },
    {
      '구분': '포함 범위',
      '내용': `2026학년도 5학년 2학기 과학(아이스크림 1~3단원) — 총 ${submissions.length}명 (작성 ${writtenCount}명 / 교사검토완료 ${approvedCount}명)`,
    },
    {
      '구분': '적용 기재요령',
      '내용': '2026 초등 학교생활기록부 기재요령 (교과학습발달상황 — 성취수준 및 특기사항, p.100·p.150)',
    },
    {
      '구분': '바이트 검산 기준',
      '내용': '한글 3바이트, 영문·숫자·공백 1바이트, 엔터(줄바꿈) 1바이트 (2026 초등 기재요령 p.150 기준)',
    },
    {
      '구분': '교사 목표 분량',
      '내용': `약 ${settings.targetSentences}문장 / ${settings.targetMaxBytes}바이트 이내 (2026년 초등 성취수준 및 특기사항 공식 상한 제한 없음)`,
    },
    {
      '구분': '필수 확인 사항',
      '내용': '본 파일은 교사 정리·검토용이며 NEIS 자동 등록 파일이 아닙니다. 최종 입력 전 실제 수행과의 일치, 허위·과장 여부, 기재 금지 사항 준수 여부를 반드시 확인해 주세요.',
    },
  ];
  const wsInfo = XLSX.utils.json_to_sheet(infoRows);
  wsInfo['!cols'] = [{ wch: 22 }, { wch: 90 }];

  XLSX.utils.book_append_sheet(wb, wsGrades, '반별성적표');
  XLSX.utils.book_append_sheet(wb, wsWrong, '오답상세');
  XLSX.utils.book_append_sheet(wb, wsSummary, '학생별정리');
  XLSX.utils.book_append_sheet(wb, wsDetail, '작성내역');
  XLSX.utils.book_append_sheet(wb, wsInfo, '내보내기안내');

  const suffix = classLabel && classLabel !== 'all' ? `_${classLabel}` : '_전체';
  XLSX.writeFile(wb, `5-2_과학_교과학습발달상황${suffix}_${today}.xlsx`);
}

export function exportRecordsToCsv(
  submissions: Submission[],
  drafts: Record<string, string>,
  classLabel?: string
): void {
  const sorted = [...submissions].sort(compareByClassAndNumber);
  const headers = [
    '학반',
    '번호',
    '이름(교사확인용)',
    '학생코드',
    '총점',
    '만점',
    '정답률(%)',
    '성취수준',
    '1단원',
    '2단원',
    '3단원',
    '틀린문항수',
    '틀린문제·학생답안',
    '교과학습발달상황',
    '문장수',
    '글자수',
    '나이스바이트',
    '검토상태',
    '제출시각',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = sorted.map((s) => {
    const text = (drafts[s.submissionId] ?? s.record?.recordText ?? '').trim();
    const wrong = buildWrongExportInfo(s);
    const review =
      !text
        ? '미작성'
        : s.record?.reviewStatus === 'approved'
          ? '교사검토완료'
          : '초안(검토필요)';
    return [
      s.className,
      s.studentNumber,
      s.studentName,
      getStudentCode(s),
      s.totalScore,
      s.maxScore,
      s.percentage,
      s.achievementLevel,
      s.unitScores[1] ?? '-',
      s.unitScores[2] ?? '-',
      s.unitScores[3] ?? '-',
      wrong.wrongCount,
      wrong.summary,
      text,
      countSentences(text),
      text.length,
      countNeisBytes(text),
      review,
      s.submittedAt,
    ]
      .map(escapeCsv)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const suffix = classLabel && classLabel !== 'all' ? `_${classLabel}` : '_전체';
  link.download = `5-2_과학_교과학습발달상황${suffix}_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
