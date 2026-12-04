import { useEffect, useMemo, useRef } from 'react';
import { Crown, Flame, Music, Rocket, Shield, Sparkles, Zap } from 'lucide-react';
import {
  GAME_THEMES,
  getCharacterDialogue,
  UNIT_BOSSES,
  type GameThemeId,
  type QuestionOutcome,
} from '../lib/gamificationEngine';

interface ArenaParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
  shape: 'circle' | 'star' | 'smoke' | 'shard';
  rotation: number;
  vRot: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

interface ArenaCanvasFxProps {
  themeId: GameThemeId;
  combo: number;
  isBossStage: boolean;
  confidenceBoost: boolean;
  useShieldGuard: boolean;
  currentOutcome: QuestionOutcome | null;
  actionSeq: number;
}

function ArenaCanvasFx({
  themeId,
  combo,
  isBossStage,
  confidenceBoost,
  useShieldGuard,
  currentOutcome,
  actionSeq,
}: ArenaCanvasFxProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<ArenaParticle[]>([]);
  const wavesRef = useRef<Shockwave[]>([]);
  const lastSeqRef = useRef<number>(actionSeq);

  // Trigger dramatic burst whenever an answer is locked in!
  useEffect(() => {
    if (actionSeq === lastSeqRef.current || !currentOutcome) return;
    lastSeqRef.current = actionSeq;

    const canvas = canvasRef.current;
    const w = canvas ? canvas.clientWidth : 640;
    const h = canvas ? canvas.clientHeight : 230;
    const cx = w * 0.5;
    const cy = h * 0.52;

    if (currentOutcome.shieldBlocked) {
      wavesRef.current.push({
        x: cx,
        y: cy,
        radius: 16,
        maxRadius: 150,
        color: '#22d3ee',
        alpha: 0.95,
      });
      for (let i = 0; i < 28; i++) {
        const ang = (Math.PI * 2 * i) / 28;
        const spd = 2.2 + Math.random() * 3.8;
        particlesRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 3 + Math.random() * 3.5,
          color: i % 2 === 0 ? '#67e8f9' : '#ffffff',
          alpha: 1,
          decay: 0.022,
          gravity: 0.02,
          shape: 'star',
          rotation: Math.random() * Math.PI,
          vRot: 0.12,
        });
      }
      return;
    }

    if (currentOutcome.isCriticalLoss) {
      // Crimson shatter shards + billowing smoke puffs
      wavesRef.current.push({
        x: cx,
        y: cy,
        radius: 14,
        maxRadius: 140,
        color: '#f43f5e',
        alpha: 0.85,
      });
      for (let i = 0; i < 26; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.8 + Math.random() * 5.2;
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 40,
          y: cy + (Math.random() - 0.5) * 20,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.2,
          size: 4 + Math.random() * 5,
          color: i % 3 === 0 ? '#fb7185' : i % 3 === 1 ? '#f43f5e' : '#94a3b8',
          alpha: 0.95,
          decay: 0.02,
          gravity: 0.16,
          shape: i % 3 === 2 ? 'smoke' : 'shard',
          rotation: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 0.25,
        });
      }
      return;
    }

    // Positive dopamine explosion! Bigger for Boss KO / Boost / Fever
    const intensity =
      currentOutcome.bossDefeated
        ? 64
        : currentOutcome.usedConfidenceBoost || currentOutcome.usedDoubleSurge
          ? 52
          : currentOutcome.newCombo >= 3
            ? 42
            : 28;

    const palette =
      themeId === 'rhythm'
        ? ['#f472b6', '#c084fc', '#fbbf24', '#38bdf8', '#ffffff']
        : themeId === 'jump'
          ? ['#34d399', '#fbbf24', '#2dd4bf', '#fde047', '#ffffff']
          : themeId === 'tower'
            ? ['#38bdf8', '#818cf8', '#fbbf24', '#34d399', '#ffffff']
            : ['#fb923c', '#fbbf24', '#38bdf8', '#f43f5e', '#ffffff'];

    wavesRef.current.push({
      x: cx,
      y: cy,
      radius: 12,
      maxRadius: currentOutcome.bossDefeated ? 220 : 155,
      color: currentOutcome.bossDefeated ? '#fbbf24' : palette[0],
      alpha: 0.95,
    });
    if (currentOutcome.bossDefeated || currentOutcome.newCombo >= 3) {
      wavesRef.current.push({
        x: cx,
        y: cy,
        radius: 6,
        maxRadius: 195,
        color: '#ffffff',
        alpha: 0.75,
      });
    }

    for (let i = 0; i < intensity; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * (currentOutcome.bossDefeated ? 7.5 : 5.5);
      particlesRef.current.push({
        x: cx + (Math.random() - 0.5) * 30,
        y: cy + (Math.random() - 0.5) * 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.8,
        size: 3 + Math.random() * 4.5,
        color: palette[i % palette.length],
        alpha: 1,
        decay: 0.015 + Math.random() * 0.01,
        gravity: 0.09,
        shape: i % 2 === 0 ? 'star' : 'circle',
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.22,
      });
    }
  }, [actionSeq, currentOutcome, themeId]);

  // Continuous 60fps animation loop (ambient motes + active bursts)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let tickCount = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || 640;
      const ch = canvas.clientHeight || 230;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const drawStar = (x: number, y: number, r: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        const a2 = a1 + Math.PI / 5;
        if (i === 0) ctx.moveTo(Math.cos(a1) * r, Math.sin(a1) * r);
        else ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.lineTo(Math.cos(a2) * (r * 0.45), Math.sin(a2) * (r * 0.45));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const loop = () => {
      resize();
      const cw = canvas.clientWidth || 640;
      const ch = canvas.clientHeight || 230;
      ctx.clearRect(0, 0, cw, ch);

      tickCount++;

      // Ambient sparkles for Fever, Boss, Boost, or Shield
      const spawnInterval = confidenceBoost || isBossStage || combo >= 3 ? 6 : 16;
      if (tickCount % spawnInterval === 0 && particlesRef.current.length < 90) {
        const ambientColor = useShieldGuard
          ? '#67e8f9'
          : confidenceBoost || isBossStage
            ? '#fbbf24'
            : combo >= 3
              ? '#fde047'
              : '#ffffff';
        particlesRef.current.push({
          x: Math.random() * cw,
          y: themeId === 'rocket' ? -6 : ch + 4,
          vx: (Math.random() - 0.5) * 0.6,
          vy: themeId === 'rocket' ? 1.8 + Math.random() * 1.5 : -(0.6 + Math.random() * 1.1),
          size: 1.8 + Math.random() * 2.4,
          color: ambientColor,
          alpha: 0.65,
          decay: 0.009,
          gravity: 0,
          shape: combo >= 3 || confidenceBoost ? 'star' : 'circle',
          rotation: Math.random() * Math.PI,
          vRot: 0.04,
        });
      }

      // Draw expanding shockwaves
      const nextWaves: Shockwave[] = [];
      for (const wv of wavesRef.current) {
        wv.radius += (wv.maxRadius - wv.radius) * 0.16;
        wv.alpha -= 0.04;
        if (wv.alpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = wv.alpha;
          ctx.strokeStyle = wv.color;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(wv.x, wv.y, wv.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          nextWaves.push(wv);
        }
      }
      wavesRef.current = nextWaves;

      // Update & draw particles
      const nextParticles: ArenaParticle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.rotation += p.vRot;
        p.alpha -= p.decay;
        if (p.alpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
          ctx.fillStyle = p.color;
          if (p.shape === 'star') {
            drawStar(p.x, p.y, p.size * 1.35, p.rotation);
          } else if (p.shape === 'shard') {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
          } else if (p.shape === 'smoke') {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 1.9, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          nextParticles.push(p);
        }
      }
      particlesRef.current = nextParticles;

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [themeId, combo, isBossStage, confidenceBoost, useShieldGuard]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
    />
  );
}

interface OneButtonGameArenaProps {
  themeId: GameThemeId;
  unitNumber: number;
  stageIndex: number;
  totalStages: number;
  combo: number;
  correctCount: number;
  wrongCount: number;
  isBossStage: boolean;
  confidenceBoost: boolean;
  useShieldGuard: boolean;
  useDoubleSurge: boolean;
  isFocusedReady: boolean;
  isStillRushing: boolean;
  currentOutcome: QuestionOutcome | null;
  actionSeq: number;
}

const UNIT_BACKDROPS: Record<number, string> = {
  1: 'images/game/bg_unit1_salt.webp',
  2: 'images/game/bg_unit2_dew.webp',
  3: 'images/game/bg_unit3_fire.webp',
};

const UNIT_OBSTACLES: Record<number, { icon: string; label: string }> = {
  1: { icon: '🪨', label: '자갈·모래 언덕' },
  2: { icon: '⛈️', label: '먹구름 장벽' },
  3: { icon: '🌋', label: '열에너지 함정' },
};

const UNIT_BLOCK_COLORS: Record<number, string> = {
  1: 'from-indigo-500 to-cyan-500 border-cyan-200',
  2: 'from-sky-500 to-emerald-500 border-emerald-200',
  3: 'from-amber-500 to-rose-500 border-amber-200',
};

export function OneButtonGameArena({
  themeId,
  unitNumber,
  stageIndex,
  totalStages,
  combo,
  correctCount,
  wrongCount,
  isBossStage,
  confidenceBoost,
  useShieldGuard,
  useDoubleSurge,
  isFocusedReady,
  isStillRushing,
  currentOutcome,
  actionSeq,
}: OneButtonGameArenaProps) {
  const theme = GAME_THEMES[themeId];
  const boss = isBossStage ? (UNIT_BOSSES[unitNumber] ?? UNIT_BOSSES[1]) : null;
  const unitBg = UNIT_BACKDROPS[unitNumber] ?? UNIT_BACKDROPS[1];

  const isSuccess = Boolean(
    currentOutcome && currentOutcome.isPositive && currentOutcome.kind !== 'correct_rushed'
  );
  const isRushedOk = currentOutcome?.kind === 'correct_rushed';
  const isShieldBlocked = Boolean(currentOutcome?.shieldBlocked);
  const isFail = Boolean(currentOutcome && currentOutcome.isCriticalLoss);
  const isFever = combo >= 3;

  const speechText = useMemo(
    () =>
      getCharacterDialogue({
        outcome: currentOutcome,
        isBossStage,
        isFocusedReady,
        isStillRushing,
        combo,
        confidenceBoost,
        useShieldGuard,
      }),
    [
      currentOutcome,
      isBossStage,
      isFocusedReady,
      isStillRushing,
      combo,
      confidenceBoost,
      useShieldGuard,
    ]
  );

  const actionStatusBadge = useMemo(() => {
    if (!currentOutcome) {
      if (isBossStage) {
        return {
          text: `👑 BOSS STAGE · +${boss?.rewardRp ?? 250} RP 보너스`,
          cls: 'bg-gradient-to-r from-rose-600 to-amber-500 text-white shadow-md',
        };
      }
      if (confidenceBoost) {
        return {
          text: '🔥 확신 부스트 ×1.6 장전됨!',
          cls: 'bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-md',
        };
      }
      if (isFocusedReady) {
        return {
          text: `✨ 정독 완료 · ${theme.actionVerb} 준비`,
          cls: 'bg-emerald-500/95 text-white',
        };
      }
      if (isStillRushing) {
        return {
          text: '📖 문제 속 과학 단서를 정독하세요!',
          cls: 'bg-amber-500/95 text-white',
        };
      }
      return {
        text: '🔍 핵심 단서 파악 중...',
        cls: 'bg-slate-900/75 text-white',
      };
    }

    if (isShieldBlocked) {
      return {
        text: '🛡️ 에너지 방패가 콤보와 점수를 지켜냈어요!',
        cls: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg',
      };
    }
    if (isFail) {
      return {
        text: `❌ ${theme.failActionText}`,
        cls: 'bg-rose-600 text-white shadow-lg',
      };
    }
    if (isRushedOk) {
      return {
        text: '⚡ 너무 빨라 동작이 약했어요! 다음엔 정독해 보세요',
        cls: 'bg-amber-500 text-white',
      };
    }
    if (currentOutcome.bossDefeated) {
      return {
        text: `👑 BOSS K.O.!! ${currentOutcome.bossDefeated.name} 격파!`,
        cls: 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 shadow-lg',
      };
    }
    return {
      text: `🎉 ${theme.successActionText}`,
      cls: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-lg',
    };
  }, [
    currentOutcome,
    isBossStage,
    boss,
    confidenceBoost,
    isFocusedReady,
    isStillRushing,
    isShieldBlocked,
    isFail,
    isRushedOk,
    theme,
  ]);

  const frameClass = isFail
    ? 'border-rose-500 shadow-[0_0_24px_rgba(244,63,94,0.45)]'
    : isShieldBlocked
      ? 'border-cyan-400 shadow-[0_0_24px_rgba(34,211,238,0.45)]'
      : isBossStage && !currentOutcome
        ? 'animate-boss-pulse border-rose-400'
        : confidenceBoost
          ? 'border-amber-400 shadow-[0_0_26px_rgba(245,158,11,0.45)]'
          : isFever
            ? 'border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.35)]'
            : 'border-white/20 shadow-xl';

  // Reusable Boss HP bar + Character speech bubble bar
  const bossHeaderStrip = boss && (
    <div className="relative z-10 mx-4 mt-2 flex items-center justify-between gap-3 rounded-xl border border-rose-300/40 bg-black/55 px-3 py-1.5 backdrop-blur-xs">
      <div className="flex items-center gap-1.5 text-[11px] font-black text-amber-200">
        <Crown className="h-3.5 w-3.5 text-amber-400" />
        <span>
          {boss.emoji} {boss.name}
        </span>
      </div>
      <div className="flex flex-1 items-center gap-2">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800 ring-1 ring-white/20">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              currentOutcome?.bossDefeated
                ? 'w-0 bg-emerald-400'
                : 'w-full bg-gradient-to-r from-rose-600 via-orange-500 to-amber-400'
            }`}
          />
        </div>
        <span className="font-mono text-[10px] font-black text-rose-200">
          {currentOutcome?.bossDefeated ? 'K.O.!' : 'HP 100%'}
        </span>
      </div>
    </div>
  );

  const activePowerPills = !currentOutcome && (useShieldGuard || useDoubleSurge || confidenceBoost) && (
    <div className="pointer-events-none absolute bottom-14 left-3 z-20 flex flex-wrap gap-1.5">
      {confidenceBoost && (
        <span className="rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-2.5 py-0.5 text-[10px] font-black text-white shadow-md">
          🔥 확신 ×1.6
        </span>
      )}
      {useDoubleSurge && (
        <span className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-2.5 py-0.5 text-[10px] font-black text-white shadow-md">
          ⚡ 2배 피버
        </span>
      )}
      {useShieldGuard && (
        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500 px-2.5 py-0.5 text-[10px] font-black text-slate-950 shadow-md">
          <Shield className="h-3 w-3" />
          방패 보호 중
        </span>
      )}
    </div>
  );

  const speechBubbleBar = (
    <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-slate-900/90 px-4 py-2 text-xs text-slate-100">
      <div className="flex min-w-0 items-center gap-2">
        <img
          src={theme.heroImage}
          alt="캐릭터 아이콘"
          className="h-6 w-6 shrink-0 rounded-full bg-white/15 object-contain p-0.5"
        />
        <p className="font-arcade truncate text-xs text-amber-100 sm:text-sm">“{speechText}”</p>
      </div>
      <span className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
        {theme.badgeEmoji} {theme.shortName}
      </span>
    </div>
  );

  // ---------------- 1. RHYTHM SCIENCE STAGE ----------------
  if (themeId === 'rhythm') {
    const leadChar =
      unitNumber === 1
        ? 'images/game/char_girl.webp'
        : unitNumber === 2
          ? 'images/game/char_boy.webp'
          : 'images/game/char_penguin_fox.webp';
    const sideChar =
      unitNumber === 1
        ? 'images/game/char_sieve_girl.webp'
        : unitNumber === 2
          ? 'images/game/char_juice.webp'
          : 'images/game/char_stove_kid.webp';

    return (
      <div className={`relative overflow-hidden rounded-3xl border-2 transition-all ${frameClass}`}>
        <div className="relative h-56 w-full overflow-hidden bg-slate-950 sm:h-60">
          <img
            src={unitBg}
            alt="교과서 단원 무대 배경"
            className={`animate-parallax-drift absolute inset-0 h-full w-full object-cover transition-all duration-500 ${
              isFail ? 'opacity-20 grayscale' : 'opacity-45'
            }`}
          />
          <div
            className={`absolute inset-0 bg-gradient-to-b ${
              isFail
                ? 'from-rose-950/80 via-slate-950/70 to-slate-950/95'
                : isBossStage
                  ? 'from-rose-950/65 via-purple-950/55 to-slate-950/90'
                  : isFever
                    ? 'from-fuchsia-900/55 via-purple-900/45 to-slate-950/90'
                    : 'from-indigo-950/60 via-slate-900/45 to-slate-950/90'
            }`}
          />

          <ArenaCanvasFx
            themeId={themeId}
            combo={combo}
            isBossStage={isBossStage}
            confidenceBoost={confidenceBoost}
            useShieldGuard={useShieldGuard}
            currentOutcome={currentOutcome}
            actionSeq={actionSeq}
          />

          {/* Stage Spotlights */}
          {!isFail && (
            <>
              <div className="pointer-events-none absolute -top-8 left-1/4 h-48 w-32 -rotate-12 bg-gradient-to-b from-fuchsia-400/35 to-transparent blur-md" />
              <div className="pointer-events-none absolute -top-8 right-1/4 h-48 w-32 rotate-12 bg-gradient-to-b from-cyan-300/35 to-transparent blur-md" />
            </>
          )}

          {/* Top Ribbon */}
          <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-[11px] font-extrabold text-fuchsia-200 backdrop-blur-xs">
              <Music className="h-3.5 w-3.5" />
              리듬 스테이지 · BEAT {stageIndex + 1}/{totalStages}
            </span>
            <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${actionStatusBadge.cls}`}>
              {actionStatusBadge.text}
            </span>
          </div>

          {bossHeaderStrip}
          {activePowerPills}

          {/* Live Equalizer Bars */}
          <div className="pointer-events-none absolute right-4 bottom-14 left-4 flex h-12 items-end justify-between gap-1.5 opacity-45">
            {Array.from({ length: 18 }, (_, idx) => (
              <div
                key={idx}
                className={`flex-1 rounded-t-full transition-colors ${
                  isFail
                    ? 'h-2 bg-rose-500/60'
                    : isFever || confidenceBoost
                      ? 'animate-arcade-eq bg-gradient-to-t from-fuchsia-500 via-amber-400 to-yellow-200'
                      : 'animate-arcade-eq bg-gradient-to-t from-indigo-500 to-cyan-300'
                }`}
                style={{
                  height: isFail ? '14%' : `${36 + ((idx * 19) % 60)}%`,
                  animationDelay: `${(idx % 5) * 0.1}s`,
                  animationDuration: isSuccess ? '0.28s' : '0.62s',
                }}
              />
            ))}
          </div>

          {/* Textbook Characters Performing */}
          <div className="relative z-10 flex h-28 items-end justify-center gap-6 px-4 pt-1 sm:gap-11">
            <img
              key={`side-${actionSeq}`}
              src={sideChar}
              alt="교과서 보조 캐릭터"
              className={`h-20 w-auto object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)] sm:h-24 ${
                isFail
                  ? 'animate-arcade-bonk opacity-65 grayscale'
                  : isSuccess
                    ? 'animate-arcade-dance'
                    : 'animate-arcade-bob'
              }`}
              style={{ animationDelay: '0.08s' }}
            />

            <div className="relative flex flex-col items-center">
              {useShieldGuard && !currentOutcome && (
                <div className="pointer-events-none absolute -inset-3 rounded-full border-2 border-cyan-300/80 bg-cyan-400/15 shadow-[0_0_20px_rgba(34,211,238,0.45)]" />
              )}
              {isSuccess && (
                <div
                  key={`judge-ok-${actionSeq}`}
                  className="font-arcade animate-game-pop mb-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 px-3.5 py-0.5 text-sm font-black text-slate-950 shadow-md"
                >
                  {currentOutcome?.bossDefeated
                    ? '👑 BOSS K.O.!!'
                    : currentOutcome?.wasFocused
                      ? '✨ PERFECT BEAT!!'
                      : '🎵 GREAT HIT!'}
                </div>
              )}
              {isFail && (
                <div
                  key={`judge-fail-${actionSeq}`}
                  className="font-arcade animate-game-pop mb-1 rounded-full bg-rose-600 px-3 py-0.5 text-sm font-black text-white shadow-md"
                >
                  💫 MISS!
                </div>
              )}
              <img
                key={`lead-${actionSeq}`}
                src={leadChar}
                alt="교과서 주인공 캐릭터"
                className={`h-24 w-auto object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.55)] sm:h-28 ${
                  isFail
                    ? 'animate-arcade-bonk opacity-70 grayscale'
                    : isSuccess
                      ? 'animate-arcade-dance'
                      : 'animate-arcade-bob'
                }`}
              />
            </div>

            <img
              key={`bird-${actionSeq}`}
              src="images/game/char_bird.webp"
              alt="노래하는 새 캐릭터"
              className={`mb-4 h-14 w-auto object-contain drop-shadow-md sm:h-16 ${
                isFail
                  ? 'animate-arcade-bonk opacity-50'
                  : isSuccess
                    ? 'animate-arcade-dance'
                    : 'animate-arcade-bob'
              }`}
              style={{ animationDelay: '0.18s' }}
            />
          </div>

          {/* Bottom Rhythm Beat Track */}
          <div className="absolute right-0 bottom-0 left-0 z-10 flex h-12 items-center border-t border-white/15 bg-black/60 px-4 backdrop-blur-xs">
            <div className="relative h-8 w-full overflow-hidden rounded-full border border-white/20 bg-slate-900/85">
              <div
                className={`absolute top-1/2 left-[14%] flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 font-black ${
                  isFail
                    ? 'border-rose-500 bg-rose-500/30 text-rose-200'
                    : isSuccess
                      ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_18px_#fbbf24]'
                      : isFocusedReady
                        ? 'border-emerald-400 bg-emerald-400/25 text-emerald-200 shadow-[0_0_12px_#34d399]'
                        : 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
                }`}
              >
                <span className="text-xs">♪</span>
                {isSuccess && (
                  <span
                    key={`ring-${actionSeq}`}
                    className="animate-arcade-ring pointer-events-none absolute inset-0 rounded-full border-2 border-amber-300"
                  />
                )}
              </div>

              {!isFail &&
                ['🧪', '🎵', '⚡', '🌟'].map((sym, idx) => (
                  <span
                    key={idx}
                    className="animate-arcade-note absolute top-1/2 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-400 to-cyan-400 text-xs shadow-sm"
                    style={{
                      animationDelay: `${idx * 0.6}s`,
                      animationDuration: isFever ? '1.65s' : '2.3s',
                    }}
                  >
                    {sym}
                  </span>
                ))}

              {isFail && (
                <div className="flex h-full items-center justify-center text-xs font-extrabold text-rose-300">
                  ⚡ 음 이탈! 다음 문항을 정확히 풀어 리듬을 되살리세요!
                </div>
              )}
            </div>
          </div>
        </div>
        {speechBubbleBar}
      </div>
    );
  }

  // ---------------- 2. JUMP ADVENTURE STAGE ----------------
  if (themeId === 'jump') {
    const obstacle = isBossStage && boss
      ? { icon: boss.emoji, label: boss.name }
      : (UNIT_OBSTACLES[unitNumber] ?? UNIT_OBSTACLES[1]);
    const progressPct = Math.min(
      100,
      Math.round(((stageIndex + (isSuccess ? 1 : 0)) / Math.max(1, totalStages)) * 100)
    );
    const worldBg =
      unitNumber === 1
        ? 'images/game/bg_unit1_salt.webp'
        : unitNumber === 2
          ? 'images/textbook/u2_beach_day.webp'
          : 'images/textbook/u3_camping.webp';

    return (
      <div className={`relative overflow-hidden rounded-3xl border-2 transition-all ${frameClass}`}>
        <div className="relative h-56 w-full overflow-hidden bg-sky-900 sm:h-60">
          <img
            src={worldBg}
            alt="교과서 탐험 월드 배경"
            className={`animate-parallax-drift absolute inset-0 h-full w-full object-cover transition-all duration-500 ${
              isFail ? 'opacity-40 grayscale' : 'opacity-85'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/20 to-slate-950/50" />

          <ArenaCanvasFx
            themeId={themeId}
            combo={combo}
            isBossStage={isBossStage}
            confidenceBoost={confidenceBoost}
            useShieldGuard={useShieldGuard}
            currentOutcome={currentOutcome}
            actionSeq={actionSeq}
          />

          <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-extrabold text-emerald-200 backdrop-blur-xs">
              <Zap className="h-3.5 w-3.5" />
              점프 어드벤처 · {(correctCount * 50).toLocaleString()}m 돌파
            </span>
            <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${actionStatusBadge.cls}`}>
              {actionStatusBadge.text}
            </span>
          </div>

          {bossHeaderStrip}
          {activePowerPills}

          <img
            src="images/game/char_bird.webp"
            alt="길잡이 새"
            className="animate-arcade-bob pointer-events-none absolute top-14 right-8 z-10 h-11 w-auto object-contain opacity-90 drop-shadow-md"
          />

          <div className="relative z-10 flex h-32 items-end justify-between px-5 pb-3 sm:px-10">
            <img
              src="images/game/char_jeep.webp"
              alt="탐험 지프"
              className="hidden h-18 w-auto object-contain opacity-90 drop-shadow-md sm:block"
            />

            <div className="relative flex flex-col items-center">
              {useShieldGuard && !currentOutcome && (
                <div className="pointer-events-none absolute -inset-3 rounded-full border-2 border-cyan-300/80 bg-cyan-400/15 shadow-[0_0_18px_rgba(34,211,238,0.45)]" />
              )}
              {isSuccess && (
                <span
                  key={`jump-pop-${actionSeq}`}
                  className="font-arcade animate-game-pop mb-1 rounded-full bg-emerald-400 px-3 py-0.5 text-xs font-black text-slate-950 shadow-sm"
                >
                  {currentOutcome?.bossDefeated ? '👑 보스 돌파!!' : '⚡ SUPER JUMP!'}
                </span>
              )}
              {isFail && (
                <span
                  key={`bonk-pop-${actionSeq}`}
                  className="font-arcade animate-game-pop mb-1 rounded-full bg-rose-600 px-3 py-0.5 text-xs font-black text-white shadow-sm"
                >
                  💫 쿵! 점프 불발
                </span>
              )}
              <img
                key={`runner-${actionSeq}`}
                src="images/game/char_jump_duo.webp"
                alt="점프하는 교과서 주인공들"
                className={`h-22 w-auto object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.45)] sm:h-24 ${
                  isFail
                    ? 'animate-arcade-bonk grayscale'
                    : isSuccess
                      ? 'animate-arcade-jump'
                      : 'animate-arcade-bob'
                }`}
              />
            </div>

            <div className="flex flex-col items-center">
              <div
                className={`flex h-15 w-15 items-center justify-center rounded-2xl border-2 text-3xl shadow-lg backdrop-blur-xs transition-all ${
                  isSuccess
                    ? 'scale-90 border-emerald-300/60 bg-emerald-500/30 opacity-60'
                    : isBossStage
                      ? 'border-amber-300 bg-rose-600/75 shadow-rose-500/40'
                      : isFail
                        ? 'scale-110 border-rose-400 bg-rose-600/65'
                        : 'border-white/40 bg-slate-900/60'
                }`}
              >
                {isSuccess ? '✅' : obstacle.icon}
              </div>
              <span className="mt-1 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">
                {isSuccess ? '돌파 완료!' : obstacle.label}
              </span>
            </div>
          </div>

          <div className="absolute right-0 bottom-0 left-0 z-10 border-t border-white/20 bg-slate-950/75 px-4 py-2">
            <div className="flex items-center gap-2 text-[10px] font-bold text-emerald-200">
              <span>START</span>
              <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 transition-all duration-500"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
              <span>🏁 {totalStages}단계</span>
            </div>
          </div>
        </div>
        {speechBubbleBar}
      </div>
    );
  }

  // ---------------- 3. SCIENCE TOWER STACK ----------------
  if (themeId === 'tower') {
    const towerFloors = Math.max(1, correctCount + 1);
    const visibleBlocks = Math.min(5, towerFloors);
    const skyBg =
      towerFloors >= 10
        ? 'images/textbook/u2_sat_clear.webp'
        : 'images/textbook/u2_clouds_sky.webp';

    return (
      <div className={`relative overflow-hidden rounded-3xl border-2 transition-all ${frameClass}`}>
        <div className="relative h-56 w-full overflow-hidden bg-sky-900 sm:h-60">
          <img
            src={skyBg}
            alt="과학 타워 하늘 배경"
            className={`animate-parallax-drift absolute inset-0 h-full w-full object-cover transition-all duration-500 ${
              isFail ? 'opacity-35 grayscale' : 'opacity-85'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-sky-900/20 to-slate-950/50" />

          <ArenaCanvasFx
            themeId={themeId}
            combo={combo}
            isBossStage={isBossStage}
            confidenceBoost={confidenceBoost}
            useShieldGuard={useShieldGuard}
            currentOutcome={currentOutcome}
            actionSeq={actionSeq}
          />

          <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-extrabold text-sky-200 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5" />
              과학 타워 · 현재 {towerFloors}층 (실수 {wrongCount}회)
            </span>
            <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${actionStatusBadge.cls}`}>
              {actionStatusBadge.text}
            </span>
          </div>

          {bossHeaderStrip}
          {activePowerPills}

          <img
            key={`sieve-girl-${actionSeq}`}
            src="images/game/char_sieve_girl.webp"
            alt="체질하는 교과서 소녀"
            className={`absolute bottom-3 left-4 z-10 h-20 w-auto object-contain drop-shadow-md sm:left-8 sm:h-24 ${
              isSuccess ? 'animate-arcade-dance' : isFail ? 'animate-arcade-bonk' : 'animate-arcade-bob'
            }`}
          />
          <img
            key={`juice-char-${actionSeq}`}
            src="images/game/char_juice.webp"
            alt="교과서 주스 캐릭터"
            className={`absolute right-4 bottom-3 z-10 h-18 w-auto object-contain drop-shadow-md sm:right-8 sm:h-22 ${
              isSuccess ? 'animate-arcade-dance' : isFail ? 'animate-arcade-bonk' : 'animate-arcade-bob'
            }`}
            style={{ animationDelay: '0.15s' }}
          />

          <div className="relative z-10 flex h-40 flex-col items-center justify-end pb-3">
            {!currentOutcome && (
              <div className="animate-arcade-sway mb-3 flex flex-col items-center">
                <img
                  src="images/game/char_sieve.webp"
                  alt="교과서 체 캐릭터"
                  className="h-9 w-auto object-contain drop-shadow-md"
                />
                <div
                  className={`mt-0.5 flex h-7 w-32 items-center justify-center rounded-lg border-2 bg-gradient-to-r text-[11px] font-black text-white shadow-md ${
                    isBossStage
                      ? 'border-amber-200 from-rose-600 to-amber-500'
                      : (UNIT_BLOCK_COLORS[unitNumber] ?? UNIT_BLOCK_COLORS[1])
                  }`}
                >
                  {isBossStage ? `👑 보스 코어 블록` : `${towerFloors + 1}층 블록`}
                </div>
              </div>
            )}

            {isFail && (
              <div
                key={`tumble-${actionSeq}`}
                className="animate-arcade-tumble mb-1 flex h-7 w-28 items-center justify-center rounded-lg border-2 border-rose-200 bg-rose-600 text-[11px] font-black text-white shadow-lg"
              >
                💥 미끄덩!
              </div>
            )}

            <div className={`flex flex-col items-center gap-1 ${isFail ? 'animate-game-shake' : ''}`}>
              {Array.from({ length: visibleBlocks }, (_, idx) => {
                const floorNum = towerFloors - idx;
                const isNewest = idx === 0 && isSuccess;
                const colorIdx = ((floorNum - 1) % 3) + 1;
                return (
                  <div
                    key={`floor-${floorNum}-${isNewest ? actionSeq : 0}`}
                    className={`flex h-6 w-34 items-center justify-between rounded-lg border bg-gradient-to-r px-3 text-[10px] font-black text-white shadow-sm sm:w-44 ${
                      UNIT_BLOCK_COLORS[colorIdx]
                    } ${isNewest ? 'animate-arcade-drop ring-2 ring-amber-300' : ''}`}
                  >
                    <span>{floorNum}F</span>
                    <span>
                      {floorNum === towerFloors && isSuccess ? '✨ STACK!' : 'SCIENCE LAB'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {speechBubbleBar}
      </div>
    );
  }

  // ---------------- 4. LAB ROCKET BOOSTER ----------------
  const altitudeKm = Math.max(0, correctCount * 12 - wrongCount * 6);
  const altitudePct = Math.min(100, Math.round((altitudeKm / 200) * 100));

  return (
    <div className={`relative overflow-hidden rounded-3xl border-2 transition-all ${frameClass}`}>
      <div className="relative h-56 w-full overflow-hidden bg-slate-950 sm:h-60">
        <img
          src={
            altitudeKm >= 80
              ? 'images/textbook/u2_sat_mixed.webp'
              : 'images/game/bg_unit3_fire.webp'
          }
          alt="열에너지 우주 발사 배경"
          className={`animate-parallax-drift absolute inset-0 h-full w-full object-cover transition-all duration-700 ${
            isFail ? 'opacity-20 grayscale' : 'opacity-45'
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-indigo-950/50 to-orange-950/85" />

        <ArenaCanvasFx
          themeId={themeId}
          combo={combo}
          isBossStage={isBossStage}
          confidenceBoost={confidenceBoost}
          useShieldGuard={useShieldGuard}
          currentOutcome={currentOutcome}
          actionSeq={actionSeq}
        />

        <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-extrabold text-amber-200 backdrop-blur-xs">
            <Rocket className="h-3.5 w-3.5" />
            고도 {altitudeKm} km / 200 km 우주정거장
          </span>
          <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${actionStatusBadge.cls}`}>
            {actionStatusBadge.text}
          </span>
        </div>

        {bossHeaderStrip}
        {activePowerPills}

        <div className="absolute bottom-9 left-4 z-10 flex flex-col items-center sm:left-8">
          <img
            src="images/game/prop_thermometer.webp"
            alt="교과서 온도계"
            className={`h-16 w-auto object-contain drop-shadow-md sm:h-18 ${
              isSuccess ? 'scale-110 transition-transform' : ''
            }`}
          />
          <span className="mt-1 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">
            열에너지 {isFail ? '급락!' : isFever ? 'MAX 🔥' : '충전 중'}
          </span>
        </div>

        <img
          key={`fuel-kid-${actionSeq}`}
          src="images/game/char_stove_kid.webp"
          alt="열에너지 연구원"
          className={`absolute right-4 bottom-8 z-10 hidden h-22 w-auto object-contain drop-shadow-md sm:right-8 sm:block ${
            isSuccess
              ? 'animate-arcade-dance'
              : isFail
                ? 'animate-arcade-bonk opacity-60'
                : 'animate-arcade-bob'
          }`}
        />

        <div className="relative z-10 flex h-34 flex-col items-center justify-center">
          <div
            key={`rocket-${actionSeq}`}
            className={`relative flex flex-col items-center ${
              isFail
                ? 'animate-arcade-stall'
                : isSuccess
                  ? 'animate-arcade-blast'
                  : 'animate-arcade-bob'
            }`}
          >
            {useShieldGuard && !currentOutcome && (
              <div className="pointer-events-none absolute -inset-3 rounded-full border-2 border-cyan-300/80 bg-cyan-400/15 shadow-[0_0_20px_rgba(34,211,238,0.45)]" />
            )}
            <div
              className={`relative flex items-center gap-1 rounded-t-[2.4rem] rounded-b-2xl border-2 px-4 pt-3 pb-2 shadow-xl ${
                isFail
                  ? 'border-rose-400 bg-gradient-to-b from-slate-700 to-slate-800'
                  : 'border-amber-300 bg-gradient-to-b from-white via-slate-100 to-slate-200'
              }`}
            >
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-sky-400 bg-sky-100 shadow-inner">
                <img
                  src="images/game/char_boy.webp"
                  alt="로켓 파일럿 소년"
                  className="h-12 w-auto object-contain"
                />
              </div>
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-amber-400 bg-amber-100 shadow-inner">
                <img
                  src="images/game/char_girl.webp"
                  alt="로켓 파일럿 소녀"
                  className="h-12 w-auto object-contain"
                />
              </div>
            </div>

            {isFail ? (
              <div className="mt-1 flex items-center gap-1 rounded-full bg-slate-700/90 px-3 py-0.5 text-xs font-black text-slate-200">
                <span>💨 푸식... 엔진 불발!</span>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <Flame
                  className={`animate-arcade-flame ${
                    isSuccess
                      ? 'h-9 w-9 fill-amber-400 text-orange-500 drop-shadow-[0_0_12px_#f59e0b]'
                      : 'h-6 w-6 fill-amber-300 text-orange-400'
                  }`}
                />
                <Flame
                  className={`animate-arcade-flame ${
                    isSuccess
                      ? 'h-9 w-9 fill-cyan-300 text-amber-400 drop-shadow-[0_0_12px_#38bdf8]'
                      : 'h-6 w-6 fill-orange-400 text-rose-500'
                  }`}
                  style={{ animationDelay: '0.1s' }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="absolute right-0 bottom-0 left-0 z-10 border-t border-white/15 bg-black/60 px-4 py-1.5">
          <div className="flex items-center gap-2 text-[10px] font-bold text-amber-200">
            <span>발사대 0km</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-cyan-300 transition-all duration-500"
                style={{ width: `${Math.max(4, altitudePct)}%` }}
              />
            </div>
            <span>🛰️ 200km</span>
          </div>
        </div>
      </div>
      {speechBubbleBar}
    </div>
  );
}
