import { describe, expect, it } from 'vitest';
import { VoiceTracker } from './tracker';
import { midiToFreq } from './music';

const frame = (i: number, freq: number, clarity = 0.95, rms = 0.05) => ({ t: i * 0.005, freq, clarity, rms });

describe('VoiceTracker', () => {
  it('needs a few stable frames before reporting voice', () => {
    const tr = new VoiceTracker();
    const out = [0, 1, 2, 3].map((i) => tr.push(frame(i, 220)));
    expect(out[0].voiced).toBe(false);
    expect(out[1].voiced).toBe(false);
    expect(out[2].voiced).toBe(true);
    expect(out[3].midi).toBeCloseTo(57, 1);
  });

  it('ignores quiet or noisy frames', () => {
    const tr = new VoiceTracker();
    for (let i = 0; i < 10; i++) expect(tr.push(frame(i, 220, 0.95, 0.0001)).voiced).toBe(false);
    for (let i = 0; i < 10; i++) expect(tr.push(frame(i, 220, 0.4)).voiced).toBe(false);
  });

  it('removes single-frame octave errors', () => {
    const tr = new VoiceTracker();
    const f = midiToFreq(50);
    for (let i = 0; i < 6; i++) tr.push(frame(i, f));
    const glitch = tr.push(frame(6, f * 2));
    expect(glitch.midi).toBeCloseTo(50, 0);
  });

  it('follows a real leap within a few frames', () => {
    const tr = new VoiceTracker();
    for (let i = 0; i < 6; i++) tr.push(frame(i, midiToFreq(48)));
    let s = tr.push(frame(6, midiToFreq(55)));
    for (let i = 7; i < 10; i++) s = tr.push(frame(i, midiToFreq(55)));
    expect(s.midi).toBeCloseTo(55, 0);
  });

  it('raises the gate in a noisy room', () => {
    const tr = new VoiceTracker();
    const before = tr.gate;
    for (let i = 0; i < 500; i++) tr.push(frame(i, 0, 0.1, 0.01));
    expect(tr.gate).toBeGreaterThan(before);
  });
});
