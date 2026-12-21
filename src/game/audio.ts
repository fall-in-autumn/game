/**
 * Zero-dependency Web Audio API procedural sound synthesizer + dynamic party BGM sequencer.
 */

export type BgmTrack = 'lobby' | 'match' | 'podium' | 'none';

interface TrackDef {
  bpm: number;
  melody: number[]; // MIDI note numbers (0 = rest), 32 eighth-note steps
  bass: number[]; // MIDI note numbers (0 = rest), 32 eighth-note steps
  chords: (number[] | null)[]; // 32 eighth-note steps
  kickSteps: number[];
  snareSteps: number[];
  hatAccentSteps: number[];
  leadWave: OscillatorType;
  bassWave: OscillatorType;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 32-step (4-bar, 8th-note) cheerful game-show tracks
const TRACKS: Record<Exclude<BgmTrack, 'none'>, TrackDef> = {
  // Sunny tropical sky-plaza bounce (C major -> Am -> F -> G7)
  lobby: {
    bpm: 118,
    leadWave: 'triangle',
    bassWave: 'sine',
    melody: [
      72, 0, 76, 79, 0, 76, 74, 72,
      76, 0, 72, 69, 0, 72, 74, 0,
      77, 0, 81, 79, 0, 77, 76, 72,
      74, 76, 79, 0, 83, 0, 79, 0,
    ],
    bass: [
      48, 0, 0, 55, 48, 0, 52, 55,
      45, 0, 0, 52, 45, 0, 48, 52,
      53, 0, 0, 48, 53, 0, 57, 53,
      55, 0, 50, 55, 59, 0, 55, 0,
    ],
    chords: [
      [60, 64, 67], null, null, null, [60, 64, 67], null, null, null,
      [57, 60, 64], null, null, null, [57, 60, 64], null, null, null,
      [53, 57, 60], null, null, null, [53, 57, 60], null, null, null,
      [55, 59, 62], null, null, null, [55, 59, 62], null, [55, 59, 65], null,
    ],
    kickSteps: [0, 4, 8, 12, 16, 20, 24, 28],
    snareSteps: [2, 6, 10, 14, 18, 22, 26, 30],
    hatAccentSteps: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31],
  },
  // High-energy obstacle-course party funk (F major / D minor groove, 138 BPM)
  match: {
    bpm: 138,
    leadWave: 'square',
    bassWave: 'triangle',
    melody: [
      77, 0, 81, 0, 84, 81, 79, 77,
      74, 0, 77, 81, 0, 79, 77, 0,
      82, 0, 81, 79, 77, 0, 79, 81,
      84, 84, 86, 0, 84, 81, 79, 0,
    ],
    bass: [
      53, 53, 0, 60, 53, 0, 57, 60,
      50, 50, 0, 57, 50, 0, 53, 57,
      46, 46, 0, 53, 46, 0, 50, 53,
      48, 0, 55, 48, 60, 0, 55, 52,
    ],
    chords: [
      [65, 69, 72], null, [65, 69, 72], null, null, [65, 69, 72], null, null,
      [62, 65, 69], null, [62, 65, 69], null, null, [62, 65, 69], null, null,
      [58, 62, 65], null, [58, 62, 65], null, null, [58, 62, 65], null, null,
      [60, 64, 67], null, [60, 64, 67], null, [60, 64, 67, 70], null, null, null,
    ],
    kickSteps: [0, 3, 4, 8, 11, 12, 16, 19, 20, 24, 27, 28, 30],
    snareSteps: [2, 6, 10, 14, 18, 22, 26, 30],
    hatAccentSteps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
  },
  // Celebratory championship podium fanfare loop (126 BPM)
  podium: {
    bpm: 126,
    leadWave: 'triangle',
    bassWave: 'triangle',
    melody: [
      72, 76, 79, 84, 0, 84, 83, 84,
      81, 0, 77, 81, 79, 0, 76, 0,
      74, 77, 81, 86, 0, 84, 83, 81,
      79, 83, 86, 0, 84, 0, 84, 0,
    ],
    bass: [
      48, 0, 55, 0, 48, 0, 52, 55,
      53, 0, 57, 0, 48, 0, 55, 0,
      50, 0, 57, 0, 53, 0, 57, 0,
      55, 0, 59, 55, 48, 0, 55, 0,
    ],
    chords: [
      [60, 64, 67], null, null, null, [60, 64, 67], null, null, null,
      [53, 57, 60], null, null, null, [60, 64, 67], null, null, null,
      [50, 53, 57], null, null, null, [53, 57, 60], null, null, null,
      [55, 59, 62], null, [55, 59, 65], null, [60, 64, 67, 72], null, null, null,
    ],
    kickSteps: [0, 4, 8, 12, 16, 20, 24, 28],
    snareSteps: [2, 6, 10, 14, 18, 22, 26, 29, 30],
    hatAccentSteps: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31],
  },
};

const BGM_VOLUME_STORAGE_KEY = 'tumble_royale_bgm_vol_v1';
const BGM_MAX_GAIN = 0.34;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bgmBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmEnabled = true;
  private bgmVolume = 0.65;
  private activeTrack: BgmTrack = 'lobby';
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(BGM_VOLUME_STORAGE_KEY);
        if (saved !== null) {
          const parsed = Number(saved);
          if (Number.isFinite(parsed)) {
            this.bgmVolume = Math.max(0, Math.min(1, parsed));
            if (this.bgmVolume === 0) {
              this.bgmEnabled = false;
            }
          }
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  private getEffectiveBgmGain(): number {
    if (this.muted || !this.bgmEnabled || this.activeTrack === 'none' || this.bgmVolume <= 0) {
      return 0;
    }
    // Smooth perceptual curve
    return Math.pow(this.bgmVolume, 1.2) * BGM_MAX_GAIN;
  }

  private ensureContext(allowWhenMuted = false): AudioContext | null {
    if (this.muted && !allowWhenMuted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Warm low-pass filtered master bus for BGM so it sits comfortably beneath SFX
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3600;
      filter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.value = this.getEffectiveBgmGain();

      filter.connect(gain);
      gain.connect(this.ctx.destination);
      this.bgmBus = gain;
      // Store filter reference on bus input by exposing filter via helper
      (this.bgmBus as unknown as { _input: BiquadFilterNode })._input = filter;

      // Pre-build short white noise buffer for snare & hi-hat
      const len = Math.floor(this.ctx.sampleRate * 0.16);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getBgmInput(): AudioNode | null {
    if (!this.bgmBus) return null;
    return (this.bgmBus as unknown as { _input?: BiquadFilterNode })._input || this.bgmBus;
  }

  private updateBgmBusVolume(): void {
    if (!this.ctx || !this.bgmBus) return;
    const target = this.getEffectiveBgmGain();
    this.bgmBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.updateBgmBusVolume();
    if (muted) {
      this.stopScheduler();
    } else if (this.bgmEnabled && this.bgmVolume > 0 && this.activeTrack !== 'none') {
      this.startScheduler();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (enabled && this.bgmVolume <= 0) {
      this.bgmVolume = 0.5;
      try {
        localStorage.setItem(BGM_VOLUME_STORAGE_KEY, String(this.bgmVolume));
      } catch {
        // Ignore storage errors
      }
    }
    this.updateBgmBusVolume();
    if (!enabled) {
      this.stopScheduler();
    } else if (!this.muted && this.bgmVolume > 0 && this.activeTrack !== 'none') {
      this.unlock();
      this.startScheduler();
    }
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public setBgmVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.65));
    this.bgmVolume = Math.round(clamped * 100) / 100;
    try {
      localStorage.setItem(BGM_VOLUME_STORAGE_KEY, String(this.bgmVolume));
    } catch {
      // Ignore storage errors
    }
    if (this.bgmVolume <= 0) {
      this.bgmEnabled = false;
      this.updateBgmBusVolume();
      this.stopScheduler();
    } else {
      this.bgmEnabled = true;
      if (!this.muted) {
        this.unlock();
      }
      this.updateBgmBusVolume();
      if (!this.muted && this.activeTrack !== 'none') {
        this.startScheduler();
      }
    }
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public setBgmTrack(track: BgmTrack): void {
    if (this.activeTrack === track && this.schedulerId !== null) return;
    this.activeTrack = track;
    this.currentStep = 0;
    if (track === 'none') {
      this.updateBgmBusVolume();
      this.stopScheduler();
      return;
    }
    if (!this.muted && this.bgmEnabled && this.bgmVolume > 0 && this.ctx && this.ctx.state === 'running') {
      this.updateBgmBusVolume();
      this.startScheduler();
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    this.updateBgmBusVolume();
    if (!this.muted && this.bgmEnabled && this.bgmVolume > 0 && this.activeTrack !== 'none') {
      this.startScheduler();
    }
  }

  private startScheduler(): void {
    if (this.schedulerId !== null || typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.nextStepTime = ctx.currentTime + 0.05;
    this.schedulerId = window.setInterval(() => this.scheduleAhead(), 40);
  }

  private stopScheduler(): void {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private scheduleAhead(): void {
    if (this.muted || !this.bgmEnabled || this.activeTrack === 'none') {
      this.stopScheduler();
      return;
    }
    const ctx = this.ctx;
    const busInput = this.getBgmInput();
    if (!ctx || !busInput || ctx.state !== 'running') return;

    const track = TRACKS[this.activeTrack];
    const eighthSec = 60 / track.bpm / 2;

    // Catch up cleanly if tab was backgrounded
    if (this.nextStepTime < ctx.currentTime - 0.3) {
      this.nextStepTime = ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < ctx.currentTime + 0.14) {
      this.playBgmStep(ctx, busInput, track, this.currentStep, this.nextStepTime, eighthSec);
      this.nextStepTime += eighthSec;
      this.currentStep = (this.currentStep + 1) % 32;
    }
  }

  private playBgmStep(
    ctx: AudioContext,
    dest: AudioNode,
    track: TrackDef,
    step: number,
    time: number,
    stepDur: number
  ): void {
    // 1. Lead Melody
    const leadNote = track.melody[step];
    if (leadNote > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = track.leadWave;
      osc.frequency.setValueAtTime(midiToFreq(leadNote), time);
      const peak = track.leadWave === 'square' ? 0.11 : 0.22;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 0.92);
      osc.connect(gain).connect(dest);
      osc.start(time);
      osc.stop(time + stepDur);
    }

    // 2. Bouncy Bassline
    const bassNote = track.bass[step];
    if (bassNote > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = track.bassWave;
      osc.frequency.setValueAtTime(midiToFreq(bassNote), time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.26, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 0.95);
      osc.connect(gain).connect(dest);
      osc.start(time);
      osc.stop(time + stepDur);
    }

    // 3. Warm Staccato Chords
    const chord = track.chords[step];
    if (chord && chord.length > 0) {
      for (const midi of chord) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), time);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(0.065, time + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.45);
        osc.connect(gain).connect(dest);
        osc.start(time);
        osc.stop(time + stepDur * 1.5);
      }
    }

    // 4. Punchy Kick Drum
    if (track.kickSteps.includes(step)) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
      gain.gain.setValueAtTime(0.38, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
      osc.connect(gain).connect(dest);
      osc.start(time);
      osc.stop(time + 0.12);
    }

    // 5. Snappy Snare / Clap
    if (this.noiseBuffer && track.snareSteps.includes(step)) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.085);
      src.connect(bp).connect(gain).connect(dest);
      src.start(time);
      src.stop(time + 0.095);
    }

    // 6. Crisp Offbeat Hi-Hat
    if (this.noiseBuffer && track.hatAccentSteps.includes(step)) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.045, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
      src.connect(hp).connect(gain).connect(dest);
      src.start(time);
      src.stop(time + 0.04);
    }
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playDive(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.16);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playBounce(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.22);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playTileCrack(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.06);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playRingCollect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [660, 880, 1175].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playCountdown(isGo: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) {
      osc.frequency.exponentialRampToValueAtTime(1174, now + 0.22);
    }
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.34 : 0.18));
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isGo ? 0.36 : 0.2));
  }

  public playQualify(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playEliminate(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [330, 277, 220];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const offsets = [0, 0.09, 0.18, 0.27, 0.42, 0.54];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + offsets[i];
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.37);
    });
  }

  public playPowerUp(kind: 'speed' | 'jump' | 'shield' | 'star'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const seq =
      kind === 'speed'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'jump'
        ? [440, 587.33, 880, 1174.66]
        : kind === 'shield'
        ? [392, 523.25, 659.25, 783.99]
        : [783.99, 1046.5, 1318.51];
    seq.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'shield' ? 'sine' : 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playShockwave(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.32);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);

    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(620, now);
    pop.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    popGain.gain.setValueAtTime(0.14, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    pop.connect(popGain).connect(ctx.destination);
    pop.start(now);
    pop.stop(now + 0.16);
  }

  public playQuizCorrect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playQuizWrong(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 174.61].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.13;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playGateOpen(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.22);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}

export const soundEngine = new SoundEngine();
