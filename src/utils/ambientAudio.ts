import { AmbientMusicPreset } from '../types/meetsphere';

/**
 * Web Audio API synthesizer for soft ambient background music during informal discussions,
 * with automatic volume ducking when someone speaks, plus subtle gesture sound cues.
 */
export class AmbientMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private preset: AmbientMusicPreset = 'off';
  private baseVolume = 0.08;
  private ducked = false;
  private noiseNode: AudioNode | null = null;

  start(preset: AmbientMusicPreset, volume = 0.08): void {
    this.stop();
    this.preset = preset;
    this.baseVolume = volume;
    if (preset === 'off') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.ducked ? this.baseVolume * 0.25 : this.baseVolume;
    this.masterGain.connect(this.ctx.destination);

    if (preset === 'soft-rain') {
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.5;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      src.connect(filter);
      filter.connect(this.masterGain);
      src.start();
      this.noiseNode = src;
      return;
    }

    const chords =
      preset === 'lofi-pad'
        ? [
            [261.63, 329.63, 392.0, 493.88], // Cmaj7
            [220.0, 261.63, 329.63, 392.0], // Am7
            [174.61, 220.0, 261.63, 329.63], // Fmaj7
            [196.0, 246.94, 293.66, 392.0], // G6
          ]
        : [
            [523.25, 659.25, 783.99],
            [440.0, 523.25, 659.25],
            [392.0, 493.88, 587.33],
          ];

    let step = 0;
    const playChord = () => {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const notes = chords[step % chords.length];
      step++;

      for (const freq of notes) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = preset === 'lofi-pad' ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        filter.type = 'lowpass';
        filter.frequency.value = preset === 'lofi-pad' ? 750 : 1400;

        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.18, now + 0.9);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);

        osc.connect(filter);
        filter.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 4.0);
      }
    };

    playChord();
    this.timer = window.setInterval(playChord, 3800);
  }

  setVolume(volume: number): void {
    this.baseVolume = Math.max(0.01, Math.min(0.4, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.ducked ? this.baseVolume * 0.25 : this.baseVolume,
        this.ctx.currentTime,
        0.15
      );
    }
  }

  setDucking(isSomeoneSpeaking: boolean): void {
    if (this.ducked === isSomeoneSpeaking) return;
    this.ducked = isSomeoneSpeaking;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        isSomeoneSpeaking ? this.baseVolume * 0.22 : this.baseVolume,
        this.ctx.currentTime,
        0.2
      );
    }
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    try {
      if (this.noiseNode && 'stop' in this.noiseNode) {
        (this.noiseNode as AudioBufferSourceNode).stop();
      }
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // ignore
    }
    this.noiseNode = null;
    this.masterGain = null;
    this.ctx = null;
    this.preset = 'off';
  }
}

export function playSoftChime(type: 'handshake' | 'applause'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = type === 'handshake' ? [523.25, 659.25, 783.99] : [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.06 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.4);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 800);
  } catch {
    // ignore audio block
  }
}
