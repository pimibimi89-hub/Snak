class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore autoplay rejection until next gesture
      });
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playStart(): void {
    this.tone(330, 440, 0.09, 'triangle', 0.11, 0);
    this.tone(440, 660, 0.14, 'triangle', 0.11, 0.06);
  }

  public playTurn(): void {
    this.tone(240, 290, 0.032, 'sine', 0.03, 0);
  }

  public playEat(combo: number): void {
    const pitchBoost = Math.min(combo, 8) * 28;
    this.tone(420 + pitchBoost, 680 + pitchBoost, 0.11, 'sine', 0.13, 0);
    this.tone(640 + pitchBoost, 960 + pitchBoost, 0.09, 'triangle', 0.08, 0.03);
  }

  public playBonus(): void {
    this.tone(523.25, 587.33, 0.09, 'triangle', 0.12, 0);
    this.tone(659.25, 783.99, 0.09, 'triangle', 0.12, 0.055);
    this.tone(1046.5, 1318.5, 0.18, 'sine', 0.12, 0.11);
  }

  public playLevelUp(): void {
    this.tone(440, 440, 0.09, 'triangle', 0.11, 0);
    this.tone(554.37, 554.37, 0.09, 'triangle', 0.11, 0.075);
    this.tone(659.25, 880, 0.22, 'sine', 0.13, 0.15);
  }

  public playPause(): void {
    this.tone(480, 320, 0.08, 'sine', 0.08, 0);
  }

  public playResume(): void {
    this.tone(320, 500, 0.08, 'sine', 0.08, 0);
  }

  public playGameOver(isNewBest: boolean): void {
    this.tone(310, 140, 0.24, 'sawtooth', 0.09, 0);
    this.tone(200, 82, 0.36, 'sawtooth', 0.08, 0.16);
    if (isNewBest) {
      this.tone(523.25, 523.25, 0.11, 'triangle', 0.1, 0.44);
      this.tone(659.25, 659.25, 0.11, 'triangle', 0.1, 0.54);
      this.tone(783.99, 1046.5, 0.26, 'sine', 0.12, 0.64);
    }
  }
}

export const soundEngine = new SoundEngine();
