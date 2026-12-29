const MUTE_STORAGE_KEY = 'bashword_muted_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterInput: AudioNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
      } catch {
        this.muted = false;
      }
      const unlockHandler = () => {
        this.unlock();
      };
      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });
      window.addEventListener('touchstart', unlockHandler, { passive: true });
    }
  }

  public setMuted(value: boolean) {
    this.muted = value;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, value ? '1' : '0');
    } catch {
      // ignore
    }
    if (!value) {
      this.unlock().then(() => this.playPop());
    }
  }

  public async unlock(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master bus: DynamicsCompressor -> Gain -> Destination (prevents clipping & keeps volume warm)
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      const outGain = this.ctx.createGain();
      outGain.gain.setValueAtTime(0.75, this.ctx.currentTime);
      compressor.connect(outGain);
      outGain.connect(this.ctx.destination);

      this.masterInput = compressor;
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // ignore autoplay restrictions until user interacts
      }
    }
  }

  private getReadyContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx || !this.masterInput) {
      void this.unlock();
      return null;
    }
    if (this.ctx.state !== 'running') {
      // Never queue notes onto a suspended context (prevents piled-up glitch blasts on next click)
      void this.ctx.resume().catch(() => {});
      return null;
    }
    return { ctx: this.ctx, out: this.masterInput };
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Warm filtered synth note with smooth ADSR envelope.
   */
  private playNote(opts: {
    freq: number;
    endFreq?: number;
    duration: number;
    type?: OscillatorType;
    gain?: number;
    delay?: number;
    filterHz?: number;
    attack?: number;
  }) {
    const ready = this.getReadyContext();
    if (!ready) return;
    const { ctx, out } = ready;
    const {
      freq,
      endFreq,
      duration,
      type = 'sine',
      gain = 0.16,
      delay = 0,
      filterHz = 2800,
      attack = 0.008,
    } = opts;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterHz, start);
    filter.Q.setValueAtTime(0.8, start);

    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(gain, start + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(filter);
    filter.connect(amp);
    amp.connect(out);

    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  /**
   * Crisp, warm tactile button pop (marimba pluck).
   */
  playPop() {
    this.playNote({
      freq: 580,
      endFreq: 420,
      duration: 0.065,
      type: 'sine',
      gain: 0.16,
      filterHz: 2400,
      attack: 0.004,
    });
  }

  /**
   * Warm two-note chime when submitting a clue.
   */
  playSubmit() {
    this.playNote({
      freq: 523.25, // C5
      duration: 0.11,
      type: 'triangle',
      gain: 0.15,
      filterHz: 2200,
      delay: 0,
    });
    this.playNote({
      freq: 783.99, // G5
      duration: 0.18,
      type: 'sine',
      gain: 0.16,
      filterHz: 3000,
      delay: 0.075,
    });
  }

  /**
   * Punchy, satisfying comic card-crash impact (sub thump + crisp percussive smack).
   */
  playBash() {
    const ready = this.getReadyContext();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    // 1. Tight warm sub-thump (no harsh sawtooth buzz)
    this.playNote({
      freq: 175,
      endFreq: 48,
      duration: 0.19,
      type: 'sine',
      gain: 0.3,
      filterHz: 450,
      attack: 0.003,
    });

    // 2. Bandpass-filtered noise smack (feels like two cards colliding)
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, now);
    bp.Q.setValueAtTime(1.4, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.005);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.13);

    // 3. Soft woody clack overtone
    this.playNote({
      freq: 340,
      endFreq: 190,
      duration: 0.1,
      type: 'triangle',
      gain: 0.14,
      filterHz: 1100,
      delay: 0.015,
    });
  }

  /**
   * Joyful ascending bell arpeggio for a correct guess.
   */
  playSuccess() {
    const notes = [
      { freq: 523.25, delay: 0, duration: 0.14, gain: 0.14 }, // C5
      { freq: 659.25, delay: 0.08, duration: 0.14, gain: 0.15 }, // E5
      { freq: 783.99, delay: 0.16, duration: 0.18, gain: 0.16 }, // G5
      { freq: 1046.5, delay: 0.25, duration: 0.34, gain: 0.18 }, // C6
    ];
    for (const n of notes) {
      this.playNote({
        freq: n.freq,
        duration: n.duration,
        type: 'sine',
        gain: n.gain,
        delay: n.delay,
        filterHz: 3600,
      });
      // Soft harmonic sparkle
      this.playNote({
        freq: n.freq * 2,
        duration: n.duration * 0.6,
        type: 'sine',
        gain: n.gain * 0.22,
        delay: n.delay,
        filterHz: 4200,
      });
    }
  }

  /**
   * Soft, friendly muted two-step downward tone (not an abrasive buzzer).
   */
  playFail() {
    this.playNote({
      freq: 349.23, // F4
      endFreq: 329.63,
      duration: 0.16,
      type: 'triangle',
      gain: 0.16,
      filterHz: 950,
      delay: 0,
    });
    this.playNote({
      freq: 277.18, // C#4
      endFreq: 246.94, // B3
      duration: 0.28,
      type: 'triangle',
      gain: 0.16,
      filterHz: 850,
      delay: 0.14,
    });
  }

  /**
   * Neutral soft whoosh-chime for passing a turn.
   */
  playPass() {
    this.playNote({
      freq: 440,
      endFreq: 330,
      duration: 0.16,
      type: 'sine',
      gain: 0.12,
      filterHz: 1600,
    });
  }

  /**
   * Soft wooden clock tick for final 5 seconds countdown.
   */
  playTick() {
    this.playNote({
      freq: 1080,
      endFreq: 760,
      duration: 0.032,
      type: 'sine',
      gain: 0.09,
      filterHz: 2200,
      attack: 0.002,
    });
  }

  /**
   * Cute bubble pop for floating emoji reactions.
   */
  playReaction() {
    this.playNote({
      freq: 360,
      endFreq: 720,
      duration: 0.07,
      type: 'sine',
      gain: 0.08,
      filterHz: 2400,
      attack: 0.004,
    });
  }
}

export const sound = new SoundEngine();
