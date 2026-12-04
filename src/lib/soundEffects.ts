/**
 * Web Audio API 기반 경량 효과음 엔진 (외부 오디오 파일 불필요 · iPad Safari 호환)
 */

class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    options: {
      type?: OscillatorType;
      volume?: number;
      delay?: number;
      endFreq?: number;
    } = {}
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + (options.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = options.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (options.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, options.endFreq), now + duration);
    }

    const vol = options.volume ?? 0.14;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSelect() {
    this.playTone(540, 0.06, { type: 'triangle', volume: 0.08, endFreq: 680 });
  }

  playFocusReady() {
    this.playTone(740, 0.09, { type: 'sine', volume: 0.07 });
    this.playTone(988, 0.14, { type: 'sine', volume: 0.07, delay: 0.07 });
  }

  playCorrect(combo: number) {
    // Pitch gently rises with combo for escalating dopamine!
    const semitoneBoost = Math.min(combo, 8);
    const baseFreq = 523.25 * Math.pow(2, semitoneBoost / 12); // C5 upward

    this.playTone(baseFreq, 0.12, { type: 'triangle', volume: 0.14 });
    this.playTone(baseFreq * 1.25, 0.16, { type: 'triangle', volume: 0.15, delay: 0.07 });
    if (combo >= 3) {
      this.playTone(baseFreq * 1.5, 0.22, { type: 'sine', volume: 0.16, delay: 0.14 });
    }
    if (combo >= 5) {
      this.playTone(baseFreq * 2, 0.28, { type: 'sine', volume: 0.14, delay: 0.21 });
    }
  }

  playRushWarning() {
    this.playTone(340, 0.1, { type: 'triangle', volume: 0.1 });
    this.playTone(310, 0.14, { type: 'triangle', volume: 0.09, delay: 0.1 });
  }

  playCriticalLoss(severe = false) {
    // Visceral power-down & shatter impact
    this.playTone(severe ? 260 : 220, 0.22, {
      type: 'sawtooth',
      volume: severe ? 0.16 : 0.13,
      endFreq: 95,
    });
    this.playTone(170, 0.34, {
      type: 'sawtooth',
      volume: severe ? 0.15 : 0.12,
      delay: 0.11,
      endFreq: 62,
    });
    if (severe) {
      this.playTone(125, 0.4, {
        type: 'square',
        volume: 0.1,
        delay: 0.22,
        endFreq: 48,
      });
    }
  }

  playBadge() {
    const notes = [659.25, 880, 1174.66, 1318.51];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, { type: 'sine', volume: 0.11, delay: idx * 0.065 });
    });
  }

  playUnitClear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, { type: 'triangle', volume: 0.14, delay: idx * 0.09 });
    });
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.45 : 0.18, {
        type: 'triangle',
        volume: 0.15,
        delay: idx * 0.09,
      });
    });
  }
}

export const gameSound = new GameSoundEngine();
