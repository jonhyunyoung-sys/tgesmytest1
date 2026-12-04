import { useEffect, useMemo, useState } from 'react';
import { GraduationCap, Shield, FlaskConical } from 'lucide-react';
import { QrDeployModal } from './components/QrDeployModal';
import { SettingsModal } from './components/SettingsModal';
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
import type { Submission, TeacherSettings } from './types';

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
    return {
      exam: params.get('exam') || 'personalized_20',
      className: params.get('class') || undefined,
      accessCode: params.get('code') || undefined,
      accessToken: params.get('t') || undefined,
      lockedExamMode,
      lockedGameTheme,
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#teacher') setMode('teacher');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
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

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-blue-600" />
            <span className="text-sm font-bold text-slate-900">5-2 과학 교과 평가</span>
            <span className="hidden rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline">
              아이스크림 1~3단원
            </span>
          </div>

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
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'student'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              학생 응시
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('teacher');
                window.history.replaceState(
                  null,
                  '',
                  `${window.location.pathname}${window.location.search}#teacher`
                );
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'teacher'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              교사 대시보드
            </button>
          </div>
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
            initialAccessCode={qrParams.accessCode}
            initialAccessToken={qrParams.accessToken}
            expectedAccessCode={settings.examAccessCode}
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
