import { describe, expect, it } from 'vitest';
import { buildTimeline, repRoots } from './timeline';
import { assess, type Observation } from './score';
import type { Exercise } from './types';

const TOL = { perfect: 10, good: 25 };
const fiveTone: Exercise = {
  id: 't',
  name: 'Five tone',
  category: 'scales',
  purpose: '',
  difficulty: 1,
  syllable: 'ah',
  instructions: '',
  pattern: [0, 2, 4, 5, 7, 5, 4, 2, 0].map((o, i) => ({ o, b: i === 8 ? 2 : 1 })),
  bpm: 120,
  cue: 'chord',
  guide: true,
  start: 'low',
  direction: 'up',
  reps: 6,
};

describe('repRoots', () => {
  it('keeps every note inside the comfortable range', () => {
    const range = { low: 45, high: 62 };
    const roots = repRoots(fiveTone, range);
    expect(roots.length).toBe(6);
    for (const r of roots) {
      expect(r).toBeGreaterThanOrEqual(45);
      expect(r + 7).toBeLessThanOrEqual(62);
    }
    expect(roots[1] - roots[0]).toBe(1);
  });

  it('stops early at the top instead of pushing past the range', () => {
    const roots = repRoots({ ...fiveTone, reps: 20, start: 'bottom' }, { low: 50, high: 60 });
    expect(Math.max(...roots) + 7).toBeLessThanOrEqual(60);
    expect(roots.length).toBe(4);
  });

  it('goes up then back down for updown', () => {
    const roots = repRoots({ ...fiveTone, direction: 'updown', start: 'bottom', reps: 6 }, { low: 48, high: 70 });
    expect(roots).toEqual([48, 49, 50, 49, 48, 48].slice(0, roots.length));
  });
});

describe('buildTimeline + assess', () => {
  const tl = buildTimeline(fiveTone, { low: 48, high: 64 });

  const sing = (centsOff: number, coverage = 1): Observation[] => {
    const obs: Observation[] = [];
    for (let t = 0; t < tl.duration; t += 0.005) {
      const tg = tl.targets.find((x) => t >= x.t0 && t < x.t1);
      const voiced = tg && (t - tg.t0) / (tg.t1 - tg.t0) < coverage;
      obs.push({ t, midi: voiced ? tg!.midi + centsOff / 100 : NaN });
    }
    return obs;
  };

  it('schedules a cue chord before each rep and guide notes while singing', () => {
    expect(tl.targets.length).toBe(9 * tl.roots.length);
    expect(tl.sounds.filter((s) => s.kind === 'cue').length).toBe(tl.roots.length);
    expect(tl.sounds.filter((s) => s.kind === 'guide').length).toBe(tl.targets.length);
    expect(tl.targets[0].t0).toBeGreaterThan(tl.sounds[0].t);
  });

  it('scores a perfect performance near 100', () => {
    const a = assess(tl.targets, sing(0), TOL);
    expect(a.score).toBeGreaterThanOrEqual(95);
  });

  it('penalises singing 40 cents flat and says so', () => {
    const a = assess(tl.targets, sing(-40), TOL);
    expect(a.score).toBeLessThan(70);
    expect(a.meanCents).toBeCloseTo(-40, 0);
    expect(a.tip).toMatch(/flat/);
  });

  it('penalises silence', () => {
    const a = assess(tl.targets, sing(0, 0), TOL);
    expect(a.score).toBeLessThan(10);
    expect(a.tip).toMatch(/heard/);
  });
});
