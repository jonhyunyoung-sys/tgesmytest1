import { useEffect, useMemo, useRef, useState } from 'react';
import { GraduationCap, Shield, FlaskConical } from 'lucide-react';
import { QrDeployModal } from './components/QrDeployModal';
import { SettingsModal } from './components/SettingsModal';
import {
  DICE_WINDOW_RESULT_KEY,
  StandaloneDiceGameWindow,
  type SelectedStrategyGame,
} from './components/StandaloneDiceGameWindow';
import { StudentExamView } from './components/StudentExamView';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TeacherLoginGate } from './components/TeacherLoginGate';
import { loadLocalSubmissions } from './lib/sheetsApi';
import { loadTeacherSettings, saveTeacherSettings } from './lib/settingsStorage';
import {
  isTeacherSessionAuthenticated,
  setTeacherSessionAuthenticated,
} from './lib/teacherAuth';
import type { ExamPlayMode, GameThemeId } from './lib/gamificationEngine';
import {
  DEFAULT_EXAM_CONFIG,
  type DifficultyMode,
  type ExamConfig,
  type Submission,
  type TeacherSettings,
} from './types';

export function App() {
  const [mode, setMode] = useState<'student' | 'teacher'>(() =>
    window.location.hash === '#teacher' ? 'teacher' : 'student'
  );
  const [teacherAuthed, setTeacherAuthed] = useState<boolean>(() =>
    isTeacherSessionAuthenticated()
  );
  const [settings, setSettings] = useState<TeacherSettings>(() => loadTeacherSettings());
  const [submissions, setSubmissions] = useState<Submission[]>(() => loadLocalSubmissions());
  const [showSettings, setShowSettings] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const logoTapRef = useRef<{ count: number; lastTap: number }>({ count: 0, lastTap: 0 });

  const openTeacherMode = () => {
    setMode('teacher');
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#teacher`
    );
  };

  const handleSecretLogoTap = () => {
    if (mode === 'teacher') return;
    const now = Date.now();
    if (now - logoTapRef.current.lastTap > 1800) {
      logoTapRef.current = { count: 1, lastTap: now };
      return;
    }
    const nextCount = logoTapRef.current.count + 1;
    logoTapRef.current = { count: nextCount, lastTap: now };
    if (nextCount >= 5) {
      logoTapRef.current = { count: 0, lastTap: 0 };
      openTeacherMode();
    }
  };

  const qrParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const rawMode = params.get('mode');
    const lockedExamMode: ExamPlayMode | undefined =
      rawMode === 'game' || rawMode === 'standard' ? rawMode : undefined;
    const rawTheme = params.get('theme');
    const lockedGameTheme: GameThemeId | undefined =
      rawTheme === 'rhythm' ||
      rawTheme === 'jump' ||
      rawTheme === 'tower' ||
      rawTheme === 'rocket'
        ? rawTheme
        : undefined;

    const parseBool = (key: string, fallback: boolean): boolean => {
      const v = params.get(key);
      if (v === '1' || v === 'true') return true;
      if (v === '0' || v === 'false') return false;
      return fallback;
    };
    const rawSets = Number(params.get('sets'));
    const rawQps = Number(params.get('qps'));
    const rawDiff = params.get('diff');
    const initialDifficulty: DifficultyMode =
      rawDiff === 'low' || rawDiff === '하'
        ? '하'
        : rawDiff === 'mid' || rawDiff === '중'
          ? '중'
          : rawDiff === 'high' || rawDiff === '상'
            ? '상'
            : DEFAULT_EXAM_CONFIG.initialDifficulty;

    const hasLockedExamConfig =
      params.has('sets') ||
      params.has('qps') ||
      params.has('diff') ||
      params.has('score') ||
      params.has('exp');

    const examConfig: ExamConfig = {
      totalSets:
        Number.isFinite(rawSets) && rawSets >= 1 && rawSets <= 5
          ? Math.round(rawSets)
          : DEFAULT_EXAM_CONFIG.totalSets,
      questionsPerSet:
        Number.isFinite(rawQps) && rawQps >= 5 && rawQps <= 30
          ? Math.round(rawQps)
          : DEFAULT_EXAM_CONFIG.questionsPerSet,
      initialDifficulty,
      adaptiveDifficulty: parseBool('adapt', DEFAULT_EXAM_CONFIG.adaptiveDifficulty),
      smartWrongRetry: parseBool('retry', DEFAULT_EXAM_CONFIG.smartWrongRetry),
      showScoreToStudent: parseBool('score', DEFAULT_EXAM_CONFIG.showScoreToStudent),
      showWrongExplanations: parseBool('exp', DEFAULT_EXAM_CONFIG.showWrongExplanations),
      autoGradeDescriptive: parseBool('auto', DEFAULT_EXAM_CONFIG.autoGradeDescriptive),
    };

    const rawGame = params.get('game');
    const lockedStrategyGame: SelectedStrategyGame | undefined =
      rawGame === 'dice_board' ||
      rawGame === 'dungeon_crawl' ||
      rawGame === 'tower_defense' ||
      rawGame === 'deck_builder' ||
      rawGame === 'island_survival' ||
      rawGame === 'pvp_arena'
        ? rawGame
        : undefined;

    return {
      isGameWindow: params.get('gamewin') === '1',
      exam: params.get('exam') || 'personalized_20',
      className: params.get('class') || undefined,
      accessCode: params.get('code') || undefined,
      accessToken: params.get('t') || undefined,
      lockedExamMode,
      lockedGameTheme,
      lockedStrategyGame,
      examConfig,
      hasLockedExamConfig,
    };
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === DICE_WINDOW_RESULT_KEY && e.newValue) {
        try {
          const sub = JSON.parse(e.newValue) as Submission;
          if (sub?.submissionId) {
            setSubmissions((prev) => [sub, ...prev.filter((s) => s.submissionId !== sub.submissionId)]);
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setMode(window.location.hash === '#teacher' ? 'teacher' : 'student');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'T' || e.key === 't')) {
        e.preventDefault();
        openTeacherMode();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleSaveSettings = (next: TeacherSettings) => {
    setSettings(next);
    saveTeacherSettings(next);
  };

  const handleStudentSubmitted = (sub: Submission) => {
    setSubmissions((prev) => [sub, ...prev.filter((s) => s.submissionId !== sub.submissionId)]);
  };

  const handleTeacherAuthenticated = () => {
    setTeacherAuthed(true);
  };

  const handleLockDashboard = () => {
    setTeacherSessionAuthenticated(false);
    setTeacherAuthed(false);
    setShowSettings(false);
    setShowQrModal(false);
    setMode('student');
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  };

  if (qrParams.isGameWindow) {
    return <StandaloneDiceGameWindow onSubmitted={handleStudentSubmitted} />;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div
            onClick={handleSecretLogoTap}
            className="flex select-none items-center gap-2"
          >
            <FlaskConical className="h-5 w-5 text-blue-600" />
            <span className="text-sm font-bold text-slate-900">5-2 과학 교과 평가</span>
            <span className="hidden rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline">
              아이스크림 1~3단원
            </span>
          </div>

          {mode === 'teacher' && (
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('student');
                  window.history.replaceState(
                    null,
                    '',
                    window.location.pathname + window.location.search
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:text-slate-900"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                학생 응시 화면
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-2xs">
                <Shield className="h-3.5 w-3.5" />
                교사 대시보드
              </span>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {mode === 'student' ? (
          <StudentExamView
            googleScriptUrl={settings.googleScriptUrl}
            presetId={qrParams.exam}
            lockedClassName={qrParams.className}
            lockedExamMode={qrParams.lockedExamMode}
            lockedGameTheme={qrParams.lockedGameTheme}
            lockedStrategyGame={qrParams.lockedStrategyGame}
            initialExamConfig={qrParams.examConfig}
            lockedExamConfig={qrParams.hasLockedExamConfig}
            initialAccessCode={qrParams.accessCode}
            initialAccessToken={qrParams.accessToken}
            expectedAccessCode={settings.examAccessCode}
            onSecretLogoTap={handleSecretLogoTap}
            onSubmitted={handleStudentSubmitted}
          />
        ) : !teacherAuthed ? (
          <TeacherLoginGate
            onAuthenticated={handleTeacherAuthenticated}
            onCancel={() => {
              setMode('student');
              window.history.replaceState(
                null,
                '',
                window.location.pathname + window.location.search
              );
            }}
          />
        ) : (
          <TeacherDashboard
            submissions={submissions}
            setSubmissions={setSubmissions}
            settings={settings}
            onOpenSettings={() => setShowSettings(true)}
            onOpenQrDeploy={() => setShowQrModal(true)}
            onLockDashboard={handleLockDashboard}
          />
        )}
      </main>

      {showSettings && teacherAuthed && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showQrModal && teacherAuthed && (
        <QrDeployModal
          settings={settings}
          onSaveSettings={handleSaveSettings}
          onClose={() => setShowQrModal(false)}
        />
      )}
    </div>
  );
}

export default App;
