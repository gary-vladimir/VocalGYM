import { describe, expect, it } from 'vitest';
import { RangeStepper, classify, comfortableFrom } from './voice';

describe('range test', () => {
  it('passes a note after one second in tune and moves on', () => {
    const s = new RangeStepper(50, -1, 30);
    let r = null;
    for (let t = 0; t <= 1.1 && !r; t += 0.01) r = s.push(t, 50.2);
    expect(r).toBe('pass');
    expect(s.note).toBe(49);
    expect(s.best).toBe(50);
  });

  it('ignores singing more than 50 cents away', () => {
    const s = new RangeStepper(50, -1, 30);
    for (let t = 0; t < 3; t += 0.01) s.push(t, 50.7);
    expect(s.passed).toEqual([]);
  });

  it('stops after two failed tries', () => {
    const s = new RangeStepper(50, 1, 90);
    s.fail();
    expect(s.done).toBe(false);
    expect(s.note).toBe(50);
    s.fail();
    expect(s.done).toBe(true);
  });

  it('derives a comfortable range and a voice type', () => {
    expect(comfortableFrom(42, 67)).toEqual({ low: 45, high: 64 });
    expect(comfortableFrom(50, 62)).toEqual({ low: 51, high: 61 });
    expect(classify(45, 64).name).toBe('Baritone');
    expect(classify(62, 79).name).toBe('Soprano');
  });
});
