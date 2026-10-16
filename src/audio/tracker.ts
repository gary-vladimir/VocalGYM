// Turns raw detector frames into clean voice observations:
// noise gating, voiced/unvoiced hysteresis, onset debounce and octave-glitch removal.
import { freqToMidi } from './music';
import type { RawFrame } from './pitch-worklet';

export interface PitchSample {
  t: number;
  freq: number; // Hz, 0 when unvoiced
  midi: number; // continuous MIDI pitch, NaN when unvoiced
  voiced: boolean;
  confidence: number; // 0..1
  rms: number;
}

export interface TrackerOptions {
  a4?: number;
  /** 0..1, higher accepts quieter singing. */
  sensitivity?: number;
}

const ONSET_FRAMES = 3;
const MEDIAN = 5;

export class VoiceTracker {
  a4: number;
  sensitivity: number;
  noiseFloor = 0.002;
  private run = 0;
  private voiced = false;
  private history: number[] = [];
  private lastMidi = NaN;

  constructor(opts: TrackerOptions = {}) {
    this.a4 = opts.a4 ?? 440;
    this.sensitivity = opts.sensitivity ?? 0.5;
  }

  get gate(): number {
    const minGate = 0.012 * Math.pow(10, -1.5 * this.sensitivity); // 0.012 .. ~0.0004
    return Math.max(minGate, this.noiseFloor * 2.5);
  }

  push(f: RawFrame): PitchSample {
    const loudEnough = f.rms >= this.gate;
    const clarityNeeded = this.voiced ? 0.72 : 0.86;
    const candidate = f.freq > 0 && loudEnough && f.clarity >= clarityNeeded;

    if (!candidate && f.clarity < 0.6) {
      // Learn the room: slowly follow the level of non-voice frames.
      // Rise slowly (piano tails and chords are not room noise), fall quickly.
      const rate = f.rms > this.noiseFloor ? 0.003 : 0.05;
      this.noiseFloor += (f.rms - this.noiseFloor) * rate;
      this.noiseFloor = Math.min(Math.max(this.noiseFloor, 0.0002), 0.05);
    }

    if (!candidate) {
      this.run = 0;
      this.voiced = false;
      this.history = [];
      this.lastMidi = NaN;
      return { t: f.t, freq: 0, midi: NaN, voiced: false, confidence: f.clarity, rms: f.rms };
    }

    let midi = freqToMidi(f.freq, this.a4);
    this.run++;
    // Single-frame octave (or fifth) jumps are almost always detector errors.
    if (this.history.length >= 3) {
      const med = median(this.history);
      const d = midi - med;
      if (Math.abs(d) > 6.5) {
        const folded = midi - 12 * Math.round(d / 12);
        if (Math.abs(folded - med) < 1.5) midi = folded;
      }
    }
    this.history.push(midi);
    if (this.history.length > MEDIAN) this.history.shift();

    if (this.run < ONSET_FRAMES) {
      return { t: f.t, freq: 0, midi: NaN, voiced: false, confidence: f.clarity, rms: f.rms };
    }
    this.voiced = true;
    const med = median(this.history);
    // Follow real movement quickly but drop jitter.
    const out = Number.isNaN(this.lastMidi) || Math.abs(med - this.lastMidi) > 0.5 ? med : this.lastMidi + (med - this.lastMidi) * 0.6;
    this.lastMidi = out;
    const freq = this.a4 * Math.pow(2, (out - 69) / 12);
    return { t: f.t, freq, midi: out, voiced: true, confidence: f.clarity, rms: f.rms };
  }

  reset(): void {
    this.run = 0;
    this.voiced = false;
    this.history = [];
    this.lastMidi = NaN;
  }
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
