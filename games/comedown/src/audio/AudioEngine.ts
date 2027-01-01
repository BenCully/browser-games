import { getAudioContext, resumeAudioContext, suspendAudioContext } from './context';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private userMaster: GainNode | null = null;
  private ambientNodes: AudioNode[] = [];
  private started = false;
  private worldActive = false;
  private worldTimer: number | null = null;
  private worldArmedOnce = false;
  private masterVol = 1;
  private sfxVol = 1;
  private muted = false;

  ready(): boolean {
    return this.ctx?.state === 'running';
  }

  async unlock(): Promise<void> {
    if (!this.ctx) {
      this.ctx = getAudioContext();
      this.master = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.userMaster = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.sfxGain.gain.value = this.sfxVol;
      this.userMaster.gain.value = this.muted || this.masterVol <= 0 ? 0 : this.masterVol;
      this.master.connect(this.sfxGain);
      this.sfxGain.connect(this.userMaster);
      this.userMaster.connect(this.ctx.destination);
      this.applyUserGains();
    }
    await resumeAudioContext(this.ctx);
    if (!this.started) {
      this.started = true;
      this.startAmbient();
    }
    this.applyWorldGain(false);
    this.armWorld();
  }

  setMix(masterVol: number, sfxVol: number, muted: boolean): void {
    this.masterVol = masterVol;
    this.sfxVol = sfxVol;
    this.muted = muted;
    this.applyUserGains();
  }

  mixState(): { master: number; sfx: number; user: number; muted: boolean; world: number } {
    return {
      master: this.userMaster?.gain.value ?? (this.muted ? 0 : this.masterVol),
      sfx: this.sfxGain?.gain.value ?? this.sfxVol,
      user: this.muted ? 0 : this.masterVol,
      muted: this.muted,
      world: this.master?.gain.value ?? (this.worldActive ? 0.35 : 0),
    };
  }

  private applyUserGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sfxGain) {
      this.sfxGain.gain.cancelScheduledValues(now);
      if (this.sfxVol <= 0) this.sfxGain.gain.setValueAtTime(0, now);
      else this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.02);
    }
    if (this.userMaster) {
      this.userMaster.gain.cancelScheduledValues(now);
      if (this.muted || this.masterVol <= 0) this.userMaster.gain.setValueAtTime(0, now);
      else this.userMaster.gain.setTargetAtTime(this.masterVol, now, 0.02);
    }
  }

  private applyWorldGain(smooth: boolean): void {
    if (!this.ctx || !this.master) return;
    const target = this.worldActive ? 0.35 : 0;
    if (smooth) this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    else this.master.gain.value = target;
  }

  setWorldActive(active: boolean): void {
    if (this.worldActive === active) {
      if (active) this.armWorld();
      return;
    }
    this.worldActive = active;
    if (!this.ctx || !this.master) {
      if (!active) this.clearWorldTimer();
      return;
    }
    if (active) {
      const ctx = this.ctx;
      void resumeAudioContext(ctx).then(() => {
        if (!this.worldActive || !this.master || this.ctx !== ctx) return;
        this.applyWorldGain(true);
        this.armWorld();
      });
      return;
    }
    this.clearWorldTimer();
    this.applyWorldGain(true);
    if (typeof document !== 'undefined' && document.hidden) {
      void suspendAudioContext(this.ctx);
    }
  }

  private startAmbient(): void {
    const ctx = this.ctx!;
    const master = this.master!;

    // City hum
    const hum = ctx.createOscillator();
    const humGain = ctx.createGain();
    const humFilter = ctx.createBiquadFilter();
    hum.type = 'sawtooth';
    hum.frequency.value = 55;
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 180;
    humGain.gain.value = 0.04;
    hum.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(master);
    hum.start();
    this.ambientNodes.push(hum, humGain, humFilter);

    // Distant traffic noise via filtered noise
    const bufferSize = 2 * ctx.sampleRate;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 400;
    noiseFilter.Q.value = 0.5;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.03;
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    noise.start();
    this.ambientNodes.push(noise, noiseFilter, noiseGain);
  }

  private armWorld(): void {
    if (!this.started || !this.worldActive || this.worldTimer != null) return;
    const next = this.worldArmedOnce ? 8000 + Math.random() * 14000 : 4000;
    this.worldArmedOnce = true;
    this.worldTimer = window.setTimeout(() => {
      this.worldTimer = null;
      if (!this.worldActive || !this.ctx || !this.master) return;
      if (this.ctx.state === 'running') {
        const roll = Math.random();
        if (roll < 0.45) this.playSirenWhoop();
        else if (roll < 0.75) this.playTrainRumble();
        else this.playDistantHorn();
      }
      this.armWorld();
    }, next);
  }

  private clearWorldTimer(): void {
    if (this.worldTimer == null) return;
    window.clearTimeout(this.worldTimer);
    this.worldTimer = null;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gainVal: number,
    when = 0,
  ): void {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gainVal, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  playSirenWhoop(): void {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, t0);
    osc.frequency.linearRampToValueAtTime(900, t0 + 0.7);
    osc.frequency.linearRampToValueAtTime(600, t0 + 1.4);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 1.7);
  }

  playTrainRumble(): void {
    this.tone(80, 1.8, 'sawtooth', 0.04);
    this.tone(120, 1.2, 'triangle', 0.02, 0.3);
  }

  playDistantHorn(): void {
    this.tone(220, 0.4, 'square', 0.025);
    this.tone(180, 0.5, 'square', 0.02, 0.35);
  }

  sfxHit(): void {
    this.tone(90, 0.12, 'square', 0.08);
    this.tone(180, 0.08, 'sawtooth', 0.05, 0.02);
  }

  sfxSwing(): void {
    this.tone(320, 0.08, 'triangle', 0.04);
  }

  sfxGun(): void {
    this.tone(140, 0.15, 'sawtooth', 0.1);
    this.tone(60, 0.2, 'square', 0.08, 0.02);
  }

  sfxPickup(): void {
    this.tone(520, 0.08, 'sine', 0.05);
    this.tone(780, 0.1, 'sine', 0.04, 0.06);
  }

  sfxBuy(): void {
    this.tone(440, 0.1, 'triangle', 0.05);
    this.tone(660, 0.12, 'triangle', 0.04, 0.08);
  }

  sfxHurt(): void {
    this.tone(110, 0.2, 'sawtooth', 0.07);
  }

  sfxLevel(): void {
    this.tone(392, 0.12, 'sine', 0.06);
    this.tone(523, 0.12, 'sine', 0.06, 0.12);
    this.tone(659, 0.2, 'sine', 0.06, 0.24);
  }

  sfxUi(): void {
    this.tone(300, 0.05, 'sine', 0.03);
  }

  sfxRat(): void {
    this.tone(1400, 0.05, 'square', 0.03);
    this.tone(1800, 0.04, 'square', 0.02, 0.04);
  }

  sfxItem(): void {
    this.tone(360, 0.07, 'triangle', 0.04);
    this.tone(540, 0.08, 'sine', 0.03, 0.05);
  }

  sfxWheels(speed: number): void {
    if (speed < 1.2) return;
    this.tone(70 + speed * 8, 0.08, 'sawtooth', 0.018);
  }

  sfxBail(): void {
    this.tone(80, 0.16, 'square', 0.07);
    this.tone(140, 0.1, 'sawtooth', 0.04, 0.04);
  }
}
