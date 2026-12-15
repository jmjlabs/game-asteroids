export class AsteroidsAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public toggle(): boolean {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public playLaser(): void {
    this.sweep(780, 220, 0.075, "sawtooth", 0.07);
  }

  public playExplosion(scale: "LARGE" | "MEDIUM" | "SMALL"): void {
    const freq = scale === "LARGE" ? 75 : scale === "MEDIUM" ? 115 : 165;
    const dur = scale === "LARGE" ? 0.24 : scale === "MEDIUM" ? 0.16 : 0.11;
    this.sweep(freq, 38, dur, "triangle", 0.11);
  }

  public playThrustPulse(): void {
    this.sweep(95, 58, 0.045, "sawtooth", 0.035);
  }

  public playHyperspace(): void {
    this.sweep(320, 920, 0.12, "sine", 0.07);
  }

  public playExtraLife(): void {
    this.sweep(520, 1040, 0.22, "triangle", 0.09);
  }

  private sweep(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    peakGain: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }
}
