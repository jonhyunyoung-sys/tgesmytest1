import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  X,
  QrCode,
  Copy,
  Check,
  Download,
  Maximize2,
  Minimize2,
  ExternalLink,
  KeyRound,
  RefreshCw,
  CloudUpload,
  Gamepad2,
  ClipboardList,
} from 'lucide-react';
import { questionBank } from '../data/assessmentBank';
import {
  computeQrAccessToken,
  DEFAULT_EXAM_ACCESS_CODE,
  generateRandomAccessCode,
  normalizeAccessCode,
} from '../lib/accessCode';
import type { ExamPlayMode } from '../lib/gamificationEngine';
import type { SelectedStrategyGame } from './StandaloneDiceGameWindow';
import { setAccessCodeInSheets } from '../lib/sheetsApi';
import { getDifficultyLabel } from '../lib/personalizedExam';
import {
  DEFAULT_EXAM_CONFIG,
  type DifficultyMode,
  type ExamConfig,
  type TeacherSettings,
} from '../types';

const CLASS_OPTIONS = Array.from({ length: 10 }, (_, i) => `5-${i + 1}`);
const SET_COUNT_OPTIONS = [1, 2, 3, 4, 5];
const QPS_OPTIONS = [5, 10, 15, 20, 25, 30];
const DIFF_OPTIONS: { value: DifficultyMode; label: string }[] = [
  { value: 'mixed', label: '균형 혼합' },
  { value: '하', label: '기초(하)' },
  { value: '중', label: '기본(중)' },
  { value: '상', label: '심화(상)' },
];

function diffToParam(d: DifficultyMode): string {
  if (d === '하') return 'low';
  if (d === '중') return 'mid';
  if (d === '상') return 'high';
  return 'mixed';
}

function loadSavedDeployConfig(): ExamConfig {
  try {
    const raw = localStorage.getItem('science_5_2_last_deploy_config');
    if (!raw) return DEFAULT_EXAM_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ExamConfig>;
    return {
      totalSets:
        typeof parsed.totalSets === 'number' && parsed.totalSets >= 1 && parsed.totalSets <= 5
          ? parsed.totalSets
          : DEFAULT_EXAM_CONFIG.totalSets,
      questionsPerSet:
        typeof parsed.questionsPerSet === 'number' &&
        parsed.questionsPerSet >= 5 &&
        parsed.questionsPerSet <= 30
          ? parsed.questionsPerSet
          : DEFAULT_EXAM_CONFIG.questionsPerSet,
      initialDifficulty:
        parsed.initialDifficulty === '하' ||
        parsed.initialDifficulty === '중' ||
        parsed.initialDifficulty === '상' ||
        parsed.initialDifficulty === 'mixed'
          ? parsed.initialDifficulty
          : DEFAULT_EXAM_CONFIG.initialDifficulty,
      adaptiveDifficulty: parsed.adaptiveDifficulty ?? DEFAULT_EXAM_CONFIG.adaptiveDifficulty,
      smartWrongRetry: parsed.smartWrongRetry ?? DEFAULT_EXAM_CONFIG.smartWrongRetry,
      showScoreToStudent: parsed.showScoreToStudent ?? DEFAULT_EXAM_CONFIG.showScoreToStudent,
      showWrongExplanations:
        parsed.showWrongExplanations ?? DEFAULT_EXAM_CONFIG.showWrongExplanations,
      autoGradeDescriptive:
        parsed.autoGradeDescriptive ?? DEFAULT_EXAM_CONFIG.autoGradeDescriptive,
    };
  } catch {
    return DEFAULT_EXAM_CONFIG;
  }
}

interface QrDeployModalProps {
  settings: TeacherSettings;
  onSaveSettings: (next: TeacherSettings) => void;
  onClose: () => void;
}

export function QrDeployModal({ settings, onSaveSettings, onClose }: QrDeployModalProps) {
  const [presetId, setPresetId] = useState<string>('personalized_20');
  const [fixedClass, setFixedClass] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('science_5_2_last_deploy_class');
      return saved && CLASS_OPTIONS.includes(saved) ? saved : '5-1';
    } catch {
      return '5-1';
    }
  });
  const [playMode, setPlayMode] = useState<ExamPlayMode>(() => {
    try {
      const saved = localStorage.getItem('science_5_2_last_deploy_mode');
      return saved === 'standard' || saved === 'game' ? saved : 'game';
    } catch {
      return 'game';
    }
  });
  const [examConfig, setExamConfig] = useState<ExamConfig>(() => loadSavedDeployConfig());
  const [strategyGameChoice, setStrategyGameChoice] = useState<
    'student_choice' | SelectedStrategyGame
  >('student_choice');
  const [accessCode, setAccessCode] = useState<string>(
    settings.examAccessCode || DEFAULT_EXAM_ACCESS_CODE
  );
  const [embedCodeInQr, setEmbedCodeInQr] = useState<boolean>(true);
  const [syncingCode, setSyncingCode] = useState<boolean>(false);
  const [codeSyncMsg, setCodeSyncMsg] = useState<{
    type: 'ok' | 'warn';
    text: string;
  } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [fullscreenMode, setFullscreenMode] = useState(false);

  const normalizedCode = useMemo(
    () => normalizeAccessCode(accessCode) || DEFAULT_EXAM_ACCESS_CODE,
    [accessCode]
  );

  const selectedPreset = useMemo(
    () => questionBank.presets.find((p) => p.id === presetId) ?? questionBank.presets[0],
    [presetId]
  );

  const deployUrl = useMemo(() => {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const url = new URL(baseUrl);
    url.searchParams.set('exam', selectedPreset.id);
    url.searchParams.set('mode', playMode);
    if (playMode === 'game' && strategyGameChoice !== 'student_choice') {
      url.searchParams.set('game', strategyGameChoice);
    }
    if (fixedClass) {
      url.searchParams.set('class', fixedClass);
    }
    url.searchParams.set('sets', String(examConfig.totalSets));
    url.searchParams.set('qps', String(examConfig.questionsPerSet));
    url.searchParams.set('diff', diffToParam(examConfig.initialDifficulty));
    url.searchParams.set('adapt', examConfig.adaptiveDifficulty ? '1' : '0');
    url.searchParams.set('retry', examConfig.smartWrongRetry ? '1' : '0');
    url.searchParams.set('score', examConfig.showScoreToStudent ? '1' : '0');
    url.searchParams.set('exp', examConfig.showWrongExplanations ? '1' : '0');
    url.searchParams.set('auto', examConfig.autoGradeDescriptive ? '1' : '0');
    if (embedCodeInQr && normalizedCode) {
      url.searchParams.set('code', normalizedCode);
      url.searchParams.set('t', computeQrAccessToken(selectedPreset.id, normalizedCode));
    }
    return url.toString();
  }, [
    selectedPreset.id,
    playMode,
    strategyGameChoice,
    fixedClass,
    examConfig,
    embedCodeInQr,
    normalizedCode,
  ]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(deployUrl, {
      width: 512,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [deployUrl]);

  const handleSelectClass = (cls: string) => {
    setFixedClass(cls);
    try {
      localStorage.setItem('science_5_2_last_deploy_class', cls);
    } catch {
      // ignore storage errors
    }
  };

  const handleSelectPlayMode = (nextMode: ExamPlayMode) => {
    setPlayMode(nextMode);
    try {
      localStorage.setItem('science_5_2_last_deploy_mode', nextMode);
    } catch {
      // ignore storage errors
    }
  };

  const updateExamConfig = (patch: Partial<ExamConfig>) => {
    setExamConfig((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('science_5_2_last_deploy_config', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleGenerateRandomCode = () => {
    const nextCode = generateRandomAccessCode();
    setAccessCode(nextCode);
    setCodeSyncMsg(null);
    onSaveSettings({ ...settings, examAccessCode: nextCode });
  };

  const handleApplyAccessCodeToSheet = async () => {
    const clean = normalizeAccessCode(accessCode);
    if (clean.length < 3) {
      setCodeSyncMsg({
        type: 'warn',
        text: '입장 코드는 3자리 이상 입력해 주세요. (예: 5201)',
      });
      return;
    }

    setAccessCode(clean);
    onSaveSettings({ ...settings, examAccessCode: clean });

    if (!settings.googleScriptUrl.trim()) {
      setCodeSyncMsg({
        type: 'ok',
        text: `입장 코드 [${clean}]가 QR 링크에 반영되었습니다.`,
      });
      return;
    }

    setSyncingCode(true);
    setCodeSyncMsg(null);
    const res = await setAccessCodeInSheets(
      settings.googleScriptUrl,
      settings.teacherPin,
      clean
    );
    setSyncingCode(false);

    if (res.ok) {
      setCodeSyncMsg({
        type: 'ok',
        text: `Google 시트 '설정' 탭에 입장 코드 [${clean}] 적용 완료! 이제 모든 학생 기기에서 이 코드로 검증됩니다.`,
      });
    } else if (res.unsupported) {
      setCodeSyncMsg({
        type: 'warn',
        text: `QR 링크에는 [${clean}]가 자동 포함되었습니다. (구글 시트 실시간 잠금은 Apps Script Code.gs를 새 버전으로 배포하면 활성화됩니다.)`,
      });
    } else {
      setCodeSyncMsg({
        type: 'warn',
        text: res.error || '시트 적용 중 오류가 발생했습니다. 설정에서 교사 PIN을 확인해 주세요.',
      });
    }
  };

  const handleCopyLink = async () => {
    await navigator.clipboard.writeText(deployUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    const clsSuffix = fixedClass ? `_${fixedClass}` : '_전체학반';
    const modeSuffix = playMode === 'game' ? '_게임모드' : '_일반모드';
    link.download = `과학평가_QR_${selectedPreset.id}${clsSuffix}${modeSuffix}_코드${normalizedCode}.png`;
    link.click();
  };

  if (fullscreenMode) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white p-6 text-center">
        <button
          type="button"
          onClick={() => setFullscreenMode(false)}
          className="fixed top-5 right-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <Minimize2 className="h-4 w-4" />
          크게 보기 닫기
        </button>

        <p className="text-sm font-bold text-blue-600">5학년 2학기 과학 교과 평가 (1~3단원)</p>
        <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
          {selectedPreset.title}
        </h2>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {fixedClass && (
            <span className="rounded-full bg-blue-100 px-4 py-1 text-base font-bold text-blue-800">
              {fixedClass.replace('-', '학년 ')}반 전용
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1 text-base font-extrabold ${
              playMode === 'game'
                ? 'bg-amber-100 text-amber-900'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {playMode === 'game' ? (
              <>
                <Gamepad2 className="h-4 w-4" />
                게이미피케이션 집중 모드
              </>
            ) : (
              <>
                <ClipboardList className="h-4 w-4" />
                일반 평가 모드
              </>
            )}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-4 py-1 text-base font-extrabold text-indigo-900">
            {examConfig.totalSets}세트 × {examConfig.questionsPerSet}문항 · {getDifficultyLabel(examConfig.initialDifficulty)}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-4 py-1 text-base font-extrabold text-emerald-900">
            <KeyRound className="h-4 w-4" />
            입장 코드: {normalizedCode}
          </span>
        </div>

        {qrDataUrl && (
          <img
            src={qrDataUrl}
            alt="시험지 배포 QR 코드"
            className="my-5 h-76 w-76 rounded-2xl border-4 border-slate-900 p-2 shadow-md sm:h-96 sm:w-96"
          />
        )}

        <p className="text-base font-semibold text-slate-700">
          {embedCodeInQr
            ? '태블릿 카메라로 QR 코드를 스캔하면 학년반과 입장 코드가 자동 입력됩니다. 출석번호와 이름만 입력해 시작하세요.'
            : `QR 코드를 스캔한 뒤 입장 코드(${normalizedCode})와 출석번호·이름을 입력하고 시험을 시작하세요.`}
        </p>
        <p className="mt-2 max-w-xl break-all font-mono text-xs text-slate-400">{deployUrl}</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">시험지 선택 및 QR 코드 배포</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* 1. 시험지 선택 */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              1. 학생에게 배포할 시험지 선택
            </label>
            <select
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
            >
              {questionBank.presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">{selectedPreset.description}</p>
          </div>

          {/* 2. 배포 학년반 선택 (필수 · 학생 화면 자동 고정) */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              2. 배포할 학년반 선택 (학생은 출석번호·이름만 입력)
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {CLASS_OPTIONS.map((cls) => {
                const active = fixedClass === cls;
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => handleSelectClass(cls)}
                    className={`rounded-xl border py-2 text-xs font-bold transition ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50'
                    }`}
                  >
                    {cls.replace('-', '학년 ')}반
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              선택한 <strong>{fixedClass.replace('-', '학년 ')}반</strong>이 QR 코드에 고정되어,
              학생은 학년반을 고를 필요 없이 <strong>출석번호와 이름만</strong> 입력하면 됩니다.
            </p>
          </div>

          {/* 2-B. 응시 모드 선택 (게이미피케이션 / 일반) */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              3. 학생 응시 모드 선택
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleSelectPlayMode('game')}
                className={`flex items-start gap-2.5 rounded-xl border-2 p-3 text-left transition ${
                  playMode === 'game'
                    ? 'border-amber-500 bg-amber-50/70 shadow-2xs'
                    : 'border-slate-200 bg-white hover:border-amber-300'
                }`}
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                  <Gamepad2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    게이미피케이션 집중 모드
                    <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] text-white">
                      추천
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                    사이언스 마블 주사위 보드게임(새 창 실행) · 문제 풀이로 주사위·골드·레어 아이템 획득 · 오답 시 저주/페널티!
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectPlayMode('standard')}
                className={`flex items-start gap-2.5 rounded-xl border-2 p-3 text-left transition ${
                  playMode === 'standard'
                    ? 'border-blue-600 bg-blue-50/70 shadow-2xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <ClipboardList className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">일반 평가 모드</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
                    전체 문항을 한 화면에서 자유롭게 검토한 뒤 일괄 제출하는 기본 시험지
                  </p>
                </div>
              </button>
            </div>

            {playMode === 'game' && (
              <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs">
                <p className="mb-2 text-[11px] font-extrabold text-amber-950">
                  전략 게임 선택 (새 창 실행 · 느린 템포 집중 학습)
                </p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setStrategyGameChoice('student_choice')}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${
                      strategyGameChoice === 'student_choice'
                        ? 'border-amber-500 bg-amber-500 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-amber-50'
                    }`}
                  >
                    학생 자유 (6종)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrategyGameChoice('dice_board')}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${
                      strategyGameChoice === 'dice_board'
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-indigo-50'
                    }`}
                  >
                    사이언스 마블
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrategyGameChoice('dungeon_crawl')}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${
                      strategyGameChoice === 'dungeon_crawl'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-rose-50'
                    }`}
                  >
                    사이언스 던전
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrategyGameChoice('tower_defense')}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${
                      strategyGameChoice === 'tower_defense'
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-teal-50'
                    }`}
                  >
                    사이언스 디펜스
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrategyGameChoice('deck_builder')}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${
                      strategyGameChoice === 'deck_builder'
                        ? 'border-violet-600 bg-violet-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-violet-50'
                    }`}
                  >
                    사이언스 덱빌더
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrategyGameChoice('island_survival')}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${
                      strategyGameChoice === 'island_survival'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    무인도 생존
                  </button>
                  <button
                    type="button"
                    onClick={() => setStrategyGameChoice('pvp_arena')}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition ${
                      strategyGameChoice === 'pvp_arena'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-rose-50'
                    }`}
                  >
                    사이언스 대전 (1:1)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3-B. 출제 세트 / 세트당 문항 수 / 난이도 / 스마트 평가 옵션 */}
          <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/45 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-indigo-950">
                4. 세트·문항 수 & 스마트 평가 설정
              </label>
              <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-black text-white">
                총 {examConfig.totalSets}세트 × {examConfig.questionsPerSet}문항 ={' '}
                {examConfig.totalSets * examConfig.questionsPerSet}문항
              </span>
            </div>

            {/* 세트 수 선택 */}
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-slate-700">세트 수 선택</p>
              <div className="grid grid-cols-5 gap-1.5">
                {SET_COUNT_OPTIONS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => updateExamConfig({ totalSets: cnt })}
                    className={`rounded-lg border py-1.5 text-xs font-bold transition ${
                      examConfig.totalSets === cnt
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    {cnt}세트
                  </button>
                ))}
              </div>
            </div>

            {/* 세트당 문항 수 선택 */}
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-slate-700">세트당 문항 수 선택</p>
              <div className="grid grid-cols-6 gap-1.5">
                {QPS_OPTIONS.map((qps) => (
                  <button
                    key={qps}
                    type="button"
                    onClick={() => updateExamConfig({ questionsPerSet: qps })}
                    className={`rounded-lg border py-1.5 text-xs font-bold transition ${
                      examConfig.questionsPerSet === qps
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    {qps}문항
                  </button>
                ))}
              </div>
            </div>

            {/* 시작 난이도 선택 */}
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-slate-700">1세트 시작 난이도</p>
              <div className="grid grid-cols-4 gap-1.5">
                {DIFF_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateExamConfig({ initialDifficulty: opt.value })}
                    className={`rounded-lg border py-1.5 text-xs font-bold transition ${
                      examConfig.initialDifficulty === opt.value
                        ? 'border-violet-600 bg-violet-600 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-violet-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 스마트 기능 5종 토글 */}
            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={examConfig.showScoreToStudent}
                  onChange={(e) => updateExamConfig({ showScoreToStudent: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-indigo-400 text-indigo-600"
                />
                <span>
                  <strong className="block text-slate-900">학생 최종 점수 공개</strong>
                  <span className="text-[10px] text-slate-500">제출 후 100점 환산 점수·성취수준 표시</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={examConfig.showWrongExplanations}
                  onChange={(e) => updateExamConfig({ showWrongExplanations: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-indigo-400 text-indigo-600"
                />
                <span>
                  <strong className="block text-slate-900">틀린 문제 해설 표시</strong>
                  <span className="text-[10px] text-slate-500">오답 노트 및 핵심 과학 원리 해설 제공</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={examConfig.smartWrongRetry}
                  onChange={(e) => updateExamConfig({ smartWrongRetry: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-indigo-400 text-indigo-600"
                />
                <span>
                  <strong className="block text-slate-900">틀린 문제 다음 세트 재출제</strong>
                  <span className="text-[10px] text-slate-500">오답 문항을 다음 세트에 스마트 복습 포함</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                <input
                  type="checkbox"
                  checked={examConfig.adaptiveDifficulty}
                  onChange={(e) => updateExamConfig({ adaptiveDifficulty: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-indigo-400 text-indigo-600"
                />
                <span>
                  <strong className="block text-slate-900">점수별 다음 세트 난이도 조절</strong>
                  <span className="text-[10px] text-slate-500">80점↑ 상승 · 50점↓ 기초 자동 맞춤</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs sm:col-span-2">
                <input
                  type="checkbox"
                  checked={examConfig.autoGradeDescriptive}
                  onChange={(e) => updateExamConfig({ autoGradeDescriptive: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-emerald-600"
                />
                <span>
                  <strong className="block text-emerald-950">서술형 키워드 중심 자동 채점</strong>
                  <span className="text-[10px] text-emerald-800">
                    과학 핵심 키워드·동의어 포함 비율로 부분 점수까지 즉시 자동 채점 (교사 대시보드에서 언제든 수정 가능)
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* 5. 수업 입장 코드 설정 (QR 자동 포함) */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="mb-2 flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
                5. 수업 입장 코드 설정 (외부 무단 접속 차단)
              </label>
              <button
                type="button"
                onClick={handleGenerateRandomCode}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
              >
                <RefreshCw className="h-3 w-3" />
                랜덤 4자리
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={accessCode}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase().slice(0, 12);
                  setAccessCode(val);
                  setCodeSyncMsg(null);
                  if (val.trim()) {
                    onSaveSettings({ ...settings, examAccessCode: val.trim() });
                  }
                }}
                placeholder="예: 5201"
                className="min-w-[140px] flex-1 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 font-mono text-base font-bold tracking-widest text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={syncingCode}
                onClick={handleApplyAccessCodeToSheet}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                {syncingCode ? '시트 적용 중...' : '구글 시트에 코드 적용'}
              </button>
            </div>

            <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-medium text-emerald-900">
              <input
                type="checkbox"
                checked={embedCodeInQr}
                onChange={(e) => setEmbedCodeInQr(e.target.checked)}
                className="h-4 w-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
              />
              <span>
                QR 코드에 입장 코드 자동 입력 포함 (학생은 스캔만으로 코드 확인 자동 통과)
              </span>
            </label>

            {codeSyncMsg && (
              <p
                className={`mt-2 rounded-lg px-3 py-2 text-[11px] leading-relaxed ${
                  codeSyncMsg.type === 'ok'
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {codeSyncMsg.text}
              </p>
            )}
          </div>

          {/* 4. 생성된 QR 코드 */}
          <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="시험지 배포 QR 코드"
                className="h-56 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
              />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center rounded-xl bg-slate-200 text-xs text-slate-500">
                QR 생성 중...
              </div>
            )}

            <p className="mt-3 text-xs font-semibold text-slate-800">{selectedPreset.title}</p>
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
              <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-bold text-blue-800">
                {fixedClass.replace('-', '학년 ')}반 전용
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold ${
                  playMode === 'game'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {playMode === 'game'
                  ? strategyGameChoice === 'student_choice'
                    ? '전략 게임 (6종 자유 선택)'
                    : strategyGameChoice === 'pvp_arena'
                      ? '사이언스 대전 (1:1 학생 PvP)'
                      : strategyGameChoice === 'island_survival'
                      ? '무인도 과학 생존 (서바이벌 타이쿤)'
                      : strategyGameChoice === 'deck_builder'
                        ? '사이언스 덱빌더 (로그라이크 카드)'
                        : strategyGameChoice === 'tower_defense'
                          ? '사이언스 디펜스 (타워 디펜스)'
                          : strategyGameChoice === 'dungeon_crawl'
                            ? '사이언스 던전 (던전크롤 RPG)'
                            : '사이언스 마블 (주사위 게임)'
                  : '일반 평가 모드'}
              </span>
              <span className="rounded-full bg-indigo-100 px-3 py-0.5 text-xs font-bold text-indigo-800">
                {examConfig.totalSets}세트 × {examConfig.questionsPerSet}문항
              </span>
              <span className="rounded-full bg-violet-100 px-3 py-0.5 text-xs font-bold text-violet-800">
                {getDifficultyLabel(examConfig.initialDifficulty)}
                {examConfig.adaptiveDifficulty && examConfig.totalSets > 1 ? ' · 자동조절' : ''}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-800">
                <KeyRound className="h-3 w-3" />
                입장 코드: {normalizedCode} {embedCodeInQr ? '(QR 자동 포함)' : '(직접 입력)'}
              </span>
            </div>
            <p className="mt-1.5 max-w-md break-all font-mono text-[11px] text-slate-500">
              {deployUrl}
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setFullscreenMode(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                TV/칠판 크게 보기
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? '링크 복사됨' : '링크 복사'}
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Download className="h-3.5 w-3.5" />
                QR 이미지 저장
              </button>

              <a
                href={deployUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                미리보기
              </a>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            ※ QR 코드에 <strong>{fixedClass.replace('-', '학년 ')}반</strong>과 입장 코드가 함께
            포함되어, 학생은 QR 스캔 후 <strong>출석번호와 이름만 입력</strong>하면 바로 시험을
            시작합니다. 수업이 끝나면 입장 코드를 바꾸고 <strong>구글 시트에 코드 적용</strong>을
            눌러 재접속을 차단할 수 있습니다.
          </p>
        </div>
      </div>
    </div>
  );
}
