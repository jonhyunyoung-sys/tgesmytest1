import { useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { getAdaptiveSetQuestions, getPresetById } from '../data/assessmentBank';
import { gradeSubmission } from '../lib/grading';
import { evaluateSubmissionIntegrity } from '../lib/integrityMonitor';
import { computeNextSetDifficulty } from '../lib/personalizedExam';
import { formatStudentCode } from '../lib/recordGenerator';
import { submitExamToSheets } from '../lib/sheetsApi';
import type { DifficultyMode, ExamConfig, Submission } from '../types';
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

export type SelectedStrategyGame =
  | 'dice_board'
  | 'dungeon_crawl'
  | 'tower_defense'
  | 'deck_builder'
  | 'island_survival'
  | 'pvp_arena';

export const DICE_WINDOW_SESSION_KEY = 'science_5_2_dice_window_session';
export const DICE_WINDOW_RESULT_KEY = 'science_5_2_dice_window_last_submission';

export interface DiceWindowSessionPayload {
  sessionId: string;
  gameType: SelectedStrategyGame;
  googleScriptUrl: string;
  accessCode: string;
  presetId: string;
  className: string;
  studentNumber: string;
  studentName: string;
  examConfig: ExamConfig;
}

export function saveDiceWindowSession(payload: DiceWindowSessionPayload): void {
  try {
    localStorage.setItem(DICE_WINDOW_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function loadDiceWindowSession(): DiceWindowSessionPayload | null {
  try {
    const raw = localStorage.getItem(DICE_WINDOW_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DiceWindowSessionPayload>;
    if (!parsed.className || !parsed.studentName) return null;
    return {
      sessionId: parsed.sessionId || `SID-${Date.now()}`,
      gameType:
        parsed.gameType === 'dungeon_crawl' ||
        parsed.gameType === 'tower_defense' ||
        parsed.gameType === 'deck_builder' ||
        parsed.gameType === 'island_survival' ||
        parsed.gameType === 'pvp_arena'
          ? parsed.gameType
          : 'dice_board',
      googleScriptUrl: parsed.googleScriptUrl || '',
      accessCode: parsed.accessCode || '',
      presetId: parsed.presetId || 'personalized_20',
      className: parsed.className,
      studentNumber: parsed.studentNumber || '1',
      studentName: parsed.studentName,
      examConfig: parsed.examConfig!,
    };
  } catch {
    return null;
  }
}

interface StandaloneDiceGameWindowProps {
  onSubmitted: (submission: Submission) => void;
}

export function StandaloneDiceGameWindow({ onSubmitted }: StandaloneDiceGameWindowProps) {
  const session = useMemo(() => loadDiceWindowSession(), []);
  const [currentSetIndex, setCurrentSetIndex] = useState(0);
  const [currentDifficulty, setCurrentDifficulty] = useState<DifficultyMode>(
    session?.examConfig.initialDifficulty ?? 'mixed'
  );
  const [pendingRetryIds, setPendingRetryIds] = useState<string[]>([]);
  const [masteredIds, setMasteredIds] = useState<string[]>([]);
  const [responses, setResponses] = useState<Record<string, string | number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<Submission | null>(null);
  const [diceSummary, setDiceSummary] = useState<DiceBoardCompletionPayload | null>(null);
  const [dungeonSummary, setDungeonSummary] = useState<DungeonCompletionPayload | null>(null);
  const [tdSummary, setTdSummary] = useState<TdCompletionPayload | null>(null);
  const [deckSummary, setDeckSummary] = useState<DeckbuilderCompletionPayload | null>(null);
  const [islandSummary, setIslandSummary] = useState<IslandSurvivalCompletionPayload | null>(null);
  const [pvpSummary, setPvpSummary] = useState<PvpCompletionPayload | null>(null);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; caption: string } | null>(null);

  const startedAtMsRef = useRef<number>(Date.now());
  const startedAtIsoRef = useRef<string>(new Date().toISOString());
  const pasteCountRef = useRef<number>(0);

  if (!session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
        <h2 className="font-arcade text-2xl text-amber-300">게임 세션을 찾을 수 없습니다</h2>
        <p className="mt-2 text-sm text-slate-300">
          원래 시험 입장 화면에서 학반·번호·이름을 입력한 뒤 게임을 시작해 주세요.
        </p>
        <button
          type="button"
          onClick={() => {
            if (window.opener) window.close();
            else window.location.href = `${window.location.origin}${window.location.pathname}`;
          }}
          className="mt-5 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-black text-slate-950"
        >
          창 닫기
        </button>
      </div>
    );
  }

  const selectedPreset = getPresetById(session.presetId);
  const studentCode = formatStudentCode(session.className, session.studentNumber);

  const activeSetResult = useMemo(
    () =>
      getAdaptiveSetQuestions({
        presetId: selectedPreset.id,
        studentCode,
        setIndex: currentSetIndex,
        questionsPerSet: session.examConfig.questionsPerSet,
        difficultyMode: currentDifficulty,
        retryQuestionIds: session.examConfig.smartWrongRetry ? pendingRetryIds : [],
        excludeMasteredIds: masteredIds,
      }),
    [
      selectedPreset.id,
      studentCode,
      currentSetIndex,
      session.examConfig.questionsPerSet,
      session.examConfig.smartWrongRetry,
      currentDifficulty,
      pendingRetryIds,
      masteredIds,
    ]
  );

  const questions = activeSetResult.questions;
  const retryIds = activeSetResult.retryIds;

  const finalizeSubmission = async (gameSummary: NonNullable<Submission['gameSummary']>) => {
    setSubmitting(true);
    setErrorMessage('');

    const graded = gradeSubmission(questions, responses, {
      autoGradeDescriptive: session.examConfig.autoGradeDescriptive,
    });
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtMsRef.current) / 1000));
    const promptByQuestionId: Record<string, string> = {};
    for (const q of questions) promptByQuestionId[q.id] = q.prompt;

    const integrity = evaluateSubmissionIntegrity({
      startedAtIso: startedAtIsoRef.current,
      durationSeconds,
      tabSwitchCount: 0,
      totalAwaySeconds: 0,
      pasteAttemptCount: pasteCountRef.current,
      answers: graded.answers,
      promptByQuestionId,
    });

    const submission: Submission = {
      submissionId: `SUB-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      submittedAt: new Date().toLocaleString('ko-KR'),
      className: session.className,
      studentNumber: session.studentNumber,
      studentName: session.studentName,
      studentCode,
      ...graded,
      integrity,
      gameSummary,
      setInfo: {
        setNumber: currentSetIndex + 1,
        totalSets: session.examConfig.totalSets,
        questionsPerSet: session.examConfig.questionsPerSet,
        difficultyMode: currentDifficulty,
        retryQuestionCount: retryIds.length,
      },
      record: null,
      source: session.googleScriptUrl ? 'sheets' : 'local',
    };

    const result = await submitExamToSheets(session.googleScriptUrl, submission);
    setSubmitting(false);

    const finalSubmission: Submission = {
      ...submission,
      submissionId: result.submissionId || submission.submissionId,
      submittedAt: result.submittedAt || submission.submittedAt,
    };

    onSubmitted(finalSubmission);
    setSubmittedRecord(finalSubmission);
    try {
      localStorage.setItem(DICE_WINDOW_RESULT_KEY, JSON.stringify(finalSubmission));
    } catch {
      // ignore
    }
    if (!result.ok && result.error) {
      setErrorMessage(result.error);
    }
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

    setMasteredIds((prev) => Array.from(new Set([...prev, ...correctInSet])));
    setPendingRetryIds((prev) =>
      session.examConfig.smartWrongRetry
        ? Array.from(
            new Set([...wrongInSet, ...prev.filter((id) => !correctInSet.includes(id))])
          )
        : []
    );
    if (session.examConfig.adaptiveDifficulty) {
      setCurrentDifficulty(
        computeNextSetDifficulty(currentDifficulty, submittedRecord.percentage).next
      );
    }
    setCurrentSetIndex((prev) => prev + 1);
    setResponses({});
    setSubmittedRecord(null);
    setDiceSummary(null);
    setDungeonSummary(null);
    setTdSummary(null);
    setDeckSummary(null);
    setIslandSummary(null);
    setPvpSummary(null);
    setErrorMessage('');
    startedAtMsRef.current = Date.now();
    startedAtIsoRef.current = new Date().toISOString();
    pasteCountRef.current = 0;
  };

  const handleCloseWindow = () => {
    if (window.opener) window.close();
    else window.location.href = `${window.location.origin}${window.location.pathname}`;
  };

  if (submittedRecord && diceSummary) {
    return (
      <DiceBoardCompletionView
        submission={submittedRecord}
        summary={diceSummary}
        questions={questions}
        examConfig={session.examConfig}
        currentSetIndex={currentSetIndex}
        currentDifficulty={currentDifficulty}
        retryIds={retryIds}
        googleScriptUrl={session.googleScriptUrl}
        accessCode={session.accessCode}
        errorMessage={errorMessage}
        onStartNextSet={
          currentSetIndex + 1 < session.examConfig.totalSets ? handleStartNextSet : undefined
        }
        onRestart={handleCloseWindow}
      />
    );
  }

  if (submittedRecord && dungeonSummary) {
    return (
      <DungeonCompletionView
        submission={submittedRecord}
        summary={dungeonSummary}
        questions={questions}
        examConfig={session.examConfig}
        currentSetIndex={currentSetIndex}
        currentDifficulty={currentDifficulty}
        retryIds={retryIds}
        googleScriptUrl={session.googleScriptUrl}
        accessCode={session.accessCode}
        errorMessage={errorMessage}
        onStartNextSet={
          currentSetIndex + 1 < session.examConfig.totalSets ? handleStartNextSet : undefined
        }
        onRestart={handleCloseWindow}
      />
    );
  }

  if (submittedRecord && tdSummary) {
    return (
      <TowerDefenseCompletionView
        submission={submittedRecord}
        summary={tdSummary}
        questions={questions}
        examConfig={session.examConfig}
        currentSetIndex={currentSetIndex}
        currentDifficulty={currentDifficulty}
        retryIds={retryIds}
        googleScriptUrl={session.googleScriptUrl}
        accessCode={session.accessCode}
        errorMessage={errorMessage}
        onStartNextSet={
          currentSetIndex + 1 < session.examConfig.totalSets ? handleStartNextSet : undefined
        }
        onRestart={handleCloseWindow}
      />
    );
  }

  if (submittedRecord && deckSummary) {
    return (
      <DeckbuilderCompletionView
        submission={submittedRecord}
        summary={deckSummary}
        questions={questions}
        examConfig={session.examConfig}
        currentSetIndex={currentSetIndex}
        currentDifficulty={currentDifficulty}
        retryIds={retryIds}
        googleScriptUrl={session.googleScriptUrl}
        accessCode={session.accessCode}
        errorMessage={errorMessage}
        onStartNextSet={
          currentSetIndex + 1 < session.examConfig.totalSets ? handleStartNextSet : undefined
        }
        onRestart={handleCloseWindow}
      />
    );
  }

  if (submittedRecord && islandSummary) {
    return (
      <IslandSurvivalCompletionView
        submission={submittedRecord}
        summary={islandSummary}
        questions={questions}
        examConfig={session.examConfig}
        currentSetIndex={currentSetIndex}
        currentDifficulty={currentDifficulty}
        retryIds={retryIds}
        googleScriptUrl={session.googleScriptUrl}
        accessCode={session.accessCode}
        errorMessage={errorMessage}
        onStartNextSet={
          currentSetIndex + 1 < session.examConfig.totalSets ? handleStartNextSet : undefined
        }
        onRestart={handleCloseWindow}
      />
    );
  }

  if (submittedRecord && pvpSummary) {
    return (
      <PvpCompletionView
        submission={submittedRecord}
        summary={pvpSummary}
        questions={questions}
        examConfig={session.examConfig}
        currentSetIndex={currentSetIndex}
        currentDifficulty={currentDifficulty}
        retryIds={retryIds}
        googleScriptUrl={session.googleScriptUrl}
        accessCode={session.accessCode}
        errorMessage={errorMessage}
        onStartNextSet={
          currentSetIndex + 1 < session.examConfig.totalSets ? handleStartNextSet : undefined
        }
        onRestart={handleCloseWindow}
      />
    );
  }

  const sharedProps = {
    googleScriptUrl: session.googleScriptUrl,
    accessCode: session.accessCode,
    className: session.className,
    studentNumber: session.studentNumber,
    studentName: session.studentName,
    presetTitle: selectedPreset.title,
    questions,
    examConfig: session.examConfig,
    currentSetIndex,
    currentDifficulty,
    retryQuestionIds: retryIds,
    responses,
    setResponses,
    submitting,
    onBlockedPaste: (e: React.ClipboardEvent) => {
      e.preventDefault();
      pasteCountRef.current += 1;
    },
    onZoomImage: setZoomedImage,
  };

  return (
    <>
      {session.gameType === 'pvp_arena' ? (
        <PvpBattleArena
          key={`win-pvp-${currentSetIndex}-${currentDifficulty}`}
          {...sharedProps}
          onComplete={(summary) => {
            setPvpSummary(summary);
            void finalizeSubmission({
              rp: summary.score,
              maxCombo: summary.maxStreak,
              bossesDefeated: summary.wins,
              themeId: 'pvp_arena',
              rankGrade: summary.rankGrade,
              focusRate: summary.focusRate,
            });
          }}
        />
      ) : session.gameType === 'island_survival' ? (
        <IslandSurvivalGame
          key={`win-island-${currentSetIndex}-${currentDifficulty}`}
          {...sharedProps}
          onComplete={(summary) => {
            setIslandSummary(summary);
            void finalizeSubmission({
              rp: summary.score,
              maxCombo: summary.maxStreak,
              bossesDefeated: summary.daysSurvived,
              themeId: 'island_survival',
              rankGrade: summary.rankGrade,
              focusRate: summary.focusRate,
            });
          }}
        />
      ) : session.gameType === 'deck_builder' ? (
        <DeckbuilderGame
          key={`win-deck-${currentSetIndex}-${currentDifficulty}`}
          {...sharedProps}
          onComplete={(summary) => {
            setDeckSummary(summary);
            void finalizeSubmission({
              rp: summary.score,
              maxCombo: summary.maxStreak,
              bossesDefeated: summary.bossesDefeated,
              themeId: 'deck_builder',
              rankGrade: summary.rankGrade,
              focusRate: summary.focusRate,
            });
          }}
        />
      ) : session.gameType === 'tower_defense' ? (
        <TowerDefenseGame
          key={`win-td-${currentSetIndex}-${currentDifficulty}`}
          {...sharedProps}
          onComplete={(summary) => {
            setTdSummary(summary);
            void finalizeSubmission({
              rp: summary.score,
              maxCombo: summary.maxStreak,
              bossesDefeated: summary.bossesDefeated,
              themeId: 'tower_defense',
              rankGrade: summary.rankGrade,
              focusRate: summary.focusRate,
            });
          }}
        />
      ) : session.gameType === 'dungeon_crawl' ? (
        <DungeonCrawlerGame
          key={`win-dun-${currentSetIndex}-${currentDifficulty}`}
          {...sharedProps}
          onComplete={(summary) => {
            setDungeonSummary(summary);
            void finalizeSubmission({
              rp: summary.score,
              maxCombo: summary.maxStreak,
              bossesDefeated: summary.bossesDefeated,
              themeId: 'dungeon_crawl',
              rankGrade: summary.rankGrade,
              focusRate: summary.focusRate,
            });
          }}
        />
      ) : (
        <DiceBoardGame
          key={`win-dice-${currentSetIndex}-${currentDifficulty}`}
          {...sharedProps}
          onComplete={(summary) => {
            setDiceSummary(summary);
            void finalizeSubmission({
              rp: summary.totalAssets,
              maxCombo: summary.maxStreak,
              bossesDefeated: summary.bossVisits,
              themeId: 'dice_board',
              rankGrade: summary.rankGrade,
              focusRate: summary.focusRate,
            });
          }}
        />
      )}

      {zoomedImage && (
        <div
          onClick={() => setZoomedImage(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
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
      )}
    </>
  );
}
