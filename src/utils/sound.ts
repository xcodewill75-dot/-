// Audio engine: real MP3 playback for Old God + Web Audio API SFX for chess & cavalry

const OLD_GOD_AUDIO_SRC = '/assets/aistudio/staryi-bog-zdes_t1cKz9n_2_f165d6c9.mp3';
const CHATGPT_LASER_AUDIO_SRC = '/assets/aistudio/4bd08c8067970b7_f14168f6.mp3';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private oldGodAudio: HTMLAudioElement | null = null;
  private chatGptLaserAudio: HTMLAudioElement | null = null;
  private unlocked = false;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    if (this.unlocked || typeof window === 'undefined') return;
    this.unlocked = true;
    this.ensureContext();
    try {
      if (!this.oldGodAudio) {
        this.oldGodAudio = new Audio(OLD_GOD_AUDIO_SRC);
        this.oldGodAudio.preload = 'auto';
        this.oldGodAudio.load();
      }
      if (!this.chatGptLaserAudio) {
        this.chatGptLaserAudio = new Audio(CHATGPT_LASER_AUDIO_SRC);
        this.chatGptLaserAudio.preload = 'auto';
        this.chatGptLaserAudio.load();
      }
      for (const a of [this.oldGodAudio, this.chatGptLaserAudio]) {
        const prevVol = a.volume;
        a.volume = 0;
        const p = a.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            a.pause();
            a.currentTime = 0;
            a.volume = prevVol || 1;
          }).catch(() => {
            a.volume = prevVol || 1;
          });
        } else {
          a.volume = prevVol || 1;
        }
      }
    } catch {
      // Ignore autoplay priming errors
    }
  }

  public playMove() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.065);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playCapture() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playCheck() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [520, 660].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.12, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.26);
    });
  }

  public playChatPing() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Steppe war horn + galloping hooves for Genghis Khan Gambit */
  public playGenghisKhan() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep steppe brass horn
    const hornNotes = [110, 146.83, 164.81];
    hornNotes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      sub.type = 'triangle';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(freq * 0.94, t);
      osc.frequency.linearRampToValueAtTime(freq, t + 0.25);
      sub.frequency.setValueAtTime(freq * 0.5, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, t);
      filter.frequency.linearRampToValueAtTime(980, t + 0.45);
      filter.frequency.linearRampToValueAtTime(280, t + 1.8);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.9);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      sub.start(t);
      osc.stop(t + 1.95);
      sub.stop(t + 1.95);
    });

    // Rhythmic galloping hooves (ta-da-dum x 10)
    const hoofHits = [
      0.15, 0.24, 0.34,
      0.48, 0.56, 0.65,
      0.78, 0.85, 0.94,
      1.05, 1.12, 1.21,
      1.32, 1.39, 1.48,
      1.59, 1.66, 1.74,
      1.86, 1.94,
    ];
    hoofHits.forEach((offset, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const base = i % 3 === 0 ? 115 : i % 3 === 1 ? 150 : 95;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.055);
      gain.gain.setValueAtTime(i > 15 ? 0.13 : 0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.07);
    });

    // Final cavalry slam impact
    const slamT = now + 2.02;
    const slam = ctx.createOscillator();
    const slamGain = ctx.createGain();
    slam.type = 'sine';
    slam.frequency.setValueAtTime(130, slamT);
    slam.frequency.exponentialRampToValueAtTime(32, slamT + 0.35);
    slamGain.gain.setValueAtTime(0.32, slamT);
    slamGain.gain.exponentialRampToValueAtTime(0.001, slamT + 0.38);
    slam.connect(slamGain);
    slamGain.connect(ctx.destination);
    slam.start(slamT);
    slam.stop(slamT + 0.4);
  }

  /** Plays the uploaded Old God audio file and returns whether playback succeeded */
  public async playOldGodAudio(): Promise<boolean> {
    if (this.muted || typeof window === 'undefined') return true;
    try {
      if (!this.oldGodAudio) {
        this.oldGodAudio = new Audio(OLD_GOD_AUDIO_SRC);
      }
      this.oldGodAudio.pause();
      this.oldGodAudio.currentTime = 0;
      this.oldGodAudio.volume = 1;
      await this.oldGodAudio.play();
      return true;
    } catch {
      return false;
    }
  }

  public stopOldGodAudio() {
    if (this.oldGodAudio) {
      this.oldGodAudio.pause();
      this.oldGodAudio.currentTime = 0;
    }
    if (this.chatGptLaserAudio) {
      this.chatGptLaserAudio.pause();
      this.chatGptLaserAudio.currentTime = 0;
    }
  }

  /** Plays the uploaded ChatGPT laser blast explosion audio */
  public async playChatGptLaserAudio(): Promise<boolean> {
    if (this.muted || typeof window === 'undefined') return true;
    try {
      if (!this.chatGptLaserAudio) {
        this.chatGptLaserAudio = new Audio(CHATGPT_LASER_AUDIO_SRC);
      }
      this.chatGptLaserAudio.pause();
      this.chatGptLaserAudio.currentTime = 0;
      this.chatGptLaserAudio.volume = 1;
      await this.chatGptLaserAudio.play();
      return true;
    } catch {
      return false;
    }
  }

  /** Short playful meow synth when «малюск» enters the board */
  public playMeow() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(790, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.42);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  /** Snappy comic kick/thwack sound as «малюск» boots each enemy piece off the board */
  public playKick(pitchOffset = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220 * pitchOffset, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playLaserZap(intensity = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(860 * intensity, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.Q.setValueAtTime(1.5, now);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playExplosion(isFinal = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = isFinal ? 0.65 : 0.22;

    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isFinal ? 680 : 950, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isFinal ? 0.28 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  /** Crystalline cyan diamond chime for every Brilliant move (!!) */
  public playBrilliant() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  /** Bouncy PvZ-inspired pea shoot + splat pop */
  public playPeashooterShoot() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Shoot "p-too!"
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);

    // Pea splat impact after projectile travels
    const splatT = now + 0.58;
    const splat = ctx.createOscillator();
    const splatGain = ctx.createGain();
    splat.type = 'triangle';
    splat.frequency.setValueAtTime(280, splatT);
    splat.frequency.exponentialRampToValueAtTime(65, splatT + 0.14);
    splatGain.gain.setValueAtTime(0.24, splatT);
    splatGain.gain.exponentialRampToValueAtTime(0.001, splatT + 0.16);
    splat.connect(splatGain);
    splatGain.connect(ctx.destination);
    splat.start(splatT);
    splat.stop(splatT + 0.17);
  }

  /** Deep heavy masonry slam for the Great Wall of China */
  public playGreatWall() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.24, 0.48].forEach((offset, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125 - i * 14, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.34);
      gain.gain.setValueAtTime(0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Sneaky royal trumpet for Peter I decoy king swap */
  public playPeterOne() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}

export const sound = new SoundEngine();
