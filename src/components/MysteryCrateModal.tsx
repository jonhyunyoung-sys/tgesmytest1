import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { SupplyCrateOption } from '../lib/idleLabEngine';
import { gameSound } from '../lib/soundEffects';

interface MysteryCrateModalProps {
  stageLabel: string;
  choices: SupplyCrateOption[];
  onClaim: (selected: SupplyCrateOption) => void;
}

export function MysteryCrateModal({ stageLabel, choices, onClaim }: MysteryCrateModalProps) {
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);

  const handlePick = (idx: number) => {
    if (pickedIndex !== null) return;
    setPickedIndex(idx);
    gameSound.playCrateReveal(choices[idx].rarity);
  };

  const pickedOption = pickedIndex !== null ? choices[pickedIndex] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md">
      <div className="animate-game-pop relative w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-gradient-to-b from-indigo-950 via-slate-900 to-slate-950 p-6 text-center text-white shadow-[0_0_60px_rgba(251,191,36,0.35)]">
        {/* Background Sunburst */}
        <div
          className="animate-sunburst pointer-events-none absolute -top-24 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full opacity-20"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(251,191,36,0.7) 0deg 14deg, transparent 14deg 30deg)',
          }}
        />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-400/15 px-3.5 py-1 text-xs font-black text-amber-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>{stageLabel} · 과학 보급 상자 도착!</span>
          </div>

          <h3 className="font-arcade mt-2.5 text-2xl tracking-wide text-white sm:text-3xl">
            {pickedOption ? `${pickedOption.title} 획득!` : '보급 상자 1개를 선택하세요!'}
          </h3>
          <p className="mt-1 text-xs text-slate-300 sm:text-sm">
            {pickedOption
              ? pickedOption.subtitle
              : '3개의 미스터리 보급 상자 중 하나를 열어 코인·아이템·오버드라이브를 받으세요.'}
          </p>

          {/* 3 Interactive Mystery Crates */}
          <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
            {choices.map((opt, idx) => {
              const isPicked = pickedIndex === idx;
              const isRevealed = pickedIndex !== null;
              const rarityStyle =
                opt.rarity === 'legendary'
                  ? 'border-amber-300 bg-gradient-to-b from-amber-500/30 to-orange-600/30 text-amber-200 shadow-[0_0_28px_rgba(251,191,36,0.45)]'
                  : opt.rarity === 'rare'
                    ? 'border-cyan-300 bg-gradient-to-b from-cyan-500/25 to-blue-600/25 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.3)]'
                    : 'border-emerald-300/70 bg-gradient-to-b from-emerald-500/20 to-teal-600/20 text-emerald-100';

              return (
                <button
                  key={opt.id + idx}
                  type="button"
                  disabled={isRevealed}
                  onClick={() => handlePick(idx)}
                  className={`arcade-btn-3d group relative flex flex-col items-center justify-center rounded-2xl border-2 border-b-4 p-4 transition-all ${
                    !isRevealed
                      ? 'border-amber-300/50 border-b-amber-700 bg-white/10 hover:-translate-y-1.5 hover:border-amber-300 hover:bg-amber-400/20 hover:shadow-[0_0_25px_rgba(251,191,36,0.35)]'
                      : isPicked
                        ? `${rarityStyle} scale-105`
                        : 'border-white/15 bg-white/5 opacity-55'
                  }`}
                >
                  {!isRevealed ? (
                    <>
                      <img
                        src={idx === 1 ? 'images/kenney/crate_gold.png' : 'images/kenney/crate_mystery.png'}
                        alt="미스터리 보급 상자"
                        className="animate-arcade-bob h-20 w-20 object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)] transition group-hover:scale-110 sm:h-24 sm:w-24"
                      />
                      <span className="font-arcade mt-3 text-sm text-amber-200 sm:text-base">
                        보급 #{idx + 1}
                      </span>
                      <span className="mt-0.5 text-[11px] font-bold text-slate-300">
                        탭해서 열기
                      </span>
                    </>
                  ) : (
                    <div className="animate-game-pop flex flex-col items-center">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                          opt.rarity === 'legendary'
                            ? 'bg-amber-400 text-slate-950'
                            : opt.rarity === 'rare'
                              ? 'bg-cyan-400 text-slate-950'
                              : 'bg-emerald-400 text-slate-950'
                        }`}
                      >
                        {opt.rarityLabel}
                      </span>
                      <img
                        src={opt.iconImage}
                        alt={opt.title}
                        className="my-2.5 h-16 w-16 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)] sm:h-20 sm:w-20"
                      />
                      <p className="font-arcade text-sm leading-tight text-white sm:text-base">
                        {opt.title}
                      </p>
                      <p className="mt-1 text-[11px] leading-snug font-bold opacity-90">
                        {opt.subtitle}
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {pickedOption && (
            <button
              type="button"
              onClick={() => onClaim(pickedOption)}
              className="arcade-btn-3d font-arcade mt-6 inline-flex items-center justify-center gap-2 rounded-2xl border-b-4 border-amber-700 bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 px-8 py-3.5 text-lg text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.5)] hover:brightness-110"
            >
              <img
                src="images/kenney/coin_gold.png"
                alt=""
                className="h-6 w-6 object-contain"
              />
              <span>보상 받고 다음 스테이지로!</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
