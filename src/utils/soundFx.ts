class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicEnabled = true;
  private sfxEnabled = true;
  private musicTimer: number | null = null;
  private musicPlaying = false;
  private stepIndex = 0;

  // Melodic Persian-inspired Dastgah-e Esfahan / Homayoun gentle santoor arpeggio (Hz)
  private readonly melodyPattern: Array<{ freq: number; bass?: number; dur: number }> = [
    { freq: 293.66, bass: 146.83, dur: 0.55 },
    { freq: 349.23, dur: 0.45 },
    { freq: 440.0, dur: 0.55 },
    { freq: 415.3, dur: 0.45 },
    { freq: 349.23, bass: 174.61, dur: 0.6 },
    { freq: 329.63, dur: 0.45 },
    { freq: 293.66, dur: 0.65 },
    { freq: 0, dur: 0.35 },
    { freq: 440.0, bass: 220.0, dur: 0.5 },
    { freq: 523.25, dur: 0.45 },
    { freq: 587.33, dur: 0.6 },
    { freq: 523.25, dur: 0.45 },
    { freq: 440.0, bass: 146.83, dur: 0.55 },
    { freq: 415.3, dur: 0.45 },
    { freq: 349.23, dur: 0.5 },
    { freq: 293.66, dur: 0.8 },
  ];

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusic();
    }
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  private getContext(forMusic: boolean): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (forMusic && !this.musicEnabled) return null;
    if (!forMusic && !this.sfxEnabled) return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(shouldPlayMusic: boolean) {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (shouldPlayMusic && this.musicEnabled && !this.musicPlaying) {
            this.startMusic();
          }
        })
        .catch(() => {});
    } else if (shouldPlayMusic && this.musicEnabled && !this.musicPlaying) {
      this.startMusic();
    }
  }

  public startMusic() {
    if (!this.musicEnabled || this.musicPlaying || typeof window === 'undefined') return;
    const ctx = this.getContext(true);
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      return;
    }
    this.musicPlaying = true;
    this.scheduleNextNote();
  }

  public stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleNextNote() {
    if (!this.musicPlaying || !this.musicEnabled) return;
    const ctx = this.getContext(true);
    if (!ctx || ctx.state !== 'running') {
      this.musicPlaying = false;
      return;
    }

    const note = this.melodyPattern[this.stepIndex % this.melodyPattern.length];
    this.stepIndex++;

    if (note.freq > 0) {
      this.playSantoorNote(ctx, note.freq, 0.032, note.dur * 1.4);
      if (note.bass) {
        this.playWarmPad(ctx, note.bass, 0.022, note.dur * 2.2);
      }
    }

    this.musicTimer = window.setTimeout(() => {
      this.scheduleNextNote();
    }, note.dur * 1000);
  }

  private playSantoorNote(ctx: AudioContext, freq: number, vol: number, duration: number) {
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(650, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.28, now);

    osc1.connect(filter);
    osc2.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.04);
    osc2.stop(now + duration + 0.04);
  }

  private playWarmPad(ctx: AudioContext, freq: number, vol: number, duration: number) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  public playDeal() {
    const ctx = this.getContext(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const pitch = 360 + Math.random() * 55;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.045);

    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playCardSnap() {
    const ctx = this.getContext(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 215 + Math.random() * 28;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.065);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playTrumpSelected() {
    const ctx = this.getContext(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playTrickWin(isOurTeam: boolean) {
    const ctx = this.getContext(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = isOurTeam ? [440, 587.33] : [330, 293.66];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playRoundComplete(victory: boolean) {
    const ctx = this.getContext(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = victory
      ? [523.25, 659.25, 783.99, 1046.5]
      : [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playInvalidTap() {
    const ctx = this.getContext(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.setValueAtTime(130, now + 0.05);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playChatAlert() {
    const ctx = this.getContext(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [784, 1046.5];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playNotificationChime() {
    const ctx = this.getContext(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [587.33, 880, 1174.66];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.095, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }
}

export const soundFx = new SoundEngine();
