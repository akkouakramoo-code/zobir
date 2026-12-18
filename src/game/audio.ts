import { WeaponDef } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private masterGain: GainNode | null = null;
  private wallSlideGain: GainNode | null = null;
  private wallSlideSource: AudioBufferSourceNode | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.55;
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.55,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private playNoiseBurst(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainVal: number,
    q = 1.0,
    delay = 0
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, freqEnd),
        now + duration
      );
    }
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playTone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainVal: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(25, freqEnd),
        now + duration
      );
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playShoot(soundType: WeaponDef['soundType']): void {
    if (this.muted) return;
    this.unlock();
    const pitchJitter = 0.96 + Math.random() * 0.08;

    switch (soundType) {
      case 'pistol_light':
        this.playNoiseBurst(0.11, 'bandpass', 1800 * pitchJitter, 420, 0.42, 0.8);
        this.playTone('triangle', 260 * pitchJitter, 58, 0.08, 0.35);
        break;
      case 'pistol_suppressed':
        this.playNoiseBurst(0.07, 'bandpass', 2400 * pitchJitter, 900, 0.24, 1.8);
        this.playTone('sine', 420 * pitchJitter, 110, 0.05, 0.16);
        break;
      case 'pistol_heavy':
        this.playNoiseBurst(0.24, 'lowpass', 2600 * pitchJitter, 240, 0.68, 0.7);
        this.playTone('sawtooth', 190 * pitchJitter, 38, 0.17, 0.5);
        this.playNoiseBurst(0.12, 'highpass', 3200, 1200, 0.22, 0.8, 0.02);
        break;
      case 'smg_fast':
        this.playNoiseBurst(0.08, 'bandpass', 2200 * pitchJitter, 600, 0.34, 1.0);
        this.playTone('triangle', 310 * pitchJitter, 85, 0.05, 0.26);
        break;
      case 'smg_suppressed':
        this.playNoiseBurst(0.06, 'bandpass', 2800 * pitchJitter, 1100, 0.18, 2.2);
        this.playTone('sine', 380 * pitchJitter, 140, 0.04, 0.12);
        break;
      case 'smg_heavy':
        this.playNoiseBurst(0.11, 'lowpass', 1900 * pitchJitter, 380, 0.42, 0.9);
        this.playTone('sawtooth', 220 * pitchJitter, 62, 0.08, 0.28);
        break;
      case 'rifle_ak':
        this.playNoiseBurst(0.19, 'lowpass', 2400 * pitchJitter, 280, 0.62, 0.8);
        this.playTone('sawtooth', 165 * pitchJitter, 42, 0.14, 0.44);
        this.playNoiseBurst(0.09, 'bandpass', 3400, 1100, 0.3, 1.1);
        break;
      case 'rifle_m4':
        this.playNoiseBurst(0.14, 'bandpass', 2000 * pitchJitter, 380, 0.52, 0.85);
        this.playTone('triangle', 220 * pitchJitter, 58, 0.1, 0.36);
        this.playNoiseBurst(0.06, 'highpass', 3800, 1600, 0.2, 1.0);
        break;
      case 'rifle_suppressed':
        this.playNoiseBurst(0.08, 'bandpass', 2100 * pitchJitter, 720, 0.26, 1.7);
        this.playTone('sine', 340 * pitchJitter, 95, 0.05, 0.2);
        break;
      case 'rifle_burst':
        this.playNoiseBurst(0.12, 'bandpass', 2300 * pitchJitter, 450, 0.45, 0.9);
        this.playTone('triangle', 250 * pitchJitter, 65, 0.08, 0.32);
        break;
      case 'sniper_scout':
        this.playNoiseBurst(0.28, 'lowpass', 3200 * pitchJitter, 220, 0.72, 0.6);
        this.playTone('sawtooth', 240 * pitchJitter, 40, 0.22, 0.48);
        this.playTone('triangle', 1200, 260, 0.08, 0.16, 0.24); // subtle bolt pull
        break;
      case 'sniper_awp':
        this.playNoiseBurst(0.55, 'lowpass', 3800 * pitchJitter, 140, 0.92, 0.5);
        this.playTone('sawtooth', 140 * pitchJitter, 28, 0.42, 0.68);
        this.playNoiseBurst(0.32, 'bandpass', 900, 240, 0.4, 0.6, 0.08);
        this.playTone('square', 920, 320, 0.05, 0.1, 0.48); // heavy bolt click
        this.playTone('square', 680, 240, 0.05, 0.1, 0.62);
        break;
      case 'sniper_auto':
        this.playNoiseBurst(0.24, 'lowpass', 2900 * pitchJitter, 260, 0.62, 0.7);
        this.playTone('sawtooth', 190 * pitchJitter, 44, 0.18, 0.42);
        break;
      case 'shotgun_pump':
        this.playNoiseBurst(0.34, 'lowpass', 2100 * pitchJitter, 180, 0.84, 0.55);
        this.playTone('sawtooth', 135 * pitchJitter, 30, 0.25, 0.58);
        this.playNoiseBurst(0.08, 'bandpass', 1800, 900, 0.22, 1.5, 0.28); // pump rack
        break;
      case 'shotgun_auto':
        this.playNoiseBurst(0.26, 'lowpass', 2000 * pitchJitter, 210, 0.72, 0.65);
        this.playTone('sawtooth', 150 * pitchJitter, 34, 0.19, 0.48);
        break;
      case 'lmg':
        this.playNoiseBurst(0.16, 'lowpass', 2300 * pitchJitter, 320, 0.55, 0.75);
        this.playTone('sawtooth', 175 * pitchJitter, 48, 0.11, 0.36);
        break;
      case 'knife':
        this.playNoiseBurst(0.12, 'bandpass', 4200 * pitchJitter, 800, 0.22, 1.8);
        break;
      case 'taser':
        this.playTone('sawtooth', 1800, 420, 0.16, 0.32);
        this.playTone('square', 115, 65, 0.2, 0.28);
        this.playNoiseBurst(0.18, 'highpass', 3600, 1400, 0.28, 1.2);
        break;
    }
  }

  public playBotShoot(distance: number): void {
    if (this.muted || !this.ctx) return;
    const atten = Math.max(0.04, 1 - distance / 135);
    if (atten <= 0.05) return;
    this.playNoiseBurst(
      0.13,
      'lowpass',
      1500,
      280,
      0.28 * atten * atten,
      0.8
    );
    this.playTone('triangle', 170, 50, 0.09, 0.18 * atten * atten);
  }

  public playReload(): void {
    if (this.muted) return;
    this.unlock();
    this.playNoiseBurst(0.05, 'bandpass', 2200, 1200, 0.16, 2.0, 0.05);
    this.playTone('triangle', 520, 280, 0.06, 0.12, 0.12);
    this.playTone('square', 780, 420, 0.05, 0.1, 0.55);
  }

  public playEmpty(): void {
    if (this.muted) return;
    this.unlock();
    this.playTone('square', 1400, 620, 0.03, 0.14);
  }

  public playSwitch(): void {
    if (this.muted) return;
    this.unlock();
    this.playNoiseBurst(0.04, 'highpass', 2600, 1800, 0.12, 1.5);
  }

  public playScope(): void {
    if (this.muted) return;
    this.unlock();
    this.playTone('sine', 920, 1260, 0.05, 0.12);
  }

  public playHit(headshot: boolean): void {
    if (this.muted) return;
    this.unlock();
    if (headshot) {
      // Crisp CS-style dink!
      this.playTone('triangle', 1880, 1450, 0.11, 0.34);
      this.playTone('sine', 2960, 2400, 0.09, 0.24, 0.01);
    } else {
      this.playTone('triangle', 1050, 540, 0.05, 0.2);
    }
  }

  public playKill(headshot: boolean): void {
    if (this.muted) return;
    this.unlock();
    this.playTone('sine', headshot ? 880 : 660, headshot ? 1320 : 880, 0.14, 0.2);
    this.playTone('sine', headshot ? 1320 : 990, headshot ? 1760 : 1180, 0.18, 0.16, 0.07);
  }

  public playPlayerDamage(): void {
    if (this.muted) return;
    this.unlock();
    this.playNoiseBurst(0.14, 'lowpass', 900, 180, 0.38, 1.0);
    this.playTone('sawtooth', 120, 48, 0.14, 0.28);
  }

  public playHeal(isFull: boolean): void {
    if (this.muted) return;
    this.unlock();
    this.playTone('sine', 523, 659, 0.14, 0.22);
    this.playTone('sine', 659, 784, 0.16, 0.2, 0.08);
    if (isFull) {
      this.playTone('sine', 784, 1046, 0.22, 0.22, 0.16);
    }
  }

  public playFootstep(sprinting: boolean): void {
    if (this.muted) return;
    const f = (sprinting ? 480 : 380) * (0.9 + Math.random() * 0.2);
    this.playNoiseBurst(0.055, 'lowpass', f, 120, sprinting ? 0.11 : 0.065, 1.2);
  }

  public playJump(isDouble: boolean): void {
    if (this.muted) return;
    this.unlock();
    if (isDouble) {
      this.playNoiseBurst(0.14, 'bandpass', 520, 1800, 0.18, 1.4);
      this.playTone('sine', 220, 520, 0.12, 0.12);
    } else {
      this.playNoiseBurst(0.08, 'lowpass', 420, 160, 0.12, 1.1);
    }
  }

  public playWallJump(): void {
    if (this.muted) return;
    this.unlock();
    this.playNoiseBurst(0.12, 'bandpass', 650, 2200, 0.24, 1.2);
    this.playTone('triangle', 280, 620, 0.11, 0.15);
  }

  public setWallSliding(active: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (active && !this.muted) {
      if (!this.wallSlideSource) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        filter.Q.value = 1.6;

        const gain = this.ctx.createGain();
        gain.gain.value = 0.001;

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        src.start();

        this.wallSlideSource = src;
        this.wallSlideGain = gain;
      }
      if (this.wallSlideGain) {
        this.wallSlideGain.gain.setTargetAtTime(0.13, this.ctx.currentTime, 0.04);
      }
    } else if (this.wallSlideGain) {
      this.wallSlideGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  public dispose(): void {
    if (this.wallSlideSource) {
      try {
        this.wallSlideSource.stop();
      } catch {
        // ignore
      }
      this.wallSlideSource = null;
      this.wallSlideGain = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const soundEngine = new SoundEngine();
