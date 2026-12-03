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

export function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [draft, setDraft] = useState<TeacherSettings>(settings);
  const [showPin, setShowPin] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [newDashboardPw, setNewDashboardPw] = useState('');
  const [pwNotice, setPwNotice] = useState('');

  const handleTestAiConnection = async () => {
    setTestingApi(true);
    setApiTestResult(null);
    const res = await testAiApiConnection(draft);
    setTestingApi(false);
    setApiTestResult(res);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newDashboardPw.trim().length > 0) {
      await updateTeacherPassword(newDashboardPw.trim());
    }
    onSave(draft);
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

        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          {/* Google Sheets (방식 1) */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Database className="h-4 w-4 text-emerald-600" />
              <span>1. Google Sheets 연동 (방식 1)</span>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Google Apps Script 웹 앱 URL
              </label>
              <input
                type="url"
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
                  value={draft.teacherPin}
                  onChange={(e) => setDraft({ ...draft, teacherPin: e.target.value })}
                  placeholder="예: 5200"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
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
                정확히 일치해야 합니다. (기본 코드를 그대로 배포했다면 <code>5200</code>을
                입력하세요.)
              </p>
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
              <input
                type="password"
                value={newDashboardPw}
                onChange={(e) => setNewDashboardPw(e.target.value)}
                placeholder="변경하지 않으려면 비워 두세요"
                className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              {pwNotice && <p className="mt-1 text-xs text-emerald-700">{pwNotice}</p>}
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
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                    <strong>Antigravity / 커스텀 OpenAI 호환 엔드포인트</strong>: 로컬
                    Antigravity·OpenAI 호환 프록시(예: <code>http://localhost:8045/v1</code>)나
                    OpenRouter·게이트웨이 주소를 입력해 연동합니다. 별도 프록시가 없다면 위의{' '}
                    <strong>Google Gemini API</strong> 또는 대시보드의{' '}
                    <strong>프롬프트 복사 → Antigravity/Gemini 붙여넣기</strong>를 이용하세요.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        API Base URL (OpenAI 호환 /v1 주소)
                      </label>
                      <input
                        type="url"
                        value={draft.customApiBaseUrl}
                        onChange={(e) => setDraft({ ...draft, customApiBaseUrl: e.target.value })}
                        placeholder="http://localhost:8045/v1 또는 https://openrouter.ai/api/v1"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        API Key (선택 · 인증 없는 로컬 프록시는 비워 두세요)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type={showApiKey ? 'text' : 'password'}
                          value={draft.customApiKey}
                          onChange={(e) => setDraft({ ...draft, customApiKey: e.target.value })}
                          placeholder="필요 시 Bearer 키 입력"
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
                        모델 이름
                      </label>
                      <input
                        type="text"
                        value={draft.customModel}
                        onChange={(e) => setDraft({ ...draft, customModel: e.target.value })}
                        placeholder="예: gemini-2.5-pro, gemini-2.5-flash"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      />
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

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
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
