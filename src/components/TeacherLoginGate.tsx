import { useState } from 'react';
import { Lock, ShieldCheck, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { setTeacherSessionAuthenticated, verifyTeacherPassword } from '../lib/teacherAuth';

interface TeacherLoginGateProps {
  onAuthenticated: (enteredPassword: string) => void;
  onCancel: () => void;
}

export function TeacherLoginGate({ onAuthenticated, onCancel }: TeacherLoginGateProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('교사 비밀번호를 입력해 주세요.');
      return;
    }
    setChecking(true);
    setError('');
    const ok = await verifyTeacherPassword(password);
    setChecking(false);

    if (!ok) {
      setError('비밀번호가 올바르지 않습니다. 다시 확인해 주세요.');
      return;
    }

    setTeacherSessionAuthenticated(true);
    onAuthenticated(password);
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">교사 대시보드 로그인</h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            학생 평가 결과 보호와 시험지 QR 배포를 위해 교사 비밀번호를 입력해 주세요.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              교사 비밀번호
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                placeholder="비밀번호를 입력하세요"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                aria-label="비밀번호 표시 전환"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={checking}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {checking ? '확인 중...' : '교사 대시보드 들어가기'}
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-xl border border-slate-200 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            학생 응시 화면으로 돌아가기
          </button>
        </form>
      </div>
    </div>
  );
}
