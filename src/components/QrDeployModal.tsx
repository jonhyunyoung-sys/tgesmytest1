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
} from 'lucide-react';
import { questionBank } from '../data/assessmentBank';

const CLASS_OPTIONS = Array.from({ length: 10 }, (_, i) => `5-${i + 1}`);

interface QrDeployModalProps {
  onClose: () => void;
}

export function QrDeployModal({ onClose }: QrDeployModalProps) {
  const [presetId, setPresetId] = useState<string>('personalized_20');
  const [fixedClass, setFixedClass] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [fullscreenMode, setFullscreenMode] = useState(false);

  const selectedPreset = useMemo(
    () => questionBank.presets.find((p) => p.id === presetId) ?? questionBank.presets[0],
    [presetId]
  );

  const deployUrl = useMemo(() => {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const url = new URL(baseUrl);
    url.searchParams.set('exam', selectedPreset.id);
    if (fixedClass) {
      url.searchParams.set('class', fixedClass);
    }
    return url.toString();
  }, [selectedPreset.id, fixedClass]);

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
    link.download = `과학평가_QR_${selectedPreset.id}${clsSuffix}.png`;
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
        {fixedClass && (
          <span className="mt-2 rounded-full bg-blue-100 px-4 py-1 text-base font-bold text-blue-800">
            {fixedClass.replace('-', '학년 ')}반 전용
          </span>
        )}

        {qrDataUrl && (
          <img
            src={qrDataUrl}
            alt="시험지 배포 QR 코드"
            className="my-6 h-80 w-80 rounded-2xl border-4 border-slate-900 p-2 shadow-md sm:h-96 sm:w-96"
          />
        )}

        <p className="text-base font-semibold text-slate-700">
          태블릿 카메라로 QR 코드를 스캔한 뒤 학반·번호를 선택하고 이름을 입력해 주세요.
        </p>
        <p className="mt-2 max-w-xl break-all font-mono text-xs text-slate-400">{deployUrl}</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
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

          {/* 2. 학반 사전 고정 (선택) */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              2. 학반 고정 여부 (선택 사항)
            </label>
            <select
              value={fixedClass}
              onChange={(e) => setFixedClass(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">전체 학반 공용 (학생이 드롭다운에서 학반 선택)</option>
              {CLASS_OPTIONS.map((cls) => (
                <option key={cls} value={cls}>
                  {cls.replace('-', '학년 ')}반 전용 QR (학반 자동 고정)
                </option>
              ))}
            </select>
          </div>

          {/* 3. 생성된 QR 코드 */}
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
            <p className="mt-1 max-w-md break-all font-mono text-[11px] text-slate-500">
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
            ※ 학생이 이 QR 코드로 접속하면 선생님이 선택한 시험지로 자동 고정되며, 학생은 학반과
            번호를 드롭다운으로 고르고 이름만 입력해 바로 시험을 시작합니다.
          </p>
        </div>
      </div>
    </div>
  );
}
