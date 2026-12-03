import { useState } from 'react';
import {
  X,
  Save,
  ShieldCheck,
  KeyRound,
  FileText,
  Database,
  RotateCcw,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  Loader2,
} from 'lucide-react';
import {
  CHATBOT_INSTRUCTIONS_RAW,
  CHATBOT_KNOWLEDGE_FILES,
  CHATBOT_KNOWLEDGE_SUMMARY_RAW,
} from '../data/chatbotKnowledge';
import { testAiApiConnection } from '../lib/recordGenerator';
import { fetchSubmissionsFromSheets } from '../lib/sheetsApi';
import {
  resetTeacherPasswordToDefault,
  updateTeacherPassword,
} from '../lib/teacherAuth';
import type { AiProvider, TeacherSettings } from '../types';

interface SettingsModalProps {
  settings: TeacherSettings;
  onSave: (next: TeacherSettings) => void;
  onClose: () => void;
}

const AGY_MODEL_OPTIONS = [
  { id: 'agy', label: 'AGY 기본 설정 모델 자동 사용 (추천)' },
  { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' },
  { id: 'gemini-4-neon-medium', label: 'Gemini 4 Neon (Medium · 빠름)' },
  { id: 'gemini-4-neon-low', label: 'Gemini 4 Neon (Low · 초고속)' },
  { id: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)' },
  { id: 'gemini-4-carbon-medium', label: 'Gemini 4 Carbon (Medium)' },
  { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)' },
  { id: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen (Medium)' },
  { id: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)' },
  { id: 'claude-sonnet-5-5-high', label: 'Claude Sonnet 5.5 (High)' },
  { id: 'claude-opus-5-5-medium', label: 'Claude Opus 5.5 (Medium)' },
  { id: 'claude-opus-5-5-high', label: 'Claude Opus 5.5 (High)' },
];

const AGY_MODEL_ID_SET = new Set(AGY_MODEL_OPTIONS.map((m) => m.id));

export function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [draft, setDraft] = useState<TeacherSettings>(settings);
  const [customModelManual, setCustomModelManual] = useState<boolean>(
    () => Boolean(settings.customModel) && !AGY_MODEL_ID_SET.has(settings.customModel)
  );
  const [showPin, setShowPin] = useState(true);
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingSheet, setTestingSheet] = useState(false);
  const [sheetTestResult, setSheetTestResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [testingApi, setTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [newDashboardPw, setNewDashboardPw] = useState('');
  const [pwNotice, setPwNotice] = useState('');

  const buildCleanedDraft = (): TeacherSettings => ({
    ...draft,
    googleScriptUrl: draft.googleScriptUrl.trim(),
    teacherPin: draft.teacherPin.trim(),
    examAccessCode: draft.examAccessCode.trim(),
    geminiApiKey: draft.geminiApiKey.trim(),
    customApiBaseUrl: draft.customApiBaseUrl.trim(),
    customApiKey: draft.customApiKey.trim(),
    customModel: draft.customModel.trim(),
    openaiApiKey: draft.openaiApiKey.trim(),
  });

  const handleTestSheetConnection = async () => {
    const cleaned = buildCleanedDraft();
    setDraft(cleaned);
    onSave(cleaned);
    setTestingSheet(true);
    setSheetTestResult(null);
    const res = await fetchSubmissionsFromSheets(cleaned.googleScriptUrl, cleaned.teacherPin);
    setTestingSheet(false);
    if (res.ok) {
      setSheetTestResult({
        ok: true,
        message: `Google Sheets 연결 성공! (비밀번호 [${cleaned.teacherPin}] 저장 완료 · 현재 응시자 ${res.submissions?.length ?? 0}명)`,
      });
    } else {
      setSheetTestResult({
        ok: false,
        message: `${res.error || '연결 실패'} (현재 저장·전송한 비밀번호: [${cleaned.teacherPin || '비어 있음'}] — Apps Script Code.gs 상단의 TEACHER_PIN이 따옴표 포함 '${cleaned.teacherPin}'인지, 수정 후 '배포 관리 → 새 버전' 배포를 했는지 확인하세요.)`,
      });
    }
  };

  const handleTestAiConnection = async () => {
    const cleaned = buildCleanedDraft();
    setDraft(cleaned);
    setTestingApi(true);
    setApiTestResult(null);
    const res = await testAiApiConnection(cleaned);
    setTestingApi(false);
    setApiTestResult(res);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = buildCleanedDraft();
    if (newDashboardPw.trim().length > 0) {
      await updateTeacherPassword(newDashboardPw.trim());
    }
    onSave(cleaned);
    onClose();
  };

  const handleResetDashboardPw = () => {
    resetTeacherPasswordToDefault();
    setNewDashboardPw('');
    setPwNotice('교사 대시보드 비밀번호가 초기값으로 복원되었습니다.');
  };

  const handleResetChatbotDefaults = () => {
    setDraft((prev) => ({
      ...prev,
      chatbotInstructions: CHATBOT_INSTRUCTIONS_RAW,
      chatbotKnowledge: CHATBOT_KNOWLEDGE_SUMMARY_RAW,
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <h2 className="text-lg font-bold text-slate-900">연동 및 평어 생성 설정</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate autoComplete="off" className="space-y-6 p-6">
          {/* Google Sheets (방식 1) */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-800">
                <Database className="h-4 w-4 text-emerald-600" />
                <span>1. Google Sheets 연동 (방식 1)</span>
              </div>
              <button
                type="button"
                disabled={testingSheet}
                onClick={handleTestSheetConnection}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                {testingSheet ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                {testingSheet ? '연결 확인 중...' : '시트 연결 확인 & 즉시 저장'}
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Google Apps Script 웹 앱 URL
              </label>
              <input
                type="text"
                autoComplete="off"
                value={draft.googleScriptUrl}
                onChange={(e) => setDraft({ ...draft, googleScriptUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-500">
                비워두면 브라우저 로컬 테스트 모드로 동작합니다. 배포 방법은{' '}
                <code>google-apps-script/SETUP.md</code>를 참고하세요.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Google Sheets 교사 비밀번호 (Apps Script Code.gs의 TEACHER_PIN)
              </label>
              <div className="flex max-w-xs items-center gap-1.5">
                <input
                  type={showPin ? 'text' : 'password'}
                  name="sheets_teacher_pin_custom"
                  autoComplete="new-password"
                  value={draft.teacherPin}
                  onChange={(e) => {
                    setDraft({ ...draft, teacherPin: e.target.value });
                    setSheetTestResult(null);
                  }}
                  placeholder="예: 5200"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="rounded-lg border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                  title={showPin ? '숨기기' : '비밀번호 보기'}
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                ※ Apps Script 편집기 <code>Code.gs</code> 상단의 <code>TEACHER_PIN</code> 값과
                정확히 일치해야 합니다. 입력 후 오른쪽 위{' '}
                <strong>시트 연결 확인 & 즉시 저장</strong> 버튼을 누르면 바로 검증·저장됩니다.
              </p>
              {sheetTestResult && (
                <p
                  className={`mt-2 rounded-lg px-3 py-2 text-xs leading-relaxed ${
                    sheetTestResult.ok
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {sheetTestResult.message}
                </p>
              )}
            </div>
          </section>

          {/* 교사 대시보드 접속 비밀번호 변경 */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-800">
                <Lock className="h-4 w-4 text-slate-700" />
                <span>교사 대시보드 접속 비밀번호 변경 (선택)</span>
              </div>
              <button
                type="button"
                onClick={handleResetDashboardPw}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                초기 비밀번호 복원
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                새 비밀번호 (변경할 때만 입력 · 현재 브라우저에 SHA-256 해시로 보관)
              </label>
              <div className="flex max-w-md flex-wrap items-center gap-2">
                <input
                  type="password"
                  name="dashboard_new_password_custom"
                  autoComplete="new-password"
                  value={newDashboardPw}
                  onChange={(e) => {
                    setNewDashboardPw(e.target.value);
                    setPwNotice('');
                  }}
                  placeholder="변경하지 않으려면 비워 두세요"
                  className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newDashboardPw.trim()}
                  onClick={async () => {
                    const nextPw = newDashboardPw.trim();
                    if (!nextPw) return;
                    await updateTeacherPassword(nextPw);
                    setNewDashboardPw('');
                    setPwNotice('교사 대시보드 접속 비밀번호가 즉시 변경·저장되었습니다.');
                  }}
                  className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-40"
                >
                  즉시 변경
                </button>
              </div>
              {pwNotice && <p className="mt-1 text-xs font-medium text-emerald-700">{pwNotice}</p>}
            </div>
          </section>

          {/* 분량 및 묶음 복사 기준 (2026 기재요령 + 챗봇 지침 [6], [8]) */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <KeyRound className="h-4 w-4 text-blue-600" />
              <span>2. 분량 목표 · 묶음 크기 · API 설정 (방식 C)</span>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-emerald-700">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              실명은 외부 AI 프롬프트/API에 절대 전송되지 않으며 학년-반-번호 코드(예: 5-2-13)만
              사용됩니다.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  목표 문장 수
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={draft.targetSentences}
                  onChange={(e) =>
                    setDraft({ ...draft, targetSentences: Number(e.target.value) || 3 })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  목표 바이트 (2026기준)
                </label>
                <input
                  type="number"
                  min={300}
                  max={3000}
                  step={50}
                  value={draft.targetMaxBytes}
                  onChange={(e) =>
                    setDraft({ ...draft, targetMaxBytes: Number(e.target.value) || 900 })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  챗봇 묶음 복사 인원 (권장 3~5명)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={draft.batchSize}
                  onChange={(e) =>
                    setDraft({ ...draft, batchSize: Number(e.target.value) || 4 })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  AI API 공급자 선택 (키 미입력 시 프롬프트 복사 사용)
                </span>
                <button
                  type="button"
                  disabled={testingApi}
                  onClick={handleTestAiConnection}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                >
                  {testingApi ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  {testingApi ? '연결 확인 중...' : 'API 연결 테스트'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'gemini', label: 'Google Gemini API' },
                    { id: 'antigravity_custom', label: 'Antigravity · 커스텀' },
                    { id: 'openai', label: 'OpenAI API' },
                  ] as Array<{ id: AiProvider; label: string }>
                ).map((item) => {
                  const active = draft.aiProvider === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setDraft({ ...draft, aiProvider: item.id });
                        setApiTestResult(null);
                      }}
                      className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                          : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {draft.aiProvider === 'gemini' && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Google Gemini API Key (브라우저 로컬 저장)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={draft.geminiApiKey}
                        onChange={(e) => setDraft({ ...draft, geminiApiKey: e.target.value })}
                        placeholder="AIza... (Google AI Studio 발급)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((v) => !v)}
                        className="rounded-lg border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-100"
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Google AI Studio(<code>aistudio.google.com</code>)에서 무료 티어 API 키를
                      발급받아 바로 연동할 수 있습니다.
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Gemini 모델
                    </label>
                    <select
                      value={draft.geminiModel}
                      onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      <option value="gemini-2.5-flash">
                        gemini-2.5-flash (빠름 · 무료/저비용 추천)
                      </option>
                      <option value="gemini-2.5-pro">gemini-2.5-pro (고품질 · 정밀 서술)</option>
                      <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (초고속)</option>
                      <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                    </select>
                  </div>
                </div>
              )}

              {draft.aiProvider === 'antigravity_custom' && (
                <div className="space-y-3 pt-1">
                  <p className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-[11px] leading-relaxed text-blue-900">
                    <strong>Antigravity (AGY CLI) 로컬 연동 방법 (API 키 불필요)</strong>: 내 PC의{' '}
                    <code>science-5-2-exam\AGY_연동서버_실행.bat</code> 파일을 더블클릭해 켜 둔
                    상태에서 아래 주소(<code>http://localhost:8045/v1</code>)와 모델(
                    <code>agy</code>) 그대로 <strong>API 연결 테스트</strong>를 누르세요!
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        API Base URL (AGY 로컬 브리지 또는 OpenAI 호환 /v1 주소)
                      </label>
                      <input
                        type="text"
                        autoComplete="off"
                        value={draft.customApiBaseUrl}
                        onChange={(e) => setDraft({ ...draft, customApiBaseUrl: e.target.value })}
                        placeholder="http://localhost:8045/v1"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        API Key (AGY 로컬 연동 시 비워 두세요)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type={showApiKey ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={draft.customApiKey}
                          onChange={(e) => setDraft({ ...draft, customApiKey: e.target.value })}
                          placeholder="AGY 로컬 연동은 비워 두기"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKey((v) => !v)}
                          className="rounded-lg border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-100"
                        >
                          {showApiKey ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        모델 선택 (AGY 모델 목록)
                      </label>
                      <select
                        value={customModelManual ? '__custom__' : AGY_MODEL_ID_SET.has(draft.customModel) ? draft.customModel : 'agy'}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__custom__') {
                            setCustomModelManual(true);
                          } else {
                            setCustomModelManual(false);
                            setDraft({ ...draft, customModel: val });
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      >
                        {AGY_MODEL_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                        <option value="__custom__">기타 모델 ID 직접 입력...</option>
                      </select>
                      {customModelManual && (
                        <input
                          type="text"
                          value={draft.customModel}
                          onChange={(e) => setDraft({ ...draft, customModel: e.target.value })}
                          placeholder="모델 ID를 직접 입력하세요"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                        />
                      )}
                    </div>
                  </div>
                </div>
              )}

              {draft.aiProvider === 'openai' && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      OpenAI API Key (선택 · 브라우저 로컬 저장)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={draft.openaiApiKey}
                        onChange={(e) => setDraft({ ...draft, openaiApiKey: e.target.value })}
                        placeholder="sk-... (미입력 시 프롬프트 복사 사용)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((v) => !v)}
                        className="rounded-lg border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-100"
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">모델</label>
                    <select
                      value={draft.openaiModel}
                      onChange={(e) => setDraft({ ...draft, openaiModel: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    >
                      <option value="gpt-4o-mini">gpt-4o-mini (빠름 · 저비용 추천)</option>
                      <option value="gpt-4o">gpt-4o (고품질)</option>
                      <option value="gpt-4.1-mini">gpt-4.1-mini</option>
                      <option value="gpt-4.1">gpt-4.1</option>
                    </select>
                  </div>
                </div>
              )}

              {apiTestResult && (
                <p
                  className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                    apiTestResult.ok
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {apiTestResult.message}
                </p>
              )}
            </div>
          </section>

          {/* 기존 ChatGPT 챗봇 지침 & 지식 */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-800">
                <FileText className="h-4 w-4 text-violet-600" />
                <span>3. 기존 ChatGPT 챗봇 지침 & 지식 연동 완료</span>
              </div>
              <button
                type="button"
                onClick={handleResetChatbotDefaults}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                원본 지침·지식 복원
              </button>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
              <p className="mb-1 flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                프로젝트에 연결된 지식 백업 파일 ({CHATBOT_KNOWLEDGE_FILES.length}개)
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-emerald-800">
                {CHATBOT_KNOWLEDGE_FILES.map((file) => (
                  <li key={file}>{file}</li>
                ))}
              </ul>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                챗봇 지침 (data/gpt-chatbot/instructions.md 자동 반영)
              </label>
              <textarea
                rows={5}
                value={draft.chatbotInstructions}
                onChange={(e) => setDraft({ ...draft, chatbotInstructions: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                2026 초등 기재요령 핵심 지식 (data/gpt-chatbot/knowledge_science_summary.md 자동
                반영)
              </label>
              <textarea
                rows={4}
                value={draft.chatbotKnowledge}
                onChange={(e) => setDraft({ ...draft, chatbotKnowledge: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed focus:border-blue-500 focus:outline-none"
              />
            </div>
          </section>

          <div className="sticky bottom-0 z-10 -mx-6 -mb-6 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-6 py-4 backdrop-blur-xs">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Save className="h-4 w-4" />
              설정 저장
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
