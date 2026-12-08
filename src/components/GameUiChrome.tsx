import type { CSSProperties } from 'react';

export type GameVfxKind = 'slash' | 'skill' | 'ultimate' | 'heal' | 'explosion' | 'loot';

interface GameVfxBurstProps {
  kind: GameVfxKind;
  className?: string;
}

interface SparkParticle {
  x: number;
  y: number;
  color: string;
  size: string;
}

const SLASH_SPARKS: SparkParticle[] = [
  { x: -46, y: -38, color: 'bg-amber-300', size: 'h-2.5 w-2.5' },
  { x: 42, y: -44, color: 'bg-white', size: 'h-2 w-2' },
  { x: -52, y: 24, color: 'bg-rose-400', size: 'h-2.5 w-2.5' },
  { x: 50, y: 34, color: 'bg-amber-400', size: 'h-2 w-2' },
  { x: -18, y: -56, color: 'bg-white', size: 'h-2 w-2' },
  { x: 24, y: 54, color: 'bg-rose-500', size: 'h-2.5 w-2.5' },
  { x: 58, y: -6, color: 'bg-amber-300', size: 'h-2 w-2' },
  { x: -60, y: -8, color: 'bg-orange-400', size: 'h-2 w-2' },
];

const SKILL_SPARKS: SparkParticle[] = [
  { x: -56, y: -42, color: 'bg-cyan-300', size: 'h-2.5 w-2.5' },
  { x: 56, y: -42, color: 'bg-fuchsia-300', size: 'h-2.5 w-2.5' },
  { x: -56, y: 42, color: 'bg-white', size: 'h-2.5 w-2.5' },
  { x: 56, y: 42, color: 'bg-amber-300', size: 'h-2.5 w-2.5' },
  { x: 0, y: -64, color: 'bg-cyan-200', size: 'h-3 w-3' },
  { x: 0, y: 64, color: 'bg-fuchsia-400', size: 'h-3 w-3' },
  { x: -68, y: 0, color: 'bg-white', size: 'h-2.5 w-2.5' },
  { x: 68, y: 0, color: 'bg-cyan-400', size: 'h-2.5 w-2.5' },
  { x: -32, y: -58, color: 'bg-amber-300', size: 'h-2 w-2' },
  { x: 32, y: 58, color: 'bg-violet-300', size: 'h-2 w-2' },
];

const EXPLOSION_SPARKS: SparkParticle[] = [
  { x: -58, y: -46, color: 'bg-orange-400', size: 'h-3 w-3' },
  { x: 54, y: -50, color: 'bg-amber-300', size: 'h-3 w-3' },
  { x: -60, y: 36, color: 'bg-rose-500', size: 'h-3 w-3' },
  { x: 60, y: 42, color: 'bg-yellow-300', size: 'h-3 w-3' },
  { x: 0, y: -68, color: 'bg-white', size: 'h-2.5 w-2.5' },
  { x: -34, y: 58, color: 'bg-slate-400', size: 'h-3 w-3' },
  { x: 36, y: -22, color: 'bg-red-500', size: 'h-2.5 w-2.5' },
  { x: -24, y: -32, color: 'bg-slate-300', size: 'h-2.5 w-2.5' },
  { x: 68, y: 4, color: 'bg-orange-500', size: 'h-2.5 w-2.5' },
  { x: -68, y: -4, color: 'bg-amber-400', size: 'h-2.5 w-2.5' },
];

function PixelSparks({ items }: { items: SparkParticle[] }) {
  return (
    <>
      {items.map((sp, i) => (
        <span
          key={i}
          style={{ '--px-x': `${sp.x}px`, '--px-y': `${sp.y}px` } as CSSProperties}
          className={`animate-pixel-spark pointer-events-none absolute top-1/2 left-1/2 border border-black/80 ${sp.size} ${sp.color}`}
        />
      ))}
    </>
  );
}

export function GameVfxBurst({ kind, className = '' }: GameVfxBurstProps) {
  if (kind === 'slash') {
    return (
      <div className={`pointer-events-none relative h-40 w-40 ${className}`}>
        <svg
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          className="animate-pixel-vfx-burst pixel-art absolute top-1/2 left-1/2 h-36 w-36"
        >
          {/* Stepped 16x16 pixel diagonal slash */}
          <rect x="12" y="1" width="3" height="2" fill="#ef4444" />
          <rect x="10" y="3" width="3" height="2" fill="#fde047" />
          <rect x="8" y="5" width="3" height="2" fill="#ffffff" />
          <rect x="6" y="7" width="3" height="2" fill="#ffffff" />
          <rect x="4" y="9" width="3" height="2" fill="#ffffff" />
          <rect x="2" y="11" width="3" height="2" fill="#fde047" />
          <rect x="1" y="13" width="2" height="2" fill="#ef4444" />
          {/* Highlight core trail */}
          <rect x="11" y="2" width="2" height="2" fill="#ffffff" />
          <rect x="9" y="4" width="2" height="2" fill="#ffffff" />
          <rect x="3" y="10" width="2" height="2" fill="#ffffff" />
        </svg>
        <PixelSparks items={SLASH_SPARKS} />
      </div>
    );
  }

  if (kind === 'skill') {
    return (
      <div className={`pointer-events-none relative h-44 w-44 ${className}`}>
        <div className="animate-pixel-vfx-burst absolute top-1/2 left-1/2 h-28 w-28 border-4 border-cyan-300 bg-fuchsia-500/15 shadow-[0_0_0_2px_#000]" />
        <svg
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          className="animate-pixel-vfx-burst pixel-art absolute top-1/2 left-1/2 h-40 w-40"
        >
          {/* Pixel lightning bolt & star */}
          <rect x="7" y="1" width="3" height="2" fill="#ffffff" />
          <rect x="6" y="3" width="3" height="2" fill="#38bdf8" />
          <rect x="5" y="5" width="5" height="2" fill="#ffffff" />
          <rect x="4" y="7" width="8" height="2" fill="#fde047" />
          <rect x="7" y="9" width="3" height="2" fill="#c084fc" />
          <rect x="6" y="11" width="3" height="2" fill="#ffffff" />
          <rect x="5" y="13" width="2" height="2" fill="#38bdf8" />
          {/* Cross flare */}
          <rect x="2" y="7" width="2" height="2" fill="#38bdf8" />
          <rect x="12" y="7" width="2" height="2" fill="#c084fc" />
        </svg>
        <PixelSparks items={SKILL_SPARKS} />
      </div>
    );
  }

  if (kind === 'ultimate') {
    return (
      <div className={`pointer-events-none relative h-52 w-52 ${className}`}>
        <div className="animate-pixel-vfx-burst absolute top-1/2 left-1/2 h-36 w-36 border-4 border-amber-300 bg-amber-500/20 shadow-[0_0_0_3px_#000]" />
        <svg
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          className="animate-pixel-vfx-burst pixel-art absolute top-1/2 left-1/2 h-44 w-44"
        >
          {/* Twin X slash + golden pixel beam */}
          <rect x="7" y="0" width="2" height="16" fill="#fde047" />
          <rect x="2" y="2" width="2" height="2" fill="#ffffff" />
          <rect x="4" y="4" width="2" height="2" fill="#fb923c" />
          <rect x="10" y="10" width="2" height="2" fill="#fb923c" />
          <rect x="12" y="12" width="2" height="2" fill="#ffffff" />
          <rect x="12" y="2" width="2" height="2" fill="#ffffff" />
          <rect x="10" y="4" width="2" height="2" fill="#38bdf8" />
          <rect x="4" y="10" width="2" height="2" fill="#38bdf8" />
          <rect x="2" y="12" width="2" height="2" fill="#ffffff" />
          <rect x="6" y="6" width="4" height="4" fill="#ffffff" />
        </svg>
        <PixelSparks items={[...SKILL_SPARKS, ...SLASH_SPARKS.slice(0, 2)]} />
      </div>
    );
  }

  if (kind === 'heal') {
    const crosses = [
      { left: '16%', top: '58%', delay: '0ms', color: '#34d399' },
      { left: '46%', top: '44%', delay: '60ms', color: '#6ee7b7' },
      { left: '72%', top: '60%', delay: '110ms', color: '#34d399' },
      { left: '28%', top: '34%', delay: '150ms', color: '#ffffff' },
      { left: '62%', top: '32%', delay: '200ms', color: '#a7f3d0' },
      { left: '38%', top: '66%', delay: '230ms', color: '#10b981' },
    ];
    return (
      <div className={`pointer-events-none relative h-40 w-40 ${className}`}>
        <div className="animate-pixel-vfx-burst absolute top-1/2 left-1/2 h-28 w-28 border-4 border-emerald-300 bg-emerald-400/15 shadow-[0_0_0_2px_#000]" />
        {crosses.map((c, idx) => (
          <svg
            key={idx}
            viewBox="0 0 5 5"
            shapeRendering="crispEdges"
            style={{ left: c.left, top: c.top, animationDelay: c.delay }}
            className="animate-pixel-heal-rise pixel-art absolute h-6 w-6 drop-shadow-[2px_2px_0_#000]"
          >
            <rect x="2" y="0" width="1" height="5" fill={c.color} />
            <rect x="0" y="2" width="5" height="1" fill={c.color} />
          </svg>
        ))}
      </div>
    );
  }

  if (kind === 'explosion') {
    return (
      <div className={`pointer-events-none relative h-44 w-44 ${className}`}>
        <svg
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          className="animate-pixel-vfx-burst pixel-art absolute top-1/2 left-1/2 h-40 w-40"
        >
          {/* Outer red flame */}
          <rect x="4" y="1" width="8" height="2" fill="#dc2626" />
          <rect x="2" y="3" width="12" height="10" fill="#dc2626" />
          <rect x="4" y="13" width="8" height="2" fill="#dc2626" />
          {/* Mid orange layer */}
          <rect x="4" y="3" width="8" height="10" fill="#f97316" />
          <rect x="3" y="5" width="10" height="6" fill="#f97316" />
          {/* Yellow core */}
          <rect x="5" y="5" width="6" height="6" fill="#facc15" />
          {/* White hot center */}
          <rect x="6" y="6" width="4" height="4" fill="#ffffff" />
        </svg>
        <PixelSparks items={EXPLOSION_SPARKS} />
      </div>
    );
  }

  // loot
  return (
    <div className={`pointer-events-none relative h-40 w-40 ${className}`}>
      <div className="animate-pixel-vfx-burst absolute top-1/2 left-1/2 h-28 w-28 border-4 border-amber-300 bg-amber-400/15 shadow-[0_0_0_2px_#000]" />
      <svg
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        className="animate-pixel-vfx-burst pixel-art absolute top-1/2 left-1/2 h-36 w-36"
      >
        <rect x="7" y="1" width="2" height="14" fill="#fde047" />
        <rect x="1" y="7" width="14" height="2" fill="#fde047" />
        <rect x="4" y="4" width="8" height="8" fill="#facc15" />
        <rect x="6" y="6" width="4" height="4" fill="#ffffff" />
      </svg>
      <PixelSparks items={SLASH_SPARKS} />
    </div>
  );
}

interface OrnateFrameOverlayProps {
  opacityClass?: string;
  className?: string;
}

export function OrnateFrameOverlay({
  opacityClass = 'opacity-80',
  className = '',
}: OrnateFrameOverlayProps) {
  return (
    <div className={`pointer-events-none absolute inset-2 ${opacityClass} ${className}`}>
      {/* Top-Left pixel corner bracket */}
      <div className="absolute top-0 left-0 h-4 w-4 border-t-4 border-l-4 border-amber-300 shadow-[inset_2px_2px_0_#92400e]" />
      {/* Top-Right pixel corner bracket */}
      <div className="absolute top-0 right-0 h-4 w-4 border-t-4 border-r-4 border-amber-300 shadow-[inset_-2px_2px_0_#92400e]" />
      {/* Bottom-Left pixel corner bracket */}
      <div className="absolute bottom-0 left-0 h-4 w-4 border-b-4 border-l-4 border-amber-300 shadow-[inset_2px_-2px_0_#92400e]" />
      {/* Bottom-Right pixel corner bracket */}
      <div className="absolute right-0 bottom-0 h-4 w-4 border-r-4 border-b-4 border-amber-300 shadow-[inset_-2px_-2px_0_#92400e]" />
    </div>
  );
}

interface OrnateDividerProps {
  className?: string;
}

export function OrnateDivider({ className = '' }: OrnateDividerProps) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <svg viewBox="0 0 88 8" shapeRendering="crispEdges" className="pixel-art h-2.5 w-44">
        <rect x="0" y="3" width="34" height="2" fill="#92400e" />
        <rect x="4" y="3" width="30" height="2" fill="#f59e0b" />
        <rect x="40" y="1" width="8" height="6" fill="#fde047" />
        <rect x="42" y="3" width="4" height="2" fill="#ffffff" />
        <rect x="54" y="3" width="34" height="2" fill="#92400e" />
        <rect x="54" y="3" width="30" height="2" fill="#f59e0b" />
      </svg>
    </div>
  );
}
