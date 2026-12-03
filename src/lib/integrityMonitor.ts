import type { GradedAnswer, IntegrityFlag, IntegrityTelemetry, Submission } from '../types';

const LAZY_KEYWORDS = [
  '모름',
  '몰라',
  '몰라요',
  '모르겠',
  '모르겟',
  '패스',
  'pass',
  '없음',
  '없어요',
  '글쎄',
  '그냥',
  '찍음',
  '찍었',
  '암거나',
  '아무거나',
  '모르겠음',
  '모르겠습니다',
  '비밀',
  '노코멘트',
  '안함',
];

const KEYBOARD_MASH_PATTERNS = [
  /[ㄱ-ㅎㅏ-ㅣ]{2,}/, // 자음/모음 나열 (ㅋㅋ, ㅎㅎ, ㅁㄴㅇㄹ, ㅇㅇ 등)
  /(.)\1{2,}/, // 동일 문자 3회 이상 반복 (가가가, ..., ???, 111)
  /^[a-zA-Z]{2,}$/, // 과학 한글 답안에 영문 키보드 난타 (asdf, qwer 등)
  /^[0-9\s.,?!~`@#$%^&*()_\-+=]+$/, // 숫자/특수문자만 입력 (단답형 숫자 제외 처리)
];

/**
 * 주관식(단답형/서술형) 찍기·무성의 응답 판별
 */
export function detectNonsenseSubjective(
  response: string,
  type: 'short_answer' | 'descriptive',
  questionPrompt = ''
): string | null {
  const trimmed = response.trim();
  if (!trimmed) {
    return type === 'descriptive' ? '서술형 미작성' : null;
  }

  const compact = trimmed.replace(/\s+/g, '').toLowerCase();

  // 1) 회피/무성의 키워드
  for (const kw of LAZY_KEYWORDS) {
    if (compact === kw || (compact.length <= 10 && compact.includes(kw))) {
      return `무성의 응답("${trimmed.slice(0, 15)}")`;
    }
  }

  // 2) 자음·모음 나열 / 동일 글자 반복 / 키보드 난타
  if (KEYBOARD_MASH_PATTERNS[0].test(compact)) {
    return `자음·모음 나열("${trimmed.slice(0, 15)}")`;
  }
  if (KEYBOARD_MASH_PATTERNS[1].test(compact)) {
    return `문자 반복 찍기("${trimmed.slice(0, 15)}")`;
  }
  if (KEYBOARD_MASH_PATTERNS[2].test(compact) && compact !== 'o' && compact !== 'x') {
    return `영문 난타 의심("${trimmed.slice(0, 15)}")`;
  }

  // 단답형에서 "2", "2번", "℃" 같은 정상 숫자 정답은 허용
  if (type === 'descriptive') {
    if (KEYBOARD_MASH_PATTERNS[3].test(trimmed)) {
      return `숫자·기호만 입력("${trimmed.slice(0, 15)}")`;
    }
    if (compact.length < 6) {
      return `서술형 초단문 찍기(${compact.length}자: "${trimmed}")`;
    }
    // 문제 지문을 그대로 복사/베껴 적은 경우
    if (questionPrompt && compact.length >= 10) {
      const promptCompact = questionPrompt.replace(/\s+/g, '').toLowerCase();
      if (promptCompact.includes(compact)) {
        return '문제 문장 그대로 베껴 적기';
      }
    }
  }

  return null;
}

export function evaluateSubmissionIntegrity(params: {
  startedAtIso: string;
  durationSeconds: number;
  tabSwitchCount: number;
  totalAwaySeconds: number;
  pasteAttemptCount: number;
  answers: GradedAnswer[];
  promptByQuestionId: Record<string, string>;
}): IntegrityTelemetry {
  const {
    startedAtIso,
    durationSeconds,
    tabSwitchCount,
    totalAwaySeconds,
    pasteAttemptCount,
    answers,
    promptByQuestionId,
  } = params;

  const flags: IntegrityFlag[] = [];
  const totalQ = Math.max(1, answers.length);
  const avgSecondsPerQuestion = Math.round((durationSeconds / totalQ) * 10) / 10;

  // 1) 화면 이탈 / 탭 전환 감지
  if (tabSwitchCount >= 3 || totalAwaySeconds >= 20) {
    flags.push({
      code: 'tab_switch',
      severity: 'high',
      message: `시험 중 화면 이탈 ${tabSwitchCount}회 (총 ${totalAwaySeconds}초 이탈 — 검색·외부 앱 의심)`,
    });
  } else if (tabSwitchCount >= 1) {
    flags.push({
      code: 'tab_switch',
      severity: 'warn',
      message: `시험 중 화면 이탈 ${tabSwitchCount}회 (총 ${totalAwaySeconds}초)`,
    });
  }

  // 2) 붙여넣기 시도 감지
  if (pasteAttemptCount >= 1) {
    flags.push({
      code: 'paste_attempt',
      severity: pasteAttemptCount >= 2 ? 'high' : 'warn',
      message: `답안 칸 붙여넣기 시도 ${pasteAttemptCount}회 차단됨`,
    });
  }

  // 3) 초고속 찍기 감지 (문항당 평균 4.5초 미만, 예: 20문항 90초 미만)
  if (answers.length >= 10 && avgSecondsPerQuestion < 4.5) {
    flags.push({
      code: 'fast_submit',
      severity: 'high',
      message: `초고속 제출 (${durationSeconds}초, 문항당 평균 ${avgSecondsPerQuestion}초 — 찍기 의심)`,
    });
  } else if (answers.length >= 10 && avgSecondsPerQuestion < 7) {
    flags.push({
      code: 'fast_submit',
      severity: 'warn',
      message: `매우 빠른 제출 (${durationSeconds}초, 문항당 평균 ${avgSecondsPerQuestion}초)`,
    });
  }

  // 4) 객관식 한 번호 몰아찍기 감지
  const mcAnswers = answers.filter(
    (a) => a.type === 'multiple_choice' && typeof a.studentResponse === 'number'
  );
  let sameChoiceRatio = 0;
  if (mcAnswers.length >= 6) {
    const counts: Record<number, number> = {};
    for (const a of mcAnswers) {
      const idx = a.studentResponse as number;
      counts[idx] = (counts[idx] ?? 0) + 1;
    }
    const maxEntry = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (maxEntry) {
      sameChoiceRatio = Math.round((maxEntry[1] / mcAnswers.length) * 100);
      if (sameChoiceRatio >= 80) {
        flags.push({
          code: 'same_choice_spam',
          severity: 'high',
          message: `객관식 ${Number(maxEntry[0]) + 1}번 몰아찍기 (${sameChoiceRatio}%)`,
        });
      }
    }
  }

  // 5) 주관식(단답형·서술형) 찍기/무성의 감지
  const nonsenseQuestionIds: string[] = [];
  for (const a of answers) {
    if (a.type === 'short_answer' || a.type === 'descriptive') {
      const text = typeof a.studentResponse === 'string' ? a.studentResponse : '';
      const reason = detectNonsenseSubjective(
        text,
        a.type,
        promptByQuestionId[a.questionId] ?? ''
      );
      if (reason) {
        nonsenseQuestionIds.push(a.questionId);
        flags.push({
          code: 'subjective_nonsense',
          severity: a.type === 'descriptive' ? 'high' : 'warn',
          questionId: a.questionId,
          message: `${a.questionId} 주관식 찍기/무성의 의심: ${reason}`,
        });
      }
    }
  }

  const hasHigh = flags.some((f) => f.severity === 'high');
  const riskLevel: IntegrityTelemetry['riskLevel'] = hasHigh
    ? 'high'
    : flags.length > 0
      ? 'caution'
      : 'normal';

  return {
    startedAt: startedAtIso,
    durationSeconds,
    avgSecondsPerQuestion,
    tabSwitchCount,
    totalAwaySeconds,
    pasteAttemptCount,
    sameChoiceRatio,
    nonsenseQuestionIds,
    riskLevel,
    flags,
  };
}

function getBigrams(str: string): Set<string> {
  const clean = str.replace(/\s+/g, '').toLowerCase();
  const set = new Set<string>();
  for (let i = 0; i < clean.length - 1; i++) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

function bigramSimilarity(a: string, b: string): number {
  const setA = getBigrams(a);
  const setB = getBigrams(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersect = 0;
  for (const gram of setA) {
    if (setB.has(gram)) intersect++;
  }
  const union = setA.size + setB.size - intersect;
  return union > 0 ? intersect / union : 0;
}

/**
 * 전교생 교차 검사 (교사 대시보드용):
 * 1) 동일 학생코드 중복 재응시 탐지
 * 2) 학생 간 서술형 답안 베끼기(유사도 80% 이상) 탐지
 */
export function auditCrossStudentIntegrity(
  submissions: Submission[]
): Record<string, IntegrityFlag[]> {
  const extraFlags: Record<string, IntegrityFlag[]> = {};
  const pushFlag = (subId: string, flag: IntegrityFlag) => {
    if (!extraFlags[subId]) extraFlags[subId] = [];
    extraFlags[subId].push(flag);
  };

  // 1) 동일 학생코드 중복 제출 검사
  const byCode = new Map<string, Submission[]>();
  for (const s of submissions) {
    const code = (s.studentCode || `${s.className}-${s.studentNumber}`).trim();
    if (!code) continue;
    byCode.set(code, [...(byCode.get(code) ?? []), s]);
  }
  for (const [code, list] of byCode.entries()) {
    if (list.length > 1) {
      for (const s of list) {
        pushFlag(s.submissionId, {
          code: 'duplicate_submission',
          severity: 'high',
          message: `동일 학생코드(${code}) 중복 제출 ${list.length}회 감지 (재응시 확인 필요)`,
        });
      }
    }
  }

  // 2) 서술형 문항별 학생 간 유사도(베끼기) 교차 검사
  const descByQuestion = new Map<
    string,
    Array<{ subId: string; code: string; name: string; text: string }>
  >();

  for (const s of submissions) {
    const code = s.studentCode || `${s.className}-${s.studentNumber}`;
    for (const a of s.answers) {
      if (a.type !== 'descriptive') continue;
      const text = typeof a.studentResponse === 'string' ? a.studentResponse.trim() : '';
      if (text.replace(/\s+/g, '').length < 12) continue;
      const list = descByQuestion.get(a.questionId) ?? [];
      list.push({ subId: s.submissionId, code, name: s.studentName, text });
      descByQuestion.set(a.questionId, list);
    }
  }

  for (const [qId, entries] of descByQuestion.entries()) {
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        if (entries[i].code === entries[j].code) continue;
        const sim = bigramSimilarity(entries[i].text, entries[j].text);
        if (sim >= 0.8) {
          const pct = Math.round(sim * 100);
          pushFlag(entries[i].subId, {
            code: 'similar_descriptive',
            severity: 'high',
            questionId: qId,
            message: `${qId} 서술형 답안 베끼기 의심: ${entries[j].code}(${entries[j].name}) 학생과 ${pct}% 일치`,
          });
          pushFlag(entries[j].subId, {
            code: 'similar_descriptive',
            severity: 'high',
            questionId: qId,
            message: `${qId} 서술형 답안 베끼기 의심: ${entries[i].code}(${entries[i].name}) 학생과 ${pct}% 일치`,
          });
        }
      }
    }
  }

  return extraFlags;
}

export function formatDurationKorean(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '-';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m}분 ${s}초` : `${s}초`;
}
