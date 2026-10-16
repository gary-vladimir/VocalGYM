import { describe, expect, it } from 'vitest';
import { PitchDetector } from './pitch';
import { centsOff, freqToMidi, midiToFreq, midiToName, nameToMidi } from './music';

const SR = 48000;
const N = 2048;

function synth(freq: number, harmonics: number[], noise = 0, seed = 1): Float32Array {
  const out = new Float32Array(N);
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < N; i++) {
    let v = 0;
    harmonics.forEach((amp, h) => (v += amp * Math.sin((2 * Math.PI * freq * (h + 1) * i) / SR + h)));
    out[i] = 0.3 * v + noise * rand();
  }
  return out;
}

describe('music', () => {
  it('converts between Hz, MIDI and names', () => {
    expect(freqToMidi(440)).toBeCloseTo(69);
    expect(midiToFreq(60)).toBeCloseTo(261.63, 1);
    expect(midiToName(60)).toBe('C4');
    expect(midiToName(61)).toBe('C#4');
    expect(nameToMidi('A2')).toBe(45);
    expect(nameToMidi('Bb3')).toBe(58);
    expect(centsOff(445, 440)).toBeCloseTo(19.56, 1);
    expect(centsOff(435, 440)).toBeLessThan(0);
  });
});

describe('PitchDetector', () => {
  const det = new PitchDetector(SR, N);

  it.each([70, 98, 130.8, 220, 329.6, 440, 659.3, 987.8, 1318])('finds a sine at %d Hz within 3 cents', (f) => {
    const r = det.detect(synth(f, [1]));
    expect(Math.abs(centsOff(r.freq, f))).toBeLessThan(3);
    expect(r.clarity).toBeGreaterThan(0.95);
  });

  it.each([82.4, 110, 196, 392, 784])('finds harmonic-rich voice-like tones at %d Hz without octave errors', (f) => {
    // Strong 2nd/3rd harmonics, like a bright "ah" vowel.
    const r = det.detect(synth(f, [0.5, 1, 0.8, 0.4, 0.3, 0.2]));
    expect(Math.abs(centsOff(r.freq, f))).toBeLessThan(5);
  });

  it('handles a weak fundamental (male "ee")', () => {
    const f = 123.5;
    const r = det.detect(synth(f, [0.25, 0.9, 1, 0.6, 0.3]));
    expect(Math.abs(centsOff(r.freq, f))).toBeLessThan(5);
  });

  it('stays accurate with moderate background noise', () => {
    const f = 261.6;
    const r = det.detect(synth(f, [1, 0.5, 0.3], 0.05));
    expect(Math.abs(centsOff(r.freq, f))).toBeLessThan(5);
    expect(r.clarity).toBeGreaterThan(0.8);
  });

  it('reports low clarity for white noise', () => {
    const noise = synth(100, [0], 0.5, 42);
    const r = det.detect(noise);
    expect(r.clarity).toBeLessThan(0.6);
  });

  it('returns zero for silence', () => {
    const r = det.detect(new Float32Array(N));
    expect(r.freq).toBe(0);
    expect(r.rms).toBe(0);
  });

  it('runs fast enough for real time (well under one 5 ms hop)', () => {
    const buf = synth(220, [1, 0.5, 0.3]);
    const runs = 300;
    const t0 = performance.now();
    for (let i = 0; i < runs; i++) det.detect(buf);
    const per = (performance.now() - t0) / runs;
    expect(per).toBeLessThan(2);
  });
});
