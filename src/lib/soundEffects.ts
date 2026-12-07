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

  playThemeActionSuccess(theme: 'rhythm' | 'jump' | 'tower' | 'rocket', combo: number) {
    const boost = Math.min(combo, 8);
    const scale = Math.pow(2, boost / 12);

    if (theme === 'rhythm') {
      // Snappy rhythm clap/synth chord on beat!
      this.playTone(587.33 * scale, 0.1, { type: 'square', volume: 0.09 });
      this.playTone(880 * scale, 0.18, { type: 'triangle', volume: 0.15, delay: 0.04 });
      this.playTone(1174.66 * scale, 0.24, { type: 'sine', volume: 0.14, delay: 0.1 });
      return;
    }

    if (theme === 'jump') {
      // Classic arcade spring/jump sweep upward!
      this.playTone(320 * scale, 0.19, {
        type: 'triangle',
        volume: 0.15,
        endFreq: 780 * scale,
      });
      this.playTone(880 * scale, 0.14, { type: 'sine', volume: 0.12, delay: 0.14 });
      return;
    }

    if (theme === 'tower') {
      // Crisp block slam + rising crystal chime
      this.playTone(165, 0.09, { type: 'triangle', volume: 0.16, endFreq: 90 });
      this.playTone(523.25 * scale, 0.14, { type: 'sine', volume: 0.13, delay: 0.06 });
      this.playTone(659.25 * scale, 0.2, { type: 'sine', volume: 0.14, delay: 0.13 });
      return;
    }

    // rocket: thermal ignition whoosh + ascent tone
    this.playTone(140, 0.32, { type: 'sawtooth', volume: 0.1, endFreq: 420 * scale });
    this.playTone(523.25 * scale, 0.22, { type: 'triangle', volume: 0.14, delay: 0.12, endFreq: 783.99 * scale });
  }

  playThemeActionFail(theme: 'rhythm' | 'jump' | 'tower' | 'rocket', severe = false) {
    if (theme === 'rhythm') {
      // Off-key dissonant record scratch / miss buzz
      this.playTone(233, 0.18, { type: 'sawtooth', volume: 0.14, endFreq: 145 });
      this.playTone(218, 0.26, { type: 'square', volume: 0.1, delay: 0.09, endFreq: 92 });
      return;
    }

    if (theme === 'jump') {
      // Comical bonk + downward slide
      this.playTone(180, 0.11, { type: 'square', volume: 0.15, endFreq: 75 });
      this.playTone(260, 0.28, { type: 'sawtooth', volume: 0.12, delay: 0.1, endFreq: 85 });
      return;
    }

    if (theme === 'tower') {
      // Wobble clatter + tumble
      this.playTone(240, 0.12, { type: 'triangle', volume: 0.14, endFreq: 160 });
      this.playTone(170, 0.14, { type: 'sawtooth', volume: 0.13, delay: 0.11, endFreq: 100 });
      this.playTone(120, 0.26, { type: 'sawtooth', volume: 0.12, delay: 0.22, endFreq: 55 });
      return;
    }

    // rocket: engine sputter stall
    this.playTone(190, 0.14, { type: 'sawtooth', volume: 0.14, endFreq: 95 });
    this.playTone(135, 0.16, { type: 'square', volume: 0.1, delay: 0.13, endFreq: 68 });
    if (severe) {
      this.playTone(95, 0.3, { type: 'sawtooth', volume: 0.12, delay: 0.26, endFreq: 45 });
    }
  }

  playBoostToggle(active: boolean) {
    if (active) {
      this.playTone(440, 0.09, { type: 'triangle', volume: 0.11, endFreq: 660 });
      this.playTone(660, 0.14, { type: 'sine', volume: 0.12, delay: 0.06, endFreq: 880 });
    } else {
      this.playTone(520, 0.08, { type: 'triangle', volume: 0.08, endFreq: 360 });
    }
  }

  playShieldActivate() {
    this.playTone(587.33, 0.1, { type: 'sine', volume: 0.11 });
    this.playTone(880, 0.16, { type: 'sine', volume: 0.12, delay: 0.06 });
    this.playTone(1174.66, 0.2, { type: 'triangle', volume: 0.1, delay: 0.12 });
  }

  playShieldBlock() {
    // Metallic protective deflect chime!
    this.playTone(720, 0.14, { type: 'triangle', volume: 0.15, endFreq: 520 });
    this.playTone(1046.5, 0.24, { type: 'sine', volume: 0.14, delay: 0.08 });
  }

  playBossIntro() {
    const notes = [196, 233.08, 261.63, 392];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, { type: 'sawtooth', volume: 0.08, delay: idx * 0.09 });
    });
  }

  playBossDefeat() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.45 : 0.16, {
        type: 'triangle',
        volume: 0.15,
        delay: idx * 0.075,
      });
    });
  }

  playFeverIgnite(tier: 1 | 2 | 3) {
    // Rising thermal ignition sweep + sparkling chord for Fever 3 / Super 5 / Hyper 8!
    const base = tier === 3 ? 659.25 : tier === 2 ? 587.33 : 523.25;
    this.playTone(base * 0.5, 0.32, { type: 'sawtooth', volume: 0.07, endFreq: base * 1.5 });
    const chord = [base, base * 1.25, base * 1.5, base * 2];
    chord.forEach((freq, idx) => {
      this.playTone(freq, 0.28, {
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        volume: 0.11,
        delay: 0.06 + idx * 0.055,
      });
    });
  }

  playCoinPickup() {
    this.playTone(987.77, 0.07, { type: 'sine', volume: 0.1 });
    this.playTone(1318.51, 0.14, { type: 'triangle', volume: 0.11, delay: 0.055 });
  }

  playUpgradeBuy() {
    // Crisp sci-fi level-up arpeggio (Cookie Clicker / Brawl Stars upgrade feel)
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((freq, idx) => {
      this.playTone(freq, idx === notes.length - 1 ? 0.24 : 0.09, {
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        volume: 0.12,
        delay: idx * 0.045,
      });
    });
  }

  playCriticalHit() {
    // Explosive golden critical burst chime
    this.playTone(698.46, 0.11, { type: 'sawtooth', volume: 0.1, endFreq: 1396.91 });
    this.playTone(1046.5, 0.22, { type: 'triangle', volume: 0.14, delay: 0.06 });
    this.playTone(1567.98, 0.28, { type: 'sine', volume: 0.13, delay: 0.12 });
  }

  playQuestClear() {
    // Duolingo-inspired crisp ascending reward chime
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, { type: 'sine', volume: 0.12, delay: idx * 0.065 });
    });
  }

  playCrateReveal(rarity: 'common' | 'rare' | 'legendary') {
    if (rarity === 'legendary') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093];
      notes.forEach((n, idx) => {
        this.playTone(n, idx === notes.length - 1 ? 0.42 : 0.11, {
          type: 'triangle',
          volume: 0.14,
          delay: idx * 0.055,
        });
      });
      return;
    }
    const notes = rarity === 'rare' ? [523.25, 659.25, 987.77, 1318.51] : [440, 587.33, 880];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, { type: 'triangle', volume: 0.12, delay: idx * 0.065 });
    });
  }

  playDiceRoll() {
    // Tactile wooden/acrylic dice clatter clicks
    const clicks = [340, 480, 410, 560, 460, 620];
    clicks.forEach((freq, idx) => {
      this.playTone(freq, 0.045, {
        type: 'triangle',
        volume: 0.11,
        delay: idx * 0.065,
        endFreq: freq * 0.72,
      });
    });
  }

  playTokenHop(stepIdx = 0) {
    const base = 440 + (stepIdx % 6) * 55;
    this.playTone(base, 0.075, { type: 'sine', volume: 0.11, endFreq: base * 1.28 });
  }

  playLabBuild() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.16, { type: 'triangle', volume: 0.13, delay: idx * 0.055 });
    });
  }

  playCurseHit() {
    // Spooky descending curse chord
    this.playTone(311.13, 0.22, { type: 'sawtooth', volume: 0.1, endFreq: 207.65 });
    this.playTone(233.08, 0.28, { type: 'sawtooth', volume: 0.09, delay: 0.12, endFreq: 146.83 });
    this.playTone(155.56, 0.34, { type: 'triangle', volume: 0.12, delay: 0.24, endFreq: 110 });
  }
}

export const gameSound = new GameSoundEngine();
