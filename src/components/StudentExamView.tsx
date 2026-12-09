import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Send,
  BookOpen,
  Lock,
  ZoomIn,
  X,
  KeyRound,
  ShieldCheck,
  Loader2,
  Gamepad2,
  ClipboardList,
  Sparkles,
  Trophy,
  Dices,
  ExternalLink,
  Swords,
  Layers,
  Flame,
  Users,
} from 'lucide-react';
import {
  getActiveBankSource,
  getAdaptiveSetQuestions,
  getPresetById,
  questionBank,
  setRuntimeQuestionBank,
} from '../data/assessmentBank';
import { getUnitTitle } from '../data/curriculum';
import {
  DEFAULT_EXAM_ACCESS_CODE,
  normalizeAccessCode,
  verifyQrAccessToken,
} from '../lib/accessCode';
import type { ExamPlayMode, GameThemeId } from '../lib/gamificationEngine';
import { gradeSubmission } from '../lib/grading';
import { evaluateSubmissionIntegrity } from '../lib/integrityMonitor';
import { computeNextSetDifficulty, getDifficultyLabel } from '../lib/personalizedExam';
import { formatStudentCode } from '../lib/recordGenerator';
import { fetchExamBankFromSheets, submitExamToSheets } from '../lib/sheetsApi';
import {
  DEFAULT_EXAM_CONFIG,
  type DifficultyMode,
  type ExamConfig,
  type Submission,
} from '../types';
import {
  DiceBoardCompletionView,
  DiceBoardGame,
  type DiceBoardCompletionPayload,
} from './DiceBoardGame';
import {
  DungeonCompletionView,
  DungeonCrawlerGame,
  type DungeonCompletionPayload,
} from './DungeonCrawlerGame';
import {
  TowerDefenseCompletionView,
  TowerDefenseGame,
  type TdCompletionPayload,
} from './TowerDefenseGame';
import {
  DeckbuilderCompletionView,
  DeckbuilderGame,
  type DeckbuilderCompletionPayload,
} from './DeckbuilderGame';
import {
  IslandSurvivalCompletionView,
  IslandSurvivalGame,
  type IslandSurvivalCompletionPayload,
} from './IslandSurvivalGame';
import {
  PvpBattleArena,
  PvpCompletionView,
  type PvpCompletionPayload,
} from './PvpBattleArena';
import { GameLeaderboardModal } from './GameLeaderboardModal';
import { OrnateDivider } from './GameUiChrome';
import {
  saveDiceWindowSession,
  type SelectedStrategyGame,
} from './StandaloneDiceGameWindow';
import { WrongAnswerReviewPanel } from './WrongAnswerReviewPanel';

const CLASS_OPTIONS = Array.from({ length: 10 }, (_, i) => `5-${i + 1}`);
const NUMBER_OPTIONS = Array.from({ length: 35 }, (_, i) => String(i + 1));

interface StudentExamViewProps {
  googleScriptUrl: string;
  presetId: string;
  lockedClassName?: string;
  lockedExamMode?: ExamPlayMode;
  lockedGameTheme?: GameThemeId;
  lockedStrategyGame?: SelectedStrategyGame;
  initialExamConfig?: ExamConfig;
  lockedExamConfig?: boolean;
  initialAccessCode?: string;
  initialAccessToken?: string;
  expectedAccessCode?: string;
  onSecretLogoTap?: () => void;
  onSubmitted: (submission: Submission) => void;
}

export function StudentExamView({
  googleScriptUrl,
  presetId,
  lockedClassName,
  lockedExamMode,
  lockedGameTheme,
  lockedStrategyGame,
  initialExamConfig,
  lockedExamConfig,
  initialAccessCode,
  initialAccessToken,
  expectedAccessCode,
  onSecretLogoTap,
  onSubmitted,
}: StudentExamViewProps) {
  const [step, setStep] = useState<'info' | 'exam' | 'done' | 'popup_launched'>('info');
  const [playMode, setPlayMode] = useState<ExamPlayMode>(lockedExamMode ?? 'game');
  void lockedGameTheme;
  const [selectedGame, setSelectedGame] = useState<SelectedStrategyGame>(
    lockedStrategyGame ?? 'dice_board'
  );
  const [examConfig, setExamConfig] = useState<ExamConfig>(
    initialExamConfig ?? DEFAULT_EXAM_CONFIG
  );
  const [currentSetIndex, setCurrentSetIndex] = useState<number>(0);
  const [currentDifficulty, setCurrentDifficulty] = useState<DifficultyMode>(
    (initialExamConfig ?? DEFAULT_EXAM_CONFIG).initialDifficulty
  );
  const [pendingRetryIds, setPendingRetryIds] = useState<string[]>([]);
  const [masteredIds, setMasteredIds] = useState<string[]>([]);
  const [completedBoardSummary, setCompletedBoardSummary] =
    useState<DiceBoardCompletionPayload | null>(null);
  const [completedDungeonSummary, setCompletedDungeonSummary] =
    useState<DungeonCompletionPayload | null>(null);
  const [completedTdSummary, setCompletedTdSummary] =
    useState<TdCompletionPayload | null>(null);
  const [completedDeckSummary, setCompletedDeckSummary] =
    useState<DeckbuilderCompletionPayload | null>(null);
  const [completedIslandSummary, setCompletedIslandSummary] =
    useState<IslandSurvivalCompletionPayload | null>(null);
  const [completedPvpSummary, setCompletedPvpSummary] =
    useState<PvpCompletionPayload | null>(null);
  const [showLobbyLeaderboard, setShowLobbyLeaderboard] = useState(false);
  const [accessCodeInput, setAccessCodeInput] = useState(
    initialAccessCode ? normalizeAccessCode(initialAccessCode) : ''
  );
  const [accessVerified, setAccessVerified] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(Boolean(initialAccessCode));
  const [accessError, setAccessError] = useState('');
  const [autoEnteredViaQr, setAutoEnteredViaQr] = useState(false);
  const [bankVersion, setBankVersion] = useState(0);

  const isClassLocked = Boolean(lockedClassName && CLASS_OPTIONS.includes(lockedClassName));
  const [className, setClassName] = useState(isClassLocked ? lockedClassName! : '');
  const [studentNumber, setStudentNumber] = useState('');
  const [studentName, setStudentName] = useState('');
  const [responses, setResponses] = useState<Record<string, string | number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<Submission | null>(null);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; caption: string } | null>(null);

  const verifyAccessCode = useCallback(
    async (rawCode: string, fromQr = false) => {
      const normalized = normalizeAccessCode(rawCode);
      if (!normalized) {
        setAccessError('선생님이 안내한 수업 입장 코드를 입력해 주세요.');
        setAccessVerified(false);
        return;
      }

      setVerifyingCode(true);
      setAccessError('');

      const res = await fetchExamBankFromSheets(googleScriptUrl, normalized);
      setVerifyingCode(false);

      if (res.ok && res.verified) {
        if (res.bank) {
          setRuntimeQuestionBank(res.bank);
          setBankVersion((v) => v + 1);
        }
        setAccessCodeInput(normalized);
        setAccessVerified(true);
        setAutoEnteredViaQr(fromQr);
        return;
      }

      if (res.invalidCode) {
        setAccessVerified(false);
        setAutoEnteredViaQr(false);
        setAccessError(
          res.error || '입장 코드가 올바르지 않습니다. 선생님께 최신 입장 코드를 확인해 주세요.'
        );
        return;
      }

      // Graceful fallback when Apps Script v2 has not yet been re-deployed or offline
      const expectedNorm = normalizeAccessCode(
        expectedAccessCode || DEFAULT_EXAM_ACCESS_CODE
      );
      const tokenMatches = verifyQrAccessToken(presetId, normalized, initialAccessToken);

      if (tokenMatches || normalized === expectedNorm) {
        setAccessCodeInput(normalized);
        setAccessVerified(true);
        setAutoEnteredViaQr(fromQr);
      } else {
        setAccessVerified(false);
        setAutoEnteredViaQr(false);
        setAccessError('입장 코드가 올바르지 않습니다. 선생님께 입장 코드를 확인해 주세요.');
      }
    },
    [googleScriptUrl, expectedAccessCode, presetId, initialAccessToken]
  );

  useEffect(() => {
    if (initialAccessCode) {
      void verifyAccessCode(initialAccessCode, true);
    }
  }, [initialAccessCode, verifyAccessCode]);

  // 응시 성실도·부정행위 감지 상태
  const startedAtMsRef = useRef<number>(Date.now());
  const startedAtIsoRef = useRef<string>(new Date().toISOString());
  const awayStartMsRef = useRef<number | null>(null);
  const totalAwayMsRef = useRef<number>(0);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [pasteAttemptCount, setPasteAttemptCount] = useState(0);

  // 시험 진행 중에만 화면 이탈 / 탭 전환 조용히 기록 (학생에게 경고 미표시)
  useEffect(() => {
    if (step !== 'exam') return;

    const recordLeave = () => {
      if (awayStartMsRef.current === null) {
        awayStartMsRef.current = Date.now();
        setTabSwitchCount((prev) => prev + 1);
      }
    };

    const recordReturn = () => {
      if (awayStartMsRef.current !== null) {
        totalAwayMsRef.current += Date.now() - awayStartMsRef.current;
        awayStartMsRef.current = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        recordLeave();
      } else {
        recordReturn();
      }
    };

    const onBlur = () => recordLeave();
    const onFocus = () => recordReturn();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [step]);

  const selectedPreset = useMemo(() => {
    void bankVersion;
    return getPresetById(presetId);
  }, [presetId, bankVersion]);

  const studentCode = useMemo(
    () => formatStudentCode(className || '5-1', studentNumber || '01'),
    [className, studentNumber]
  );

  const activeSetResult = useMemo(() => {
    void bankVersion;
    return getAdaptiveSetQuestions({
      presetId: selectedPreset.id,
      studentCode,
      setIndex: currentSetIndex,
      questionsPerSet: examConfig.questionsPerSet,
      difficultyMode: currentDifficulty,
      retryQuestionIds: examConfig.smartWrongRetry ? pendingRetryIds : [],
      excludeMasteredIds: masteredIds,
      excludeDescriptive: playMode === 'game',
    });
  }, [
    selectedPreset.id,
    studentCode,
    bankVersion,
    currentSetIndex,
    examConfig.questionsPerSet,
    examConfig.smartWrongRetry,
    currentDifficulty,
    pendingRetryIds,
    masteredIds,
    playMode,
  ]);

  const questions = activeSetResult.questions;
  const activeRetryIds = activeSetResult.retryIds;

  const totalPossiblePoints = useMemo(
    () => questions.reduce((acc, q) => acc + q.points, 0),
    [questions]
  );

  const answeredCount = questions.filter((q) => {
    const val = responses[q.id];
    if (typeof val === 'number') return true;
    return typeof val === 'string' && val.trim().length > 0;
  }).length;

  const launchDiceGameInNewWindow = () => {
    const sessionId = `SID-${Date.now()}`;
    saveDiceWindowSession({
      sessionId,
      gameType: selectedGame,
      googleScriptUrl,
      accessCode: accessCodeInput,
      presetId: selectedPreset.id,
      className: className.trim(),
      studentNumber: studentNumber.trim(),
      studentName: studentName.trim(),
      examConfig,
    });
    const gameUrl = `${window.location.origin}${window.location.pathname}?gamewin=1&game=${selectedGame}&sid=${sessionId}`;
    return window.open(gameUrl, 'science_strategy_game_window', 'width=1280,height=840');
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!className) {
      setErrorMessage('학년반을 선택해 주세요.');
      return;
    }
    if (!studentNumber) {
      setErrorMessage('출석번호를 선택해 주세요.');
      return;
    }
    if (!studentName.trim()) {
      setErrorMessage('이름을 입력해 주세요.');
      return;
    }
    setErrorMessage('');
    setCurrentSetIndex(0);
    setCurrentDifficulty(examConfig.initialDifficulty);
    setPendingRetryIds([]);
    setMasteredIds([]);
    setResponses({});
    setCompletedBoardSummary(null);
    startedAtMsRef.current = Date.now();
    startedAtIsoRef.current = new Date().toISOString();
    awayStartMsRef.current = null;
    totalAwayMsRef.current = 0;
    setTabSwitchCount(0);
    setPasteAttemptCount(0);

    if (playMode === 'game') {
      const popup = launchDiceGameInNewWindow();
      if (popup) {
        popup.focus();
        setStep('popup_launched');
        return;
      }
      // Fallback seamlessly to full-screen inline board game if popup blocker blocks window.open
    }
    setStep('exam');
  };

  const handleStartNextSet = () => {
    if (!submittedRecord) return;
    const wrongInSet = submittedRecord.answers
      .filter((ans) =>
        ans.type === 'descriptive'
          ? ans.earnedPoints < ans.maxPoints * 0.7
          : ans.isCorrect === false
      )
      .map((ans) => ans.questionId);
    const correctInSet = submittedRecord.answers
      .filter((ans) =>
        ans.type === 'descriptive'
          ? ans.earnedPoints >= ans.maxPoints * 0.7
          : ans.isCorrect === true
      )
      .map((ans) => ans.questionId);

    // Carry unresolved wrong questions forward; remove newly mastered ones from retry queue
    const nextMastered = Array.from(new Set([...masteredIds, ...correctInSet]));
    const nextRetry = examConfig.smartWrongRetry
      ? Array.from(
          new Set([
            ...wrongInSet,
            ...pendingRetryIds.filter((id) => !correctInSet.includes(id)),
          ])
        )
      : [];

    const nextDiff = examConfig.adaptiveDifficulty
      ? computeNextSetDifficulty(currentDifficulty, submittedRecord.percentage).next
      : currentDifficulty;

    setMasteredIds(nextMastered);
    setPendingRetryIds(nextRetry);
    setCurrentDifficulty(nextDiff);
    setCurrentSetIndex((prev) => prev + 1);
    setResponses({});
    setCompletedBoardSummary(null);
    setCompletedDungeonSummary(null);
    setCompletedTdSummary(null);
    setCompletedDeckSummary(null);
    setCompletedIslandSummary(null);
    setCompletedPvpSummary(null);
    setSubmittedRecord(null);
    setErrorMessage('');
    startedAtMsRef.current = Date.now();
    startedAtIsoRef.current = new Date().toISOString();
    awayStartMsRef.current = null;
    totalAwayMsRef.current = 0;
    setTabSwitchCount(0);
    setPasteAttemptCount(0);
    setStep('exam');
  };

  const handleBlockedPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    setPasteAttemptCount((prev) => prev + 1);
  };

  const submitCurrentExam = async (
    skipUnansweredConfirm = false,
    boardSummary?: DiceBoardCompletionPayload,
    dungeonSummary?: DungeonCompletionPayload,
    tdSummary?: TdCompletionPayload,
    deckSummary?: DeckbuilderCompletionPayload,
    islandSummary?: IslandSurvivalCompletionPayload,
    pvpSummary?: PvpCompletionPayload
  ) => {
    if (!skipUnansweredConfirm) {
      const unanswered = questions.filter((q) => {
        const val = responses[q.id];
        if (typeof val === 'number') return false;
        return !(typeof val === 'string' && val.trim().length > 0);
      });

      if (unanswered.length > 0) {
        const confirmSubmit = window.confirm(
          `아직 답을 적지 않은 문항이 ${unanswered.length}개 있습니다. 그래도 제출할까요?`
        );
        if (!confirmSubmit) return;
      }
    }

    setSubmitting(true);
    setErrorMessage('');
    if (boardSummary) {
      setCompletedBoardSummary(boardSummary);
      setCompletedDungeonSummary(null);
      setCompletedTdSummary(null);
      setCompletedDeckSummary(null);
      setCompletedIslandSummary(null);
      setCompletedPvpSummary(null);
    } else if (dungeonSummary) {
      setCompletedDungeonSummary(dungeonSummary);
      setCompletedBoardSummary(null);
      setCompletedTdSummary(null);
      setCompletedDeckSummary(null);
      setCompletedIslandSummary(null);
      setCompletedPvpSummary(null);
    } else if (tdSummary) {
      setCompletedTdSummary(tdSummary);
      setCompletedBoardSummary(null);
      setCompletedDungeonSummary(null);
      setCompletedDeckSummary(null);
      setCompletedIslandSummary(null);
      setCompletedPvpSummary(null);
    } else if (deckSummary) {
      setCompletedDeckSummary(deckSummary);
      setCompletedBoardSummary(null);
      setCompletedDungeonSummary(null);
      setCompletedTdSummary(null);
      setCompletedIslandSummary(null);
      setCompletedPvpSummary(null);
    } else if (islandSummary) {
      setCompletedIslandSummary(islandSummary);
      setCompletedBoardSummary(null);
      setCompletedDungeonSummary(null);
      setCompletedTdSummary(null);
      setCompletedDeckSummary(null);
      setCompletedPvpSummary(null);
    } else if (pvpSummary) {
      setCompletedPvpSummary(pvpSummary);
      setCompletedBoardSummary(null);
      setCompletedDungeonSummary(null);
      setCompletedTdSummary(null);
      setCompletedDeckSummary(null);
      setCompletedIslandSummary(null);
    } else {
      setCompletedIslandSummary(null);
      setCompletedPvpSummary(null);
    }

    const graded = gradeSubmission(questions, responses, {
      autoGradeDescriptive: examConfig.autoGradeDescriptive,
    });
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtMsRef.current) / 1000));
    const totalAwaySeconds = Math.round(totalAwayMsRef.current / 1000);
    const promptByQuestionId: Record<string, string> = {};
    for (const q of questions) promptByQuestionId[q.id] = q.prompt;

    const integrity = evaluateSubmissionIntegrity({
      startedAtIso: startedAtIsoRef.current,
      durationSeconds,
      tabSwitchCount,
      totalAwaySeconds,
      pasteAttemptCount,
      answers: graded.answers,
      promptByQuestionId,
    });

    const gameSummary = boardSummary
      ? {
          rp: boardSummary.totalAssets,
          maxCombo: boardSummary.maxStreak,
          bossesDefeated: boardSummary.bossVisits,
          themeId: 'dice_board' as const,
          rankGrade: boardSummary.rankGrade,
          focusRate: boardSummary.focusRate,
        }
      : dungeonSummary
        ? {
            rp: dungeonSummary.score,
            maxCombo: dungeonSummary.maxStreak,
            bossesDefeated: dungeonSummary.bossesDefeated,
            themeId: 'dungeon_crawl' as const,
            rankGrade: dungeonSummary.rankGrade,
            focusRate: dungeonSummary.focusRate,
          }
        : tdSummary
          ? {
              rp: tdSummary.score,
              maxCombo: tdSummary.maxStreak,
              bossesDefeated: tdSummary.bossesDefeated,
              themeId: 'tower_defense' as const,
              rankGrade: tdSummary.rankGrade,
              focusRate: tdSummary.focusRate,
            }
          : deckSummary
            ? {
                rp: deckSummary.score,
                maxCombo: deckSummary.maxStreak,
                bossesDefeated: deckSummary.bossesDefeated,
                themeId: 'deck_builder' as const,
                rankGrade: deckSummary.rankGrade,
                focusRate: deckSummary.focusRate,
              }
            : islandSummary
              ? {
                  rp: islandSummary.score,
                  maxCombo: islandSummary.maxStreak,
                  bossesDefeated: islandSummary.daysSurvived,
                  themeId: 'island_survival' as const,
                  rankGrade: islandSummary.rankGrade,
                  focusRate: islandSummary.focusRate,
                }
              : pvpSummary
                ? {
                    rp: pvpSummary.score,
                    maxCombo: pvpSummary.maxStreak,
                    bossesDefeated: pvpSummary.wins,
                    themeId: 'pvp_arena' as const,
                    rankGrade: pvpSummary.rankGrade,
                    focusRate: pvpSummary.focusRate,
                  }
                : undefined;

    const submission: Submission = {
      submissionId: `SUB-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      submittedAt: new Date().toLocaleString('ko-KR'),
      className: className.trim(),
      studentNumber: studentNumber.trim(),
      studentName: studentName.trim(),
      studentCode: formatStudentCode(className, studentNumber),
      ...graded,
      integrity,
      gameSummary,
      setInfo: {
        setNumber: currentSetIndex + 1,
        totalSets: examConfig.totalSets,
        questionsPerSet: examConfig.questionsPerSet,
        difficultyMode: currentDifficulty,
        retryQuestionCount: activeRetryIds.length,
      },
      record: null,
      source: googleScriptUrl ? 'sheets' : 'local',
    };

    const result = await submitExamToSheets(googleScriptUrl, submission);
    setSubmitting(false);

    const finalSubmission: Submission = {
      ...submission,
      submissionId: result.submissionId || submission.submissionId,
      submittedAt: result.submittedAt || submission.submittedAt,
    };

    onSubmitted(finalSubmission);
    setSubmittedRecord(finalSubmission);
    if (!result.ok && result.error) {
      setErrorMessage(result.error);
    }
    setStep('done');
  };

  const handleSubmit = async () => {
    await submitCurrentExam(false);
  };

  if (step === 'popup_launched') {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border-2 border-indigo-200 bg-white p-8 text-center shadow-lg">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white shadow-md">
          <Dices className="h-9 w-9" />
        </div>
        <h2 className="font-arcade text-2xl text-slate-900">
          새 창에서{' '}
          {selectedGame === 'pvp_arena'
            ? '사이언스 배틀 아레나 (1:1 대전)'
            : selectedGame === 'island_survival'
            ? '무인도 과학 생존'
            : selectedGame === 'deck_builder'
            ? '사이언스 덱빌더'
            : selectedGame === 'tower_defense'
              ? '사이언스 디펜스'
              : selectedGame === 'dungeon_crawl'
                ? '사이언스 던전'
                : '사이언스 마블'}
          이(가) 열렸습니다!
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          <strong>
            {className} {studentNumber}번 {studentName}
          </strong>{' '}
          학생의{' '}
          <strong>
            {selectedGame === 'pvp_arena'
              ? '1:1 실시간 학생 대전 창'
              : selectedGame === 'island_survival'
              ? '서바이벌 기지 건설 창'
              : selectedGame === 'deck_builder'
              ? '로그라이크 카드 배틀 창'
              : selectedGame === 'tower_defense'
                ? '타워 디펜스 전략 게임 창'
                : selectedGame === 'dungeon_crawl'
                  ? '던전크롤 RPG 창'
                  : '주사위 보드게임 창'}
          </strong>
          이 별도로 실행되었습니다.
          <br />
          게임 창에서 문제를 풀고 탐험을 마친 뒤 <strong>[최종 제출하기]</strong>를 눌러 주세요.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => {
              const p = launchDiceGameInNewWindow();
              if (p) p.focus();
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-indigo-700"
          >
            <ExternalLink className="h-4 w-4" />
            게임 새 창 다시 열기
          </button>
          <button
            type="button"
            onClick={() => setStep('exam')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            이 화면에서 바로 플레이
          </button>
          <button
            type="button"
            onClick={() => setStep('info')}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-500 hover:bg-slate-50"
          >
            처음으로
          </button>
        </div>
      </div>
    );
  }

  if (step === 'info') {
    const showImmersiveLobby = accessVerified && playMode === 'game';

    return (
      <div
        className={
          showImmersiveLobby
            ? 'fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950 p-3 md:p-5'
            : 'mx-auto max-w-xl'
        }
      >
        {showImmersiveLobby && (
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <img
              src="images/game/bg_unit2_dew.webp"
              alt=""
              className="h-full w-full scale-105 object-cover opacity-45 blur-[2px]"
            />
            <div className="absolute inset-0 bg-gradient-to-br from-slate-950/80 via-indigo-950/75 to-emerald-950/80" />
          </div>
        )}

        <div
          className={`relative z-10 w-full rounded-3xl border shadow-2xl ${
            showImmersiveLobby
              ? 'max-w-5xl border-white/25 bg-white/95 p-5 backdrop-blur-md lg:p-6'
              : 'border-slate-200 bg-white p-6 shadow-xs sm:p-8'
          }`}
        >
          {/* Top Banner */}
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-blue-50 via-indigo-50/70 to-amber-50/70 px-4 py-3">
            <div
              onClick={onSecretLogoTap}
              className="flex select-none items-center gap-3"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
                <FlaskConical className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold text-blue-600">
                  아이스크림 미디어 · 2022 개정 교육과정
                </p>
                <h1 className="font-arcade text-lg font-extrabold text-slate-900 sm:text-xl">
                  {questionBank.examTitle}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {accessVerified && playMode === 'game' && (
                <button
                  type="button"
                  onClick={() => setShowLobbyLeaderboard(true)}
                  className="arcade-btn-3d inline-flex items-center gap-1.5 rounded-xl border border-amber-300 border-b-2 border-b-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-900 shadow-2xs transition hover:bg-amber-100"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-600" />
                  명예의 전당
                </button>
              )}
              {accessVerified && (
                <div className="hidden items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900 sm:flex">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span className="font-semibold">
                    코드 <strong className="font-mono">[{accessCodeInput}]</strong>
                  </span>
                  {getActiveBankSource() === 'private_sheets' && (
                    <span className="rounded-full bg-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                      비공개 시트
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAccessVerified(false);
                      setAutoEnteredViaQr(false);
                      setAccessError('');
                    }}
                    className="ml-1 text-[11px] font-medium text-emerald-700 underline hover:text-emerald-900"
                  >
                    변경
                  </button>
                </div>
              )}
              <div className="hidden items-end gap-1 md:flex">
                <img
                  src="images/game/char_boy.webp"
                  alt="교과서 소년 캐릭터"
                  className="animate-arcade-bob h-12 w-auto object-contain drop-shadow-xs"
                />
                <img
                  src="images/game/char_girl.webp"
                  alt="교과서 소녀 캐릭터"
                  className="animate-arcade-bob h-12 w-auto object-contain drop-shadow-xs"
                  style={{ animationDelay: '0.35s' }}
                />
              </div>
            </div>
          </div>

          {!accessVerified ? (
            <>
              <div className="mb-5 grid grid-cols-3 gap-2">
                {[
                  { img: 'images/textbook/u1_filter_setup.webp', label: '1. 혼합물의 분리' },
                  { img: 'images/textbook/u2_sat_mixed.webp', label: '2. 날씨와 우리 생활' },
                  { img: 'images/textbook/u3_copper_straight.webp', label: '3. 열과 우리 생활' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-center"
                  >
                    <img
                      src={item.img}
                      alt={item.label}
                      className="h-20 w-full object-cover"
                    />
                    <p className="truncate px-1.5 py-1 text-[11px] font-semibold text-slate-700">
                      {item.label}
                    </p>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void verifyAccessCode(accessCodeInput, false);
                }}
                className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/50 p-5"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">수업 입장 코드 확인</h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      외부 접속을 막기 위해 수업 입장 코드가 필요합니다. 선생님이 칠판에 띄워 주신
                      QR 코드를 스캔하거나 입장 코드를 입력해 주세요.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    수업 입장 코드
                  </label>
                  <input
                    type="text"
                    value={accessCodeInput}
                    disabled={verifyingCode}
                    onChange={(e) => {
                      setAccessCodeInput(e.target.value.toUpperCase());
                      setAccessError('');
                    }}
                    placeholder="예: 5201"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center font-mono text-lg font-extrabold tracking-[0.25em] text-slate-900 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
                  />
                </div>

                {accessError && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                    {accessError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={verifyingCode}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60"
                >
                  {verifyingCode ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      입장 코드 확인 중...
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      입장 코드 확인하고 계속하기
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            <div
              className={
                showImmersiveLobby
                  ? 'grid grid-cols-1 gap-4 md:grid-cols-12 md:items-stretch'
                  : 'space-y-4'
              }
            >
              {/* Left Column in Game Lobby: Strategy Game Picker (#1 Dice Marble + #2 Dungeon Crawl) */}
              {playMode === 'game' && (
                <div className="flex flex-col justify-between space-y-3 md:col-span-7">
                  <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5">
                    <img
                      src="images/kenney/v2/bg_castle_hills.png"
                      alt=""
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"
                    />
                    <div className="relative z-10 mb-1 flex items-center justify-between">
                      <p className="text-xs font-extrabold text-slate-800 lg:text-sm">
                        {lockedStrategyGame
                          ? '선생님이 지정한 전략 탐험 게임'
                          : '원하는 전략 게임을 골라 보세요! (새 창 실행)'}
                      </p>
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-black text-indigo-900">
                        {selectedGame === 'pvp_arena' ? (
                          <>
                            <Users className="h-3.5 w-3.5 text-rose-600" />
                            사이언스 대전 (1:1)
                          </>
                        ) : selectedGame === 'island_survival' ? (
                          <>
                            <Flame className="h-3.5 w-3.5 text-emerald-600" />
                            무인도 과학 생존
                          </>
                        ) : selectedGame === 'deck_builder' ? (
                          <>
                            <Layers className="h-3.5 w-3.5 text-violet-600" />
                            사이언스 덱빌더
                          </>
                        ) : selectedGame === 'tower_defense' ? (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
                            사이언스 디펜스
                          </>
                        ) : selectedGame === 'dungeon_crawl' ? (
                          <>
                            <Swords className="h-3.5 w-3.5 text-rose-600" />
                            사이언스 던전
                          </>
                        ) : (
                          <>
                            <Dices className="h-3.5 w-3.5 text-indigo-600" />
                            사이언스 마블
                          </>
                        )}
                      </span>
                    </div>
                    <OrnateDivider className="relative z-10 mb-2" />

                    <div className="relative z-10 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {/* GAME #1: 사이언스 마블 */}
                      {(!lockedStrategyGame || lockedStrategyGame === 'dice_board') && (
                        <button
                          type="button"
                          disabled={Boolean(lockedStrategyGame)}
                          onClick={() => setSelectedGame('dice_board')}
                          className={`arcade-btn-3d group relative overflow-hidden rounded-2xl border-2 border-b-4 text-left transition ${
                            selectedGame === 'dice_board'
                              ? 'border-indigo-500 ring-2 ring-amber-300 shadow-lg'
                              : 'border-slate-200 border-b-slate-300 opacity-80 hover:opacity-100'
                          } ${lockedStrategyGame ? 'sm:col-span-2' : ''}`}
                        >
                          <div className="relative h-28 w-full overflow-hidden bg-slate-900">
                            <img
                              src="images/game/bg_unit1_salt.webp"
                              alt="사이언스 마블"
                              className="h-full w-full object-cover opacity-50 transition group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-indigo-950/90 via-blue-950/75 to-cyan-900/50" />
                            <img
                              src="images/game/char_jump_duo.webp"
                              alt="주사위 말"
                              className="absolute right-1 bottom-1 h-20 w-auto object-contain drop-shadow-lg"
                            />
                            <div className="relative z-10 p-2.5 text-white">
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                                <img src="images/kenney/rpg_dice_3d.png" alt="" className="h-3 w-3 object-contain" />
                                #1 주사위 보드
                              </span>
                              <p className="font-arcade mt-1 text-base">사이언스 마블</p>
                              <p className="mt-0.5 max-w-[70%] text-[10px] leading-snug text-slate-200">
                                24칸 말판 · 연구소 건설 · 연속 레어템
                              </p>
                            </div>
                          </div>
                        </button>
                      )}

                      {/* GAME #2: 사이언스 던전 */}
                      {(!lockedStrategyGame || lockedStrategyGame === 'dungeon_crawl') && (
                        <button
                          type="button"
                          disabled={Boolean(lockedStrategyGame)}
                          onClick={() => setSelectedGame('dungeon_crawl')}
                          className={`arcade-btn-3d group relative overflow-hidden rounded-2xl border-2 border-b-4 text-left transition ${
                            selectedGame === 'dungeon_crawl'
                              ? 'border-rose-500 ring-2 ring-amber-300 shadow-lg'
                              : 'border-slate-200 border-b-slate-300 opacity-80 hover:opacity-100'
                          } ${lockedStrategyGame ? 'sm:col-span-2' : ''}`}
                        >
                          <div className="relative h-28 w-full overflow-hidden bg-slate-900">
                            <img
                              src="images/game/bg_unit3_fire.webp"
                              alt="사이언스 던전"
                              className="h-full w-full object-cover opacity-50 transition group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-rose-950/90 via-purple-950/80 to-amber-900/50" />
                            <img
                              src="images/game/char_boy.webp"
                              alt="던전 용사"
                              className="absolute right-1 bottom-1 h-20 w-auto object-contain drop-shadow-lg"
                            />
                            <div className="relative z-10 p-2.5 text-white">
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                                <img src="images/kenney/rpg_sword.png" alt="" className="h-3 w-3 object-contain" />
                                #2 던전크롤 RPG
                              </span>
                              <p className="font-arcade mt-1 text-base">사이언스 던전</p>
                              <p className="mt-0.5 max-w-[70%] text-[10px] leading-snug text-slate-200">
                                4직업 · 에너지 전투 · 보물·레벨업
                              </p>
                            </div>
                          </div>
                        </button>
                      )}

                      {/* GAME #3: 사이언스 디펜스 */}
                      {(!lockedStrategyGame || lockedStrategyGame === 'tower_defense') && (
                        <button
                          type="button"
                          disabled={Boolean(lockedStrategyGame)}
                          onClick={() => setSelectedGame('tower_defense')}
                          className={`arcade-btn-3d group relative overflow-hidden rounded-2xl border-2 border-b-4 text-left transition ${
                            selectedGame === 'tower_defense'
                              ? 'border-teal-500 ring-2 ring-amber-300 shadow-lg'
                              : 'border-slate-200 border-b-slate-300 opacity-80 hover:opacity-100'
                          } ${lockedStrategyGame ? 'sm:col-span-2' : ''}`}
                        >
                          <div className="relative h-28 w-full overflow-hidden bg-slate-900">
                            <img
                              src="images/textbook/u3_thermal_camera.webp"
                              alt="사이언스 디펜스"
                              className="h-full w-full object-cover opacity-50 transition group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/90 via-teal-950/80 to-cyan-900/50" />
                            <img
                              src="images/game/char_girl.webp"
                              alt="방어 지휘관"
                              className="absolute right-1 bottom-1 h-20 w-auto object-contain drop-shadow-lg"
                            />
                            <div className="relative z-10 p-2.5 text-white">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                                <img src="images/kenney/rpg_tower.png" alt="" className="h-3 w-3 object-contain" />
                                #3 타워 디펜스
                              </span>
                              <p className="font-arcade mt-1 text-base">사이언스 디펜스</p>
                              <p className="mt-0.5 max-w-[70%] text-[10px] leading-snug text-slate-200">
                                5종 과학 타워 · 웨이브 방어 · 정화파
                              </p>
                            </div>
                          </div>
                        </button>
                      )}

                      {/* GAME #4: 사이언스 덱빌더 */}
                      {(!lockedStrategyGame || lockedStrategyGame === 'deck_builder') && (
                        <button
                          type="button"
                          disabled={Boolean(lockedStrategyGame)}
                          onClick={() => setSelectedGame('deck_builder')}
                          className={`arcade-btn-3d group relative overflow-hidden rounded-2xl border-2 border-b-4 text-left transition ${
                            selectedGame === 'deck_builder'
                              ? 'border-violet-500 ring-2 ring-amber-300 shadow-lg'
                              : 'border-slate-200 border-b-slate-300 opacity-80 hover:opacity-100'
                          } ${lockedStrategyGame ? 'sm:col-span-2' : ''}`}
                        >
                          <div className="relative h-28 w-full overflow-hidden bg-slate-900">
                            <img
                              src="images/textbook/u2_kma_map.webp"
                              alt="사이언스 덱빌더"
                              className="h-full w-full object-cover opacity-50 transition group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-violet-950/90 via-indigo-950/80 to-fuchsia-900/50" />
                            <img
                              src="images/game/char_sieve_girl.webp"
                              alt="카드 마도사"
                              className="absolute right-1 bottom-1 h-20 w-auto object-contain drop-shadow-lg"
                            />
                            <div className="relative z-10 p-2.5 text-white">
                              <span className="inline-flex items-center gap-1 rounded-full bg-violet-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                                <img src="images/kenney/rpg_book.png" alt="" className="h-3 w-3 object-contain" />
                                #4 카드 덱빌더
                              </span>
                              <p className="font-arcade mt-1 text-base">사이언스 덱빌더</p>
                              <p className="mt-0.5 max-w-[70%] text-[10px] leading-snug text-slate-200">
                                3종 시작덱 · 카드 3택1 · 과학 유물
                              </p>
                            </div>
                          </div>
                        </button>
                      )}

                      {/* GAME #5: 무인도 과학 생존 */}
                      {(!lockedStrategyGame || lockedStrategyGame === 'island_survival') && (
                        <button
                          type="button"
                          disabled={Boolean(lockedStrategyGame)}
                          onClick={() => setSelectedGame('island_survival')}
                          className={`arcade-btn-3d group relative overflow-hidden rounded-2xl border-2 border-b-4 text-left transition ${
                            selectedGame === 'island_survival'
                              ? 'border-emerald-500 ring-2 ring-amber-300 shadow-lg'
                              : 'border-slate-200 border-b-slate-300 opacity-80 hover:opacity-100'
                          } ${lockedStrategyGame ? 'sm:col-span-2' : ''}`}
                        >
                          <div className="relative h-28 w-full overflow-hidden bg-slate-900">
                            <img
                              src="images/textbook/u3_camping.webp"
                              alt="무인도 과학 생존"
                              className="h-full w-full object-cover opacity-50 transition group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-teal-950/90 via-emerald-950/75 to-amber-900/50" />
                            <img
                              src="images/game/char_trio.webp"
                              alt="무인도 탐험대"
                              className="absolute right-1 bottom-1 h-20 w-auto object-contain drop-shadow-lg"
                            />
                            <div className="relative z-10 p-2.5 text-white">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-300 px-2 py-0.5 text-[9px] font-black text-slate-950">
                                <img src="images/kenney/rpg_campfire.png" alt="" className="h-3 w-3 object-contain" />
                                #5 서바이벌 타이쿤
                              </span>
                              <p className="font-arcade mt-1 text-base">무인도 과학 생존</p>
                              <p className="mt-0.5 max-w-[70%] text-[10px] leading-snug text-slate-200">
                                식수·자재·에너지 수집 · 과학 기지 건설 · 구조 탑 탈출
                              </p>
                            </div>
                          </div>
                        </button>
                      )}

                      {/* GAME #6: 사이언스 배틀 아레나 (1:1 학생 대전) */}
                      {(!lockedStrategyGame || lockedStrategyGame === 'pvp_arena') && (
                        <button
                          type="button"
                          disabled={Boolean(lockedStrategyGame)}
                          onClick={() => setSelectedGame('pvp_arena')}
                          className={`arcade-btn-3d group relative overflow-hidden rounded-2xl border-2 border-b-4 text-left transition ${
                            selectedGame === 'pvp_arena'
                              ? 'border-rose-500 ring-2 ring-amber-300 shadow-lg'
                              : 'border-slate-200 border-b-slate-300 opacity-80 hover:opacity-100'
                          } ${lockedStrategyGame ? 'sm:col-span-2' : ''}`}
                        >
                          <div className="relative h-28 w-full overflow-hidden bg-slate-900">
                            <img
                              src="images/game/bg_unit3_fire.webp"
                              alt="사이언스 대전"
                              className="h-full w-full object-cover opacity-50 transition group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-r from-rose-950/90 via-indigo-950/80 to-amber-900/50" />
                            <img
                              src="images/game/char_boy.webp"
                              alt="아레나 파이터"
                              className="absolute right-1 bottom-1 h-20 w-auto object-contain drop-shadow-lg"
                            />
                            <div className="relative z-10 p-2.5 text-white">
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-400 px-2 py-0.5 text-[9px] font-black text-slate-950">
                                <img src="images/kenney/icon_trophy.png" alt="" className="h-3 w-3 object-contain" />
                                #6 실시간 1:1 대전
                              </span>
                              <p className="font-arcade mt-1 text-base">사이언스 대전</p>
                              <p className="mt-0.5 max-w-[70%] text-[10px] leading-snug text-slate-200">
                                방 코드 1:1 PvP · 공방 태세 · 필살기 · 고스트 라이벌
                              </p>
                            </div>
                          </div>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Dynamic Rules Card for Selected Game */}
                  {selectedGame === 'pvp_arena' ? (
                    <div className="rounded-2xl border-2 border-rose-300 bg-gradient-to-br from-rose-50 via-indigo-50/70 to-amber-50 p-3.5 text-xs text-slate-900">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-rose-900">
                        <Users className="h-4 w-4 text-rose-600" />
                        사이언스 배틀 아레나 (실시간 1:1 학생 대전) 핵심 규칙
                      </p>
                      <ul className="space-y-1.5 leading-relaxed font-medium text-slate-800">
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/rpg_sword.png"
                            alt="1:1 대전"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>4자리 방 코드로 친구와 실시간 1:1 대결!</strong> · 또는 우리 반
                            친구의 기록(고스트 라이벌)에 언제든 바로 도전할 수 있어요!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/icon_shield.png"
                            alt="공방 태세"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>공격 · 방어 · 폭주 태세 선택 후 문제 풀이!</strong> · 정답을 맞히면
                            상대 체력을 깎고 방어막·필살기 게이지를 모아 <strong>필살 과학 폭격!</strong>
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/icon_trophy.png"
                            alt="실시간 순위"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>오답 시 자세 반동 피해!</strong> · 실시간 리더보드에서 우리 반
                            친구들의 진행 현황과 순위를 바로 확인할 수 있습니다!
                          </span>
                        </li>
                      </ul>
                    </div>
                  ) : selectedGame === 'island_survival' ? (
                    <div className="rounded-2xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 via-teal-50/70 to-amber-50 p-3.5 text-xs text-slate-900">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-emerald-900">
                        <Flame className="h-4 w-4 text-emerald-600" />
                        무인도 과학 생존 (서바이벌 타이쿤) 핵심 규칙
                      </p>
                      <ul className="space-y-1.5 leading-relaxed font-medium text-slate-800">
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/gem_blue.png"
                            alt="자원"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>문제 풀이로 식수·자재·에너지 획득</strong> · 정수기·기상관측소·단열
                            쉘터 등 5-2 과학 시설을 짓고 강화해 날마다 바뀌는 날씨를 버텨내세요!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/rpg_tower.png"
                            alt="구조 탑"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>연속 정답 → 보급 상자 & 설계도!</strong> · 설계도를 모아{' '}
                            <strong>구조 신호 탑</strong>을 완성하면 무인도 탈출 성공!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/rpg_fire.png"
                            alt="오답 주의"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>오답 시 체력·자원 손실!</strong> · 날이 지날수록 폭우·폭염 같은
                            재해가 강해지니 차분하게 읽고 정독하세요!
                          </span>
                        </li>
                      </ul>
                    </div>
                  ) : selectedGame === 'deck_builder' ? (
                    <div className="rounded-2xl border-2 border-violet-300 bg-gradient-to-br from-violet-50 via-indigo-50/70 to-fuchsia-50 p-3.5 text-xs text-slate-900">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-violet-900">
                        <Layers className="h-4 w-4 text-violet-600" />
                        사이언스 덱빌더 (로그라이크 카드 배틀) 핵심 규칙
                      </p>
                      <ul className="space-y-1.5 leading-relaxed font-medium text-slate-800">
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/rpg_book.png"
                            alt="과학 카드"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>문제 풀이로 마나 & 카드 드로우 충전</strong> · 적의 다음 행동을
                            미리 보고 공격·방어·스킬 카드를 전략적으로 조합하세요!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/diamond_gold.png"
                            alt="카드 드래프트"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>3연속 정답 & 보스 격파 → 희귀·전설 카드 3택1!</strong> · 전투에서
                            이길수록 나만의 강력한 과학 덱과 유물이 완성됩니다!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/rpg_skull.png"
                            alt="오답 저주"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>오답 시 저주 카드 유입 / 적 분노 발동!</strong> · 층이 깊어질수록
                            적이 강해지니 차분하게 읽고 정독하세요!
                          </span>
                        </li>
                      </ul>
                    </div>
                  ) : selectedGame === 'tower_defense' ? (
                    <div className="rounded-2xl border-2 border-teal-300 bg-gradient-to-br from-emerald-50 via-teal-50/70 to-cyan-50 p-3.5 text-xs text-slate-900">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-teal-900">
                        <ShieldCheck className="h-4 w-4 text-teal-600" />
                        사이언스 디펜스 (타워 디펜스) 핵심 규칙
                      </p>
                      <ul className="space-y-1.5 leading-relaxed font-medium text-slate-800">
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/diamond_cyan.png"
                            alt="과학 코어"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>문제 풀이로 과학 코어 획득</strong> · 준비 단계에서 차분히
                            문제를 풀어 자석·거름망·태풍·열화상 타워를 건설하고 Lv.3까지 강화하세요!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/icon_crown.png"
                            alt="전설 타워"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>3연속 정답 → 전설 타워 & 필살기 해금!</strong> ·{' '}
                            <strong>융합 단열 프리즘</strong>과 전체 화면{' '}
                            <strong>초강력 정화파</strong>로 보스 웨이브를 쓸어버리세요!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/rpg_fire.png"
                            alt="오답 주의"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>오답 시 기지 방어막 손상 / 적 폭주 경보!</strong> · 후반
                            웨이브일수록 적 체력과 속도가 강해지니 끝까지 정독하세요!
                          </span>
                        </li>
                      </ul>
                    </div>
                  ) : selectedGame === 'dungeon_crawl' ? (
                    <div className="rounded-2xl border-2 border-rose-300 bg-gradient-to-br from-rose-50 via-amber-50/70 to-orange-50 p-3.5 text-xs text-slate-900">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-rose-900">
                        <Swords className="h-4 w-4 text-rose-600" />
                        사이언스 던전 (던전크롤 RPG) 핵심 규칙
                      </p>
                      <ul className="space-y-1.5 leading-relaxed font-medium text-slate-800">
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/icon_shield.png"
                            alt="직업"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>4가지 직업 선택 & 레벨업</strong> · 나이트·아크메이지·레인저·연금
                            힐러 중 직업을 골라 지하 층을 내려가며 장비와 레벨을 키우세요!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/diamond_cyan.png"
                            alt="에너지"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>문제 풀이로 에너지 충전</strong> · 앞으로 가기·공격·스킬·도망·상자
                            열기·아이템 사용에 에너지를 소비합니다. <strong>연속 정답 시 보너스
                            에너지 + 대박 골드 + 유물!</strong>
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/icon_flask.png"
                            alt="디버프 주의"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>오답 시 체력 감소 & 디버프!</strong> · 약화·중독·방어 붕괴가
                            걸릴 수 있으니 끝까지 정독하세요! (해독제/힐러 스킬로 해제)
                          </span>
                        </li>
                      </ul>
                    </div>
                  ) : (
                    <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50/70 to-orange-50 p-3.5 text-xs text-amber-950">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-amber-900">
                        <Sparkles className="h-4 w-4 text-amber-600" />
                        사이언스 마블 핵심 규칙 (전략 & 리스크)
                      </p>
                      <ul className="space-y-1.5 leading-relaxed font-medium text-amber-950/90">
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/coin_gold.png"
                            alt="주사위와 골드"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>1문제 정답 → 주사위 +1개</strong> · 상단{' '}
                            <strong>[문제 풀기]</strong>를 눌러 주사위를 얻고 말판에서 자유롭게
                            굴리세요!
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/diamond_gold.png"
                            alt="연속 정답 레어 아이템"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>연속 정답 대보상</strong> · 2연속 일반 아이템 → 3~4연속{' '}
                            <strong>고급(레어) 아이템</strong> → 5연속{' '}
                            <strong>전설 아이템 + 대박 골드!</strong>
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <img
                            src="images/kenney/icon_shield.png"
                            alt="오답 페널티 주의"
                            className="mt-0.5 h-4 w-4 shrink-0 object-contain"
                          />
                          <span>
                            <strong>오답 시 페널티 발동!</strong> · 주사위 감소, 보유 아이템 랜덤
                            삭제, <strong>거북이/세금/뒤로가기 저주</strong>가 걸릴 수 있으니 끝까지
                            정독하세요!
                          </span>
                        </li>
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Right Column in Game Lobby (or Full Width in Standard Mode) */}
              <div
                className={
                  showImmersiveLobby
                    ? 'flex flex-col justify-between space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 md:col-span-5'
                    : 'space-y-4'
                }
              >
                <div className="space-y-3">
                  {/* Mobile access code badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 sm:hidden">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      코드 <strong className="font-mono">[{accessCodeInput}]</strong>{' '}
                      {autoEnteredViaQr ? 'QR 확인' : '확인 완료'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAccessVerified(false);
                        setAutoEnteredViaQr(false);
                        setAccessError('');
                      }}
                      className="text-[11px] font-medium text-emerald-700 underline"
                    >
                      코드 변경
                    </button>
                  </div>

                  {/* Mode Switcher */}
                  {!lockedExamMode && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPlayMode('game')}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${
                          playMode === 'game'
                            ? 'border-amber-500 bg-amber-50 text-amber-900 shadow-2xs'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Gamepad2 className="h-4 w-4 text-amber-600" />
                        게이미피케이션
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayMode('standard')}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2.5 text-xs font-extrabold transition ${
                          playMode === 'standard'
                            ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-2xs'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <ClipboardList className="h-4 w-4 text-blue-600" />
                        일반 평가
                      </button>
                    </div>
                  )}

                  {/* Exam Preset Summary */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-700">
                    <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <BookOpen className="h-4 w-4 text-blue-600" />
                      배정된 시험지 안내
                    </p>
                    <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-900">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      <span>{selectedPreset.title}</span>
                      {isClassLocked && (
                        <span className="ml-auto rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          {className.replace('-', '학년 ')}반
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      1~3단원 ·{' '}
                      <strong>
                        {examConfig.totalSets}세트 × {examConfig.questionsPerSet}문항
                      </strong>{' '}
                      (세트당 {totalPossiblePoints}점 만점 · {getDifficultyLabel(examConfig.initialDifficulty)})
                      <br />
                      {isClassLocked
                        ? `${className.replace('-', '학년 ')}반 자동 배정 · 출석번호와 이름을 입력하세요.`
                        : '학반·출석번호·이름을 정확히 입력하고 시작하세요.'}
                    </p>

                    {/* Compact Set / Question-Count / Smart Option selector when not locked by QR */}
                    {!lockedExamConfig ? (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 text-[11px]">
                        <div className="grid grid-cols-3 gap-1.5">
                          <div>
                            <label className="mb-0.5 block font-bold text-slate-600">세트 수</label>
                            <select
                              value={examConfig.totalSets}
                              onChange={(e) =>
                                setExamConfig((prev) => ({
                                  ...prev,
                                  totalSets: Number(e.target.value),
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-bold text-slate-800"
                            >
                              {[1, 2, 3, 4, 5].map((n) => (
                                <option key={n} value={n}>
                                  {n}세트
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-0.5 block font-bold text-slate-600">세트당 문항</label>
                            <select
                              value={examConfig.questionsPerSet}
                              onChange={(e) =>
                                setExamConfig((prev) => ({
                                  ...prev,
                                  questionsPerSet: Number(e.target.value),
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-bold text-slate-800"
                            >
                              {[5, 10, 15, 20, 25, 30].map((n) => (
                                <option key={n} value={n}>
                                  {n}문항
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-0.5 block font-bold text-slate-600">시작 난이도</label>
                            <select
                              value={examConfig.initialDifficulty}
                              onChange={(e) => {
                                const d = e.target.value as DifficultyMode;
                                setExamConfig((prev) => ({ ...prev, initialDifficulty: d }));
                                setCurrentDifficulty(d);
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-bold text-slate-800"
                            >
                              <option value="mixed">균형 혼합</option>
                              <option value="하">기초(하)</option>
                              <option value="중">기본(중)</option>
                              <option value="상">심화(상)</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {(
                            [
                              ['showScoreToStudent', '점수 공개'],
                              ['showWrongExplanations', '오답 해설'],
                              ['smartWrongRetry', '오답 재출제'],
                              ['adaptiveDifficulty', '난이도 자동조절'],
                              ['autoGradeDescriptive', '서술형 자동채점'],
                            ] as const
                          ).map(([key, label]) => {
                            const active = examConfig[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  setExamConfig((prev) => ({ ...prev, [key]: !prev[key] }))
                                }
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                                  active
                                    ? 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {active ? '✓ ' : ''}
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-1 text-[10px] font-bold">
                        {examConfig.showScoreToStudent && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-blue-800">
                            점수 공개
                          </span>
                        )}
                        {examConfig.showWrongExplanations && (
                          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-indigo-800">
                            오답 해설
                          </span>
                        )}
                        {examConfig.smartWrongRetry && examConfig.totalSets > 1 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
                            오답 재출제
                          </span>
                        )}
                        {examConfig.adaptiveDifficulty && examConfig.totalSets > 1 && (
                          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-violet-800">
                            난이도 자동조절
                          </span>
                        )}
                        {examConfig.autoGradeDescriptive && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
                            서술형 자동채점
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Student Info Form + Big 3D Start Button */}
                <form onSubmit={handleStart} className="space-y-3">
                  {isClassLocked ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          출석번호
                        </label>
                        <select
                          value={studentNumber}
                          onChange={(e) => setStudentNumber(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                        >
                          <option value="">번호 선택</option>
                          {NUMBER_OPTIONS.map((num) => (
                            <option key={num} value={num}>
                              {num}번
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">이름</label>
                        <input
                          type="text"
                          value={studentName}
                          onChange={(e) => setStudentName(e.target.value)}
                          placeholder="이름 입력"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            학년반
                          </label>
                          <select
                            value={className}
                            onChange={(e) => setClassName(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                          >
                            <option value="">학반 선택</option>
                            {CLASS_OPTIONS.map((cls) => (
                              <option key={cls} value={cls}>
                                {cls.replace('-', '학년 ')}반
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            출석번호
                          </label>
                          <select
                            value={studentNumber}
                            onChange={(e) => setStudentNumber(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                          >
                            <option value="">번호 선택</option>
                            {NUMBER_OPTIONS.map((num) => (
                              <option key={num} value={num}>
                                {num}번
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">이름</label>
                        <input
                          type="text"
                          value={studentName}
                          onChange={(e) => setStudentName(e.target.value)}
                          placeholder="이름을 입력하세요"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  {errorMessage && (
                    <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                      {errorMessage}
                    </p>
                  )}

                  <button
                    type="submit"
                    className={`arcade-btn-3d inline-flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 py-4 text-base font-extrabold text-white shadow-lg transition ${
                      playMode === 'game'
                        ? selectedGame === 'pvp_arena'
                          ? 'font-arcade border-rose-900 bg-gradient-to-r from-rose-600 via-indigo-600 to-amber-500 text-xl hover:brightness-110'
                          : selectedGame === 'island_survival'
                          ? 'font-arcade border-emerald-900 bg-gradient-to-r from-emerald-600 via-teal-600 to-amber-500 text-xl hover:brightness-110'
                          : selectedGame === 'deck_builder'
                          ? 'font-arcade border-violet-900 bg-gradient-to-r from-violet-600 via-indigo-600 to-fuchsia-500 text-xl hover:brightness-110'
                          : selectedGame === 'tower_defense'
                            ? 'font-arcade border-teal-900 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-500 text-xl hover:brightness-110'
                            : selectedGame === 'dungeon_crawl'
                              ? 'font-arcade border-rose-900 bg-gradient-to-r from-rose-600 via-purple-600 to-amber-500 text-xl hover:brightness-110'
                              : 'font-arcade border-indigo-900 bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-xl hover:brightness-110'
                        : 'border-blue-800 bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {playMode === 'game' &&
                      (selectedGame === 'pvp_arena' ? (
                        <Users className="h-6 w-6 text-amber-300" />
                      ) : selectedGame === 'island_survival' ? (
                        <Flame className="h-6 w-6 text-amber-300" />
                      ) : selectedGame === 'deck_builder' ? (
                        <Layers className="h-6 w-6 text-amber-300" />
                      ) : selectedGame === 'tower_defense' ? (
                        <ShieldCheck className="h-6 w-6 text-amber-300" />
                      ) : selectedGame === 'dungeon_crawl' ? (
                        <Swords className="h-6 w-6 text-amber-300" />
                      ) : (
                        <Dices className="h-6 w-6 text-amber-300" />
                      ))}
                    <span>
                      {playMode === 'game'
                        ? selectedGame === 'pvp_arena'
                          ? '사이언스 대전 (1:1) 새 창으로 시작!'
                          : selectedGame === 'island_survival'
                          ? '무인도 과학 생존 새 창으로 시작!'
                          : selectedGame === 'deck_builder'
                          ? '사이언스 덱빌더 새 창으로 시작!'
                          : selectedGame === 'tower_defense'
                            ? '사이언스 디펜스 새 창으로 시작!'
                            : selectedGame === 'dungeon_crawl'
                              ? '사이언스 던전 새 창으로 시작!'
                              : '사이언스 마블 새 창으로 시작!'
                        : '시험 시작하기'}
                    </span>
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
        {showLobbyLeaderboard && (
          <GameLeaderboardModal
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCodeInput}
            currentClassName={className}
            currentStudentNumber={studentNumber}
            onClose={() => setShowLobbyLeaderboard(false)}
          />
        )}
      </div>
    );
  }

  if (step === 'done' && submittedRecord) {
    const handleResetToStart = () => {
      setResponses({});
      setStudentNumber('');
      setStudentName('');
      setErrorMessage('');
      setCompletedBoardSummary(null);
      setCompletedDungeonSummary(null);
      setCompletedTdSummary(null);
      setCompletedDeckSummary(null);
      setCompletedIslandSummary(null);
      setCompletedPvpSummary(null);
      setStep('info');
    };

    if (playMode === 'game' && completedPvpSummary) {
      return (
        <PvpCompletionView
          submission={submittedRecord}
          summary={completedPvpSummary}
          questions={questions}
          examConfig={examConfig}
          currentSetIndex={currentSetIndex}
          currentDifficulty={currentDifficulty}
          retryIds={activeRetryIds}
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCodeInput}
          errorMessage={errorMessage}
          onStartNextSet={
            currentSetIndex + 1 < examConfig.totalSets ? handleStartNextSet : undefined
          }
          onRestart={handleResetToStart}
        />
      );
    }

    if (playMode === 'game' && completedIslandSummary) {
      return (
        <IslandSurvivalCompletionView
          submission={submittedRecord}
          summary={completedIslandSummary}
          questions={questions}
          examConfig={examConfig}
          currentSetIndex={currentSetIndex}
          currentDifficulty={currentDifficulty}
          retryIds={activeRetryIds}
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCodeInput}
          errorMessage={errorMessage}
          onStartNextSet={
            currentSetIndex + 1 < examConfig.totalSets ? handleStartNextSet : undefined
          }
          onRestart={handleResetToStart}
        />
      );
    }

    if (playMode === 'game' && completedDeckSummary) {
      return (
        <DeckbuilderCompletionView
          submission={submittedRecord}
          summary={completedDeckSummary}
          questions={questions}
          examConfig={examConfig}
          currentSetIndex={currentSetIndex}
          currentDifficulty={currentDifficulty}
          retryIds={activeRetryIds}
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCodeInput}
          errorMessage={errorMessage}
          onStartNextSet={
            currentSetIndex + 1 < examConfig.totalSets ? handleStartNextSet : undefined
          }
          onRestart={handleResetToStart}
        />
      );
    }

    if (playMode === 'game' && completedTdSummary) {
      return (
        <TowerDefenseCompletionView
          submission={submittedRecord}
          summary={completedTdSummary}
          questions={questions}
          examConfig={examConfig}
          currentSetIndex={currentSetIndex}
          currentDifficulty={currentDifficulty}
          retryIds={activeRetryIds}
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCodeInput}
          errorMessage={errorMessage}
          onStartNextSet={
            currentSetIndex + 1 < examConfig.totalSets ? handleStartNextSet : undefined
          }
          onRestart={handleResetToStart}
        />
      );
    }

    if (playMode === 'game' && completedBoardSummary) {
      return (
        <DiceBoardCompletionView
          submission={submittedRecord}
          summary={completedBoardSummary}
          questions={questions}
          examConfig={examConfig}
          currentSetIndex={currentSetIndex}
          currentDifficulty={currentDifficulty}
          retryIds={activeRetryIds}
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCodeInput}
          errorMessage={errorMessage}
          onStartNextSet={
            currentSetIndex + 1 < examConfig.totalSets ? handleStartNextSet : undefined
          }
          onRestart={handleResetToStart}
        />
      );
    }

    if (playMode === 'game' && completedDungeonSummary) {
      return (
        <DungeonCompletionView
          submission={submittedRecord}
          summary={completedDungeonSummary}
          questions={questions}
          examConfig={examConfig}
          currentSetIndex={currentSetIndex}
          currentDifficulty={currentDifficulty}
          retryIds={activeRetryIds}
          googleScriptUrl={googleScriptUrl}
          accessCode={accessCodeInput}
          errorMessage={errorMessage}
          onStartNextSet={
            currentSetIndex + 1 < examConfig.totalSets ? handleStartNextSet : undefined
          }
          onRestart={handleResetToStart}
        />
      );
    }

    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-8">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">
          {examConfig.totalSets > 1
            ? `${currentSetIndex + 1} / ${examConfig.totalSets}세트 제출 완료!`
            : '시험 제출이 완료되었습니다!'}
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          {submittedRecord.className} {submittedRecord.studentNumber}번 {submittedRecord.studentName}{' '}
          학생의 답안이 안전하게 저장되었습니다.
        </p>

        {errorMessage && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-800">
            {errorMessage}
          </div>
        )}

        <div className="mt-5">
          <WrongAnswerReviewPanel
            submission={submittedRecord}
            questions={questions}
            examConfig={examConfig}
            currentSetIndex={currentSetIndex}
            currentDifficulty={currentDifficulty}
            retryIds={activeRetryIds}
            onStartNextSet={
              currentSetIndex + 1 < examConfig.totalSets ? handleStartNextSet : undefined
            }
          />
        </div>

        <div className="mt-5 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-500">
          <p>제출 시각: {submittedRecord.submittedAt}</p>
          <p className="mt-1">
            저장 경로:{' '}
            {googleScriptUrl ? 'Google Sheets 자동 제출 완료' : '로컬 테스트 저장소에 저장됨'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetToStart}
          className="mt-5 rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          처음 화면으로
        </button>
      </div>
    );
  }

  const imageZoomLightbox = zoomedImage && (
    <div
      onClick={() => setZoomedImage(null)}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
      >
        <button
          type="button"
          onClick={() => setZoomedImage(null)}
          className="absolute top-3 right-3 rounded-full bg-slate-900/80 p-1.5 text-white hover:bg-slate-900"
          aria-label="닫기"
        >
          <X className="h-5 w-5" />
        </button>
        <img
          src={zoomedImage.src}
          alt={zoomedImage.caption}
          className="max-h-[78vh] w-full rounded-xl object-contain"
        />
        <p className="mt-2 text-center text-xs font-semibold text-slate-700">
          {zoomedImage.caption}
        </p>
      </div>
    </div>
  );

  if (playMode === 'game') {
    return (
      <>
        {selectedGame === 'pvp_arena' ? (
          <PvpBattleArena
            key={`pvp-set-${currentSetIndex}-${currentDifficulty}`}
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCodeInput}
            className={className}
            studentNumber={studentNumber}
            studentName={studentName}
            presetTitle={selectedPreset.title}
            questions={questions}
            examConfig={examConfig}
            currentSetIndex={currentSetIndex}
            currentDifficulty={currentDifficulty}
            retryQuestionIds={activeRetryIds}
            responses={responses}
            setResponses={setResponses}
            submitting={submitting}
            onBlockedPaste={handleBlockedPaste}
            onZoomImage={setZoomedImage}
            onComplete={(summary) => {
              void submitCurrentExam(true, undefined, undefined, undefined, undefined, undefined, summary);
            }}
          />
        ) : selectedGame === 'island_survival' ? (
          <IslandSurvivalGame
            key={`island-set-${currentSetIndex}-${currentDifficulty}`}
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCodeInput}
            className={className}
            studentNumber={studentNumber}
            studentName={studentName}
            presetTitle={selectedPreset.title}
            questions={questions}
            examConfig={examConfig}
            currentSetIndex={currentSetIndex}
            currentDifficulty={currentDifficulty}
            retryQuestionIds={activeRetryIds}
            responses={responses}
            setResponses={setResponses}
            submitting={submitting}
            onBlockedPaste={handleBlockedPaste}
            onZoomImage={setZoomedImage}
            onComplete={(summary) => {
              void submitCurrentExam(true, undefined, undefined, undefined, undefined, summary);
            }}
          />
        ) : selectedGame === 'deck_builder' ? (
          <DeckbuilderGame
            key={`deck-set-${currentSetIndex}-${currentDifficulty}`}
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCodeInput}
            className={className}
            studentNumber={studentNumber}
            studentName={studentName}
            presetTitle={selectedPreset.title}
            questions={questions}
            examConfig={examConfig}
            currentSetIndex={currentSetIndex}
            currentDifficulty={currentDifficulty}
            retryQuestionIds={activeRetryIds}
            responses={responses}
            setResponses={setResponses}
            submitting={submitting}
            onBlockedPaste={handleBlockedPaste}
            onZoomImage={setZoomedImage}
            onComplete={(summary) => {
              void submitCurrentExam(true, undefined, undefined, undefined, summary);
            }}
          />
        ) : selectedGame === 'tower_defense' ? (
          <TowerDefenseGame
            key={`td-set-${currentSetIndex}-${currentDifficulty}`}
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCodeInput}
            className={className}
            studentNumber={studentNumber}
            studentName={studentName}
            presetTitle={selectedPreset.title}
            questions={questions}
            examConfig={examConfig}
            currentSetIndex={currentSetIndex}
            currentDifficulty={currentDifficulty}
            retryQuestionIds={activeRetryIds}
            responses={responses}
            setResponses={setResponses}
            submitting={submitting}
            onBlockedPaste={handleBlockedPaste}
            onZoomImage={setZoomedImage}
            onSecretLogoTap={onSecretLogoTap}
            onComplete={(summary) => {
              void submitCurrentExam(true, undefined, undefined, summary);
            }}
          />
        ) : selectedGame === 'dungeon_crawl' ? (
          <DungeonCrawlerGame
            key={`dun-set-${currentSetIndex}-${currentDifficulty}`}
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCodeInput}
            className={className}
            studentNumber={studentNumber}
            studentName={studentName}
            presetTitle={selectedPreset.title}
            questions={questions}
            examConfig={examConfig}
            currentSetIndex={currentSetIndex}
            currentDifficulty={currentDifficulty}
            retryQuestionIds={activeRetryIds}
            responses={responses}
            setResponses={setResponses}
            submitting={submitting}
            onBlockedPaste={handleBlockedPaste}
            onZoomImage={setZoomedImage}
            onSecretLogoTap={onSecretLogoTap}
            onComplete={(summary) => {
              void submitCurrentExam(true, undefined, summary);
            }}
          />
        ) : (
          <DiceBoardGame
            key={`board-set-${currentSetIndex}-${currentDifficulty}`}
            googleScriptUrl={googleScriptUrl}
            accessCode={accessCodeInput}
            className={className}
            studentNumber={studentNumber}
            studentName={studentName}
            presetTitle={selectedPreset.title}
            questions={questions}
            examConfig={examConfig}
            currentSetIndex={currentSetIndex}
            currentDifficulty={currentDifficulty}
            retryQuestionIds={activeRetryIds}
            responses={responses}
            setResponses={setResponses}
            submitting={submitting}
            onBlockedPaste={handleBlockedPaste}
            onZoomImage={setZoomedImage}
            onSecretLogoTap={onSecretLogoTap}
            onComplete={(summary) => {
              void submitCurrentExam(true, summary, undefined);
            }}
          />
        )}
        {imageZoomLightbox}
      </>
    );
  }

  return (
    <div
      className="mx-auto max-w-3xl space-y-6"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 상단 진행 상태 바 */}
      <div className="sticky top-16 z-20 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs backdrop-blur-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-slate-800">
            {className} {studentNumber}번 {studentName} ·{' '}
            {examConfig.totalSets > 1 && (
              <span className="mr-1 rounded-md bg-indigo-100 px-1.5 py-0.5 text-xs font-extrabold text-indigo-800">
                SET {currentSetIndex + 1}/{examConfig.totalSets}
              </span>
            )}
            <span className="mr-1 rounded-md bg-violet-100 px-1.5 py-0.5 text-xs font-bold text-violet-800">
              {getDifficultyLabel(currentDifficulty)}
            </span>
            <span className="text-xs font-normal text-slate-500">{selectedPreset.title}</span>
          </span>
          <span className="font-medium text-blue-600">
            진행률: {answeredCount} / {questions.length} 문항
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-600 transition-all"
            style={{ width: `${Math.round((answeredCount / questions.length) * 100)}%` }}
          />
        </div>
      </div>

      {/* 문항 목록 */}
      {questions.map((q, index) => (
        <article
          key={q.id}
          onCopy={(e) => e.preventDefault()}
          className="select-none rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white">
              문항 {index + 1}
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              {getUnitTitle(q.unitNumber)}
            </span>
            <span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
              {q.type === 'multiple_choice'
                ? '객관식'
                : q.type === 'true_false'
                  ? 'O/X'
                  : q.type === 'short_answer'
                    ? '단답형'
                    : '서술형'}
            </span>
            <span
              className={`rounded-lg px-2 py-1 text-xs font-bold ${
                q.difficulty === '상'
                  ? 'bg-rose-100 text-rose-700'
                  : q.difficulty === '하'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-sky-100 text-sky-700'
              }`}
            >
              난이도 {q.difficulty}
            </span>
            {activeRetryIds.includes(q.id) && (
              <span className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-extrabold text-amber-800">
                복습 재도전
              </span>
            )}
            <span className="ml-auto text-xs text-slate-400">배점 {q.points}점</span>
          </div>

          <h3 className="mb-4 text-base leading-relaxed font-semibold text-slate-900">
            {q.prompt}
          </h3>

          {q.image && (
            <div className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80">
              <button
                type="button"
                onClick={() =>
                  setZoomedImage({
                    src: q.image!,
                    caption: q.imageCaption || `문항 ${index + 1} 교과서 참고 자료`,
                  })
                }
                className="group relative flex w-full flex-col items-center p-3 text-left transition hover:bg-slate-100/70"
              >
                <img
                  src={q.image}
                  alt={q.imageCaption || `문항 ${index + 1} 참고 자료`}
                  loading="lazy"
                  className="max-h-64 rounded-xl bg-white object-contain shadow-2xs transition group-hover:scale-[1.01]"
                />
                <div className="mt-2 flex w-full items-center justify-between px-1 text-[11px] text-slate-500">
                  <span className="font-medium text-slate-600">
                    {q.imageCaption || '교과서 참고 자료'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-semibold text-blue-600 shadow-2xs">
                    <ZoomIn className="h-3 w-3" />
                    크게 보기
                  </span>
                </div>
              </button>
            </div>
          )}

          {q.type === 'multiple_choice' && q.choices && (
            <div className="space-y-2.5">
              {q.choices.map((choice, cIdx) => {
                const selected = responses[q.id] === cIdx;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setResponses((prev) => ({ ...prev, [q.id]: cIdx }))}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                      selected
                        ? 'border-blue-600 bg-blue-50 font-semibold text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {cIdx + 1}
                    </span>
                    <span>{choice}</span>
                  </button>
                );
              })}
            </div>
          )}

          {q.type === 'true_false' && q.choices && (
            <div className="grid grid-cols-2 gap-3">
              {q.choices.map((choice, cIdx) => {
                const selected = responses[q.id] === cIdx;
                return (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setResponses((prev) => ({ ...prev, [q.id]: cIdx }))}
                    className={`rounded-xl border px-4 py-4 text-center text-base font-bold transition ${
                      selected
                        ? cIdx === 0
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-rose-600 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
          )}

          {q.type === 'short_answer' && (
            <input
              type="text"
              value={String(responses[q.id] ?? '')}
              onPaste={handleBlockedPaste}
              onDrop={(e) => e.preventDefault()}
              onChange={(e) => setResponses((prev) => ({ ...prev, [q.id]: e.target.value }))}
              placeholder="정답을 직접 입력하세요"
              className="select-text w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none"
            />
          )}

          {q.type === 'descriptive' && (
            <textarea
              rows={4}
              value={String(responses[q.id] ?? '')}
              onPaste={handleBlockedPaste}
              onDrop={(e) => e.preventDefault()}
              onChange={(e) => setResponses((prev) => ({ ...prev, [q.id]: e.target.value }))}
              placeholder="배운 과학 개념을 넣어 자신의 생각을 직접 자세히 써 보세요."
              className="select-text w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-relaxed focus:border-blue-500 focus:outline-none"
            />
          )}
        </article>
      ))}

      {/* 제출 버튼 */}
      <div className="flex justify-end pb-8">
        <button
          type="button"
          disabled={submitting}
          onClick={handleSubmit}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
        >
          <Send className="h-5 w-5" />
          {submitting ? '제출하는 중...' : '시험지 제출하기'}
        </button>
      </div>

      {/* 이미지 확대 보기 라이트박스 */}
      {imageZoomLightbox}
    </div>
  );
}
