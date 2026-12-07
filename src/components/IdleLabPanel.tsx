import { ArrowUpCircle, CheckCircle2, Sparkles, X } from 'lucide-react';
import {
  getCritChance,
  getIdleRpPerSecond,
  getLabEvolutionTier,
  getLossReductionRatio,
  getTotalUpgradeLevels,
  getUpgradeCost,
  IDLE_UPGRADES,
  LAB_EVOLUTION_TIERS,
  type IdleLabState,
  type IdleUpgradeId,
} from '../lib/idleLabEngine';

interface IdleLabWorkshopModalProps {
  idleState: IdleLabState;
  combo: number;
  onBuyUpgrade: (upgradeId: IdleUpgradeId) => void;
  onClose: () => void;
}

export function IdleLabWorkshopModal({
  idleState,
  combo,
  onBuyUpgrade,
  onClose,
}: IdleLabWorkshopModalProps) {
  const currentTier = getLabEvolutionTier(idleState.upgrades);
  const totalLevels = getTotalUpgradeLevels(idleState.upgrades);
  const nextTier = LAB_EVOLUTION_TIERS.find((t) => t.level === currentTier.level + 1) ?? null;
  const rpPerSec = getIdleRpPerSecond(idleState, combo);
  const critPct = Math.round(getCritChance(idleState.upgrades) * 100);
  const lossRedPct = Math.round(getLossReductionRatio(idleState.upgrades) * 100);
  const overdriveActive = Date.now() < idleState.overdriveUntil;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="animate-game-pop relative flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-cyan-400/50 bg-slate-900/95 text-white shadow-[0_0_50px_rgba(34,211,238,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Kenney Sci-Fi Glass Corner Accent Overlay */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage: 'url(images/kenney/panel_glass_corners.png)',
            backgroundSize: '100% 100%',
          }}
        />

        {/* Header */}
        <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-gradient-to-r from-indigo-950/90 via-slate-900/90 to-cyan-950/90 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-300/60 bg-slate-950/80 p-1.5 shadow-lg">
              <img
                src={currentTier.medalImage}
                alt={currentTier.name}
                className="h-11 w-11 object-contain drop-shadow-[0_2px_6px_rgba(251,191,36,0.5)]"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full bg-gradient-to-r px-2.5 py-0.5 text-[11px] font-black text-white shadow-xs ${currentTier.badgeColor}`}
                >
                  {currentTier.name}
                </span>
                <span className="rounded-full bg-cyan-400/20 px-2 py-0.5 text-[11px] font-extrabold text-cyan-200">
                  자동 연구 ×{currentTier.idleMultiplier.toFixed(2)}
                </span>
              </div>
              <h3 className="font-arcade mt-0.5 text-lg tracking-wide text-white sm:text-xl">
                과학 연구실 업그레이드 공방
              </h3>
              <p className="text-xs text-slate-300">
                탐구 코인으로 장비를 강화하면 문제를 읽는 동안에도 연구 에너지(RP)가 자동 생산됩니다!
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Coin Wallet */}
            <div className="flex items-center gap-2 rounded-2xl border border-amber-300/60 bg-amber-500/15 px-3.5 py-2 shadow-inner">
              <img
                src="images/kenney/coin_gold.png"
                alt="탐구 코인"
                className="h-7 w-7 object-contain drop-shadow-sm"
              />
              <div>
                <p className="text-[10px] font-bold text-amber-200/80">보유 탐구 코인</p>
                <p className="font-mono text-lg leading-none font-black text-amber-300">
                  {idleState.coins.toLocaleString()}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-white/10 p-2 text-slate-200 transition hover:bg-white/20"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Live Lab Stats Strip */}
        <div className="relative grid grid-cols-3 gap-2 border-b border-white/10 bg-slate-950/65 px-5 py-2.5 text-xs">
          <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-1.5">
            <img
              src="images/kenney/icon_gear.png"
              alt="자동 생산"
              className="h-5 w-5 animate-spin object-contain opacity-90 [animation-duration:6s]"
            />
            <div>
              <p className="text-[10px] text-slate-400">초당 자동 연구</p>
              <p className="font-mono font-black text-cyan-300">
                +{rpPerSec} RP/초 {overdriveActive ? '· OVERDRIVE' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-1.5">
            <img
              src="images/kenney/star_cartoon.png"
              alt="크리티컬"
              className="h-5 w-5 object-contain"
            />
            <div>
              <p className="text-[10px] text-slate-400">황금 크리티컬</p>
              <p className="font-mono font-black text-amber-300">{critPct}% (×1.65)</p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-1.5">
            <img
              src="images/kenney/icon_shield.png"
              alt="오답 방어"
              className="h-5 w-5 object-contain"
            />
            <div>
              <p className="text-[10px] text-slate-400">오답 손실 경감</p>
              <p className="font-mono font-black text-emerald-300">-{lossRedPct}% 보호</p>
            </div>
          </div>
        </div>

        {/* 2x2 Upgrade Cards Grid (iPad Landscape Friendly) */}
        <div className="relative grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          {IDLE_UPGRADES.map((def) => {
            const level = idleState.upgrades[def.id];
            const cost = getUpgradeCost(def, level);
            const isMax = cost === null;
            const canAfford = cost !== null && idleState.coins >= cost;

            return (
              <div
                key={def.id}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 p-3.5 transition-all ${
                  canAfford
                    ? 'border-amber-300/75 bg-gradient-to-br from-slate-800/95 to-slate-900/95 shadow-[0_0_24px_rgba(251,191,36,0.16)]'
                    : isMax
                      ? 'border-emerald-400/50 bg-emerald-950/25'
                      : 'border-white/12 bg-slate-800/65'
                }`}
              >
                {/* Top Info Row */}
                <div className="flex items-start gap-3">
                  <div className="relative shrink-0">
                    <img
                      src={def.textbookImage}
                      alt={def.name}
                      className="h-14 w-14 rounded-2xl border-2 border-white/25 bg-white object-cover shadow-md"
                    />
                    <img
                      src={def.kenneyGemImage}
                      alt=""
                      className="absolute -right-1.5 -bottom-1.5 h-6 w-6 object-contain drop-shadow"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                        {def.unitTag}
                      </span>
                      <span className="font-mono text-xs font-black text-cyan-300">
                        Lv.{level} / {def.maxLevel}
                      </span>
                    </div>
                    <h4 className="font-arcade mt-0.5 text-base text-white">{def.name}</h4>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                      {def.description}
                    </p>
                  </div>
                </div>

                {/* Level Pip Bar */}
                <div className="my-2.5 flex items-center gap-1">
                  {Array.from({ length: def.maxLevel }, (_, idx) => (
                    <div
                      key={idx}
                      className={`h-2 flex-1 rounded-full transition-all ${
                        idx < level
                          ? `bg-gradient-to-r ${def.accentGradient} shadow-xs`
                          : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>

                {/* Effect + Buy Button */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 text-[11px]">
                    <p className="truncate font-bold text-slate-200">{def.effectLabel(level)}</p>
                    {!isMax && (
                      <p className="truncate font-extrabold text-amber-300">
                        다음: {def.nextEffectLabel(level + 1)}
                      </p>
                    )}
                  </div>

                  {isMax ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-500/20 px-3 py-2 text-xs font-black text-emerald-300 ring-1 ring-emerald-400/50">
                      <CheckCircle2 className="h-4 w-4" />
                      MAX
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyUpgrade(def.id)}
                      className={`arcade-btn-3d inline-flex shrink-0 items-center gap-1.5 rounded-xl border-b-4 px-3.5 py-2 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-45 ${
                        canAfford
                          ? 'border-amber-700 bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.45)] hover:brightness-110'
                          : 'border-slate-950 bg-slate-700 text-slate-300'
                      }`}
                    >
                      <ArrowUpCircle className="h-4 w-4" />
                      <img
                        src="images/kenney/coin_gold.png"
                        alt=""
                        className="h-4 w-4 object-contain"
                      />
                      <span className="font-mono text-sm">{cost}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Evolution Progress */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-white/15 bg-slate-950/80 px-5 py-3 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Sparkles className="h-4 w-4 text-amber-300" />
            {nextTier ? (
              <span>
                다음 연구소 진화 <strong className="text-amber-300">{nextTier.name}</strong>까지{' '}
                <strong className="text-white">
                  {Math.max(0, nextTier.minTotalUpgrades - totalLevels)}레벨
                </strong>{' '}
                남음 (자동 생산 ×{nextTier.idleMultiplier.toFixed(2)})
              </span>
            ) : (
              <span className="font-bold text-amber-300">
                최고 단계 우주 과학기지 완성! 자동 연구 속도 2.0배 가동 중!
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-400">
            누적 자동 생산: +{idleState.idleRpEarned.toLocaleString()} RP
          </span>
        </div>
      </div>
    </div>
  );
}
