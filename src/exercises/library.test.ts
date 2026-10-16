import { describe, expect, it } from 'vitest';
import { EXERCISES, BY_ID } from './library';
import { buildTimeline, allowedBounds } from './timeline';
import { ROUTINES, buildPlan, resolveVariant } from './plan';

// A baritone and a soprano from the research's voice-type table, with full range ±3.
const voices = {
  baritone: { low: 45, high: 64, fullLow: 42, fullHigh: 67 },
  soprano: { low: 62, high: 79, fullLow: 59, fullHigh: 82 },
  narrow: { low: 50, high: 59, fullLow: 48, fullHigh: 61 },
};

describe('exercise library', () => {
  it('has unique ids and valid chains', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
    for (const e of EXERCISES) if (e.next) expect(BY_ID.has(e.next), e.id).toBe(true);
    for (const r of Object.values(ROUTINES)) for (const s of r.slots) expect(BY_ID.has(s.id), s.id).toBe(true);
  });

  for (const [voice, range] of Object.entries(voices)) {
    it(`never leaves the allowed range for a ${voice}`, () => {
      for (const ex of EXERCISES) {
        const tl = buildTimeline(ex, range, { rand: () => 0.37 });
        const { lo, hi } = allowedBounds(ex, range);
        expect(tl.targets.length, ex.id).toBeGreaterThan(0);
        // Patterns wider than a narrow range are centred once, so only check those that fit.
        const offsets = ex.pattern.filter((s) => !s.rest).map((s) => s.o);
        const fits = Math.max(...offsets) - Math.min(...offsets) <= hi - lo;
        if (!fits) continue;
        expect(tl.maxMidi, `${ex.id} top`).toBeLessThanOrEqual(Math.max(hi, range.high));
        expect(tl.minMidi, `${ex.id} bottom`).toBeGreaterThanOrEqual(Math.min(lo, range.low));
        expect(tl.maxMidi, `${ex.id} full top`).toBeLessThanOrEqual(range.fullHigh - 1);
        expect(tl.minMidi, `${ex.id} full bottom`).toBeGreaterThanOrEqual(range.fullLow + 1);
      }
    });
  }

  it('lets range-edge-high touch notes above the comfortable top, but not past full range', () => {
    const tl = buildTimeline(BY_ID.get('range-edge-high')!, voices.baritone);
    expect(tl.maxMidi).toBe(66); // H + 2, capped at fullHigh - 1
    expect(tl.roots).toEqual([63, 64, 65, 66]);
  });

  it('builds interval trials with two sung notes each', () => {
    const tl = buildTimeline(BY_ID.get('interval-match-1')!, voices.baritone, { rand: () => 0.9 });
    expect(tl.targets.length).toBe(16);
    expect(tl.targets[1].midi - tl.targets[0].midi).toBe(12);
  });

  it('unlocks the next variant after three strong sessions', () => {
    const r = (score: number) => ({ exerciseId: 'three-tone-scale', score, day: '2026-10-01' });
    expect(resolveVariant('three-tone-scale', [r(90), r(88)])).toBe('three-tone-scale');
    expect(resolveVariant('three-tone-scale', [r(90), r(88), r(86)])).toBe('five-tone-scale');
    const plan = buildPlan('beginner', [r(90), r(88), r(86)], 'balanced');
    expect(plan.some((p) => p.id === 'five-tone-scale')).toBe(true);
  });
});
