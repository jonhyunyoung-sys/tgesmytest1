import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Crown,
  Flame,
  Heart,
  Layers,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import {
  calculateDeckRank,
  createCardInstance,
  DECK_ARCHETYPES,
  DECK_RELICS,
  evaluateDeckQuizAnswer,
  getDeckThreatTier,
  pickBossRelicReward,
  pickDraftRewardCards,
  rollEnemyIntent,
  SCIENCE_CARDS,
  shuffleCards,
  spawnDeckEnemy,
  type CardInstance,
  type DeckArchetype,
  type DeckEnemy,
  type DeckQuizRewardResult,
  type ScienceCardDef,
  type ScienceRelic,
} from '../lib/deckBuilderEngine';
import { getDifficultyLabel } from '../lib/personalizedExam';
import { gameSound } from '../lib/soundEffects';
import type { DifficultyMode, ExamConfig, Question, Submission } from '../types';
import { GameLeaderboardModal, GameLeaderboardPanel } from './GameLeaderboardModal';
import { GameVfxBurst, OrnateFrameOverlay } from './GameUiChrome';
import { LiveRankTicker } from './LiveRankTicker';
import { WrongAnswerReviewPanel } from './WrongAnswerReviewPanel';

export interface DeckbuilderCompletionPayload {
  score: number;
  stagesCleared: number;
  bossesDefeated: number;
  deckSize: number;
  relicCount: number;
  gold: number;
  maxStreak: number;
  focusRate: number;
  archetypeName: string;
  rankGrade: 'S' | 'A' | 'B' | 'C';
}

interface DeckbuilderGameProps {
  googleScriptUrl: string;
  accessCode: string;
  className: string;
  studentNumber: string;
  studentName: string;
  presetTitle: string;
  questions: Question[];
  examConfig: ExamConfig;
  currentSetIndex: number;
  currentDifficulty: DifficultyMode;
  retryQuestionIds: string[];
  responses: Record<string, string | number>;
  setResponses: React.Dispatch<React.SetStateAction<Record<string, string | number>>>;
  submitting: boolean;
  onBlockedPaste: (e: React.ClipboardEvent) => void;
  onZoomImage: (img: { src: string; caption: string }) => void;
  onComplete: (summary: DeckbuilderCompletionPayload) => void;
}

const BASE_TURN_MANA = 2;
const BASE_HAND_DRAW = 4;

function isQuestionAnswered(val: string | number | undefined): boolean {
  if (typeof val === 'number') return true;
  return typeof val === 'string' && val.trim().length > 0;
}

function quickEvaluateQuiz(q: Question, response: string | number | undefined): boolean {
  if (!isQuestionAnswered(response)) return false;
  if (q.type === 'multiple_choice' || q.type === 'true_false') {
    return Number(response) === q.answer;
  }
  const text = String(response ?? '').trim();
  if (q.type === 'short_answer') {
    const norm = text.replace(/\s+/g, '').toLowerCase();
    return (q.acceptedAnswers ?? []).some((a) => a.replace(/\s+/g, '').toLowerCase() === norm);
  }
  const keywords = q.rubric?.keywords ?? [];
  if (keywords.length === 0) return text.length >= 12;
  const hitCount = keywords.filter((kw) => text.includes(kw)).length;
  return hitCount >= Math.max(1, Math.ceil(keywords.length * 0.45));
}

function getCardFrameStyle(card: ScienceCardDef): string {
  if (card.rarity === 'curse') {
    return 'border-purple-500/80 bg-gradient-to-b from-purple-950 via-slate-900 to-slate-950 shadow-purple-900/50';
  }
  if (card.rarity === 'legendary') {
    return 'border-amber-300 bg-gradient-to-b from-amber-950/90 via-slate-900 to-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.35)]';
  }
  if (card.rarity === 'rare') {
    return 'border-cyan-400/90 bg-gradient-to-b from-indigo-950/90 via-slate-900 to-slate-950 shadow-cyan-900/40';
  }
  if (card.type === 'attack') {
    return 'border-rose-400/70 bg-gradient-to-b from-rose-950/75 via-slate-900 to-slate-950';
  }
  if (card.type === 'defense') {
    return 'border-sky-400/70 bg-gradient-to-b from-sky-950/75 via-slate-900 to-slate-950';
  }
  return 'border-emerald-400/70 bg-gradient-to-b from-emerald-950/75 via-slate-900 to-slate-950';
}

function getCardTypeLabel(type: ScienceCardDef['type']): { text: string; badge: string } {
  if (type === 'attack') return { text: '공격', badge: 'bg-rose-500/25 text-rose-200 border-rose-400/40' };
  if (type === 'defense') return { text: '방어', badge: 'bg-sky-500/25 text-sky-200 border-sky-400/40' };
  if (type === 'skill') return { text: '스킬', badge: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40' };
  return { text: '저주', badge: 'bg-purple-500/30 text-purple-200 border-purple-400/50' };
}

export function DeckbuilderGame({
  googleScriptUrl,
  accessCode,
  className,
  studentNumber,
  studentName,
  presetTitle,
  questions,
  examConfig,
  currentSetIndex,
  currentDifficulty,
  retryQuestionIds,
  responses,
  setResponses,
  submitting,
  onBlockedPaste,
  onZoomImage,
  onComplete,
}: DeckbuilderGameProps) {
  const [archetype, setArchetype] = useState<DeckArchetype | null>(null);
  const [muted, setMuted] = useState(() => gameSound.isMuted());
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showDeckViewer, setShowDeckViewer] = useState(false);

  // Core Deckbuilder Combat State
  const [stage, setStage] = useState(1);
  const [stagesCleared, setStagesCleared] = useState(0);
  const [bossesDefeated, setBossesDefeated] = useState(0);
  const [turn, setTurn] = useState(1);
  const [gold, setGold] = useState(80);
  const [playerMaxHp, setPlayerMaxHp] = useState(85);
  const [playerHp, setPlayerHp] = useState(85);
  const [playerShield, setPlayerShield] = useState(0);
  const [playerStrength, setPlayerStrength] = useState(0);
  const [playerThorns, setPlayerThorns] = useState(0);
  const [doubleNextAttack, setDoubleNextAttack] = useState(false);
  const [empoweredTurn, setEmpoweredTurn] = useState(false);
  const [nextTurnBonusMana, setNextTurnBonusMana] = useState(0);
  const [mana, setMana] = useState(BASE_TURN_MANA);
  const [cardsPlayedThisBattle, setCardsPlayedThisBattle] = useState(0);

  // Deck & Piles
  const [masterDeck, setMasterDeck] = useState<CardInstance[]>([]);
  const [drawPile, setDrawPile] = useState<CardInstance[]>([]);
  const [hand, setHand] = useState<CardInstance[]>([]);
  const [discardPile, setDiscardPile] = useState<CardInstance[]>([]);
  const [relicIds, setRelicIds] = useState<string[]>([]);

  // Enemy & FX
  const [enemy, setEnemy] = useState<DeckEnemy>(() => spawnDeckEnemy(1));
  const [enemyHitFlash, setEnemyHitFlash] = useState(false);
  const [playerHitFlash, setPlayerHitFlash] = useState(false);
  const [floatingNotice, setFloatingNotice] = useState<string>('카드를 선택하거나 [문제 풀기]로 마나를 충전하세요!');
  const [enemyActing, setEnemyActing] = useState(false);

  // Draft Reward Modal
  const [draftModal, setDraftModal] = useState<{
    title: string;
    subtitle: string;
    cards: ScienceCardDef[];
    isStageClear: boolean;
    newRelic?: ScienceRelic | null;
  } | null>(null);

  // Quiz State
  const [answeredCount, setAnsweredCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizFeedback, setQuizFeedback] = useState<DeckQuizRewardResult | null>(null);
  const [draftAnswer, setDraftAnswer] = useState<string | number | undefined>(undefined);

  const totalQuestions = questions.length;
  const remainingQuestions = Math.max(0, totalQuestions - answeredCount);
  const currentQuestion = questions[answeredCount] ?? null;
  const allQuestionsDone = answeredCount >= totalQuestions;
  const threatTier = getDeckThreatTier(stage);

  const ownedRelics = useMemo(
    () => relicIds.map((id) => DECK_RELICS[id]).filter(Boolean),
    [relicIds]
  );

  const hasRelic = (effectType: ScienceRelic['effectType']) =>
    ownedRelics.some((r) => r.effectType === effectType);
  const getRelicValue = (effectType: ScienceRelic['effectType']) =>
    ownedRelics.filter((r) => r.effectType === effectType).reduce((sum, r) => sum + r.value, 0);

  const drawFromPiles = (
    count: number,
    curDraw: CardInstance[],
    curDiscard: CardInstance[],
    curHand: CardInstance[]
  ) => {
    let nextDraw = [...curDraw];
    let nextDiscard = [...curDiscard];
    const nextHand = [...curHand];

    for (let i = 0; i < count; i += 1) {
      if (nextHand.length >= 8) break;
      if (nextDraw.length === 0) {
        if (nextDiscard.length === 0) break;
        nextDraw = shuffleCards(nextDiscard);
        nextDiscard = [];
      }
      const top = nextDraw.shift();
      if (top) nextHand.push(top);
    }
    return { nextDraw, nextDiscard, nextHand };
  };

  const startBattleForStage = (
    targetStage: number,
    deckSource: CardInstance[],
    activeRelicIds: string[]
  ) => {
    const nextEnemy = spawnDeckEnemy(targetStage);
    const shuffled = shuffleCards(deckSource);
    const extraDraw = activeRelicIds
      .map((id) => DECK_RELICS[id])
      .filter((r) => r?.effectType === 'extra_draw')
      .reduce((s, r) => s + r.value, 0);
    const startShield = activeRelicIds
      .map((id) => DECK_RELICS[id])
      .filter((r) => r?.effectType === 'start_shield')
      .reduce((s, r) => s + r.value, 0);

    const drawCount = BASE_HAND_DRAW + extraDraw;
    const initialHand = shuffled.slice(0, drawCount);
    const initialDraw = shuffled.slice(drawCount);

    setStage(targetStage);
    setTurn(1);
    setEnemy(nextEnemy);
    setDrawPile(initialDraw);
    setHand(initialHand);
    setDiscardPile([]);
    setPlayerShield(startShield);
    setPlayerStrength(0);
    setPlayerThorns(0);
    setDoubleNextAttack(false);
    setEmpoweredTurn(false);
    setNextTurnBonusMana(0);
    setMana(BASE_TURN_MANA + 1); // Generous Turn 1 opening mana
    setCardsPlayedThisBattle(0);
    setFloatingNotice(
      nextEnemy.isBoss
        ? `경고! 보스 [${nextEnemy.name}] 출현! 적의 다음 행동을 보고 전략을 세우세요.`
        : `스테이지 ${targetStage} [${nextEnemy.name}] 조우! 카드를 내거나 문제를 풀어 마나를 채우세요.`
    );
  };

  const handleChooseArchetype = (chosen: DeckArchetype) => {
    gameSound.playBadge();
    const starterDeck = chosen.starterDeckIds.map((id) => createCardInstance(id));
    const initRelics = [chosen.starterRelicId];
    setArchetype(chosen);
    setPlayerMaxHp(chosen.maxHp);
    setPlayerHp(chosen.maxHp);
    setMasterDeck(starterDeck);
    setRelicIds(initRelics);
    startBattleForStage(1, starterDeck, initRelics);
  };

  const computeCardAttackDamage = (card: ScienceCardDef): number => {
    if (!card.damage) return 0;
    const relicAtk = getRelicValue('bonus_attack');
    let dmg = card.damage + playerStrength + relicAtk;
    if (card.doubleVsShield && enemy.shield > 0) dmg *= 2;
    if (empoweredTurn) dmg = Math.round(dmg * 1.3);
    if (doubleNextAttack) dmg *= 2;
    return Math.max(1, dmg);
  };

  const computeCardShield = (card: ScienceCardDef): number => {
    if (!card.shield) return 0;
    return empoweredTurn ? Math.round(card.shield * 1.3) : card.shield;
  };

  const handleEnemyDefeated = (defeatedEnemy: DeckEnemy) => {
    gameSound.playBossDefeat();
    setStagesCleared((prev) => prev + 1);
    if (defeatedEnemy.isBoss) {
      setBossesDefeated((prev) => prev + 1);
    }
    setGold((prev) => prev + defeatedEnemy.rewardGold);

    const newRelic = defeatedEnemy.isBoss ? pickBossRelicReward(relicIds) : null;
    if (newRelic) {
      setRelicIds((prev) => [...prev, newRelic.id]);
    }

    const draftCards = pickDraftRewardCards(stage, defeatedEnemy.isBoss);
    setDraftModal({
      title: defeatedEnemy.isBoss
        ? `보스 격파! [${defeatedEnemy.name}]`
        : `스테이지 ${stage} 승리!`,
      subtitle: newRelic
        ? `보상 +${defeatedEnemy.rewardGold}G 및 새 과학 유물 [${newRelic.name}] 획득! 덱에 추가할 카드 1장을 고르세요.`
        : `보상 +${defeatedEnemy.rewardGold}G 획득! 덱을 강화할 과학 카드 1장을 선택하세요.`,
      cards: draftCards,
      isStageClear: true,
      newRelic,
    });
  };

  const handlePlayCard = (inst: CardInstance) => {
    if (enemyActing || draftModal || quizOpen) return;
    const card = SCIENCE_CARDS[inst.defId];
    if (!card) return;
    if (mana < card.cost) {
      setFloatingNotice(`마나가 부족합니다! (필요 ${card.cost}) 상단 [문제 풀기]로 마나를 충전하세요.`);
      gameSound.playRushWarning();
      return;
    }

    let nextMana = mana - card.cost;
    const nextCardsPlayed = cardsPlayedThisBattle + 1;
    let bonusRelicMana = 0;
    if (hasRelic('third_card_mana') && nextCardsPlayed % 3 === 0) {
      bonusRelicMana = getRelicValue('third_card_mana');
      nextMana += bonusRelicMana;
    }

    let nextHand = hand.filter((c) => c.uid !== inst.uid);
    let nextDiscard = card.exhaust ? [...discardPile] : [...discardPile, inst];
    let nextDraw = [...drawPile];
    let nextEnemy = { ...enemy };
    let nextShield = playerShield;
    let nextHp = playerHp;
    let nextStrength = playerStrength;
    let nextThorns = playerThorns;
    let nextDoubleAtk = doubleNextAttack;
    let nextBonusTurnMana = nextTurnBonusMana;

    const logs: string[] = [];

    if (card.type === 'curse') {
      gameSound.playSelect();
      logs.push(`[${card.name}] 정화 완료! 손패에서 영구 소멸했습니다.`);
    }

    if (card.damage && card.damage > 0) {
      const hits = card.hits ?? 1;
      const dmgPerHit = computeCardAttackDamage(card);
      let totalDealt = 0;

      for (let h = 0; h < hits; h += 1) {
        if (card.pierce) {
          nextEnemy.hp = Math.max(0, nextEnemy.hp - dmgPerHit);
          totalDealt += dmgPerHit;
        } else {
          const blocked = Math.min(nextEnemy.shield, dmgPerHit);
          nextEnemy.shield -= blocked;
          const remaining = dmgPerHit - blocked;
          nextEnemy.hp = Math.max(0, nextEnemy.hp - remaining);
          totalDealt += remaining;
        }
      }
      if (doubleNextAttack) nextDoubleAtk = false;
      gameSound.playThemeActionSuccess('tower', hits > 1 ? 4 : 2);
      setEnemyHitFlash(true);
      window.setTimeout(() => setEnemyHitFlash(false), 260);
      logs.push(
        hits > 1
          ? `[${card.name}] ${dmgPerHit}×${hits} 연타! (실피해 ${totalDealt})`
          : `[${card.name}] 적에게 ${totalDealt} 피해!`
      );
    }

    if (card.shield && card.shield > 0) {
      const sh = computeCardShield(card);
      nextShield += sh;
      if (!card.damage) gameSound.playShieldActivate();
      logs.push(`방어도 +${sh}`);
    }

    if (card.heal && card.heal > 0) {
      const healed = Math.min(playerMaxHp - nextHp, card.heal);
      nextHp += healed;
      if (!card.damage && !card.shield) gameSound.playFocusReady();
      logs.push(`체력 +${healed} 회복`);
    }

    if (card.applyBurn && card.applyBurn > 0) {
      nextEnemy.burn += card.applyBurn;
      logs.push(`화상 +${card.applyBurn}`);
    }

    if (card.applyWeaken && card.applyWeaken > 0) {
      nextEnemy.weakenTurns += card.applyWeaken;
      logs.push(`적 약화 ${card.applyWeaken}턴`);
    }

    if (card.gainStrength && card.gainStrength > 0) {
      nextStrength += card.gainStrength;
      gameSound.playBadge();
      logs.push(`공격력(힘) +${card.gainStrength}`);
    }

    if (card.gainThorns && card.gainThorns > 0) {
      nextThorns += card.gainThorns;
      logs.push(`반사 가시 +${card.gainThorns}`);
    }

    if (card.gainMana && card.gainMana > 0) {
      nextMana += card.gainMana;
      logs.push(`마나 +${card.gainMana}`);
    }

    if (card.nextTurnMana && card.nextTurnMana > 0) {
      nextBonusTurnMana += card.nextTurnMana;
      logs.push(`다음 턴 마나 +${card.nextTurnMana}`);
    }

    if (card.doubleNextAttack) {
      nextDoubleAtk = true;
      gameSound.playFeverIgnite(1);
      logs.push(`다음 공격 피해 2배 예약!`);
    }

    if (card.cleanseCurse) {
      const curseIdx = nextHand.findIndex((c) => SCIENCE_CARDS[c.defId]?.type === 'curse');
      if (curseIdx >= 0) {
        const removed = nextHand.splice(curseIdx, 1)[0];
        logs.push(`저주 [${SCIENCE_CARDS[removed.defId]?.name}] 정화!`);
      }
    }

    if (card.draw && card.draw > 0) {
      const drawn = drawFromPiles(card.draw, nextDraw, nextDiscard, nextHand);
      nextDraw = drawn.nextDraw;
      nextDiscard = drawn.nextDiscard;
      nextHand = drawn.nextHand;
      logs.push(`카드 ${card.draw}장 드로우`);
    }

    if (bonusRelicMana > 0) {
      logs.push(`측우기 유물 발동! 마나 +${bonusRelicMana}`);
    }

    setMana(nextMana);
    setCardsPlayedThisBattle(nextCardsPlayed);
    setHand(nextHand);
    setDiscardPile(nextDiscard);
    setDrawPile(nextDraw);
    setPlayerShield(nextShield);
    setPlayerHp(nextHp);
    setPlayerStrength(nextStrength);
    setPlayerThorns(nextThorns);
    setDoubleNextAttack(nextDoubleAtk);
    setNextTurnBonusMana(nextBonusTurnMana);
    setEnemy(nextEnemy);
    setFloatingNotice(logs.join(' · '));

    if (nextEnemy.hp <= 0) {
      handleEnemyDefeated(nextEnemy);
    }
  };

  const handleEndTurn = () => {
    if (enemyActing || draftModal || quizOpen) return;
    setEnemyActing(true);
    gameSound.playSelect();

    // Check hand curse self-damage before discarding
    let curHp = playerHp;
    let curShield = playerShield;
    let curGold = gold;
    const chillDmg = hand.reduce((sum, inst) => {
      const def = SCIENCE_CARDS[inst.defId];
      return sum + (def?.endTurnSelfDamage ?? 0);
    }, 0);
    if (chillDmg > 0) {
      curHp = Math.max(0, curHp - chillDmg);
    }

    let nextDiscard = [...discardPile, ...hand];
    let nextDraw = [...drawPile];
    let nextEnemy = { ...enemy };
    const turnLogs: string[] = [];

    if (chillDmg > 0) {
      turnLogs.push(`열손실 한기 저주 -${chillDmg} HP`);
    }

    // Enemy burn tick at start of enemy turn
    if (nextEnemy.burn > 0) {
      const burnBonus = getRelicValue('burn_mastery');
      const burnTick = nextEnemy.burn + burnBonus;
      nextEnemy.hp = Math.max(0, nextEnemy.hp - burnTick);
      nextEnemy.burn = Math.max(0, nextEnemy.burn - 2);
      turnLogs.push(`화상 피해 ${burnTick}!`);
    }

    if (nextEnemy.hp <= 0) {
      setHand([]);
      setDiscardPile(nextDiscard);
      setPlayerHp(curHp);
      setEnemy(nextEnemy);
      setEnemyActing(false);
      handleEnemyDefeated(nextEnemy);
      return;
    }

    // Execute Enemy Telegraphed Intent
    const intent = nextEnemy.intent;
    nextEnemy.shield = 0; // enemy shield resets each enemy turn

    if (intent.shield && intent.shield > 0) {
      nextEnemy.shield += intent.shield;
      turnLogs.push(`적 방어도 +${intent.shield}`);
    }
    if (intent.buffStrength && intent.buffStrength > 0) {
      nextEnemy.strength += intent.buffStrength;
      turnLogs.push(`적 힘 +${intent.buffStrength}`);
    }
    if (intent.addCurse) {
      nextDiscard.push(createCardInstance('curse_pollution'));
      turnLogs.push(`적 오염 저주 카드 투입!`);
    }

    if (intent.damage > 0) {
      const hits = intent.hits ?? 1;
      const weakenMult = nextEnemy.weakenTurns > 0 ? 0.75 : 1;
      const singleHit = Math.max(1, Math.round(intent.damage * weakenMult));
      let totalHpLost = 0;

      for (let h = 0; h < hits; h += 1) {
        const blocked = Math.min(curShield, singleHit);
        curShield -= blocked;
        const hpHit = singleHit - blocked;
        curHp = Math.max(0, curHp - hpHit);
        totalHpLost += hpHit;

        if (playerThorns > 0) {
          nextEnemy.hp = Math.max(0, nextEnemy.hp - playerThorns);
        }
      }

      if (totalHpLost > 0) {
        gameSound.playCriticalLoss(false);
        setPlayerHitFlash(true);
        window.setTimeout(() => setPlayerHitFlash(false), 320);
        turnLogs.push(`적 공격으로 -${totalHpLost} HP`);
      } else {
        gameSound.playShieldBlock();
        turnLogs.push(`완벽 방어 성공!`);
      }
      if (playerThorns > 0) {
        turnLogs.push(`가시 반사 ${playerThorns * hits} 피해!`);
      }
    }

    // Safe educational emergency revival if HP drops to 0
    if (curHp <= 0) {
      const lostGold = Math.round(curGold * 0.25);
      curGold = Math.max(0, curGold - lostGold);
      curHp = Math.round(playerMaxHp * 0.6);
      curShield = 12;
      turnLogs.push(`긴급 과학 소생! (-${lostGold}G, HP 60% & 방어도 +12 복구)`);
    }

    if (nextEnemy.weakenTurns > 0) {
      nextEnemy.weakenTurns -= 1;
    }

    // Check if thorns defeated the enemy
    if (nextEnemy.hp <= 0) {
      setPlayerHp(curHp);
      setGold(curGold);
      setHand([]);
      setDiscardPile(nextDiscard);
      setEnemy(nextEnemy);
      setEnemyActing(false);
      handleEnemyDefeated(nextEnemy);
      return;
    }

    // Prepare next turn
    const nextIntentIdx = nextEnemy.intentIndex + 1;
    nextEnemy.intentIndex = nextIntentIdx;
    nextEnemy.intent = rollEnemyIntent(nextEnemy, nextIntentIdx);

    const startRelicShield = getRelicValue('start_shield');
    const drawCount = BASE_HAND_DRAW + getRelicValue('extra_draw');
    const drawn = drawFromPiles(drawCount, nextDraw, nextDiscard, []);

    window.setTimeout(() => {
      setTurn((t) => t + 1);
      setEnemy(nextEnemy);
      setPlayerHp(curHp);
      setGold(curGold);
      setPlayerShield(startRelicShield + (curHp === Math.round(playerMaxHp * 0.6) && curShield === 12 ? 12 : 0));
      setMana(BASE_TURN_MANA + nextTurnBonusMana);
      setNextTurnBonusMana(0);
      setEmpoweredTurn(false);
      setDrawPile(drawn.nextDraw);
      setDiscardPile(drawn.nextDiscard);
      setHand(drawn.nextHand);
      setFloatingNotice(turnLogs.join(' · ') || '새 턴이 시작되었습니다!');
      setEnemyActing(false);
    }, 380);
  };

  const handleSelectDraftCard = (card: ScienceCardDef | null) => {
    if (!draftModal) return;
    gameSound.playBadge();
    let updatedMasterDeck = masterDeck;
    let updatedHand = hand;

    if (card) {
      const newInst = createCardInstance(card.id);
      updatedMasterDeck = [...masterDeck, newInst];
      setMasterDeck(updatedMasterDeck);
      if (!draftModal.isStageClear) {
        // Fever draft immediately adds a playable copy into hand!
        updatedHand = hand.length < 8 ? [...hand, createCardInstance(card.id)] : hand;
        setHand(updatedHand);
        setFloatingNotice(`피버 보상! [${card.name}] 카드가 덱과 손패에 즉시 추가되었습니다!`);
      }
    } else {
      const healed = Math.min(playerMaxHp - playerHp, 12);
      setPlayerHp((h) => Math.min(playerMaxHp, h + 12));
      setFloatingNotice(`카드 건너뛰기 보너스: 체력 +${healed} 회복!`);
    }

    const wasStageClear = draftModal.isStageClear;
    setDraftModal(null);

    if (wasStageClear) {
      // Heal 12 HP between stages & launch next stage
      setPlayerHp((h) => Math.min(playerMaxHp, h + 12));
      startBattleForStage(stage + 1, updatedMasterDeck, relicIds);
    }
  };

  const handleOpenQuiz = () => {
    if (allQuestionsDone) {
      finishExam();
      return;
    }
    gameSound.playSelect();
    setDraftAnswer(responses[currentQuestion!.id]);
    setQuizFeedback(null);
    setQuizOpen(true);
  };

  const handleSubmitQuizAnswer = () => {
    if (!currentQuestion || !isQuestionAnswered(draftAnswer)) return;
    const isCorrect = quickEvaluateQuiz(currentQuestion, draftAnswer);

    setResponses((prev) => ({
      ...prev,
      [currentQuestion.id]: draftAnswer!,
    }));

    const result = evaluateDeckQuizAnswer({
      isCorrect,
      currentStreak: streak,
      stage,
    });

    setAnsweredCount((c) => c + 1);
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
      setStreak(result.nextStreak);
      setMaxStreak((m) => Math.max(m, result.nextStreak));
      if (result.triggerRareDraft) gameSound.playFeverIgnite(2);
      else gameSound.playCorrect(result.nextStreak);

      setMana((m) => m + result.manaGained);
      setGold((g) => g + result.goldGained);
      if (result.shieldGained > 0) setPlayerShield((s) => s + result.shieldGained);
      if (result.empowerTurn) setEmpoweredTurn(true);

      const quizHeal = getRelicValue('quiz_heal');
      if (quizHeal > 0) {
        setPlayerHp((h) => Math.min(playerMaxHp, h + quizHeal));
      }

      if (result.drawCards > 0) {
        const drawn = drawFromPiles(result.drawCards, drawPile, discardPile, hand);
        setDrawPile(drawn.nextDraw);
        setDiscardPile(drawn.nextDiscard);
        setHand(drawn.nextHand);
      }
      setFloatingNotice(result.headline);
    } else {
      setStreak(0);
      gameSound.playCriticalLoss(true);

      if (result.penaltyType === 'curse_card' && result.curseCardId) {
        const curseInst = createCardInstance(result.curseCardId);
        if (hand.length < 8) {
          setHand((h) => [...h, curseInst]);
        } else {
          setDiscardPile((d) => [...d, curseInst]);
        }
      } else if (result.penaltyType === 'enemy_enrage') {
        const boost = 2 + threatTier.level;
        setEnemy((e) => {
          const next = { ...e, strength: e.strength + boost };
          next.intent = rollEnemyIntent(next, next.intentIndex);
          return next;
        });
      } else if (result.penaltyType === 'backlash_damage') {
        setPlayerHp((h) => Math.max(1, h - result.penaltyDamage));
      }
      setFloatingNotice(result.headline);
    }

    setQuizFeedback(result);
  };

  const handleCloseQuizModal = () => {
    const shouldOpenFeverDraft = Boolean(quizFeedback?.triggerRareDraft);
    setQuizOpen(false);
    setQuizFeedback(null);
    setDraftAnswer(undefined);

    if (shouldOpenFeverDraft && !draftModal) {
      setDraftModal({
        title: `3연속 정답 피버! 특별 과학 카드 3택1`,
        subtitle: '선택한 카드는 내 덱에 영구 추가되고, 이번 턴 손패에도 즉시 1장 지급됩니다!',
        cards: pickDraftRewardCards(stage, true),
        isStageClear: false,
      });
    }
  };

  const finishExam = () => {
    gameSound.playVictory();
    const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
    const score =
      gold +
      stagesCleared * 260 +
      bossesDefeated * 420 +
      masterDeck.length * 45 +
      relicIds.length * 180 +
      maxStreak * 75 +
      correctCount * 40;

    onComplete({
      score,
      stagesCleared,
      bossesDefeated,
      deckSize: masterDeck.length,
      relicCount: relicIds.length,
      gold,
      maxStreak,
      focusRate: accuracy,
      archetypeName: archetype?.name ?? '과학 덱빌더',
      rankGrade: calculateDeckRank(score, accuracy),
    });
  };

  // === ARCHETYPE SELECTION SCREEN ===
  if (!archetype) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-4 text-white">
        <div className="w-full max-w-5xl rounded-3xl border-2 border-indigo-400/35 bg-slate-900/90 p-6 shadow-2xl backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-cyan-500 shadow-lg">
                <Layers className="h-6 w-6 text-white" />
              </div>
              <div>
                <p className="text-xs font-bold text-cyan-300">
                  {className} {studentNumber}번 {studentName} · {presetTitle}
                </p>
                <h1 className="font-arcade text-2xl text-amber-300 sm:text-3xl">
                  사이언스 덱빌더 · 시작 덱 선택
                </h1>
              </div>
            </div>
            <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-200">
              총 {totalQuestions}문항 · {currentSetIndex + 1}/{examConfig.totalSets}세트
            </span>
          </div>

          <p className="mt-3 text-sm text-slate-300">
            5학년 2학기 과학 카드들을 조합해 나만의 전략 덱을 만들어 보세요!{' '}
            <strong className="text-amber-300">[문제 풀기]</strong>를 맞히면 마나·카드 드로우·희귀 카드 3택1 보상이 열립니다.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {DECK_ARCHETYPES.map((arch) => {
              const relic = DECK_RELICS[arch.starterRelicId];
              return (
                <button
                  key={arch.id}
                  type="button"
                  onClick={() => handleChooseArchetype(arch)}
                  className="group flex flex-col justify-between rounded-2xl border-2 border-white/15 bg-slate-950/75 p-4 text-left transition hover:-translate-y-1 hover:border-amber-300 hover:shadow-[0_0_28px_rgba(251,191,36,0.3)]"
                >
                  <div>
                    <div
                      className={`relative mb-3 flex h-32 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${arch.accentGradient} p-2`}
                    >
                      <img
                        src={arch.avatarImage}
                        alt={arch.name}
                        className="h-28 w-28 object-contain drop-shadow-xl transition group-hover:scale-110"
                      />
                      <span className="absolute top-2 left-2 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-black text-amber-200">
                        {arch.unitLabel}
                      </span>
                      <span className="absolute right-2 bottom-2 rounded-full bg-slate-950/75 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                        HP {arch.maxHp}
                      </span>
                    </div>

                    <h2 className="font-arcade text-xl text-white group-hover:text-amber-300">
                      {arch.name}
                    </h2>
                    <p className="mt-0.5 text-xs font-bold text-cyan-300">{arch.tagline}</p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">{arch.description}</p>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
                    {relic && (
                      <div className="flex items-center gap-2 rounded-xl bg-white/5 p-2">
                        <img
                          src={relic.image}
                          alt={relic.name}
                          className="h-9 w-9 shrink-0 rounded-lg border border-amber-300/40 object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-extrabold text-amber-200">
                            시작 유물 · {relic.name}
                          </p>
                          <p className="line-clamp-2 text-[10px] text-slate-300">
                            {relic.description}
                          </p>
                        </div>
                      </div>
                    )}
                    <div className="rounded-xl bg-amber-400 py-2 text-center text-xs font-black text-slate-950 transition group-hover:bg-amber-300">
                      이 덱으로 모험 시작 →
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const enemyHpPct = Math.max(0, Math.min(100, Math.round((enemy.hp / enemy.maxHp) * 100)));
  const playerHpPct = Math.max(0, Math.min(100, Math.round((playerHp / playerMaxHp) * 100)));
  const isFeverActive = streak >= 3 || empoweredTurn;

  return (
    <div
      className={`flex h-screen max-h-screen flex-col overflow-hidden bg-slate-950 text-white select-none ${
        isFeverActive ? 'ring-4 ring-inset ring-amber-400/70' : ''
      }`}
    >
      {/* === TOP HUD BAR === */}
      <header className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-slate-900/95 px-3 py-2 shadow-lg">
        <div className="flex items-center gap-2.5">
          <img
            src={archetype.avatarImage}
            alt={archetype.name}
            className="h-9 w-9 rounded-xl border border-amber-300/60 bg-slate-800 object-contain p-0.5"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-arcade text-sm text-amber-300 sm:text-base">
                사이언스 덱빌더
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${threatTier.badgeClass}`}
              >
                STAGE {stage} · {threatTier.shortLabel}
              </span>
              <span className="hidden rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200 md:inline">
                {className} {studentNumber}번 {studentName}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] font-bold text-slate-300">
              <span className="inline-flex items-center gap-1 text-rose-300">
                <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-400" />
                {playerHp}/{playerMaxHp}
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <img src="images/kenney/coin_gold.png" alt="" className="h-3.5 w-3.5 object-contain" />
                {gold}G
              </span>
              <span className="inline-flex items-center gap-1 text-orange-300">
                <Flame className="h-3.5 w-3.5" />
                {streak}연속
              </span>
              <span className="hidden text-slate-400 sm:inline">
                ({getDifficultyLabel(currentDifficulty)})
              </span>
            </div>
          </div>
        </div>

        {/* Relics Row */}
        <div className="hidden items-center gap-1.5 lg:flex">
          {ownedRelics.map((relic) => (
            <div
              key={relic.id}
              title={`${relic.name}: ${relic.description}`}
              className="flex items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-500/10 px-2 py-1"
            >
              <img
                src={relic.image}
                alt={relic.name}
                className="h-5 w-5 rounded-md object-cover"
              />
              <span className="text-[10px] font-bold text-amber-200">{relic.name}</span>
            </div>
          ))}
        </div>

        {/* Right Controls & Primary Quiz Button */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDeckViewer(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-800 px-2.5 py-2 text-xs font-bold text-cyan-200 hover:bg-slate-700"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>덱 {masterDeck.length}</span>
          </button>

          <LiveRankTicker
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCode}
            className={className}
            studentNumber={studentNumber}
            studentName={studentName}
            themeId="deck_builder"
            rp={gold + stagesCleared * 260 + bossesDefeated * 420}
            maxCombo={maxStreak}
            bossesDefeated={bossesDefeated}
            progressCurrent={answeredCount}
            progressTotal={totalQuestions}
            onOpenLeaderboard={() => setShowLeaderboard(true)}
          />

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              gameSound.setMuted(next);
              setMuted(next);
            }}
            className="rounded-xl border border-white/15 bg-slate-800 p-2 text-slate-300 hover:text-white"
            aria-label="소리 켜기/끄기"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={handleOpenQuiz}
            className={`arcade-btn-3d inline-flex items-center gap-2 rounded-2xl border-b-4 px-4 py-2 text-xs font-black shadow-lg transition sm:text-sm ${
              allQuestionsDone
                ? 'border-emerald-700 bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 animate-pulse'
                : 'border-amber-700 bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 hover:brightness-110'
            }`}
          >
            {allQuestionsDone ? (
              <>
                <Send className="h-4 w-4" />
                <span>{submitting ? '제출 중...' : '평가 완료 · 제출'}</span>
              </>
            ) : (
              <>
                <BookOpen className="h-4 w-4" />
                <span>문제 풀기 ({remainingQuestions}남음)</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* === CENTER BATTLE ARENA === */}
      <main className="relative flex flex-1 min-h-0 flex-col justify-between overflow-hidden px-3 py-2.5">
        {/* Textbook Biome Backdrop */}
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25 transition-all duration-500"
          style={{ backgroundImage: `url(${enemy.backdropImage})` }}
        />
        <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/55 to-slate-950/95" />
        <OrnateFrameOverlay opacityClass="opacity-25" />

        {/* Arena Top Status Strip */}
        <div className="relative z-10 flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/80 px-3.5 py-2 backdrop-blur-xs">
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-lg bg-indigo-500/25 px-2 py-0.5 font-mono font-black text-indigo-200">
              TURN {turn}
            </span>
            <span className="truncate font-bold text-amber-200">{floatingNotice}</span>
          </div>
          {empoweredTurn && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-rose-500 px-2.5 py-0.5 text-[11px] font-black text-slate-950">
              <Sparkles className="h-3 w-3" />
              피버 증폭 +30%
            </span>
          )}
        </div>

        {/* Combatants Stage (Player Left vs Enemy Right) */}
        <div className="relative z-10 my-auto grid grid-cols-12 items-center gap-3 py-2">
          {/* PLAYER SIDE (5/12) */}
          <div
            className={`col-span-5 flex flex-col items-center rounded-3xl border-2 p-3.5 backdrop-blur-md transition ${
              playerHitFlash
                ? 'border-rose-500 bg-rose-950/75 scale-95'
                : isFeverActive
                  ? 'border-amber-300/80 bg-slate-900/75 shadow-[0_0_24px_rgba(251,191,36,0.3)]'
                  : 'border-cyan-400/35 bg-slate-900/75'
            }`}
          >
            <div className="flex w-full items-center gap-3">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-2 border-cyan-300/60 bg-slate-950/80 p-1 shadow-xl sm:h-24 sm:w-24">
                {playerHitFlash && (
                  <div className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2">
                    <GameVfxBurst kind="slash" />
                  </div>
                )}
                <img
                  src={archetype.avatarImage}
                  alt={archetype.name}
                  className="h-full w-full object-contain"
                />
                {playerShield > 0 && (
                  <div className="absolute -top-2 -right-2 flex items-center gap-0.5 rounded-full border-2 border-sky-300 bg-sky-600 px-2 py-0.5 font-mono text-xs font-black text-white shadow-md">
                    <Shield className="h-3 w-3" />
                    {playerShield}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-cyan-300">{archetype.name}</p>
                <div className="mt-1 flex items-center justify-between text-xs font-black">
                  <span className="text-rose-200">HP</span>
                  <span className="font-mono text-white">
                    {playerHp} / {playerMaxHp}
                  </span>
                </div>
                <div className="game-hp-track mt-1 h-3 w-full rounded-full">
                  <div
                    className="game-hp-fill h-full rounded-full bg-gradient-to-r from-rose-500 to-emerald-400 transition-all duration-300"
                    style={{ width: `${playerHpPct}%` }}
                  />
                </div>

                {/* Active Buff Chips */}
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-black">
                  {playerStrength > 0 && (
                    <span className="rounded-md bg-orange-500/25 px-2 py-0.5 text-orange-200 border border-orange-400/40">
                      힘 +{playerStrength}
                    </span>
                  )}
                  {playerThorns > 0 && (
                    <span className="rounded-md bg-emerald-500/25 px-2 py-0.5 text-emerald-200 border border-emerald-400/40">
                      가시 반사 +{playerThorns}
                    </span>
                  )}
                  {doubleNextAttack && (
                    <span className="rounded-md bg-amber-400/25 px-2 py-0.5 text-amber-200 border border-amber-300/60 animate-pulse">
                      다음 공격 ×2
                    </span>
                  )}
                  {nextTurnBonusMana > 0 && (
                    <span className="rounded-md bg-cyan-500/25 px-2 py-0.5 text-cyan-200 border border-cyan-400/40">
                      다음 턴 마나 +{nextTurnBonusMana}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* CENTER VS DIVIDER (2/12) */}
          <div className="col-span-2 flex flex-col items-center justify-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-300/60 bg-slate-900/90 shadow-lg">
              <Swords className="h-6 w-6 text-amber-300" />
            </div>
            <p className="mt-1 font-mono text-[10px] font-black text-slate-300">
              격파 {stagesCleared} · 보스 {bossesDefeated}
            </p>
          </div>

          {/* ENEMY SIDE (5/12) */}
          <div
            className={`col-span-5 flex flex-col items-center rounded-3xl border-2 p-3.5 backdrop-blur-md transition ${
              enemyHitFlash
                ? 'border-amber-300 bg-rose-900/80 scale-95'
                : enemy.isBoss
                  ? 'border-amber-400 bg-slate-900/80 shadow-[0_0_28px_rgba(245,158,11,0.35)]'
                  : 'border-rose-400/45 bg-slate-900/80'
            }`}
          >
            {/* Telegraphed Next Intent Banner */}
            <div
              className={`mb-2 flex w-full items-center justify-between rounded-xl border px-2.5 py-1 text-xs font-black ${
                enemy.intent.damage > 0
                  ? 'border-rose-400/60 bg-rose-500/20 text-rose-100'
                  : 'border-sky-400/60 bg-sky-500/20 text-sky-100'
              }`}
            >
              <span className="text-[10px] uppercase tracking-wide opacity-80">적 다음 행동</span>
              <span>{enemy.intent.label}</span>
            </div>

            <div className="flex w-full items-center gap-3">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-rose-400/70 bg-slate-950 shadow-xl sm:h-24 sm:w-24">
                {enemyHitFlash && (
                  <div className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2">
                    <GameVfxBurst kind="skill" />
                  </div>
                )}
                <img
                  src={enemy.image}
                  alt={enemy.name}
                  className="h-full w-full object-cover"
                />
                {enemy.isBoss && (
                  <span className="absolute top-1 left-1 rounded-md bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                    BOSS
                  </span>
                )}
                {enemy.shield > 0 && (
                  <div className="absolute right-1 bottom-1 flex items-center gap-0.5 rounded-full bg-sky-600 px-1.5 py-0.5 font-mono text-[10px] font-black text-white">
                    <Shield className="h-2.5 w-2.5" />
                    {enemy.shield}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="font-arcade truncate text-base text-white">{enemy.name}</h3>
                <p className="truncate text-[10px] text-slate-300">{enemy.subtitle}</p>

                <div className="mt-1.5 flex items-center justify-between text-xs font-black">
                  <span className="text-amber-300">HP</span>
                  <span className="font-mono text-white">
                    {enemy.hp} / {enemy.maxHp}
                  </span>
                </div>
                <div className="game-hp-track mt-1 h-3 w-full rounded-full">
                  <div
                    className={`game-hp-fill h-full rounded-full transition-all duration-300 ${
                      enemy.isBoss
                        ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                        : 'bg-gradient-to-r from-rose-600 to-orange-400'
                    }`}
                    style={{ width: `${enemyHpPct}%` }}
                  />
                </div>

                {/* Enemy Status Chips */}
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-black">
                  {enemy.strength > 0 && (
                    <span className="rounded-md bg-rose-500/25 px-1.5 py-0.5 text-rose-200">
                      힘 +{enemy.strength}
                    </span>
                  )}
                  {enemy.burn > 0 && (
                    <span className="rounded-md bg-orange-500/30 px-1.5 py-0.5 text-orange-200">
                      화상 {enemy.burn}
                    </span>
                  )}
                  {enemy.weakenTurns > 0 && (
                    <span className="rounded-md bg-cyan-500/25 px-1.5 py-0.5 text-cyan-200">
                      약화 {enemy.weakenTurns}턴
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* === BOTTOM TACTICAL CARD HAND TRAY === */}
        <section className="relative z-10 flex items-stretch gap-2.5 rounded-3xl border-2 border-white/15 bg-slate-900/90 p-2.5 shadow-2xl backdrop-blur-md">
          {/* Left: Mana Orb & Draw/Discard Piles */}
          <div className="flex w-28 shrink-0 flex-col justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/75 p-2.5 text-center sm:w-32">
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-bold text-cyan-300">과학 마나</span>
              <div className="mt-1 flex h-12 w-12 items-center justify-center rounded-full border-2 border-cyan-300 bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-700 shadow-[0_0_18px_rgba(34,211,238,0.55)]">
                <span className="font-mono text-2xl font-black text-white">{mana}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
              <div className="flex flex-col items-center rounded-lg bg-white/5 py-1">
                <img
                  src="images/kenney/v2/card_back_blue.png"
                  alt=""
                  className="mb-0.5 h-5 w-4 object-contain"
                />
                <p className="text-[9px] text-slate-400">뽑을 덱</p>
                <p className="font-mono text-xs font-black text-cyan-200">{drawPile.length}</p>
              </div>
              <div className="flex flex-col items-center rounded-lg bg-white/5 py-1">
                <img
                  src="images/kenney/v2/card_back_red.png"
                  alt=""
                  className="mb-0.5 h-5 w-4 object-contain"
                />
                <p className="text-[9px] text-slate-400">버린 덱</p>
                <p className="font-mono text-xs font-black text-slate-300">{discardPile.length}</p>
              </div>
            </div>
          </div>

          {/* Center: Playable Hand Cards */}
          <div className="flex flex-1 items-center gap-2 overflow-x-auto px-1 py-1">
            {hand.length === 0 ? (
              <div className="flex w-full flex-col items-center justify-center py-6 text-center text-xs text-slate-400">
                <p className="font-bold text-slate-300">손패가 비어 있습니다!</p>
                <p className="mt-1">[문제 풀기]로 카드를 뽑거나 [턴 종료]를 눌러 새 손패를 받으세요.</p>
              </div>
            ) : (
              hand.map((inst) => {
                const card = SCIENCE_CARDS[inst.defId];
                if (!card) return null;
                const canPlay = mana >= card.cost && !enemyActing;
                const typeMeta = getCardTypeLabel(card.type);
                const liveDmg = card.damage ? computeCardAttackDamage(card) : null;
                const liveShield = card.shield ? computeCardShield(card) : null;

                return (
                  <button
                    key={inst.uid}
                    type="button"
                    disabled={!canPlay}
                    onClick={() => handlePlayCard(inst)}
                    className={`group relative flex h-44 w-36 shrink-0 flex-col justify-between rounded-2xl border-2 p-2 text-left transition-all duration-150 sm:h-48 sm:w-40 ${getCardFrameStyle(
                      card
                    )} ${
                      canPlay
                        ? 'cursor-pointer hover:-translate-y-2.5 hover:ring-2 hover:ring-amber-300'
                        : 'cursor-not-allowed opacity-55 grayscale-[30%]'
                    }`}
                  >
                    {/* Mana Cost Badge */}
                    <div
                      className={`absolute -top-2 -left-2 flex h-7 w-7 items-center justify-center rounded-full border-2 font-mono text-xs font-black shadow-md ${
                        canPlay
                          ? 'border-cyan-200 bg-cyan-500 text-slate-950'
                          : 'border-slate-500 bg-slate-700 text-slate-300'
                      }`}
                    >
                      {card.cost}
                    </div>

                    {/* Top Header */}
                    <div className="flex items-center justify-between pl-4">
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[9px] font-black ${typeMeta.badge}`}
                      >
                        {typeMeta.text}
                      </span>
                      <img
                        src={card.badgeIcon}
                        alt=""
                        className="h-4 w-4 object-contain"
                      />
                    </div>

                    {/* Official Textbook Image */}
                    <div className="relative my-1 h-16 w-full overflow-hidden rounded-xl border border-white/15 bg-slate-950 sm:h-20">
                      <img
                        src={card.image}
                        alt={card.name}
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                      {liveDmg !== null && (
                        <span className="absolute right-1 bottom-1 rounded-md bg-rose-600/90 px-1.5 py-0.5 font-mono text-[10px] font-black text-white">
                          {card.hits && card.hits > 1 ? `${liveDmg}×${card.hits}` : `피해 ${liveDmg}`}
                        </span>
                      )}
                      {liveDmg === null && liveShield !== null && (
                        <span className="absolute right-1 bottom-1 rounded-md bg-sky-600/90 px-1.5 py-0.5 font-mono text-[10px] font-black text-white">
                          방어 +{liveShield}
                        </span>
                      )}
                    </div>

                    {/* Name & Description */}
                    <div>
                      <p className="truncate text-[11px] font-black text-white group-hover:text-amber-200">
                        {card.name}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[9px] leading-snug text-slate-300">
                        {card.description}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: End Turn Button */}
          <div className="flex w-28 shrink-0 flex-col justify-between gap-2 sm:w-32">
            <button
              type="button"
              disabled={enemyActing}
              onClick={handleEndTurn}
              className="arcade-btn-3d flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl border-b-4 border-rose-800 bg-gradient-to-b from-rose-500 to-orange-600 px-2 py-3 text-center font-black text-white shadow-lg hover:brightness-110 disabled:opacity-50"
            >
              <RefreshCw className={`h-5 w-5 ${enemyActing ? 'animate-spin' : ''}`} />
              <span className="font-arcade text-sm">턴 종료</span>
              <span className="text-[9px] font-semibold text-rose-100">적 행동 시작</span>
            </button>

            <button
              type="button"
              onClick={handleOpenQuiz}
              className="rounded-xl border border-amber-300/50 bg-amber-400/15 py-1.5 text-[11px] font-black text-amber-200 hover:bg-amber-400/25"
            >
              <Zap className="mr-1 inline h-3 w-3" />
              마나 충전
            </button>
          </div>
        </section>
      </main>

      {/* === 3-CARD ROGUELIKE DRAFT REWARD MODAL === */}
      {draftModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl rounded-3xl border-2 border-amber-300/70 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="text-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-black text-amber-300">
                <Crown className="h-3.5 w-3.5" />
                과학 카드 3택1 드래프트
              </span>
              <h2 className="font-arcade mt-2 text-2xl text-amber-300">{draftModal.title}</h2>
              <p className="mt-1 text-xs text-slate-300">{draftModal.subtitle}</p>
            </div>

            {draftModal.newRelic && (
              <div className="mx-auto mt-3 flex max-w-md items-center gap-3 rounded-2xl border border-amber-300/50 bg-amber-500/15 p-2.5">
                <img
                  src={draftModal.newRelic.image}
                  alt={draftModal.newRelic.name}
                  className="h-11 w-11 rounded-xl object-cover"
                />
                <div>
                  <p className="text-xs font-black text-amber-200">
                    새 유물 획득: {draftModal.newRelic.name}
                  </p>
                  <p className="text-[11px] text-slate-200">{draftModal.newRelic.description}</p>
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {draftModal.cards.map((card) => {
                const typeMeta = getCardTypeLabel(card.type);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleSelectDraftCard(card)}
                    className={`group flex flex-col justify-between rounded-2xl border-2 p-3 text-left transition hover:-translate-y-1.5 hover:ring-2 hover:ring-amber-300 ${getCardFrameStyle(
                      card
                    )}`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-400 font-mono text-xs font-black text-slate-950">
                          {card.cost}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${typeMeta.badge}`}
                        >
                          {typeMeta.text} ·{' '}
                          {card.rarity === 'legendary'
                            ? '전설'
                            : card.rarity === 'rare'
                              ? '희귀'
                              : '일반'}
                        </span>
                      </div>

                      <div className="my-2.5 h-28 overflow-hidden rounded-xl border border-white/15 bg-slate-950">
                        <img
                          src={card.image}
                          alt={card.name}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      </div>

                      <h3 className="font-arcade text-base text-white group-hover:text-amber-300">
                        {card.name}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {card.description}
                      </p>
                    </div>

                    <div className="mt-3 rounded-xl bg-amber-400 py-1.5 text-center text-xs font-black text-slate-950 group-hover:bg-amber-300">
                      덱에 추가하기
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => handleSelectDraftCard(null)}
                className="rounded-xl border border-white/20 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                카드 건너뛰고 체력 +12 회복하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === MASTER DECK VIEWER MODAL === */}
      {showDeckViewer && (
        <div
          onClick={() => setShowDeckViewer(false)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-3xl border-2 border-cyan-400/40 bg-slate-900 p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-arcade text-xl text-cyan-300">
                내 전체 덱 ({masterDeck.length}장) · 유물 {ownedRelics.length}개
              </h3>
              <button
                type="button"
                onClick={() => setShowDeckViewer(false)}
                className="rounded-xl bg-slate-800 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4">
              {masterDeck.map((inst) => {
                const card = SCIENCE_CARDS[inst.defId];
                if (!card) return null;
                return (
                  <div
                    key={inst.uid}
                    className={`rounded-2xl border p-2.5 ${getCardFrameStyle(card)}`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-black">
                      <span className="rounded-full bg-cyan-400 px-1.5 py-0.5 text-slate-950">
                        {card.cost} 마나
                      </span>
                      <span className="text-amber-200">{card.unit}단원</span>
                    </div>
                    <img
                      src={card.image}
                      alt={card.name}
                      className="my-1.5 h-20 w-full rounded-lg object-cover"
                    />
                    <p className="truncate text-xs font-black text-white">{card.name}</p>
                    <p className="mt-0.5 text-[10px] text-slate-300">{card.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* === QUIZ MODAL (NO TIME RUSH) === */}
      {quizOpen && currentQuestion && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-amber-300/60 bg-white text-slate-900 shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-900 via-slate-900 to-cyan-900 px-5 py-3 text-white">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-amber-400 px-2.5 py-0.5 font-mono text-xs font-black text-slate-950">
                  Q{answeredCount + (quizFeedback ? 0 : 1)} / {totalQuestions}
                </span>
                <span className="text-xs font-bold text-cyan-200">
                  {getUnitTitle(currentQuestion.unitNumber)}
                </span>
                {retryQuestionIds.includes(currentQuestion.id) && (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white">
                    오답 재도전
                  </span>
                )}
              </div>
              {!quizFeedback && (
                <button
                  type="button"
                  onClick={() => setQuizOpen(false)}
                  className="rounded-lg bg-white/10 p-1 text-slate-200 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <p className="text-base font-extrabold leading-relaxed text-slate-900 sm:text-lg">
                {currentQuestion.prompt}
              </p>

              {currentQuestion.image && (
                <div className="mt-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() =>
                      onZoomImage({
                        src: currentQuestion.image!,
                        caption: currentQuestion.imageCaption || currentQuestion.prompt,
                      })
                    }
                    className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
                  >
                    <img
                      src={currentQuestion.image}
                      alt={currentQuestion.imageCaption || '문제 자료'}
                      className="max-h-52 w-auto object-contain"
                    />
                    <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">
                      <ZoomIn className="h-3 w-3" /> 확대
                    </span>
                  </button>
                </div>
              )}

              {/* Answer Input */}
              <div className="mt-4">
                {(currentQuestion.type === 'multiple_choice' ||
                  currentQuestion.type === 'true_false') && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(currentQuestion.choices ?? ['O', 'X']).map((choice, idx) => {
                      const selected = Number(draftAnswer) === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={Boolean(quizFeedback)}
                          onClick={() => {
                            gameSound.playSelect();
                            setDraftAnswer(idx);
                          }}
                          className={`flex items-center gap-2.5 rounded-2xl border-2 px-4 py-3 text-left text-sm font-bold transition ${
                            selected
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-950 shadow-sm'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300'
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                              selected
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span>{choice}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {currentQuestion.type === 'short_answer' && (
                  <input
                    type="text"
                    disabled={Boolean(quizFeedback)}
                    value={typeof draftAnswer === 'string' ? draftAnswer : ''}
                    onChange={(e) => setDraftAnswer(e.target.value)}
                    onPaste={onBlockedPaste}
                    placeholder="정답을 입력하세요..."
                    className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-base font-bold text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                )}

                {currentQuestion.type === 'descriptive' && (
                  <textarea
                    rows={4}
                    disabled={Boolean(quizFeedback)}
                    value={typeof draftAnswer === 'string' ? draftAnswer : ''}
                    onChange={(e) => setDraftAnswer(e.target.value)}
                    onPaste={onBlockedPaste}
                    placeholder="핵심 과학 용어를 포함해 이유와 원리를 자세히 적어 주세요..."
                    className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-sm font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                )}
              </div>

              {/* Instant Reward / Penalty Feedback */}
              {quizFeedback && (
                <div
                  className={`mt-4 rounded-2xl border-2 p-4 ${
                    quizFeedback.correct
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : 'border-rose-400 bg-rose-50 text-rose-950'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-black">
                    {quizFeedback.correct ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600" />
                    )}
                    <span>{quizFeedback.headline}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium opacity-90">{quizFeedback.detail}</p>
                  {examConfig.showWrongExplanations &&
                    !quizFeedback.correct &&
                    currentQuestion.explanation && (
                      <p className="mt-2 rounded-xl bg-white/80 p-2.5 text-xs text-slate-700">
                        <strong>해설:</strong> {currentQuestion.explanation}
                      </p>
                    )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              {!quizFeedback ? (
                <button
                  type="button"
                  disabled={!isQuestionAnswered(draftAnswer)}
                  onClick={handleSubmitQuizAnswer}
                  className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-black text-white shadow-md hover:bg-indigo-700 disabled:opacity-40"
                >
                  정답 확인 · 마나 받기
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCloseQuizModal}
                  className="rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-black text-slate-950 shadow-md hover:bg-amber-300"
                >
                  전투로 돌아가기 →
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* === LEADERBOARD MODAL === */}
      {showLeaderboard && (
        <GameLeaderboardModal
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCode}
          currentClassName={className}
          currentStudentNumber={studentNumber}
          currentLiveRp={gold + stagesCleared * 260 + bossesDefeated * 420}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
    </div>
  );
}

interface DeckbuilderCompletionViewProps {
  submission: Submission;
  summary: DeckbuilderCompletionPayload;
  questions: Question[];
  examConfig: ExamConfig;
  currentSetIndex: number;
  currentDifficulty: DifficultyMode;
  retryIds: string[];
  googleScriptUrl: string;
  accessCode: string;
  errorMessage: string;
  onStartNextSet?: () => void;
  onRestart: () => void;
}

export function DeckbuilderCompletionView({
  submission,
  summary,
  questions,
  examConfig,
  currentSetIndex,
  currentDifficulty,
  retryIds,
  googleScriptUrl,
  accessCode,
  errorMessage,
  onStartNextSet,
  onRestart,
}: DeckbuilderCompletionViewProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-4 text-white">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="rounded-3xl border-2 border-amber-300/60 bg-slate-900/90 p-6 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 font-arcade text-3xl text-slate-950 shadow-lg">
                {summary.rankGrade}
              </div>
              <div>
                <p className="text-xs font-bold text-cyan-300">
                  {submission.className} {submission.studentNumber}번 {submission.studentName} ·{' '}
                  {summary.archetypeName}
                </p>
                <h1 className="font-arcade text-2xl text-amber-300 sm:text-3xl">
                  사이언스 덱빌더 원정 완료!
                </h1>
                <p className="mt-0.5 text-xs text-slate-300">
                  {currentSetIndex + 1} / {examConfig.totalSets}세트 ·{' '}
                  {getDifficultyLabel(currentDifficulty)}
                  {retryIds.length > 0 ? ` · 오답 재도전 ${retryIds.length}문항 포함` : ''}
                </p>
              </div>
            </div>

            {examConfig.showScoreToStudent && (
              <div className="rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-5 py-3 text-right">
                <p className="text-[11px] font-bold text-emerald-200">최종 평가 점수</p>
                <p className="font-mono text-3xl font-black text-emerald-300">
                  {submission.totalScore}
                  <span className="text-sm text-emerald-200"> / {submission.maxScore}점</span>
                </p>
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">덱빌더 점수</p>
              <p className="mt-1 font-mono text-xl font-black text-amber-300">
                {summary.score.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">클리어 스테이지</p>
              <p className="mt-1 font-mono text-xl font-black text-cyan-300">
                {summary.stagesCleared}층
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">격파 보스</p>
              <p className="mt-1 font-mono text-xl font-black text-rose-300">
                {summary.bossesDefeated}마리
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">최종 덱 / 유물</p>
              <p className="mt-1 font-mono text-xl font-black text-violet-300">
                {summary.deckSize}장 / {summary.relicCount}개
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3 text-center">
              <p className="text-[11px] text-slate-400">최고 연속 정답</p>
              <p className="mt-1 font-mono text-xl font-black text-orange-300">
                {summary.maxStreak}연속
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="mt-4 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-200">
              {errorMessage}
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-2.5">
            {onStartNextSet && (
              <button
                type="button"
                onClick={onStartNextSet}
                className="rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg hover:brightness-110"
              >
                다음 세트 ({currentSetIndex + 2}/{examConfig.totalSets}세트) 도전하기 →
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className="rounded-xl border border-white/20 bg-slate-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
            >
              창 닫기 / 처음으로
            </button>
          </div>
        </div>

        {/* Wrong Answer Review Note */}
        <WrongAnswerReviewPanel
          submission={submission}
          questions={questions}
          examConfig={examConfig}
          currentSetIndex={currentSetIndex}
          currentDifficulty={currentDifficulty}
          retryIds={retryIds}
          onStartNextSet={onStartNextSet}
        />

        {/* Leaderboard */}
        <div className="rounded-3xl border border-white/15 bg-white p-5 text-slate-900 shadow-xl">
          <h2 className="mb-3 flex items-center gap-2 text-base font-black text-slate-900">
            <Trophy className="h-5 w-5 text-amber-500" />
            우리 반 · 전체 명예의 전당
          </h2>
          <GameLeaderboardPanel
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCode}
            currentClassName={submission.className}
            currentStudentNumber={submission.studentNumber}
            currentLiveRp={summary.score}
            compact
          />
        </div>
      </div>
    </div>
  );
}
