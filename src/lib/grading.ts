import { achievementLevels, getStandardDescription } from '../data/curriculum';
import { detectNonsenseSubjective } from './integrityMonitor';
import type { GradedAnswer, Question, StandardSummaryItem } from '../types';

function normalizeBasicText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/①/g, '1')
    .replace(/②/g, '2')
    .replace(/③/g, '3')
    .replace(/④/g, '4')
    .replace(/⑤/g, '5')
    .replace(/㎜/g, 'mm')
    .replace(/[−–—]/g, '-')
    .replace(/(°\s*c|도\s*c|℃)/gi, '℃')
    .replace(/(\d+)\s*도씨/g, '$1도')
    .replace(/[.,!?'"()[\]{}:;~·\-_/]/g, ' ')
    .replace(/\s+/g, '');
}

const normalizeShortAnswer = normalizeBasicText;
const normalizeTextForKeyword = normalizeBasicText;

// 초성·중성·종성 분해 + ㅐ/ㅔ, ㅒ/ㅖ, ㅙ/ㅚ/ㅞ 등 초등 빈발 맞춤법 혼동 통일
function normalizeOrthography(value: string): string {
  const clean = normalizeBasicText(value);
  let out = '';
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const cho = Math.floor(offset / 588);
      let jung = Math.floor((offset % 588) / 28);
      const jong = offset % 28;
      if (jung === 1 || jung === 3 || jung === 7) jung = 5; // ㅐ,ㅒ,ㅖ -> ㅔ
      else if (jung === 10 || jung === 11) jung = 15; // ㅙ,ㅚ -> ㅞ
      out += String.fromCharCode(0x1100 + cho, 0x1161 + jung);
      if (jong > 0) out += String.fromCharCode(0x11a7 + jong);
    } else {
      out += clean[i];
    }
  }
  return out;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[n];
}

const TRAILING_ENDING_SUFFIXES = [
  '입니다',
  '이에요',
  '예요',
  '에요',
  '이요',
  '이다',
  '현상',
  '작용',
  '방법',
  '원리',
  '상태',
  '으로',
  '에서',
  '요',
  '다',
  '임',
  '은',
  '는',
  '이',
  '가',
  '을',
  '를',
  '로',
  '에',
  '의',
];

function stripKoreanEndings(compact: string): string {
  let s = compact;
  for (let pass = 0; pass < 2; pass++) {
    let changed = false;
    for (const suf of TRAILING_ENDING_SUFFIXES) {
      if (s.length > suf.length + 1 && s.endsWith(suf)) {
        s = s.slice(0, s.length - suf.length);
        changed = true;
        break;
      }
    }
    if (!changed) break;
  }
  return s;
}

const SCIENCE_DISTINGUISH_GROUPS: string[][] = [
  ['육풍', '해풍'],
  ['고기압', '저기압'],
  ['전도', '대류', '복사'],
  ['증발', '응결', '용해'],
  ['높은', '낮은', '높아', '낮아'],
  ['크다', '작다', '큰', '작은'],
  ['위층', '아래층'],
  ['안개', '구름', '이슬', '서리', '눈', '비'],
  ['모래', '자갈', '소금', '설탕', '좁쌀'],
  ['철', '구리', '알루미늄', '유리'],
  ['영하', '영상'],
];

function containsDistinguishTerm(text: string, term: string): boolean {
  return term.length === 1 ? text === term : text.includes(term);
}

function hasDistinguishConflict(student: string, target: string): boolean {
  for (const group of SCIENCE_DISTINGUISH_GROUPS) {
    const targetTerms = group.filter((t) => containsDistinguishTerm(target, t));
    if (targetTerms.length === 0) continue;
    const studentHasTarget = targetTerms.some((t) => containsDistinguishTerm(student, t));
    if (studentHasTarget) continue;
    const otherConflict = group.some(
      (t) => !targetTerms.includes(t) && containsDistinguishTerm(student, t)
    );
    if (otherConflict) return true;
  }
  return false;
}

function extractDigits(s: string): string {
  return (s.match(/\d+/g) ?? []).join(',');
}

function isKoreanFuzzyMatch(
  studentCompact: string,
  targetCompact: string,
  tighter = false
): boolean {
  if (!studentCompact || !targetCompact) return false;
  if (studentCompact === targetCompact) return true;

  // 숫자 포함된 정답(예: 23℃, 2번)은 숫자가 정확히 일치할 때만 오타 허용
  const targetDigits = extractDigits(targetCompact);
  if (targetDigits.length > 0 && extractDigits(studentCompact) !== targetDigits) {
    return false;
  }

  // 1글자 단어(눈, 비, 열, 체, 숯)는 오타 퍼지 매칭 금지
  if (targetCompact.length < 2 || studentCompact.length < 2) return false;
  if (
    Math.abs(studentCompact.length - targetCompact.length) >
    Math.max(1, Math.floor(targetCompact.length * 0.35))
  ) {
    return false;
  }

  if (hasDistinguishConflict(studentCompact, targetCompact)) return false;

  const jA = normalizeOrthography(studentCompact);
  const jB = normalizeOrthography(targetCompact);
  if (jA === jB) return true;

  const maxLen = Math.max(jA.length, jB.length);
  const d = levenshteinDistance(jA, jB);
  const sim = 1 - d / Math.max(1, maxLen);

  if (targetCompact.length === 2) {
    return d <= 1 && maxLen >= 5 && sim >= (tighter ? 0.82 : 0.8);
  }
  if (targetCompact.length === 3) {
    return d <= (tighter ? 1 : 2) && sim >= (tighter ? 0.78 : 0.72);
  }
  const maxAllowed = tighter
    ? Math.min(2, Math.floor(maxLen * 0.2))
    : Math.min(4, Math.floor(maxLen * 0.25));
  return d <= maxAllowed && sim >= (tighter ? 0.78 : 0.74);
}

/**
 * 단답형 과학 용어 유의어/동의어 사전
 */
const SHORT_ANSWER_SYNONYMS: Record<string, string[]> = {
  흡착포: ['기름흡착포', '흡수포', '기름종이', '흡유포'],
  새활용: ['업사이클', '업사이클링'],
  담수화: ['해수담수화', '바닷물담수화', '식수화'],
  일기예보: ['날씨예보', '기상예보'],
  열화상사진기: ['열화상카메라', '적외선열화상카메라'],
  섭씨도: ['섭씨', '℃'],
  꺾은선: ['꺾은선그래프', '선그래프'],
  스타이로폼: ['스티로폼', '스치로폼'],
  에어캡: ['뽁뽁이', '단열에어캡'],
  보온병: ['보온텀블러', '텀블러', '진공보온병', '보온통'],
  적외선온도계: ['비접촉온도계', '비접촉식온도계', '비접촉식적외선온도계'],
  공기청정기: ['공기청정장치', '미세먼지청정기'],
  분리배출: ['분리수거', '재활용분리배출'],
  체감온도: ['느껴지는온도'],
  열변색붙임딱지: ['열변색스티커', '열변색딱지', '고온용열변색붙임딱지'],
  알루미늄캔: ['음료수캔', '금속캔', '알루미늄깡통'],
  구리: ['구리판', '구리막대'],
  스포이트: ['스포이드'],
  돋보기: ['확대경'],
  염전: ['소금밭'],
  기상위성: ['인공위성', '날씨위성'],
  풍속: ['바람빠르기', '바람의빠르기', '바람세기'],
  액체샘: ['구부'],
  열평형: ['열평형상태', '온도평형'],
  해풍: ['바닷바람', '바다바람'],
  육풍: ['땅바람', '육지바람'],
  이중창: ['겹창', '이중창문'],
  공기층: ['공기막'],
  진공: ['진공상태', '진공층'],
  체: ['고운체', '거름체'],
  거름: ['여과', '거르기'],
  증발: ['증발법', '증발현상'],
  응결: ['수증기응결', '수증기의응결'],
  전도: ['열전도'],
  용해: ['용해현상'],
  자석: ['전자석'],
  지속가능: ['지속가능성', '지속가능한'],
  영하: ['마이너스'],
};

/**
 * 초등 5-2 과학(혼합물·날씨·열) 핵심어 동의어/어간 사전
 * 학생이 교과서 용어를 약간 풀어서 쓰거나 오타를 내도 공정하게 키워드를 인식합니다.
 */
const SCIENCE_KEYWORD_SYNONYMS: Record<string, string[]> = {
  '섞이지 않': ['섞이지않', '안섞', '층이나뉘', '층이생', '분리되'],
  '녹지 않': ['녹지않', '안녹', '물에안녹', '가라앉'],
  위층: ['위에뜨', '위로뜨', '위에있', '떠있', '위쪽'],
  얇: ['얇게', '얇은', '퍼져', '넓게퍼'],
  스포이트: ['빨아들', '스포이드'],
  흡착포: ['기름종이', '흡수포', '기름만흡수'],
  자석: ['자성', '철에붙', '끌어당'],
  거름: ['거름종이', '걸러', '거르', '깔때기', '여과'],
  증발: ['끓여', '끓이', '가열', '말려', '말리', '날아가', '증발접시'],
  체: ['체로', '구멍', '알갱이크기', '크기차이'],
  용해: ['녹아', '녹여', '녹이', '물에녹'],
  응결: ['물방울', '이슬', '식어', '차가운표면', '맺히', '맺혀'],
  구름: ['하늘높이', '물방울과얼음', '상승'],
  안개: ['지표면', '땅가까이', '낮은곳'],
  습도: ['건습구', '수증기양', '습한정도', '젖은'],
  고기압: ['기압이높', '기압높', '높은기압', '공기가무거'],
  저기압: ['기압이낮', '기압낮', '낮은기압', '공기가가벼'],
  바람: ['공기이동', '공기가이동', '해풍', '육풍', '고기압에서저기압'],
  전도: ['고체', '직접전달', '따라전달', '금속', '구리판', '열이퍼'],
  대류: ['액체', '기체', '위로올라가', '아래로내려', '순환', '데워진'],
  복사: ['직접전달', '태양열', '공기없이', '빛처럼', '열기'],
  단열: ['열을막', '열이동막', '보온', '보냉', '스타이로폼', '스티로폼', '이중창', '공기층', '단열재'],
  온도계: ['눈높이', '눈금', '알코올온도계', '적외선온도계'],
  열: ['온도가높은', '높은곳에서낮은', '따뜻한곳에서차가운'],
  스타이로폼: ['스티로폼', '스치로폼'],
  에어캡: ['뽁뽁이'],
  알루미늄: ['은박지', '포일', '호일', '알루미늄포일'],
  포일: ['은박지', '호일', '알루미늄'],
  눈높이: ['눈의높이', '액체기둥끝'],
  액체샘: ['구부', '온도계아랫부분'],
  보안경: ['보호안경', '실험안경'],
  면장갑: ['장갑', '내열장갑'],
  이중창: ['겹창', '이중창문'],
  일교차: ['온도차', '온도차이', '낮과밤의기온차'],
  강수량: ['비오는양', '비의양'],
  수증기: ['물기체', '수분', '공기중물'],
  '물체 표면': ['표면', '겉면', '바깥쪽'],
  차가워: ['차갑', '온도가낮아', '식어'],
  '따뜻한 공기': ['더운공기', '데워진공기'],
  '차가운 공기': ['찬공기', '식은공기'],
  위로: ['위쪽', '올라가', '상승'],
  아래로: ['아래쪽', '내려오', '내려가', '하강'],
  순환: ['돌아', '돌고돌아'],
  새활용: ['업사이클', '업사이클링'],
  재사용: ['다시사용', '다시쓰', '재활용'],
  지속가능: ['지속가능한', '환경보호'],
  객관: ['객관적', '정확', '숫자'],
  밀봉: ['막아', '닫아', '틈을막'],
  틈새: ['틈', '빈틈', '구멍'],
  빠져나가: ['새어나가', '이동하', '손실'],
  절약: ['아끼', '줄이'],
  화상: ['데이지', '뜨거워'],
  '알갱이 크기': ['크기차이', '알갱이의크기'],
  '눈 크기': ['구멍크기', '체눈크기'],
  집게: ['실험집게', '핀셋'],
  기온: ['공기온도', '날씨온도'],
};

function matchesSingleTerm(compactAnswer: string, rawTerm: string): boolean {
  const termNorm = normalizeTextForKeyword(rawTerm);
  if (!termNorm) return false;
  if (compactAnswer.includes(termNorm)) return true;

  if (termNorm.length >= 2 && !hasDistinguishConflict(compactAnswer, termNorm)) {
    const orthoAnswer = normalizeOrthography(compactAnswer);
    const orthoTerm = normalizeOrthography(termNorm);
    if (orthoTerm.length >= 4 && orthoAnswer.includes(orthoTerm)) {
      return true;
    }
  }

  // 3자 이상 키워드는 서술형 문장 내 슬라이딩 윈도우 오타 매칭 허용
  if (termNorm.length >= 3 && compactAnswer.length >= 3) {
    const windowLens = new Set([termNorm.length]);
    if (termNorm.length >= 4) windowLens.add(termNorm.length - 1);
    if (compactAnswer.length >= termNorm.length + 1) windowLens.add(termNorm.length + 1);
    for (const wLen of windowLens) {
      for (let i = 0; i <= compactAnswer.length - wLen; i++) {
        const slice = compactAnswer.slice(i, i + wLen);
        if (isKoreanFuzzyMatch(slice, termNorm, true)) {
          return true;
        }
      }
    }
  }

  return false;
}

function matchesScienceKeyword(compactAnswer: string, rawKeyword: string): boolean {
  if (matchesSingleTerm(compactAnswer, rawKeyword)) return true;
  const kwNorm = normalizeTextForKeyword(rawKeyword);
  if (!kwNorm) return false;

  // Check synonym dictionary (both exact key & substring key matches)
  for (const [dictKey, aliases] of Object.entries(SCIENCE_KEYWORD_SYNONYMS)) {
    const dictNorm = normalizeTextForKeyword(dictKey);
    if (kwNorm === dictNorm || kwNorm.includes(dictNorm) || dictNorm.includes(kwNorm)) {
      if (matchesSingleTerm(compactAnswer, dictKey)) return true;
      if (aliases.some((alias) => matchesSingleTerm(compactAnswer, alias))) {
        return true;
      }
    }
  }

  // If keyword has multiple words separated by spaces, check each substantial token with typo/synonym tolerance
  const parts = rawKeyword
    .trim()
    .split(/\s+/)
    .filter((p) => normalizeTextForKeyword(p).length >= 2);
  if (
    parts.length >= 2 &&
    parts.every((p) => {
      if (matchesSingleTerm(compactAnswer, p)) return true;
      const pNorm = normalizeTextForKeyword(p);
      for (const [dictKey, aliases] of Object.entries(SCIENCE_KEYWORD_SYNONYMS)) {
        const dictNorm = normalizeTextForKeyword(dictKey);
        if (pNorm === dictNorm || dictNorm.includes(pNorm)) {
          if (aliases.some((alias) => matchesSingleTerm(compactAnswer, alias))) return true;
        }
      }
      return false;
    })
  ) {
    return true;
  }

  return false;
}

export interface ShortAnswerEvalResult {
  isCorrect: boolean;
  matchType: 'exact' | 'normalized' | 'synonym' | 'fuzzy_typo' | 'none';
  matchedAnswer?: string;
  feedbackNote?: string;
}

/**
 * 단답형 문항 오타·조사·어미·유사 답안 통합 판별기
 */
export function evaluateShortAnswer(
  question: Question,
  rawResponse: string | number | null | undefined
): ShortAnswerEvalResult {
  const raw = typeof rawResponse === 'string' ? rawResponse.trim() : String(rawResponse ?? '').trim();
  if (!raw) return { isCorrect: false, matchType: 'none' };

  const studentNorm = normalizeShortAnswer(raw);
  if (!studentNorm) return { isCorrect: false, matchType: 'none' };
  const studentStem = stripKoreanEndings(studentNorm);

  const rawAccepted = question.acceptedAnswers ?? [];
  const acceptedPairs = rawAccepted
    .map((acc) => {
      const norm = normalizeShortAnswer(acc);
      return { raw: acc, norm, stem: stripKoreanEndings(norm) };
    })
    .filter((item) => item.norm.length > 0);

  // 1) 완전 일치 또는 조사/어미 제거 일치 (기계적 무성의 가드보다 우선하여 "mm" 등 허용)
  for (const acc of acceptedPairs) {
    if (
      studentNorm === acc.norm ||
      studentNorm === acc.stem ||
      studentStem === acc.norm ||
      studentStem === acc.stem
    ) {
      return { isCorrect: true, matchType: 'exact', matchedAnswer: acc.raw };
    }
  }

  // 2) 무성의·찍기 응답 차단
  if (detectNonsenseSubjective(raw, 'short_answer', question.prompt)) {
    return { isCorrect: false, matchType: 'none' };
  }

  // 3) 과학 유의어·동의어 사전 매칭 (동의어에 대한 경미한 오타 포함)
  for (const acc of acceptedPairs) {
    const aliasSet = new Set<string>();
    for (const [key, list] of Object.entries(SHORT_ANSWER_SYNONYMS)) {
      const keyNorm = normalizeShortAnswer(key);
      const listNorm = list.map(normalizeShortAnswer);
      if (acc.norm === keyNorm || listNorm.includes(acc.norm)) {
        aliasSet.add(keyNorm);
        for (const item of listNorm) aliasSet.add(item);
      }
    }
    for (const aliasNorm of aliasSet) {
      if (
        studentNorm === aliasNorm ||
        studentStem === aliasNorm ||
        isKoreanFuzzyMatch(studentNorm, aliasNorm) ||
        isKoreanFuzzyMatch(studentStem, aliasNorm)
      ) {
        return {
          isCorrect: true,
          matchType: 'synonym',
          matchedAnswer: acc.raw,
          feedbackNote: `유사 답안 인정 (기준: ${acc.raw})`,
        };
      }
    }
  }

  // 4) 짧은 문장형 단답("열화상 사진기를 사용해요" 등) 포함 인정 (부정어/반의어 가드 적용)
  const hasNegation = /(아니|않|못|없)/.test(studentNorm);
  for (const acc of acceptedPairs) {
    const isPureDigits = /^\d+$/.test(acc.norm);
    if (acc.norm.length < 2 || isPureDigits) continue;
    const accHasNegation = /(아니|않|못|없)/.test(acc.norm);
    if (hasNegation && !accHasNegation) continue;
    if (
      studentNorm.includes(acc.norm) &&
      studentNorm.length <= acc.norm.length + 7 &&
      !hasDistinguishConflict(studentNorm, acc.norm)
    ) {
      return {
        isCorrect: true,
        matchType: 'normalized',
        matchedAnswer: acc.raw,
        feedbackNote: `유사 표현 인정 (기준: ${acc.raw})`,
      };
    }
  }

  // 5) 한국어 자모 분해 오타·모음 혼동(ㅐ/ㅔ, 받침 1개 오타 등) 허용
  for (const acc of acceptedPairs) {
    if (
      isKoreanFuzzyMatch(studentNorm, acc.norm) ||
      isKoreanFuzzyMatch(studentStem, acc.norm) ||
      isKoreanFuzzyMatch(studentNorm, acc.stem) ||
      isKoreanFuzzyMatch(studentStem, acc.stem)
    ) {
      return {
        isCorrect: true,
        matchType: 'fuzzy_typo',
        matchedAnswer: acc.raw,
        feedbackNote: `오타·유사 답안 인정 (기준: ${acc.raw})`,
      };
    }
  }

  return { isCorrect: false, matchType: 'none' };
}

export interface DescriptiveAutoGradeResult {
  earnedPoints: number;
  isCorrect: boolean;
  matchedKeywords: string[];
  missingKeywords: string[];
  reason: string;
}

/**
 * 서술형 문항 키워드 중심 자동 채점 엔진
 */
export function gradeDescriptiveByKeywords(
  question: Question,
  rawText: string
): DescriptiveAutoGradeResult {
  const text = rawText.trim();
  const compact = normalizeTextForKeyword(text);
  const keywords = question.rubric?.keywords ?? [];

  if (!text || compact.length < 4) {
    return {
      earnedPoints: 0,
      isCorrect: false,
      matchedKeywords: [],
      missingKeywords: [...keywords],
      reason: '답안 미작성 (0점)',
    };
  }

  if (detectNonsenseSubjective(text, 'descriptive', question.prompt)) {
    return {
      earnedPoints: 0,
      isCorrect: false,
      matchedKeywords: [],
      missingKeywords: [...keywords],
      reason: '무성의·비정상 응답 감지 (0점)',
    };
  }

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];
  for (const kw of keywords) {
    if (matchesScienceKeyword(compact, kw)) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  const totalKw = keywords.length;
  const maxPts = question.points;

  if (totalKw === 0) {
    // Fallback if a custom descriptive question has no keywords configured
    const score = compact.length >= 20 ? maxPts : compact.length >= 10 ? Math.round(maxPts * 0.6) : Math.round(maxPts * 0.3);
    return {
      earnedPoints: score,
      isCorrect: score / Math.max(1, maxPts) >= 0.7,
      matchedKeywords: [],
      missingKeywords: [],
      reason: `서술 길이 기반 자동 채점 (${score}/${maxPts}점)`,
    };
  }

  const ratio = matchedKeywords.length / totalKw;
  let earnedPoints = 0;
  let reason = '';

  if (ratio >= 0.7 || (matchedKeywords.length >= 3 && compact.length >= 14)) {
    earnedPoints = maxPts;
    reason = `핵심 키워드 ${matchedKeywords.length}/${totalKw}개 포함 (만점)`;
  } else if (ratio >= 0.45 || (matchedKeywords.length >= 2 && compact.length >= 10)) {
    earnedPoints = Math.max(1, Math.round(maxPts * 0.75));
    reason = `핵심 키워드 ${matchedKeywords.length}/${totalKw}개 포함 (부분 점수 75%)`;
  } else if (matchedKeywords.length >= 1) {
    earnedPoints = Math.max(1, Math.round(maxPts * 0.5));
    reason = `핵심 키워드 ${matchedKeywords.length}/${totalKw}개 포함 (부분 점수 50%)`;
  } else if (compact.length >= 18) {
    earnedPoints = Math.max(1, Math.round(maxPts * 0.2));
    reason = `핵심 키워드 미포함 · 성실 서술 기본 점수 (20%)`;
  } else {
    earnedPoints = 0;
    reason = `핵심 키워드 0/${totalKw}개 포함 (0점)`;
  }

  const isCorrect = maxPts > 0 && earnedPoints / maxPts >= 0.7;

  return {
    earnedPoints,
    isCorrect,
    matchedKeywords,
    missingKeywords,
    reason,
  };
}

export function getAchievementLevelLabel(percentage: number): string {
  const sorted = [...achievementLevels].sort((a, b) => b.minPercent - a.minPercent);
  const found = sorted.find((level) => percentage >= level.minPercent);
  return found ? found.label : '노력 요함';
}

export function gradeSubmission(
  questions: Question[],
  rawResponses: Record<string, string | number>,
  options?: { autoGradeDescriptive?: boolean }
): {
  answers: GradedAnswer[];
  totalScore: number;
  maxScore: number;
  percentage: number;
  achievementLevel: string;
  unitScores: Record<number, string>;
  standardSummary: Record<string, StandardSummaryItem>;
  gradingStatus: string;
} {
  const autoGradeDescriptive = options?.autoGradeDescriptive ?? true;
  let hasDescriptivePending = false;
  let hasAutoGradedDescriptive = false;

  const answers: GradedAnswer[] = questions.map((q) => {
    const resp = rawResponses[q.id] ?? null;

    if (q.type === 'multiple_choice' || q.type === 'true_false') {
      const isCorrect = typeof resp === 'number' && resp === q.answer;
      return {
        questionId: q.id,
        unitNumber: q.unitNumber,
        standardCode: q.standardCode,
        type: q.type,
        studentResponse: resp,
        earnedPoints: isCorrect ? q.points : 0,
        maxPoints: q.points,
        isCorrect,
        recordTag: q.recordTag,
      };
    }

    if (q.type === 'short_answer') {
      const text = typeof resp === 'string' ? resp : '';
      const shortEval = evaluateShortAnswer(q, text);
      return {
        questionId: q.id,
        unitNumber: q.unitNumber,
        standardCode: q.standardCode,
        type: q.type,
        studentResponse: text,
        earnedPoints: shortEval.isCorrect ? q.points : 0,
        maxPoints: q.points,
        isCorrect: shortEval.isCorrect,
        recordTag: q.recordTag,
        autoGradedReason: shortEval.feedbackNote,
      };
    }

    // Descriptive question
    const text = typeof resp === 'string' ? resp.trim() : '';
    if (autoGradeDescriptive) {
      hasAutoGradedDescriptive = true;
      const auto = gradeDescriptiveByKeywords(q, text);
      return {
        questionId: q.id,
        unitNumber: q.unitNumber,
        standardCode: q.standardCode,
        type: q.type,
        studentResponse: text,
        earnedPoints: auto.earnedPoints,
        maxPoints: q.points,
        isCorrect: auto.isCorrect,
        recordTag: q.recordTag,
        matchedKeywords: auto.matchedKeywords,
        missingKeywords: auto.missingKeywords,
        autoGradedReason: auto.reason,
      };
    }

    hasDescriptivePending = true;
    return {
      questionId: q.id,
      unitNumber: q.unitNumber,
      standardCode: q.standardCode,
      type: q.type,
      studentResponse: text,
      earnedPoints: 0,
      maxPoints: q.points,
      isCorrect: null,
      recordTag: q.recordTag,
    };
  });

  const status = hasDescriptivePending
    ? '서술형채점대기'
    : hasAutoGradedDescriptive
      ? '키워드자동채점완료'
      : '자동채점완료';

  return summarizeGradedAnswers(answers, status);
}

export function summarizeGradedAnswers(
  answers: GradedAnswer[],
  gradingStatus: string
): {
  answers: GradedAnswer[];
  totalScore: number;
  maxScore: number;
  percentage: number;
  achievementLevel: string;
  unitScores: Record<number, string>;
  standardSummary: Record<string, StandardSummaryItem>;
  gradingStatus: string;
} {
  let totalScore = 0;
  let maxScore = 0;

  const unitTotals: Record<number, { earned: number; max: number }> = {
    1: { earned: 0, max: 0 },
    2: { earned: 0, max: 0 },
    3: { earned: 0, max: 0 },
  };

  const standardSummary: Record<string, StandardSummaryItem> = {};

  for (const ans of answers) {
    totalScore += ans.earnedPoints;
    maxScore += ans.maxPoints;

    if (!unitTotals[ans.unitNumber]) {
      unitTotals[ans.unitNumber] = { earned: 0, max: 0 };
    }
    unitTotals[ans.unitNumber].earned += ans.earnedPoints;
    unitTotals[ans.unitNumber].max += ans.maxPoints;

    if (!standardSummary[ans.standardCode]) {
      standardSummary[ans.standardCode] = {
        code: ans.standardCode,
        unitNumber: ans.unitNumber,
        description: getStandardDescription(ans.standardCode),
        earnedPoints: 0,
        maxPoints: 0,
        percent: 0,
        achievedTags: [],
        missedTags: [],
      };
    }

    const std = standardSummary[ans.standardCode];
    std.earnedPoints += ans.earnedPoints;
    std.maxPoints += ans.maxPoints;

    const achieved =
      ans.isCorrect === true || (ans.maxPoints > 0 && ans.earnedPoints / ans.maxPoints >= 0.7);
    if (achieved) {
      if (!std.achievedTags.includes(ans.recordTag)) std.achievedTags.push(ans.recordTag);
    } else if (ans.isCorrect === false || ans.earnedPoints < ans.maxPoints) {
      if (!std.missedTags.includes(ans.recordTag)) std.missedTags.push(ans.recordTag);
    }
  }

  for (const code of Object.keys(standardSummary)) {
    const std = standardSummary[code];
    std.percent = std.maxPoints > 0 ? Math.round((std.earnedPoints / std.maxPoints) * 100) : 0;
  }

  const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  const achievementLevel = getAchievementLevelLabel(percentage);

  const unitScores: Record<number, string> = {};
  for (const u of [1, 2, 3]) {
    const t = unitTotals[u];
    unitScores[u] = t.max > 0 ? `${t.earned}/${t.max}` : '-';
  }

  return {
    answers,
    totalScore,
    maxScore,
    percentage,
    achievementLevel,
    unitScores,
    standardSummary,
    gradingStatus,
  };
}
