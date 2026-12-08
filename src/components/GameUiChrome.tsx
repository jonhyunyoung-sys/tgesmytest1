export type GameVfxKind = 'slash' | 'skill' | 'ultimate' | 'heal' | 'explosion' | 'loot';

interface GameVfxBurstProps {
  kind: GameVfxKind;
  className?: string;
}

export function GameVfxBurst({ kind, className = '' }: GameVfxBurstProps) {
  if (kind === 'slash') {
    return (
      <div className={`pointer-events-none relative h-40 w-40 ${className}`}>
        <img
          src="images/kenney/v2/vfx_slash_1.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-36 w-36 object-contain"
        />
        <img
          src="images/kenney/v2/vfx_spark.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-28 w-28 object-contain"
        />
      </div>
    );
  }

  if (kind === 'skill') {
    return (
      <div className={`pointer-events-none relative h-44 w-44 ${className}`}>
        <img
          src="images/kenney/v2/vfx_light.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-40 w-40 object-contain"
        />
        <img
          src="images/kenney/v2/vfx_magic_burst.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-36 w-36 object-contain"
        />
        <img
          src="images/kenney/v2/vfx_slash_2.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-36 w-36 object-contain"
        />
      </div>
    );
  }

  if (kind === 'ultimate') {
    return (
      <div className={`pointer-events-none relative h-52 w-52 ${className}`}>
        <img
          src="images/kenney/v2/vfx_light.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-48 w-48 object-contain"
        />
        <img
          src="images/kenney/v2/vfx_magic_burst.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-44 w-44 object-contain"
        />
        <img
          src="images/kenney/v2/vfx_flame.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-40 w-40 object-contain"
        />
        <img
          src="images/kenney/v2/vfx_star.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-32 w-32 object-contain"
        />
      </div>
    );
  }

  if (kind === 'heal') {
    return (
      <div className={`pointer-events-none relative h-40 w-40 ${className}`}>
        <img
          src="images/kenney/v2/vfx_magic_ring.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-36 w-36 object-contain"
        />
        <img
          src="images/kenney/v2/vfx_star.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-28 w-28 object-contain"
        />
      </div>
    );
  }

  if (kind === 'explosion') {
    return (
      <div className={`pointer-events-none relative h-44 w-44 ${className}`}>
        <img
          src="images/kenney/v2/vfx_flame.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-40 w-40 object-contain"
        />
        <img
          src="images/kenney/v2/vfx_smoke.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-40 w-40 object-contain opacity-80"
        />
        <img
          src="images/kenney/v2/vfx_spark.png"
          alt=""
          className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-32 w-32 object-contain"
        />
      </div>
    );
  }

  // loot
  return (
    <div className={`pointer-events-none relative h-40 w-40 ${className}`}>
      <img
        src="images/kenney/v2/vfx_light.png"
        alt=""
        className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-40 w-40 object-contain"
      />
      <img
        src="images/kenney/v2/vfx_twirl.png"
        alt=""
        className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-36 w-36 object-contain"
      />
      <img
        src="images/kenney/v2/vfx_star.png"
        alt=""
        className="vfx-screen animate-vfx-burst absolute top-1/2 left-1/2 h-28 w-28 object-contain"
      />
    </div>
  );
}

interface OrnateFrameOverlayProps {
  opacityClass?: string;
  className?: string;
}

export function OrnateFrameOverlay({
  opacityClass = 'opacity-35',
  className = '',
}: OrnateFrameOverlayProps) {
  return (
    <div
      className={`pointer-events-none absolute inset-1.5 rounded-2xl ${opacityClass} ${className}`}
      style={{
        borderStyle: 'solid',
        borderWidth: '14px',
        borderImageSource: 'url(images/kenney/v2/border_gold_ornate.png)',
        borderImageSlice: 16,
        borderImageRepeat: 'stretch',
      }}
    />
  );
}

interface OrnateDividerProps {
  className?: string;
}

export function OrnateDivider({ className = '' }: OrnateDividerProps) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <img
        src="images/kenney/v2/divider_ornate.png"
        alt=""
        className="h-3.5 w-44 object-contain opacity-75 drop-shadow-[0_0_8px_rgba(251,191,36,0.45)]"
      />
    </div>
  );
}
