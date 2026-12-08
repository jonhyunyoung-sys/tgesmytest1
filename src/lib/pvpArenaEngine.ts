import { gradeDescriptiveByKeywords } from './grading';
import { detectNonsenseSubjective } from './integrityMonitor';
import type { PvpAvatarId, PvpStance, Question } from '../types';

export interface PvpFighterDef {
  id: PvpAvatarId;
  name: string;
  roleTag: string;
  image: string;
  badgeIcon: string;
  accentGradient: string;
  passiveDesc: string;
  ultimateName: string;
  ultimateDesc: string;
}

export const PVP_FIGHTERS: Record<PvpAvatarId, PvpFighterDef> = {
  knight: {
    id: 'knight',
    name: '열화상 나이트',
    roleTag: '철벽 방어 · 반격',
    image: 'images/game/char_boy.webp',
    badgeIcon: 'images/kenney/icon_shield.png',
    accentGradient: 'from-amber-500 via-orange-600 to-rose-600',
    passiveDesc: '정답 시 방어막 +6 추가 · 오답 자해 피해 25% 경감',
    ultimateName: '열방패 대충돌',
    ultimateDesc: '적에게 36 피해 + 나에게 단열 방어막 +20 생성!',
  },
  mage: {
    id: 'mage',
    name: '기상 아크메이지',
    roleTag: '필살기 고속 충전',
    image: 'images/game/char_girl.webp',
    badgeIcon: 'images/kenney/diamond_purple.png',
    accentGradient: 'from-violet-600 via-purple-600 to-fuchsia-600',
    passiveDesc: '정답마다 필살기 게이지 +10% 추가 충전',
    ultimateName: '초대형 태풍 낙뢰',
    ultimateDesc: '적에게 방어 관통급 44 초강력 번개 폭격!',
  },
  ranger: {
    id: 'ranger',
    name: '혼합물 레인저',
    roleTag: '치명타 폭딜러',
    image: 'images/game/char_jump_duo.webp',
    badgeIcon: 'images/kenney/gem_green.png',
    accentGradient: 'from-emerald-500 via-teal-600 to-cyan-600',
    passiveDesc: '치명타 확률 35% (피해 1.5배) + 폭주 태세 추가 피해',
    ultimateName: '정밀 분리 난사',
    ultimateDesc: '적에게 42 연사 피해 + 대전 점수 +120 보너스!',
  },
  alchemist: {
    id: 'alchemist',
    name: '연금 힐러',
    roleTag: '회복 · 지구전 최강',
    image: 'images/game/char_sieve_girl.webp',
    badgeIcon: 'images/kenney/icon_flask.png',
    accentGradient: 'from-sky-500 via-blue-600 to-indigo-600',
    passiveDesc: '문제 정답마다 내 체력(HP) +6 자동 회복',
    ultimateName: '순수 정수 영약 폭발',
    ultimateDesc: '적에게 36 피해 + 내 체력(HP) +24 대량 회복!',
  },
};

export const PVP_FIGHTER_LIST: PvpFighterDef[] = [
  PVP_FIGHTERS.knight,
  PVP_FIGHTERS.mage,
  PVP_FIGHTERS.ranger,
  PVP_FIGHTERS.alchemist,
];

export interface PvpStanceDef {
  id: PvpStance;
  label: string;
  shortDesc: string;
  damageHint: string;
  badgeClass: string;
}

export const PVP_STANCES: Record<PvpStance, PvpStanceDef> = {
  attack: {
    id: 'attack',
    label: '공격 태세',
    shortDesc: '균형 잡힌 공격 + 필살기 게이지 충전',
    damageHint: '피해 18~26 · 게이지 +30%',
    badgeClass: 'from-rose-500 to-orange-600 border-rose-900',
  },
  defend: {
    id: 'defend',
    label: '방어 태세',
    shortDesc: '단단한 방어막 생성 + 견제 공격',
    damageHint: '피해 10~15 · 방어막 +14 · 게이지 +25%',
    badgeClass: 'from-sky-500 to-indigo-600 border-indigo-900',
  },
  overload: {
    id: 'overload',
    label: '폭주 태세',
    shortDesc: '고화력 돌파 (단, 오답 시 자해 피해 증가)',
    damageHint: '피해 26~35 · 게이지 +40% · 오답 주의',
    badgeClass: 'from-amber-500 via-fuchsia-600 to-purple-700 border-purple-950',
  },
};

export interface GhostBotPreset {
  id: string;
  className: string;
  studentNumber: string;
  displayName: string;
  avatarId: PvpAvatarId;
  rp: number;
  title: string;
}

export const GHOST_BOT_PRESETS: GhostBotPreset[] = [
  {
    id: 'bot-einstein',
    className: 'AI 연구소',
    studentNumber: '1',
    displayName: '아인슈○인 (AI)',
    avatarId: 'mage',
    rp: 1450,
    title: '상대성 과학 박사',
  },
  {
    id: 'bot-curie',
    className: 'AI 연구소',
    studentNumber: '2',
    displayName: '마리 큐○ (AI)',
    avatarId: 'alchemist',
    rp: 1150,
    title: '실험실 명예 연구원',
  },
  {
    id: 'bot-newton',
    className: 'AI 연구소',
    studentNumber: '3',
    displayName: '아이작 뉴○ (AI)',
    avatarId: 'knight',
    rp: 850,
    title: '만유인력 수호 기사',
  },
];

export interface PvpQuizEvalResult {
  isCorrect: boolean;
  newStreak: number;
  isCrit: boolean;
  damage: number;
  shieldGain: number;
  healGain: number;
  selfDamage: number;
  energyGain: number;
  scoreDelta: number;
  headline: string;
  detail: string;
}

export function evaluatePvpQuizAnswer(params: {
  question: Question;
  response: string | number | null;
  elapsedSeconds: number;
  avatarId: PvpAvatarId;
  stance: PvpStance;
  currentStreak: number;
}): PvpQuizEvalResult {
  const { question, response, elapsedSeconds, avatarId, stance, currentStreak } = params;
  const wasFocused = elapsedSeconds >= (question.type === 'descriptive' ? 7 : 4);

  let isCorrect = false;
  if (question.type === 'multiple_choice' || question.type === 'true_false') {
    isCorrect = typeof response === 'number' && response === question.answer;
  } else if (question.type === 'short_answer') {
    const norm = String(response ?? '')
      .trim()
      .replace(/\s+/g, '')
      .toLowerCase();
    const accepted = (question.acceptedAnswers ?? []).map((a) =>
      a.trim().replace(/\s+/g, '').toLowerCase()
    );
    isCorrect = norm.length > 0 && accepted.includes(norm);
  } else {
    const text = String(response ?? '').trim();
    if (!detectNonsenseSubjective(text, 'descriptive', question.prompt)) {
      const auto = gradeDescriptiveByKeywords(question, text);
      if (auto.earnedPoints >= question.points * 0.5) {
        isCorrect = true;
      }
    }
  }

  if (isCorrect) {
    const newStreak = currentStreak + 1;
    const critChance = avatarId === 'ranger' ? 0.35 : 0.15;
    const isCrit = Math.random() < critChance;
    const critMult = isCrit ? 1.5 : 1;
    const streakBonus = Math.min(10, (newStreak - 1) * 3);

    let baseDmg = stance === 'attack' ? 20 : stance === 'defend' ? 11 : 28;
    if (stance === 'overload' && avatarId === 'ranger') baseDmg += 4;

    const damage = Math.round((baseDmg + streakBonus) * critMult);
    const shieldGain =
      (stance === 'defend' ? 14 : 0) + (avatarId === 'knight' ? 6 : 0);
    const healGain = avatarId === 'alchemist' ? 6 : 0;
    const energyGain =
      (stance === 'overload' ? 40 : stance === 'attack' ? 30 : 25) +
      (avatarId === 'mage' ? 10 : 0);
    const scoreDelta =
      95 + newStreak * 25 + (wasFocused ? 15 : 0) + (isCrit ? 30 : 0);

    return {
      isCorrect: true,
      newStreak,
      isCrit,
      damage,
      shieldGain,
      healGain,
      selfDamage: 0,
      energyGain,
      scoreDelta,
      headline: isCrit
        ? `치명타 명중! (${newStreak}연속 정답!)`
        : newStreak >= 3
          ? `${newStreak}연속 피버 타격!`
          : '정답! 상대에게 일격!',
      detail: `피해 ${damage}${shieldGain > 0 ? ` · 방어막 +${shieldGain}` : ''}${
        healGain > 0 ? ` · 체력 +${healGain}` : ''
      } · 게이지 +${energyGain}%`,
    };
  }

  const baseSelf = stance === 'overload' ? 16 : stance === 'attack' ? 8 : 5;
  const selfDamage = Math.max(
    3,
    Math.round(baseSelf * (avatarId === 'knight' ? 0.75 : 1))
  );

  return {
    isCorrect: false,
    newStreak: 0,
    isCrit: false,
    damage: 0,
    shieldGain: 0,
    healGain: 0,
    selfDamage,
    energyGain: 10,
    scoreDelta: 10,
    headline: '오답! 자세가 무너졌습니다!',
    detail: `집중 반동으로 내 체력 -${selfDamage} 피해! (필살기 게이지 +10%)`,
  };
}

export function computePvpUltimate(
  avatarId: PvpAvatarId,
  streak: number
): {
  damage: number;
  shieldGain: number;
  healGain: number;
  scoreDelta: number;
  title: string;
} {
  const streakBonus = Math.min(8, streak * 2);
  if (avatarId === 'knight') {
    return {
      damage: 36 + streakBonus,
      shieldGain: 20,
      healGain: 0,
      scoreDelta: 150,
      title: PVP_FIGHTERS.knight.ultimateName,
    };
  }
  if (avatarId === 'mage') {
    return {
      damage: 44 + streakBonus,
      shieldGain: 0,
      healGain: 0,
      scoreDelta: 165,
      title: PVP_FIGHTERS.mage.ultimateName,
    };
  }
  if (avatarId === 'ranger') {
    return {
      damage: 42 + streakBonus,
      shieldGain: 0,
      healGain: 0,
      scoreDelta: 220,
      title: PVP_FIGHTERS.ranger.ultimateName,
    };
  }
  return {
    damage: 36 + streakBonus,
    shieldGain: 0,
    healGain: 24,
    scoreDelta: 155,
    title: PVP_FIGHTERS.alchemist.ultimateName,
  };
}

export function computePvpRankGrade(score: number): {
  grade: 'S' | 'A' | 'B' | 'C';
  title: string;
  subtitle: string;
  gradient: string;
} {
  if (score >= 2200) {
    return {
      grade: 'S',
      title: '무적의 과학 배틀 챔피언',
      subtitle: '압도적인 과학 지식과 전술로 아레나를 제패했습니다!',
      gradient: 'from-amber-400 via-orange-500 to-rose-600',
    };
  }
  if (score >= 1350) {
    return {
      grade: 'A',
      title: '정예 과학 듀얼리스트',
      subtitle: '연속 정답 콤보와 필살기로 멋진 승부를 펼쳤습니다!',
      gradient: 'from-violet-600 via-indigo-600 to-cyan-500',
    };
  }
  if (score >= 750) {
    return {
      grade: 'B',
      title: '용감한 실험실 도전자',
      subtitle: '끝까지 집중하며 상대를 상대로 훌륭히 맞서 싸웠습니다!',
      gradient: 'from-emerald-500 via-teal-600 to-sky-600',
    };
  }
  return {
    grade: 'C',
    title: '새싹 아레나 탐험가',
    subtitle: '첫 대전 완주! 다음에는 공격·방어 태세 전환으로 승리에 도전하세요!',
    gradient: 'from-sky-500 via-blue-600 to-indigo-600',
  };
}
