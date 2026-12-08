import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Crown,
  Flame,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { getUnitTitle } from '../data/curriculum';
import { getDifficultyLabel } from '../lib/personalizedExam';
import {
  computePvpRankGrade,
  computePvpUltimate,
  evaluatePvpQuizAnswer,
  GHOST_BOT_PRESETS,
  PVP_FIGHTER_LIST,
  PVP_FIGHTERS,
  PVP_STANCES,
  type PvpQuizEvalResult,
} from '../lib/pvpArenaEngine';
import {
  createPvpRoom,
  fetchLeaderboardFromSheets,
  fetchPvpRooms,
  fetchPvpRoomState,
  joinPvpRoom,
  maskDisplayName,
  sendPvpAction,
} from '../lib/sheetsApi';
import { gameSound } from '../lib/soundEffects';
import type {
  DifficultyMode,
  ExamConfig,
  LeaderboardEntry,
  PvpAvatarId,
  PvpBattleEvent,
  PvpPlayerState,
  PvpRoom,
  PvpStance,
  Question,
  SavedHeroProfile,
  Submission,
} from '../types';
import { GameLeaderboardModal, GameLeaderboardPanel } from './GameLeaderboardModal';
import { GameVfxBurst, OrnateDivider, OrnateFrameOverlay } from './GameUiChrome';
import { LoadHeroModal } from './HeroVaultModals';
import { LiveRankTicker } from './LiveRankTicker';
import { WrongAnswerReviewPanel } from './WrongAnswerReviewPanel';

export interface PvpCompletionPayload {
  score: number;
  wins: number;
  duelsPlayed: number;
  opponentName: string;
  resultLabel: 'WIN' | 'LOSE' | 'DRAW' | 'SOLO';
  maxStreak: number;
  focusRate: number;
  avatarId: PvpAvatarId;
  rankGrade: 'S' | 'A' | 'B' | 'C';
}

interface PvpBattleArenaProps {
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
  onSecretLogoTap?: () => void;
  onComplete: (summary: PvpCompletionPayload) => void;
}

interface FloatingBattleText {
  id: number;
  side: 'me' | 'opp';
  text: string;
  tone: 'dmg' | 'crit' | 'heal' | 'shield' | 'ult';
}

function makeInitialPlayerState(params: {
  className: string;
  studentNumber: string;
  displayName: string;
  avatarId: PvpAvatarId;
  shieldBonus?: number;
}): PvpPlayerState {
  return {
    studentKey: `${params.className.trim()}-${params.studentNumber.trim()}`,
    className: params.className.trim(),
    studentNumber: params.studentNumber.trim(),
    displayName: params.displayName,
    avatarId: params.avatarId,
    hp: 120,
    maxHp: 120,
    shield: params.shieldBonus ?? 0,
    energy: 0,
    score: 0,
    streak: 0,
    maxStreak: 0,
    answeredCount: 0,
    correctCount: 0,
    finishedQuestions: false,
    lastActionAtMs: Date.now(),
  };
}

export function PvpBattleArena({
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
  onSecretLogoTap,
  onComplete,
}: PvpBattleArenaProps) {
  // === ALL HOOKS UNCONDITIONALLY AT TOP ===
  const [phase, setPhase] = useState<'lobby' | 'waiting' | 'battle'>('lobby');
  const [lobbyTab, setLobbyTab] = useState<'online' | 'ghost'>('online');
  const [avatarId, setAvatarId] = useState<PvpAvatarId>('knight');
  const [muted, setMuted] = useState<boolean>(() => gameSound.isMuted());

  // Online Lobby State
  const [rooms, setRooms] = useState<PvpRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [pvpUnsupported, setPvpUnsupported] = useState(false);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [lobbyError, setLobbyError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  // Ghost Rivals State
  const [ghostEntries, setGhostEntries] = useState<LeaderboardEntry[]>([]);
  const [ghostLoading, setGhostLoading] = useState(false);

  // Active Match State (shared between online & ghost!)
  const [matchMode, setMatchMode] = useState<'online' | 'ghost'>('online');
  const [onlineRoom, setOnlineRoom] = useState<PvpRoom | null>(null);
  const [mySide, setMySide] = useState<'host' | 'guest'>('host');
  const [ghostMe, setGhostMe] = useState<PvpPlayerState>(() =>
    makeInitialPlayerState({
      className,
      studentNumber,
      displayName: maskDisplayName(studentName),
      avatarId: 'knight',
    })
  );
  const [ghostOpp, setGhostOpp] = useState<PvpPlayerState>(() =>
    makeInitialPlayerState({
      className: 'AI 연구소',
      studentNumber: '1',
      displayName: '아인슈○인 (AI)',
      avatarId: 'mage',
    })
  );
  const [ghostEvents, setGhostEvents] = useState<PvpBattleEvent[]>([]);
  const [ghostRpPower, setGhostRpPower] = useState(1100);
  const [ghostStatus, setGhostStatus] = useState<'playing' | 'finished'>('playing');
  const [ghostWinReason, setGhostWinReason] = useState('');

  // Cumulative Exam Run Stats (survives rematches within the same question set!)
  const [nextQuestionIdx, setNextQuestionIdx] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [totalWins, setTotalWins] = useState(0);
  const [duelsPlayed, setDuelsPlayed] = useState(1);
  const [bestStreak, setBestStreak] = useState(0);
  const [focusedCount, setFocusedCount] = useState(0);
  const [lastOutcomeLabel, setLastOutcomeLabel] = useState<'WIN' | 'LOSE' | 'DRAW' | 'SOLO'>('SOLO');
  const [stance, setStance] = useState<PvpStance>('attack');

  // Modals & VFX
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizOutcome, setQuizOutcome] = useState<PvpQuizEvalResult | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [loadHeroOpen, setLoadHeroOpen] = useState(false);
  const [loadedHero, setLoadedHero] = useState<SavedHeroProfile | null>(null);
  const [meAnim, setMeAnim] = useState<'idle' | 'lunge' | 'hit'>('idle');
  const [meAnimKey, setMeAnimKey] = useState(0);
  const [oppAnim, setOppAnim] = useState<'idle' | 'lunge' | 'hit'>('idle');
  const [oppAnimKey, setOppAnimKey] = useState(0);
  const [slashVfx, setSlashVfx] = useState<{ key: number; target: 'me' | 'opp'; ult?: boolean } | null>(null);
  const [floatingTexts, setFloatingTexts] = useState<FloatingBattleText[]>([]);
  const [duelBanner, setDuelBanner] = useState<{ key: number; text: string; tone: 'win' | 'lose' | 'info' } | null>(null);

  const quizStartMsRef = useRef<number>(Date.now());
  const lastSeenSeqRef = useRef<number>(0);
  const floatSeqRef = useRef<number>(1);
  const duelWinRecordedRef = useRef<boolean>(false);

  const studentKey = useMemo(
    () => `${className.trim()}-${studentNumber.trim()}`,
    [className, studentNumber]
  );

  const spawnFloat = useCallback(
    (side: 'me' | 'opp', text: string, tone: FloatingBattleText['tone']) => {
      const id = floatSeqRef.current++;
      setFloatingTexts((prev) => [...prev.slice(-7), { id, side, text, tone }]);
      window.setTimeout(() => {
        setFloatingTexts((prev) => prev.filter((item) => item.id !== id));
      }, 1050);
    },
    []
  );

  const showBanner = useCallback((text: string, tone: 'win' | 'lose' | 'info' = 'info') => {
    setDuelBanner({ key: Date.now(), text, tone });
  }, []);

  useEffect(() => {
    if (!duelBanner) return;
    const t = window.setTimeout(() => setDuelBanner(null), 2600);
    return () => window.clearTimeout(t);
  }, [duelBanner]);

  useEffect(() => {
    if (meAnim === 'idle') return;
    const t = window.setTimeout(() => setMeAnim('idle'), 420);
    return () => window.clearTimeout(t);
  }, [meAnim, meAnimKey]);

  useEffect(() => {
    if (oppAnim === 'idle') return;
    const t = window.setTimeout(() => setOppAnim('idle'), 420);
    return () => window.clearTimeout(t);
  }, [oppAnim, oppAnimKey]);

  useEffect(() => {
    if (!slashVfx) return;
    const t = window.setTimeout(() => setSlashVfx(null), 480);
    return () => window.clearTimeout(t);
  }, [slashVfx]);

  const loadLobbyRooms = useCallback(async () => {
    if (!googleScriptUrl.trim() || !accessCode.trim()) {
      setPvpUnsupported(true);
      return;
    }
    setRoomsLoading(true);
    const res = await fetchPvpRooms(googleScriptUrl, accessCode, className);
    if (res.unsupported) {
      setPvpUnsupported(true);
      setRooms([]);
    } else if (res.ok) {
      setPvpUnsupported(false);
      setRooms(res.rooms);
    }
    setRoomsLoading(false);
  }, [googleScriptUrl, accessCode, className]);

  const loadGhostRivals = useCallback(async () => {
    setGhostLoading(true);
    const res = await fetchLeaderboardFromSheets(googleScriptUrl, accessCode);
    const others = res.entries.filter(
      (e) => `${e.className.trim()}-${e.studentNumber.trim()}` !== studentKey
    );
    setGhostEntries(others);
    setGhostLoading(false);
  }, [googleScriptUrl, accessCode, studentKey]);

  // Lobby polling
  useEffect(() => {
    if (phase !== 'lobby') return;
    if (lobbyTab === 'online') {
      void loadLobbyRooms();
      const id = window.setInterval(() => {
        void loadLobbyRooms();
      }, 3500);
      return () => window.clearInterval(id);
    } else {
      void loadGhostRivals();
    }
  }, [phase, lobbyTab, loadLobbyRooms, loadGhostRivals]);

  // Helper to apply incoming online room state & trigger opponent hit animations
  const syncOnlineRoom = useCallback(
    (room: PvpRoom, side: 'host' | 'guest') => {
      setOnlineRoom(room);
      const events = Array.isArray(room.events) ? room.events : [];
      const newEvents = events.filter((ev) => ev.seq > lastSeenSeqRef.current);
      if (newEvents.length > 0) {
        lastSeenSeqRef.current = newEvents[newEvents.length - 1].seq;
        for (const ev of newEvents) {
          if (ev.actorSide !== side) {
            if ((ev.damage ?? 0) > 0) {
              setOppAnim('lunge');
              setOppAnimKey((k) => k + 1);
              setMeAnim('hit');
              setMeAnimKey((k) => k + 1);
              setSlashVfx({ key: Date.now() + Math.random(), target: 'me', ult: ev.kind === 'ultimate' });
              spawnFloat('me', `-${ev.damage}`, ev.kind === 'ultimate' ? 'ult' : 'dmg');
              gameSound.playCurseHit();
            } else if ((ev.shieldGain ?? 0) > 0) {
              spawnFloat('opp', `방어 +${ev.shieldGain}`, 'shield');
            }
          }
        }
      }

      if (room.status === 'playing' && phase === 'waiting') {
        gameSound.playBossIntro();
        setPhase('battle');
        showBanner('상대 학생 입장! 1:1 과학 대전 시작!', 'win');
      }

      if (room.status === 'finished' && !duelWinRecordedRef.current) {
        duelWinRecordedRef.current = true;
        if (room.winnerSide === side) {
          setTotalWins((w) => w + 1);
          setTotalScore((s) => s + 350);
          setLastOutcomeLabel('WIN');
          gameSound.playBossDefeat();
          showBanner(`🏆 대전 승리! (${room.winReason}) +350 RP`, 'win');
        } else if (room.winnerSide === 'draw') {
          setTotalScore((s) => s + 150);
          setLastOutcomeLabel('DRAW');
          showBanner('무승부! 막상막하의 승부였습니다!', 'info');
        } else {
          setLastOutcomeLabel('LOSE');
          gameSound.playCriticalLoss();
          showBanner(`아쉬운 패배 (${room.winReason}) — 남은 문항으로 역전하세요!`, 'lose');
        }
      }
    },
    [phase, showBanner, spawnFloat]
  );

  // Online Waiting + Battle Room Polling (every 2.5s)
  useEffect(() => {
    if (matchMode !== 'online' || !onlineRoom?.roomCode) return;
    if (phase !== 'waiting' && phase !== 'battle') return;
    if (onlineRoom.status === 'finished') return;

    const code = onlineRoom.roomCode;
    const id = window.setInterval(() => {
      void (async () => {
        const res = await fetchPvpRoomState(googleScriptUrl, accessCode, code);
        if (res.ok && res.room) {
          syncOnlineRoom(res.room, mySide);
        }
      })();
    }, 2500);
    return () => window.clearInterval(id);
  }, [matchMode, onlineRoom?.roomCode, onlineRoom?.status, phase, googleScriptUrl, accessCode, mySide, syncOnlineRoom]);

  // Ghost Rival Battle Loop (every 6s while battle is active)
  useEffect(() => {
    if (phase !== 'battle' || matchMode !== 'ghost' || ghostStatus !== 'playing') return;

    const id = window.setInterval(() => {
      setGhostOpp((prevOpp) => {
        if (prevOpp.hp <= 0) return prevOpp;
        const accuracy = Math.min(0.84, Math.max(0.55, 0.52 + ghostRpPower / 4500));
        const hits = Math.random() < accuracy;
        const nowMs = Date.now();
        if (!hits) {
          const missDmg = 5;
          const nextHp = Math.max(1, prevOpp.hp - missDmg);
          setGhostEvents((ev) => [
            ...ev.slice(-14),
            {
              seq: ev.length + 1,
              atMs: nowMs,
              actorSide: 'guest',
              kind: 'answer_miss',
              text: `${prevOpp.displayName} 오답! (반동 -${missDmg})`,
            },
          ]);
          return { ...prevOpp, hp: nextHp, streak: 0, energy: Math.min(100, prevOpp.energy + 10) };
        }

        const useUlt = prevOpp.energy >= 100;
        const rawDmg = useUlt
          ? 28
          : Math.round(10 + Math.min(10, ghostRpPower / 260) + Math.random() * 6);
        const oppShield = !useUlt && Math.random() < 0.25 ? 8 : 0;

        setOppAnim('lunge');
        setOppAnimKey((k) => k + 1);
        setMeAnim('hit');
        setMeAnimKey((k) => k + 1);
        setSlashVfx({ key: nowMs, target: 'me', ult: useUlt });
        spawnFloat('me', `-${rawDmg}`, useUlt ? 'ult' : 'dmg');
        gameSound.playCurseHit();

        setGhostMe((prevMe) => {
          const absorbed = Math.min(prevMe.shield, rawDmg);
          const nextShield = Math.max(0, prevMe.shield - absorbed);
          const rem = rawDmg - absorbed;
          const nextMeHp = Math.max(0, prevMe.hp - rem);
          if (nextMeHp <= 0 && !duelWinRecordedRef.current) {
            duelWinRecordedRef.current = true;
            setGhostStatus('finished');
            setGhostWinReason('고스트 라이벌 KO!');
            setLastOutcomeLabel('LOSE');
            showBanner(`${prevOpp.displayName}에게 KO 당했습니다! 재도전 또는 남은 문항 풀이!`, 'lose');
          }
          return { ...prevMe, hp: nextMeHp, shield: nextShield };
        });

        setGhostEvents((ev) => [
          ...ev.slice(-14),
          {
            seq: ev.length + 1,
            atMs: nowMs,
            actorSide: 'guest',
            kind: useUlt ? 'ultimate' : 'answer_attack',
            damage: rawDmg,
            shieldGain: oppShield,
            text: `${prevOpp.displayName} ${useUlt ? '필살기!' : '공격!'} (-${rawDmg} 피해)`,
          },
        ]);

        return {
          ...prevOpp,
          shield: prevOpp.shield + oppShield,
          streak: prevOpp.streak + 1,
          energy: useUlt ? 0 : Math.min(100, prevOpp.energy + 30),
        };
      });
    }, 6000);

    return () => window.clearInterval(id);
  }, [phase, matchMode, ghostStatus, ghostRpPower, showBanner, spawnFloat]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameSound.setMuted(next);
  };

  // === LOBBY HANDLERS ===
  const handleCreateRoom = async () => {
    setBusyAction(true);
    setLobbyError('');
    duelWinRecordedRef.current = false;
    lastSeenSeqRef.current = 0;

    const res = await createPvpRoom(googleScriptUrl, accessCode, {
      className,
      studentNumber,
      studentName,
      avatarId,
      presetId: presetTitle,
      questionIds: questions.map((q) => q.id),
    });
    setBusyAction(false);

    if (res.unsupported) {
      setPvpUnsupported(true);
      setLobbyError('Apps Script v3.0 배포 전입니다. 아래 [고스트 1:1 대전]을 바로 이용할 수 있어요!');
      return;
    }
    if (!res.ok || !res.room) {
      setLobbyError(res.error || '방 생성에 실패했습니다.');
      return;
    }

    gameSound.playUpgradeBuy();
    setMatchMode('online');
    setMySide('host');
    setOnlineRoom(res.room);
    setPhase('waiting');
  };

  const handleJoinRoom = async (codeOverride?: string) => {
    const cleanCode = (codeOverride ?? roomCodeInput).trim();
    if (cleanCode.length < 4) {
      setLobbyError('4자리 방 코드를 입력해 주세요.');
      return;
    }
    setBusyAction(true);
    setLobbyError('');
    duelWinRecordedRef.current = false;
    lastSeenSeqRef.current = 0;

    const res = await joinPvpRoom(googleScriptUrl, accessCode, {
      roomCode: cleanCode,
      className,
      studentNumber,
      studentName,
      avatarId,
    });
    setBusyAction(false);

    if (res.unsupported) {
      setPvpUnsupported(true);
      setLobbyError('Apps Script v3.0 배포 전입니다. [고스트 1:1 대전]을 이용해 보세요!');
      return;
    }
    if (!res.ok || !res.room) {
      setLobbyError(res.error || '방 입장에 실패했습니다.');
      return;
    }

    const resolvedSide: 'host' | 'guest' =
      res.room.host.studentKey === studentKey ? 'host' : 'guest';
    lastSeenSeqRef.current =
      res.room.events.length > 0 ? res.room.events[res.room.events.length - 1].seq : 0;

    gameSound.playBossIntro();
    setMatchMode('online');
    setMySide(resolvedSide);
    setOnlineRoom(res.room);
    setPhase(res.room.status === 'waiting' ? 'waiting' : 'battle');
  };

  const handleStartGhostDuel = (target: {
    className: string;
    studentNumber: string;
    displayName: string;
    avatarId: PvpAvatarId;
    rp: number;
  }) => {
    gameSound.playBossIntro();
    duelWinRecordedRef.current = false;
    setMatchMode('ghost');
    setGhostMe(
      makeInitialPlayerState({
        className,
        studentNumber,
        displayName: loadedHero?.nickname
          ? `${loadedHero.nickname} (${maskDisplayName(studentName)})`
          : maskDisplayName(studentName),
        avatarId,
        shieldBonus: loadedHero ? 8 : 0,
      })
    );
    setGhostOpp(
      makeInitialPlayerState({
        className: target.className,
        studentNumber: target.studentNumber,
        displayName: target.displayName,
        avatarId: target.avatarId,
      })
    );
    setGhostRpPower(target.rp);
    setGhostStatus('playing');
    setGhostWinReason('');
    setGhostEvents([
      {
        seq: 1,
        atMs: Date.now(),
        actorSide: 'guest',
        kind: 'start',
        text: `${target.displayName} (와)과의 1:1 과학 대전 시작!`,
      },
    ]);
    setPhase('battle');
  };

  // === ACTIVE MATCH VIEW DATA ===
  const meState: PvpPlayerState =
    matchMode === 'online' && onlineRoom
      ? mySide === 'host'
        ? onlineRoom.host
        : (onlineRoom.guest ?? onlineRoom.host)
      : ghostMe;

  const oppState: PvpPlayerState | null =
    matchMode === 'online' && onlineRoom
      ? mySide === 'host'
        ? onlineRoom.guest
        : onlineRoom.host
      : ghostOpp;

  const matchStatus: 'playing' | 'finished' =
    matchMode === 'online' && onlineRoom
      ? onlineRoom.status === 'finished'
        ? 'finished'
        : 'playing'
      : ghostStatus;

  const matchEvents = matchMode === 'online' && onlineRoom ? onlineRoom.events : ghostEvents;
  const remainingQuestions = Math.max(0, questions.length - nextQuestionIdx);
  const allQuestionsSolved = remainingQuestions === 0;
  const activeQuestion = questions[nextQuestionIdx] ?? null;

  const myFighter = PVP_FIGHTERS[meState.avatarId] ?? PVP_FIGHTERS.knight;
  const oppFighter = PVP_FIGHTERS[oppState?.avatarId ?? 'mage'] ?? PVP_FIGHTERS.mage;

  const applyMyQuizAction = async (res: PvpQuizEvalResult) => {
    setTotalScore((s) => s + res.scoreDelta);
    setBestStreak((b) => Math.max(b, res.newStreak));
    if (res.isCorrect) {
      const elapsed = Math.max(1, Math.round((Date.now() - quizStartMsRef.current) / 1000));
      if (elapsed >= (activeQuestion?.type === 'descriptive' ? 7 : 4)) {
        setFocusedCount((c) => c + 1);
      }
    }

    if (res.damage > 0) {
      setMeAnim('lunge');
      setMeAnimKey((k) => k + 1);
      setOppAnim('hit');
      setOppAnimKey((k) => k + 1);
      setSlashVfx({ key: Date.now(), target: 'opp' });
      spawnFloat('opp', `${res.isCrit ? 'CRIT ' : ''}-${res.damage}`, res.isCrit ? 'crit' : 'dmg');
    }
    if (res.shieldGain > 0) spawnFloat('me', `방어 +${res.shieldGain}`, 'shield');
    if (res.healGain > 0) spawnFloat('me', `+${res.healGain} HP`, 'heal');
    if (res.selfDamage > 0) {
      setMeAnim('hit');
      setMeAnimKey((k) => k + 1);
      spawnFloat('me', `-${res.selfDamage}`, 'dmg');
    }

    const kind: PvpBattleEvent['kind'] = !res.isCorrect
      ? 'answer_miss'
      : stance === 'defend'
        ? 'answer_shield'
        : stance === 'overload'
          ? 'answer_overload'
          : 'answer_attack';

    const logText = res.isCorrect
      ? `${meState.displayName} [${PVP_STANCES[stance].label}] ${res.damage} 피해!${
          res.shieldGain > 0 ? ` (방어 +${res.shieldGain})` : ''
        }`
      : `${meState.displayName} 오답 반동 (-${res.selfDamage} HP)`;

    if (matchMode === 'online' && onlineRoom) {
      const apiRes = await sendPvpAction(googleScriptUrl, accessCode, {
        roomCode: onlineRoom.roomCode,
        side: mySide,
        kind,
        isCorrect: res.isCorrect,
        damage: res.damage,
        shieldGain: res.shieldGain,
        healGain: res.healGain,
        selfDamage: res.selfDamage,
        energyGain: res.energyGain,
        scoreDelta: res.scoreDelta,
        text: logText,
      });
      if (apiRes.ok && apiRes.room) {
        syncOnlineRoom(apiRes.room, mySide);
      }
    } else {
      // Ghost mode update
      const nextOppHp = Math.max(
        0,
        ghostOpp.hp - Math.max(0, res.damage - ghostOpp.shield)
      );
      const nextOppShield = Math.max(0, ghostOpp.shield - res.damage);
      const nextMeHp = Math.min(
        ghostMe.maxHp,
        Math.max(0, ghostMe.hp + res.healGain - res.selfDamage)
      );

      setGhostOpp((prev) => ({ ...prev, hp: nextOppHp, shield: nextOppShield }));
      setGhostMe((prev) => ({
        ...prev,
        hp: nextMeHp,
        shield: prev.shield + res.shieldGain,
        energy: Math.min(100, prev.energy + res.energyGain),
        score: prev.score + res.scoreDelta,
        streak: res.newStreak,
        maxStreak: Math.max(prev.maxStreak, res.newStreak),
        answeredCount: prev.answeredCount + 1,
        correctCount: prev.correctCount + (res.isCorrect ? 1 : 0),
      }));
      setGhostEvents((ev) => [
        ...ev.slice(-14),
        {
          seq: ev.length + 1,
          atMs: Date.now(),
          actorSide: 'host',
          kind,
          damage: res.damage,
          shieldGain: res.shieldGain,
          healGain: res.healGain,
          text: logText,
        },
      ]);

      if (nextOppHp <= 0 && !duelWinRecordedRef.current) {
        duelWinRecordedRef.current = true;
        setGhostStatus('finished');
        setGhostWinReason('KO 승리!');
        setTotalWins((w) => w + 1);
        setTotalScore((s) => s + 350);
        setLastOutcomeLabel('WIN');
        gameSound.playBossDefeat();
        showBanner('🏆 KO 승리! +350 RP 보너스!', 'win');
      } else if (nextMeHp <= 0 && !duelWinRecordedRef.current) {
        duelWinRecordedRef.current = true;
        setGhostStatus('finished');
        setGhostWinReason('반동 KO 패배');
        setLastOutcomeLabel('LOSE');
        gameSound.playCriticalLoss();
        showBanner('폭주 반동으로 쓰러졌습니다! 재대결 또는 남은 문항을 이어 푸세요!', 'lose');
      }
    }
  };

  const handleFireUltimate = async () => {
    if (matchStatus !== 'playing' || meState.energy < 100) return;
    const ult = computePvpUltimate(meState.avatarId, meState.streak);
    gameSound.playCriticalHit();

    setMeAnim('lunge');
    setMeAnimKey((k) => k + 1);
    setOppAnim('hit');
    setOppAnimKey((k) => k + 1);
    setSlashVfx({ key: Date.now(), target: 'opp', ult: true });
    spawnFloat('opp', `필살! -${ult.damage}`, 'ult');
    if (ult.shieldGain > 0) spawnFloat('me', `방어 +${ult.shieldGain}`, 'shield');
    if (ult.healGain > 0) spawnFloat('me', `+${ult.healGain} HP`, 'heal');

    setTotalScore((s) => s + ult.scoreDelta);
    const logText = `${meState.displayName} 필살기 [${ult.title}]! ${ult.damage} 피해!`;

    if (matchMode === 'online' && onlineRoom) {
      const apiRes = await sendPvpAction(googleScriptUrl, accessCode, {
        roomCode: onlineRoom.roomCode,
        side: mySide,
        kind: 'ultimate',
        damage: ult.damage,
        shieldGain: ult.shieldGain,
        healGain: ult.healGain,
        scoreDelta: ult.scoreDelta,
        text: logText,
      });
      if (apiRes.ok && apiRes.room) {
        syncOnlineRoom(apiRes.room, mySide);
      }
    } else {
      const nextOppHp = Math.max(
        0,
        ghostOpp.hp - Math.max(0, ult.damage - ghostOpp.shield)
      );
      const nextOppShield = Math.max(0, ghostOpp.shield - ult.damage);
      setGhostOpp((prev) => ({ ...prev, hp: nextOppHp, shield: nextOppShield }));
      setGhostMe((prev) => ({
        ...prev,
        energy: 0,
        shield: prev.shield + ult.shieldGain,
        hp: Math.min(prev.maxHp, prev.hp + ult.healGain),
        score: prev.score + ult.scoreDelta,
      }));
      setGhostEvents((ev) => [
        ...ev.slice(-14),
        {
          seq: ev.length + 1,
          atMs: Date.now(),
          actorSide: 'host',
          kind: 'ultimate',
          damage: ult.damage,
          shieldGain: ult.shieldGain,
          healGain: ult.healGain,
          text: logText,
        },
      ]);
      if (nextOppHp <= 0 && !duelWinRecordedRef.current) {
        duelWinRecordedRef.current = true;
        setGhostStatus('finished');
        setGhostWinReason('필살기 KO 승리!');
        setTotalWins((w) => w + 1);
        setTotalScore((s) => s + 350);
        setLastOutcomeLabel('WIN');
        gameSound.playBossDefeat();
        showBanner('🔥 필살기 KO 승리! +350 RP!', 'win');
      }
    }
  };

  const handleOpenQuiz = () => {
    if (allQuestionsSolved) return;
    setQuizOutcome(null);
    quizStartMsRef.current = Date.now();
    setQuizOpen(true);
  };

  const handleLockQuizAnswer = () => {
    if (!activeQuestion || quizOutcome) return;
    const val = responses[activeQuestion.id];
    if (typeof val !== 'number' && String(val ?? '').trim().length === 0) return;

    const elapsedSeconds = Math.max(1, Math.round((Date.now() - quizStartMsRef.current) / 1000));
    const res = evaluatePvpQuizAnswer({
      question: activeQuestion,
      response: val ?? null,
      elapsedSeconds,
      avatarId: meState.avatarId,
      stance,
      currentStreak: meState.streak,
    });
    setQuizOutcome(res);

    if (res.isCorrect) {
      if (res.newStreak >= 3) gameSound.playFeverIgnite(res.newStreak >= 5 ? 3 : 2);
      else gameSound.playThemeActionSuccess('rocket', res.isCrit ? 4 : 2);
    } else {
      gameSound.playCurseHit();
    }

    void applyMyQuizAction(res);
  };

  const notifyFinishedQuestions = () => {
    if (matchMode === 'online' && onlineRoom && onlineRoom.status === 'playing') {
      void sendPvpAction(googleScriptUrl, accessCode, {
        roomCode: onlineRoom.roomCode,
        side: mySide,
        kind: 'finish_questions',
        text: `${meState.displayName} 님이 모든 문항을 완료했습니다!`,
      }).then((res) => {
        if (res.ok && res.room) syncOnlineRoom(res.room, mySide);
      });
    } else if (matchMode === 'ghost' && ghostStatus === 'playing') {
      duelWinRecordedRef.current = true;
      setGhostStatus('finished');
      const win = ghostMe.hp > ghostOpp.hp ? 'me' : ghostMe.hp < ghostOpp.hp ? 'opp' : 'draw';
      setGhostWinReason('전체 문항 완료 판정!');
      if (win === 'me') {
        setTotalWins((w) => w + 1);
        setTotalScore((s) => s + 300);
        setLastOutcomeLabel('WIN');
      } else if (win === 'draw') {
        setLastOutcomeLabel('DRAW');
      } else {
        setLastOutcomeLabel('LOSE');
      }
    }
  };

  const handleContinueNextQuiz = () => {
    const nextIdx = nextQuestionIdx + 1;
    setNextQuestionIdx(nextIdx);
    setQuizOutcome(null);
    if (nextIdx >= questions.length) {
      setQuizOpen(false);
      notifyFinishedQuestions();
      showBanner('모든 문제 풀이 완료! [최종 결과 제출하기]를 눌러 주세요!', 'win');
    } else {
      quizStartMsRef.current = Date.now();
    }
  };

  const handleCloseQuizToArena = () => {
    if (quizOutcome) {
      const nextIdx = nextQuestionIdx + 1;
      setNextQuestionIdx(nextIdx);
      if (nextIdx >= questions.length) {
        notifyFinishedQuestions();
      }
    }
    setQuizOutcome(null);
    setQuizOpen(false);
  };

  const handleRematchGhostOrBackToLobby = () => {
    if (matchMode === 'ghost') {
      setDuelsPlayed((d) => d + 1);
      handleStartGhostDuel({
        className: ghostOpp.className,
        studentNumber: ghostOpp.studentNumber,
        displayName: ghostOpp.displayName,
        avatarId: ghostOpp.avatarId,
        rp: ghostRpPower,
      });
    } else {
      setDuelsPlayed((d) => d + 1);
      setOnlineRoom(null);
      setPhase('lobby');
    }
  };

  const handleFinishArena = () => {
    if (!allQuestionsSolved || submitting) return;
    gameSound.playVictory();
    const rank = computePvpRankGrade(totalScore);
    onComplete({
      score: totalScore,
      wins: totalWins,
      duelsPlayed,
      opponentName: oppState?.displayName || '과학 라이벌',
      resultLabel: lastOutcomeLabel,
      maxStreak: bestStreak,
      focusRate: questions.length > 0 ? Math.round((focusedCount / questions.length) * 100) : 100,
      avatarId,
      rankGrade: rank.grade,
    });
  };

  // === RENDER 1: LOBBY ===
  if (phase === 'lobby') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col overflow-y-auto bg-slate-950 p-3 text-white select-none sm:p-5">
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src="images/game/bg_unit3_fire.webp"
            alt=""
            className="h-full w-full scale-105 object-cover opacity-28 blur-[2px]"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-slate-950/92 via-indigo-950/88 to-rose-950/88" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-6xl space-y-4">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/60 bg-rose-500/20 px-3 py-0.5 text-[11px] font-black text-rose-200">
                <Swords className="h-3.5 w-3.5" />
                GAME #6 · 사이언스 배틀 아레나 (1:1 학생 대전)
              </span>
              <h1 className="font-arcade mt-1 text-2xl text-white sm:text-3xl">
                친구와 실시간 과학 1:1 대전을 펼쳐 보세요!
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  gameSound.playSelect();
                  setLoadHeroOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-400/15 px-3 py-1.5 text-xs font-black text-amber-200 hover:bg-amber-400/25"
              >
                <Unlock className="h-3.5 w-3.5" />
                저장 캐릭터 불러오기
              </button>
              <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-200">
                {className} {studentNumber}번 {studentName} · {questions.length}문항
              </span>
              <button
                type="button"
                onClick={() => setShowLeaderboard(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-400/20 px-3 py-1.5 text-xs font-black text-amber-200 hover:bg-amber-400/30"
              >
                <Trophy className="h-4 w-4" />
                실시간 순위표
              </button>
              <button
                type="button"
                onClick={toggleMute}
                className="rounded-xl border border-white/15 bg-white/10 p-2 text-white hover:bg-white/20"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Step 1: Fighter Selection */}
          <div className="rounded-3xl border border-white/15 bg-slate-900/85 p-4 backdrop-blur-md">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-black text-amber-300">
                1단계 · 출전할 과학 파이터 선택
              </p>
              {loadedHero && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-500/20 px-3 py-0.5 text-[11px] font-black text-emerald-200">
                  <Sparkles className="h-3 w-3" />
                  불러온 영웅: Lv.{loadedHero.level} {loadedHero.nickname || loadedHero.displayName} · 고스트 대전 시작 방어막 +8
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {PVP_FIGHTER_LIST.map((f) => {
                const active = avatarId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      gameSound.playSelect();
                      setAvatarId(f.id);
                    }}
                    className={`arcade-btn-3d flex items-center gap-2.5 rounded-2xl border-2 p-2.5 text-left transition ${
                      active
                        ? 'border-amber-300 bg-slate-800 shadow-[0_0_20px_rgba(251,191,36,0.3)] ring-2 ring-amber-400/40'
                        : 'border-white/15 bg-slate-950/60 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${f.accentGradient} p-1`}
                    >
                      <img src={f.image} alt={f.name} className="h-12 w-auto object-contain" />
                    </div>
                    <div className="min-w-0">
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                        {f.roleTag}
                      </span>
                      <p className="font-arcade mt-0.5 truncate text-base text-white">{f.name}</p>
                      <p className="line-clamp-2 text-[10px] leading-snug text-slate-300">
                        {f.passiveDesc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Online vs Ghost Matchmaking */}
          <div className="rounded-3xl border border-white/15 bg-slate-900/90 p-4 backdrop-blur-md">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-2xl border border-white/15 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setLobbyTab('online')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                    lobbyTab === 'online'
                      ? 'bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wifi className="h-4 w-4" />
                  실시간 1:1 친구 대전 (아이패드 ↔ 아이패드)
                </button>
                <button
                  type="button"
                  onClick={() => setLobbyTab('ghost')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                    lobbyTab === 'ghost'
                      ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="h-4 w-4" />
                  친구 기록(고스트) 1:1 대전 (즉시 시작)
                </button>
              </div>
            </div>

            {lobbyError && (
              <div className="mb-3 rounded-xl border border-rose-400/50 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200">
                {lobbyError}
              </div>
            )}

            {lobbyTab === 'online' ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Create or Join by Code */}
                <div className="space-y-3 rounded-2xl border border-white/10 bg-black/35 p-4 lg:col-span-5">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleCreateRoom()}
                    className="arcade-btn-3d font-arcade flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-rose-900 bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 py-3.5 text-lg text-white shadow-lg hover:brightness-110 disabled:opacity-50"
                  >
                    <Swords className="h-5 w-5" />
                    {busyAction ? '방 만드는 중...' : '새 대전 방 만들기'}
                  </button>

                  <div className="border-t border-white/10 pt-3">
                    <p className="mb-1.5 text-xs font-bold text-slate-300">
                      친구가 알려준 4자리 방 코드로 입장
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value.replace(/\D/g, ''))}
                        placeholder="예: 4829"
                        className="w-full rounded-xl border border-white/20 bg-slate-900 px-3 py-2.5 text-center font-mono text-lg font-black tracking-widest text-amber-300 focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busyAction || roomCodeInput.length < 4}
                        onClick={() => void handleJoinRoom()}
                        className="arcade-btn-3d shrink-0 rounded-xl border-b-4 border-cyan-800 bg-cyan-500 px-5 py-2 font-arcade text-sm text-slate-950 hover:brightness-110 disabled:opacity-40"
                      >
                        입장
                      </button>
                    </div>
                  </div>

                  {pvpUnsupported && (
                    <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3 text-xs text-amber-100">
                      <p className="font-bold">
                        실시간 대전은 선생님이 <code>Code.gs v3.0</code>을 배포하면 활성화됩니다.
                      </p>
                      <button
                        type="button"
                        onClick={() => setLobbyTab('ghost')}
                        className="mt-2 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950"
                      >
                        친구 기록(고스트) 1:1 대전 바로 하기 →
                      </button>
                    </div>
                  )}
                </div>

                {/* Waiting Rooms List */}
                <div className="rounded-2xl border border-white/10 bg-black/35 p-4 lg:col-span-7">
                  <div className="mb-2.5 flex items-center justify-between">
                    <p className="text-xs font-black text-cyan-200">
                      {className} 실시간 대전 대기실 ({rooms.filter((r) => r.status === 'waiting').length}개)
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadLobbyRooms()}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-white/20"
                    >
                      <RefreshCw className={`h-3 w-3 ${roomsLoading ? 'animate-spin' : ''}`} />
                      새로고침
                    </button>
                  </div>

                  {rooms.filter((r) => r.status === 'waiting').length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 py-8 text-center">
                      <p className="text-sm font-bold text-slate-300">
                        현재 대기 중인 대전 방이 없습니다.
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        왼쪽에서 [새 대전 방 만들기]를 눌러 친구를 초대하거나, [고스트 대전]을 바로 시작하세요!
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {rooms
                        .filter((r) => r.status === 'waiting')
                        .map((rm) => {
                          const hostFighter = PVP_FIGHTERS[rm.host.avatarId] ?? PVP_FIGHTERS.knight;
                          return (
                            <div
                              key={rm.roomCode}
                              className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-slate-900/85 px-3 py-2.5"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 font-mono text-sm font-black text-amber-300">
                                  #{rm.roomCode}
                                </span>
                                <img
                                  src={hostFighter.image}
                                  alt=""
                                  className="h-9 w-9 rounded-lg bg-white/10 object-contain"
                                />
                                <div>
                                  <p className="text-xs font-black text-white">
                                    {rm.host.className} {rm.host.studentNumber}번 {rm.host.displayName}
                                  </p>
                                  <p className="text-[10px] text-slate-400">
                                    {hostFighter.name} · 도전자 대기 중
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void handleJoinRoom(rm.roomCode)}
                                className="arcade-btn-3d rounded-xl border-b-4 border-emerald-800 bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 hover:brightness-110"
                              >
                                대전 참가!
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Ghost Rival Matchmaking */
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="text-xs font-black text-cyan-200">
                    우리 반 친구 기록 &amp; AI 과학 라이벌 중 대결 상대를 고르세요!
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadGhostRivals()}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-white/20"
                  >
                    <RefreshCw className={`h-3 w-3 ${ghostLoading ? 'animate-spin' : ''}`} />
                    목록 갱신
                  </button>
                </div>

                <div className="grid max-h-64 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {ghostEntries.slice(0, 9).map((e) => {
                    const f = PVP_FIGHTERS.knight;
                    return (
                      <div
                        key={`${e.className}-${e.studentNumber}`}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-cyan-400/35 bg-slate-950/75 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-white">
                            {e.className} {e.studentNumber}번 {e.displayName}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] font-bold text-amber-300">
                            {e.rp.toLocaleString()} RP · {e.rankGrade}랭크
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleStartGhostDuel({
                              className: e.className,
                              studentNumber: e.studentNumber,
                              displayName: e.displayName,
                              avatarId: f.id,
                              rp: e.rp,
                            })
                          }
                          className="arcade-btn-3d shrink-0 rounded-xl border-b-4 border-rose-800 bg-rose-500 px-3 py-2 text-xs font-black text-white hover:brightness-110"
                        >
                          도전하기!
                        </button>
                      </div>
                    );
                  })}

                  {GHOST_BOT_PRESETS.map((bot) => {
                    const bf = PVP_FIGHTERS[bot.avatarId];
                    return (
                      <div
                        key={bot.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-slate-950/75 p-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={bf.image}
                            alt={bot.displayName}
                            className="h-10 w-10 shrink-0 rounded-xl bg-white/10 object-contain"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-black text-white">
                              {bot.displayName}
                            </p>
                            <p className="truncate text-[10px] text-slate-400">
                              {bot.title} · {bot.rp} RP
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleStartGhostDuel({
                              className: bot.className,
                              studentNumber: bot.studentNumber,
                              displayName: bot.displayName,
                              avatarId: bot.avatarId,
                              rp: bot.rp,
                            })
                          }
                          className="arcade-btn-3d shrink-0 rounded-xl border-b-4 border-indigo-800 bg-indigo-500 px-3 py-2 text-xs font-black text-white hover:brightness-110"
                        >
                          도전하기!
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {showLeaderboard && (
          <GameLeaderboardModal
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCode}
            currentClassName={className}
            currentStudentNumber={studentNumber}
            currentLiveRp={totalScore}
            onClose={() => setShowLeaderboard(false)}
          />
        )}

        {loadHeroOpen && (
          <LoadHeroModal
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCode}
            defaultClassName={className}
            defaultStudentNumber={studentNumber}
            onLoaded={(hero: SavedHeroProfile) => {
              gameSound.playVictory();
              setLoadedHero(hero);
              setAvatarId(hero.heroClass);
              setLoadHeroOpen(false);
            }}
            onClose={() => setLoadHeroOpen(false)}
          />
        )}
      </div>
    );
  }

  // === RENDER 2: WAITING FOR OPPONENT ===
  if (phase === 'waiting' && onlineRoom) {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-slate-950 p-4 text-center text-white select-none">
        <div className="w-full max-w-lg rounded-3xl border-2 border-amber-300/60 bg-slate-900 p-7 shadow-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-black text-amber-200">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            도전자 입장 대기 중...
          </span>
          <h2 className="font-arcade mt-3 text-2xl text-white">
            친구에게 아래 방 코드를 알려주세요!
          </h2>
          <div className="my-5 rounded-2xl border-2 border-amber-300 bg-black/50 py-5 font-mono text-5xl font-black tracking-[0.25em] text-amber-300 shadow-inner">
            {onlineRoom.roomCode}
          </div>
          <p className="text-xs text-slate-300">
            같은 반 친구가 [대전 대기실]에서 바로 참가하거나, 4자리 코드를 입력하면 즉시 배틀이 시작됩니다!
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setOnlineRoom(null);
                setPhase('lobby');
              }}
              className="rounded-xl border border-white/20 bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
              대기실로 돌아가기
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === RENDER 3: LIVE 1:1 BATTLE ARENA ===
  const myHpPct = Math.max(0, Math.min(100, Math.round((meState.hp / meState.maxHp) * 100)));
  const oppHpPct = oppState
    ? Math.max(0, Math.min(100, Math.round((oppState.hp / oppState.maxHp) * 100)))
    : 100;

  return (
    <div
      className="fixed inset-0 z-30 flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-white select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Stadium Background */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="images/game/bg_unit3_fire.webp"
          alt=""
          className="animate-parallax-drift h-full w-full object-cover opacity-30 blur-[1.5px]"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(244,63,94,0.18),transparent_55%),linear-gradient(135deg,rgba(2,6,23,0.92),rgba(30,27,75,0.85),rgba(2,6,23,0.94))]" />
      </div>

      {/* Duel Banner */}
      {duelBanner && (
        <div
          key={duelBanner.key}
          className={`animate-game-pop fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-full border-2 px-5 py-1.5 text-xs font-black shadow-2xl backdrop-blur-md sm:text-sm ${
            duelBanner.tone === 'win'
              ? 'border-amber-300 bg-emerald-950/95 text-amber-200'
              : duelBanner.tone === 'lose'
                ? 'border-rose-400 bg-rose-950/95 text-rose-100'
                : 'border-cyan-300 bg-indigo-950/95 text-cyan-100'
          }`}
        >
          {duelBanner.text}
        </div>
      )}

      {/* === TOP VERSUS HUD === */}
      <header className="relative z-20 shrink-0 border-b border-white/15 bg-slate-950/90 px-3 py-2 backdrop-blur-md md:px-5">
        <div className="mx-auto grid w-full max-w-[1440px] grid-cols-12 items-center gap-2">
          {/* MY SIDE (4 cols) */}
          <div className="col-span-5 flex items-center gap-2 sm:col-span-4">
            <div
              onClick={onSecretLogoTap}
              className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-cyan-300 bg-gradient-to-br ${myFighter.accentGradient} p-0.5`}
            >
              <img src={myFighter.image} alt={myFighter.name} className="h-8 w-8 rounded-full object-contain" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-[11px] font-black">
                <span className="truncate text-cyan-200">
                  {meState.displayName} (나)
                </span>
                <span className="font-mono text-rose-200">
                  {meState.hp}/{meState.maxHp}
                  {meState.shield > 0 ? ` (+🛡️${meState.shield})` : ''}
                </span>
              </div>
              <div className="game-hp-track mt-0.5 h-2 rounded-full">
                <div
                  className="game-hp-fill h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-300"
                  style={{ width: `${myHpPct}%` }}
                />
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <div className="game-hp-track h-1.5 flex-1 rounded-full">
                  <div
                    className="game-hp-fill h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-300"
                    style={{ width: `${Math.min(100, meState.energy)}%` }}
                  />
                </div>
                <span className="font-mono text-[9px] font-black text-amber-300">
                  ⚡{meState.energy}%
                </span>
              </div>
            </div>
          </div>

          {/* CENTER: VS + QUIZ PROGRESS + LIVE TICKER (4 cols) */}
          <div className="col-span-2 flex flex-col items-center justify-center gap-1 sm:col-span-4">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="hidden rounded-lg bg-white/10 px-2 py-0.5 font-mono text-[11px] font-black text-sky-200 sm:inline-block">
                {examConfig.totalSets > 1 ? `S${currentSetIndex + 1} · ` : ''}
                문항 {nextQuestionIdx}/{questions.length}
              </span>
              <span className="font-arcade rounded-full bg-rose-500/25 px-2.5 py-0.5 text-xs text-rose-200 ring-1 ring-rose-400/50">
                {matchMode === 'online' && onlineRoom ? `#${onlineRoom.roomCode} LIVE` : 'VS 고스트'}
              </span>
              <LiveRankTicker
                googleScriptUrl={googleScriptUrl}
                accessCode={accessCode}
                className={className}
                studentNumber={studentNumber}
                studentName={studentName}
                themeId="pvp_arena"
                rp={totalScore}
                maxCombo={bestStreak}
                bossesDefeated={totalWins}
                rankGrade={computePvpRankGrade(totalScore).grade}
                progressCurrent={nextQuestionIdx}
                progressTotal={questions.length}
                onOpenLeaderboard={() => setShowLeaderboard(true)}
              />
              <button
                type="button"
                onClick={toggleMute}
                className="hidden rounded-lg border border-white/15 bg-white/10 p-1.5 text-white hover:bg-white/20 sm:inline-flex"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* OPPONENT SIDE (4 cols) */}
          <div className="col-span-5 flex items-center justify-end gap-2 sm:col-span-4">
            <div className="min-w-0 flex-1 text-right">
              <div className="flex items-center justify-between text-[11px] font-black">
                <span className="font-mono text-rose-200">
                  {oppState ? `${oppState.hp}/${oppState.maxHp}` : '0/0'}
                  {oppState && oppState.shield > 0 ? ` (+🛡️${oppState.shield})` : ''}
                </span>
                <span className="truncate text-amber-200">
                  {oppState?.displayName ?? '상대'}
                </span>
              </div>
              <div className="game-hp-track mt-0.5 h-2 rounded-full">
                <div
                  className="game-hp-fill ml-auto h-full rounded-full bg-gradient-to-l from-rose-500 to-orange-400 transition-all duration-300"
                  style={{ width: `${oppHpPct}%` }}
                />
              </div>
              <p className="mt-0.5 font-mono text-[9px] font-bold text-slate-300">
                연속 {oppState?.streak ?? 0}콤보 · 승 {totalWins}회
              </p>
            </div>
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-rose-400 bg-gradient-to-br ${oppFighter.accentGradient} p-0.5`}
            >
              <img src={oppFighter.image} alt={oppFighter.name} className="h-8 w-8 rounded-full object-contain" />
            </div>
          </div>
        </div>
      </header>

      {/* === CENTER ARENA STAGE === */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-2.5 p-2.5 md:p-3.5">
        <section className="relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-3xl border-2 border-amber-300/35 bg-slate-950/75 shadow-2xl backdrop-blur-sm">
          <img
            src="images/kenney/v2/bg_castle_hills.png"
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-22"
          />
          <OrnateFrameOverlay opacityClass="opacity-35" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(to_bottom,transparent,rgba(2,6,23,0.92))]" />

          {/* Status Strip */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 font-black text-amber-200">
                <Flame className="h-3.5 w-3.5" />
                {meState.streak}연속 정답
              </span>
              <span className="rounded-full bg-cyan-500/20 px-2.5 py-1 font-mono font-black text-cyan-200">
                내 점수 {totalScore.toLocaleString()} RP
              </span>
            </div>
            <span className="rounded-full bg-black/45 px-3 py-1 text-[11px] font-bold text-slate-300">
              {getDifficultyLabel(currentDifficulty)} · {presetTitle}
            </span>
          </div>

          {/* Duel Stage: Me vs Opponent */}
          <div className="relative z-10 grid flex-1 grid-cols-12 items-center gap-2 px-4 sm:px-10">
            {/* ME */}
            <div className="relative col-span-5 flex flex-col items-center">
              <div className="pointer-events-none absolute -top-4 left-1/2 z-30">
                {floatingTexts
                  .filter((f) => f.side === 'me')
                  .map((f) => (
                    <span
                      key={f.id}
                      className={`animate-dungeon-dmg-float font-arcade absolute left-0 whitespace-nowrap text-xl drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)] sm:text-2xl ${
                        f.tone === 'heal'
                          ? 'text-emerald-300'
                          : f.tone === 'shield'
                            ? 'text-sky-300'
                            : f.tone === 'ult'
                              ? 'text-amber-300'
                              : 'text-rose-400'
                      }`}
                    >
                      {f.text}
                    </span>
                  ))}
              </div>
              <div
                key={`pvp-me-${meAnimKey}`}
                className={`relative ${
                  meAnim === 'lunge'
                    ? 'animate-dungeon-hero-lunge'
                    : meAnim === 'hit'
                      ? 'animate-game-shake'
                      : ''
                }`}
              >
                {meState.shield > 0 && (
                  <div className="pointer-events-none absolute -inset-3 rounded-full border-2 border-cyan-300/70 bg-cyan-400/10 shadow-[0_0_24px_rgba(56,189,248,0.4)]" />
                )}
                {slashVfx?.target === 'me' && (
                  <div
                    key={slashVfx.key}
                    className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2"
                  >
                    <GameVfxBurst kind={slashVfx.ult ? 'ultimate' : 'slash'} />
                  </div>
                )}
                <img
                  src={myFighter.image}
                  alt={myFighter.name}
                  className="animate-arcade-bob h-32 w-auto object-contain drop-shadow-[0_18px_22px_rgba(0,0,0,0.75)] sm:h-44"
                />
              </div>
              <div className="-mt-1 h-4 w-28 rounded-full bg-black/65 blur-[3px]" />
              <p className="font-arcade mt-1 text-base text-cyan-200">{myFighter.name}</p>
            </div>

            {/* VS */}
            <div className="col-span-2 flex flex-col items-center justify-center">
              <span className="font-arcade rounded-2xl border border-amber-300/40 bg-black/55 px-3 py-1.5 text-lg text-amber-300 shadow-lg sm:text-2xl">
                VS
              </span>
              <OrnateDivider className="mt-1" />
            </div>

            {/* OPPONENT */}
            <div className="relative col-span-5 flex flex-col items-center">
              <div className="pointer-events-none absolute -top-4 left-1/2 z-30">
                {floatingTexts
                  .filter((f) => f.side === 'opp')
                  .map((f) => (
                    <span
                      key={f.id}
                      className={`animate-dungeon-dmg-float font-arcade absolute left-0 whitespace-nowrap drop-shadow-[0_3px_6px_rgba(0,0,0,0.95)] ${
                        f.tone === 'ult'
                          ? 'text-2xl text-amber-300 sm:text-3xl'
                          : f.tone === 'crit'
                            ? 'text-2xl text-yellow-200 sm:text-3xl'
                            : f.tone === 'shield'
                              ? 'text-lg text-sky-300'
                              : 'text-xl text-white sm:text-2xl'
                      }`}
                    >
                      {f.text}
                    </span>
                  ))}
              </div>
              <div
                key={`pvp-opp-${oppAnimKey}`}
                className={`relative ${
                  oppAnim === 'lunge'
                    ? 'animate-dungeon-enemy-lunge'
                    : oppAnim === 'hit'
                      ? 'animate-dungeon-enemy-hit'
                      : ''
                }`}
              >
                {oppState && oppState.shield > 0 && (
                  <div className="pointer-events-none absolute -inset-3 rounded-full border-2 border-amber-300/70 bg-amber-400/10" />
                )}
                {slashVfx?.target === 'opp' && (
                  <div
                    key={slashVfx.key}
                    className="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2"
                  >
                    <GameVfxBurst kind={slashVfx.ult ? 'ultimate' : 'slash'} />
                  </div>
                )}
                <img
                  src={oppFighter.image}
                  alt={oppFighter.name}
                  className="animate-arcade-bob h-32 w-auto -scale-x-100 object-contain drop-shadow-[0_18px_22px_rgba(0,0,0,0.75)] sm:h-44"
                />
              </div>
              <div className="-mt-1 h-4 w-28 rounded-full bg-black/65 blur-[3px]" />
              <p className="font-arcade mt-1 text-base text-rose-200">
                {oppState?.displayName ?? '상대'}
              </p>
            </div>
          </div>

          {/* Duel Finished Overlay Ribbon inside stage */}
          {matchStatus === 'finished' && (
            <div className="relative z-20 mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-amber-300 bg-slate-900/95 px-4 py-3 shadow-2xl">
              <div>
                <p className="font-arcade text-lg text-amber-300">
                  {lastOutcomeLabel === 'WIN'
                    ? '🏆 1:1 대전 승리!'
                    : lastOutcomeLabel === 'DRAW'
                      ? '🤝 무승부!'
                      : '⚔️ 대전 종료!'}
                </p>
                <p className="text-xs text-slate-300">
                  {matchMode === 'online' ? onlineRoom?.winReason : ghostWinReason} ·{' '}
                  {allQuestionsSolved
                    ? '모든 문항을 완료했습니다! 아래 [최종 결과 제출하기]를 눌러 주세요.'
                    : `남은 문제 ${remainingQuestions}개를 이어서 풀면 평가가 완료됩니다!`}
                </p>
              </div>
              {!allQuestionsSolved && (
                <button
                  type="button"
                  onClick={handleRematchGhostOrBackToLobby}
                  className="arcade-btn-3d rounded-xl border-b-4 border-indigo-900 bg-indigo-500 px-4 py-2 text-xs font-black text-white hover:brightness-110"
                >
                  {matchMode === 'ghost' ? '재대결하며 남은 문제 풀기 →' : '새 대전 찾기 →'}
                </button>
              )}
            </div>
          )}
        </section>

        {/* === BOTTOM TACTICAL BATTLE CONSOLE === */}
        <section className="grid shrink-0 grid-cols-1 gap-2.5 md:grid-cols-12">
          {/* 3 Stance Buttons (5 cols) */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/15 bg-slate-900/90 p-2.5 md:col-span-5">
            {(['attack', 'defend', 'overload'] as PvpStance[]).map((stId) => {
              const st = PVP_STANCES[stId];
              const active = stance === stId;
              return (
                <button
                  key={stId}
                  type="button"
                  onClick={() => {
                    gameSound.playSelect();
                    setStance(stId);
                  }}
                  className={`arcade-btn-3d flex flex-col justify-between rounded-xl border-2 bg-gradient-to-br p-2 text-left text-white transition ${
                    active
                      ? `${st.badgeClass} ring-2 ring-amber-300`
                      : 'border-white/15 bg-slate-950/70 opacity-70 hover:opacity-100'
                  }`}
                >
                  <p className="font-arcade text-sm">{st.label}</p>
                  <p className="mt-1 text-[10px] leading-tight opacity-90">{st.damageHint}</p>
                </button>
              );
            })}
          </div>

          {/* Primary Quiz / Ultimate / Submit CTA (4 cols) */}
          <div className="flex items-stretch gap-2 rounded-2xl border border-white/15 bg-slate-900/90 p-2.5 md:col-span-4">
            {meState.energy >= 100 && matchStatus === 'playing' && (
              <button
                type="button"
                onClick={() => void handleFireUltimate()}
                className="arcade-btn-3d font-arcade flex flex-1 animate-pulse items-center justify-center gap-1.5 rounded-xl border-b-4 border-amber-800 bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-3 py-2 text-sm text-slate-950 shadow-lg"
              >
                <Zap className="h-4 w-4 fill-slate-950" />
                필살기 발동!
              </button>
            )}

            {!allQuestionsSolved ? (
              <button
                type="button"
                onClick={handleOpenQuiz}
                className="arcade-btn-3d font-arcade flex flex-[1.5] items-center justify-center gap-2 rounded-xl border-b-4 border-blue-900 bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600 px-4 py-2.5 text-sm text-white shadow-lg hover:brightness-110 sm:text-base"
              >
                <BookOpen className="h-5 w-5" />
                <span>문제 풀고 {PVP_STANCES[stance].label}! ({remainingQuestions})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinishArena}
                className="arcade-btn-3d font-arcade flex flex-1 items-center justify-center gap-2 rounded-xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-base text-white shadow-lg hover:brightness-110"
              >
                <Send className="h-5 w-5" />
                <span>{submitting ? '제출 중...' : '최종 결과 제출하기'}</span>
              </button>
            )}
          </div>

          {/* Live Battle Feed (3 cols) */}
          <div className="flex flex-col justify-center rounded-2xl border border-white/15 bg-slate-900/90 px-3 py-2 text-xs md:col-span-3">
            {matchEvents.slice(-3).reverse().map((ev) => (
              <p
                key={ev.seq}
                className={`truncate ${
                  ev.actorSide === mySide ? 'font-bold text-cyan-200' : 'text-amber-200'
                }`}
              >
                • {ev.text}
              </p>
            ))}
          </div>
        </section>
      </main>

      {/* QUIZ MODAL */}
      {quizOpen && activeQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-5">
          <div className="animate-game-pop flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-cyan-300/80 bg-white text-slate-900 shadow-2xl">
            <div className="shrink-0 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-3.5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-cyan-400 px-2.5 py-0.5 font-mono text-xs font-black text-slate-950">
                    Q{nextQuestionIdx + 1} / {questions.length}
                  </span>
                  <span className="rounded-lg bg-white/15 px-2.5 py-0.5 text-xs font-bold">
                    {getUnitTitle(activeQuestion.unitNumber)}
                  </span>
                  <span className="rounded-lg bg-rose-500/40 px-2.5 py-0.5 text-[11px] font-black text-rose-100">
                    선택 태세: {PVP_STANCES[stance].label}
                  </span>
                  {retryQuestionIds.includes(activeQuestion.id) && (
                    <span className="rounded-lg bg-amber-500 px-2 py-0.5 text-[11px] font-black text-slate-950">
                      복습 재도전
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-black text-amber-300">
                    <Flame className="h-3.5 w-3.5" />
                    연속 {meState.streak}회
                  </span>
                  {!quizOutcome && (
                    <button
                      type="button"
                      onClick={() => setQuizOpen(false)}
                      className="rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className={activeQuestion.image ? 'grid grid-cols-1 items-center gap-3 md:grid-cols-12' : ''}>
                <h3
                  className={`text-lg leading-snug font-extrabold text-slate-900 ${
                    activeQuestion.image ? 'md:col-span-7' : ''
                  }`}
                >
                  {activeQuestion.prompt}
                </h3>
                {activeQuestion.image && (
                  <button
                    type="button"
                    onClick={() =>
                      onZoomImage({
                        src: activeQuestion.image!,
                        caption: activeQuestion.imageCaption || '교과서 참고 자료',
                      })
                    }
                    className="group flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-2 md:col-span-5"
                  >
                    <img
                      src={activeQuestion.image}
                      alt={activeQuestion.imageCaption || '참고 자료'}
                      className="max-h-36 w-full rounded-xl bg-white object-contain"
                    />
                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-blue-600">
                      <ZoomIn className="h-3 w-3" />
                      크게 보기
                    </span>
                  </button>
                )}
              </div>

              {activeQuestion.type === 'multiple_choice' && activeQuestion.choices && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeQuestion.choices.map((choice, cIdx) => {
                    const selected = responses[activeQuestion.id] === cIdx;
                    const isRight = quizOutcome && activeQuestion.answer === cIdx;
                    const isWrongPick = quizOutcome && selected && activeQuestion.answer !== cIdx;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        disabled={Boolean(quizOutcome)}
                        onClick={() => {
                          gameSound.playSelect();
                          setResponses((prev) => ({ ...prev, [activeQuestion.id]: cIdx }));
                        }}
                        className={`arcade-btn-3d flex min-h-[60px] items-center gap-3 rounded-2xl border-2 border-b-4 px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                          isRight
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                            : isWrongPick
                              ? 'border-rose-500 bg-rose-50 text-rose-950'
                              : selected
                                ? 'border-blue-600 bg-blue-50 text-blue-950'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-blue-400'
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                            isRight
                              ? 'bg-emerald-600 text-white'
                              : isWrongPick
                                ? 'bg-rose-600 text-white'
                                : selected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {cIdx + 1}
                        </span>
                        <span className="flex-1">{choice}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeQuestion.type === 'true_false' && activeQuestion.choices && (
                <div className="grid grid-cols-2 gap-3">
                  {activeQuestion.choices.map((choice, cIdx) => {
                    const selected = responses[activeQuestion.id] === cIdx;
                    const isRight = quizOutcome && activeQuestion.answer === cIdx;
                    const isWrongPick = quizOutcome && selected && activeQuestion.answer !== cIdx;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        disabled={Boolean(quizOutcome)}
                        onClick={() => {
                          gameSound.playSelect();
                          setResponses((prev) => ({ ...prev, [activeQuestion.id]: cIdx }));
                        }}
                        className={`arcade-btn-3d font-arcade rounded-2xl border-2 border-b-4 py-7 text-3xl ${
                          isRight
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                            : isWrongPick
                              ? 'border-rose-500 bg-rose-50 text-rose-800'
                              : selected
                                ? 'border-blue-600 bg-blue-50 text-blue-800'
                                : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeQuestion.type === 'short_answer' && (
                <input
                  type="text"
                  disabled={Boolean(quizOutcome)}
                  value={String(responses[activeQuestion.id] ?? '')}
                  onPaste={onBlockedPaste}
                  onDrop={(e) => e.preventDefault()}
                  onChange={(e) =>
                    setResponses((prev) => ({ ...prev, [activeQuestion.id]: e.target.value }))
                  }
                  placeholder="정답을 직접 입력하세요"
                  className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3.5 text-base font-bold focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
              )}

              {activeQuestion.type === 'descriptive' && (
                <textarea
                  rows={4}
                  disabled={Boolean(quizOutcome)}
                  value={String(responses[activeQuestion.id] ?? '')}
                  onPaste={onBlockedPaste}
                  onDrop={(e) => e.preventDefault()}
                  onChange={(e) =>
                    setResponses((prev) => ({ ...prev, [activeQuestion.id]: e.target.value }))
                  }
                  placeholder="배운 과학 원리와 핵심 용어를 넣어 자세히 써 보세요."
                  className="select-text w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-sm leading-relaxed focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
                />
              )}

              {quizOutcome && (
                <div
                  className={`animate-game-pop rounded-2xl border-2 p-4 ${
                    quizOutcome.isCorrect
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : 'border-rose-400 bg-rose-50 text-rose-950'
                  }`}
                >
                  <p className="font-arcade flex items-center gap-1.5 text-lg">
                    {quizOutcome.isCorrect ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-600" />
                    )}
                    {quizOutcome.headline}
                  </p>
                  <p className="mt-1 text-xs font-semibold">{quizOutcome.detail}</p>
                  {!quizOutcome.isCorrect && (
                    <p className="mt-1.5 flex items-center gap-1 text-xs font-bold text-rose-700">
                      <AlertTriangle className="h-4 w-4" />
                      오답 반동 피해가 적용되었습니다.
                    </p>
                  )}
                  {examConfig.showWrongExplanations && activeQuestion.explanation && (
                    <p className="mt-2 rounded-xl bg-blue-50 px-3 py-2 text-xs text-slate-700">
                      <strong className="text-blue-700">과학 해설: </strong>
                      {activeQuestion.explanation}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              {!quizOutcome ? (
                <button
                  type="button"
                  disabled={
                    typeof responses[activeQuestion.id] !== 'number' &&
                    String(responses[activeQuestion.id] ?? '').trim().length === 0
                  }
                  onClick={handleLockQuizAnswer}
                  className="arcade-btn-3d font-arcade w-full rounded-2xl border-b-4 border-rose-900 bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 py-3.5 text-lg text-white shadow-md hover:brightness-110 disabled:opacity-45"
                >
                  정답 확인하고 {PVP_STANCES[stance].label} 발동!
                </button>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleCloseQuizToArena}
                    className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-emerald-800 bg-emerald-500 py-3 text-base text-white hover:brightness-105"
                  >
                    <Shield className="h-5 w-5" />
                    아레나 상황 보기
                  </button>
                  {nextQuestionIdx + 1 < questions.length && (
                    <button
                      type="button"
                      onClick={handleContinueNextQuiz}
                      className="arcade-btn-3d font-arcade inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-indigo-800 bg-gradient-to-r from-indigo-500 to-blue-600 py-3 text-base text-white hover:brightness-105"
                    >
                      <Sparkles className="h-5 w-5" />
                      다음 문제로 연속 공격!
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showLeaderboard && (
        <GameLeaderboardModal
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCode}
          currentClassName={className}
          currentStudentNumber={studentNumber}
          currentLiveRp={totalScore}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      <span className="sr-only">{presetTitle}</span>
    </div>
  );
}

interface PvpCompletionViewProps {
  submission: Submission;
  summary: PvpCompletionPayload;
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

export function PvpCompletionView({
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
}: PvpCompletionViewProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'review' | 'leaderboard'>('summary');
  const rank = computePvpRankGrade(summary.score);
  const fighter = PVP_FIGHTERS[summary.avatarId] ?? PVP_FIGHTERS.knight;
  const wrongCount = submission.answers.filter((ans) =>
    ans.type === 'descriptive' ? ans.earnedPoints < ans.maxPoints : ans.isCorrect === false
  ).length;
  const hasNextSet = currentSetIndex + 1 < examConfig.totalSets;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950 p-4 md:p-6">
      <div className="relative z-10 w-full max-w-5xl rounded-[2rem] bg-gradient-to-r from-rose-400 via-amber-300 to-cyan-400 p-1.5 shadow-2xl">
        <div className="grid grid-cols-1 overflow-hidden rounded-[1.75rem] bg-white md:grid-cols-12">
          <div
            className={`relative flex flex-col items-center justify-center bg-gradient-to-br ${rank.gradient} px-6 py-8 text-center text-white md:col-span-5`}
          >
            <img src={fighter.image} alt={fighter.name} className="h-24 w-auto object-contain drop-shadow-xl" />
            <span className="mt-3 rounded-full bg-black/30 px-4 py-1 text-xs font-black">
              사이언스 배틀 아레나 · {summary.resultLabel} · RANK {rank.grade}
            </span>
            <h2 className="font-arcade mt-2 text-2xl lg:text-3xl">{rank.title}</h2>
            <p className="mt-1.5 text-xs text-white/95">{rank.subtitle}</p>
            <div className="mt-5 inline-flex items-baseline gap-2 rounded-2xl border border-white/30 bg-black/30 px-6 py-3">
              <span className="text-xs font-bold opacity-85">배틀 점수</span>
              <span className="font-mono text-3xl font-black">
                {summary.score.toLocaleString()}
              </span>
              <span className="text-sm font-bold">RP</span>
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-4 p-5 md:col-span-7 lg:p-6">
            <div
              className={`grid gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1 ${
                examConfig.showWrongExplanations ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTab('summary')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ${
                  activeTab === 'summary' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Crown className="h-4 w-4 text-amber-500" />
                대전 기록
              </button>
              {examConfig.showWrongExplanations && (
                <button
                  type="button"
                  onClick={() => setActiveTab('review')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ${
                    activeTab === 'review' ? 'bg-white text-indigo-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <BookOpen className="h-4 w-4 text-indigo-600" />
                  오답 해설 ({wrongCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('leaderboard')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold ${
                  activeTab === 'leaderboard'
                    ? 'bg-white text-amber-800 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Trophy className="h-4 w-4 text-amber-500" />
                실시간 순위표
              </button>
            </div>

            {activeTab === 'summary' ? (
              <div className="max-h-[60dvh] space-y-3 overflow-y-auto pr-1">
                {(examConfig.showScoreToStudent || hasNextSet) && (
                  <WrongAnswerReviewPanel
                    submission={submission}
                    questions={questions}
                    examConfig={{ ...examConfig, showWrongExplanations: false }}
                    currentSetIndex={currentSetIndex}
                    currentDifficulty={currentDifficulty}
                    retryIds={retryIds}
                    onStartNextSet={onStartNextSet}
                    compact
                  />
                )}

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">대전 승리</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-emerald-600">
                      {summary.wins}승
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">대전 상대</p>
                    <p className="mt-0.5 truncate text-sm font-black text-indigo-700">
                      {summary.opponentName}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[11px] font-bold text-slate-500">최고 연속</p>
                    <p className="mt-0.5 font-mono text-xl font-black text-amber-600">
                      {summary.maxStreak}연속
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                  <p className="font-bold">
                    {submission.className} {submission.studentNumber}번 {submission.studentName}{' '}
                    학생의 평가 답안이 안전하게 제출되었습니다!
                  </p>
                </div>

                {errorMessage && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    {errorMessage}
                  </div>
                )}
              </div>
            ) : activeTab === 'review' ? (
              <div className="max-h-[60dvh] overflow-y-auto pr-1">
                <WrongAnswerReviewPanel
                  submission={submission}
                  questions={questions}
                  examConfig={{ ...examConfig, showScoreToStudent: false }}
                  currentSetIndex={currentSetIndex}
                  currentDifficulty={currentDifficulty}
                  retryIds={retryIds}
                  onStartNextSet={onStartNextSet}
                  compact
                />
              </div>
            ) : (
              <div className="min-h-0 flex-1">
                <GameLeaderboardPanel
                  googleScriptUrl={googleScriptUrl}
                  accessCode={accessCode}
                  currentClassName={submission.className}
                  currentStudentNumber={submission.studentNumber}
                  compact
                />
              </div>
            )}

            <button
              type="button"
              onClick={onRestart}
              className="arcade-btn-3d w-full rounded-2xl border-2 border-slate-200 border-b-4 border-b-slate-300 bg-white py-3 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
            >
              {window.opener ? '게임 창 닫기' : '처음 화면으로'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
