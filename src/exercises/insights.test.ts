import { describe, expect, it } from 'vitest';
import { dayRecap, dimmestNotes, insight, practiceCalendar, tendency, voiceMap, weakest } from './insights';
import { EXERCISES, BY_ID } from './library';
import { buildPlan, songOfTheDay } from './plan';
import { buildTimeline, demoPitch, targetAt } from './timeline';
import { assess } from './score';
import type { Category } from './types';

const labels = Object.fromEntries(['warmup', 'pitch', 'scales', 'intervals', 'arpeggios', 'agility', 'range', 'sustain', 'songs', 'cooldown'].map((c) => [c, c])) as Record<Category, string>;
const take = (exerciseId: string, score: number, day: string, meanCents = 0, extra: Partial<{ accuracy: number; coverage: number; secs: number; at: string }> = {}) => ({
  at: extra.at ?? `${day}T08:00:00.000Z`,
  day,
  exerciseId,
  score,
  accuracy: extra.accuracy ?? score / 100,
  coverage: extra.coverage ?? 0.9,
  meanCents,
  secs: extra.secs,
});
const baritone = { low: 45, high: 64, fullLow: 42, fullHigh: 67 };

describe('melodies', () => {
  const songs = EXERCISES.filter((e) => e.category === 'songs');

  it('are complete tunes with one length per note and whole bars', () => {
    expect(songs.length).toBe(7);
    for (const s of songs) {
      expect(s.credit, s.id).toBeTruthy();
      for (const step of s.pattern) {
        expect(Number.isFinite(step.o), s.id).toBe(true);
        expect(step.b, s.id).toBeGreaterThan(0);
      }
    }
    const beats = (id: string) => BY_ID.get(id)!.pattern.reduce((a, s) => a + s.b, 0);
    expect(beats('song-ode-to-joy')).toBe(32);
    expect(beats('song-twinkle')).toBe(48);
    expect(beats('song-jingle-bells')).toBe(64);
    expect(beats('song-frere-jacques')).toBe(32);
    expect(beats('song-auld-lang-syne')).toBe(32); // pickup + 7 bars + a dotted half
    expect(beats('song-amazing-grace')).toBe(46); // pickup + 15 bars of three
    expect(beats('song-row-your-boat')).toBeCloseTo(16, 6);
  });

  it('start and end where the tune does', () => {
    const ends = (id: string) => {
      const p = BY_ID.get(id)!.pattern;
      return [p[0].o, p[p.length - 1].o];
    };
    expect(ends('song-ode-to-joy')).toEqual([4, 0]);
    expect(ends('song-twinkle')).toEqual([0, 0]);
    expect(ends('song-amazing-grace')).toEqual([-5, 0]);
    expect(ends('song-auld-lang-syne')).toEqual([-5, 0]);
  });

  it('fit inside a comfortable range when it is wide enough', () => {
    for (const s of songs) {
      const tl = buildTimeline(s, baritone);
      expect(tl.minMidi, s.id).toBeGreaterThanOrEqual(baritone.low);
      expect(tl.maxMidi, s.id).toBeLessThanOrEqual(baritone.high);
    }
  });

  it('rotate by day, respect the level and the range, and keep Jingle Bells for December', () => {
    const june = new Date(2026, 5, 10);
    const december = new Date(2026, 11, 18);
    const seen = new Set<string>();
    for (let i = 0; i < 14; i++) seen.add(songOfTheDay('beginner', baritone, new Date(2026, 5, 10 + i))!);
    expect([...seen].sort()).toEqual(['song-ode-to-joy', 'song-twinkle']);
    const winter = new Set<string>();
    for (let i = 0; i < 14; i++) winter.add(songOfTheDay('beginner', baritone, new Date(2026, 11, 1 + i))!);
    expect(winter.has('song-jingle-bells')).toBe(true);
    expect(songOfTheDay('quick', baritone, june)).toBeUndefined();
    expect(songOfTheDay('light', baritone, december)).toBeUndefined();
    // A voice with a fifth of comfortable range has no tune that fits.
    expect(songOfTheDay('advanced', { low: 50, high: 55 }, june)).toBeUndefined();
  });

  it('join the daily set before the cool-down', () => {
    const plan = buildPlan('beginner', [], 'balanced', { range: baritone, day: new Date(2026, 5, 10) });
    const song = plan.findIndex((p) => BY_ID.get(p.id)?.category === 'songs');
    const cool = plan.findIndex((p) => BY_ID.get(p.id)?.category === 'cooldown');
    expect(song).toBeGreaterThan(0);
    expect(song).toBe(cool - 1);
    expect(plan[song].reps).toBe(1);
    // Without a range (the old call), the set is unchanged.
    expect(buildPlan('beginner', [], 'balanced').some((p) => BY_ID.get(p.id)?.category === 'songs')).toBe(false);
  });
});

describe('demo singer', () => {
  it('finds the sounding target', () => {
    const tl = buildTimeline(BY_ID.get('five-tone-scale')!, baritone);
    const first = tl.targets[0];
    expect(targetAt(tl.targets, first.t0 - 0.01)).toBe(-1);
    expect(targetAt(tl.targets, first.t0 + 0.01)).toBe(0);
    expect(targetAt(tl.targets, tl.targets[3].t0 + 0.01, 2)).toBe(3);
    expect(targetAt(tl.targets, tl.duration + 1)).toBe(-1);
  });

  it('scores high on every exercise in the library', () => {
    const tol = { perfect: 20, good: 50 };
    for (const ex of EXERCISES) {
      const tl = buildTimeline(ex, baritone, { rand: () => 0.4 });
      const obs = [];
      for (let t = 0; t < tl.duration; t += 0.005) obs.push({ t, midi: demoPitch(tl.targets, t) });
      const a = assess(tl.targets, obs, { perfect: tol.perfect + (ex.toleranceBonus ?? 0), good: tol.good + (ex.toleranceBonus ?? 0) });
      expect(a.score, ex.id).toBeGreaterThanOrEqual(85);
    }
  });
});

describe('insights', () => {
  it('reports a flat or sharp lean only with enough takes', () => {
    expect(tendency([take('five-tone-scale', 80, '2026-10-01', -20)])).toBeNull();
    const flat = Array.from({ length: 8 }, (_, i) => take('five-tone-scale', 80, `2026-10-0${i + 1}`, -14));
    expect(tendency(flat)!.cents).toBeCloseTo(-14);
    expect(insight(flat, labels)).toMatch(/14 cents flat/);
    const sharp = flat.map((r) => ({ ...r, meanCents: 11 }));
    expect(insight(sharp, labels)).toMatch(/11 cents sharp/);
  });

  it('ignores cool-downs and takes where the singer was barely heard', () => {
    const rs = [
      ...Array.from({ length: 6 }, (_, i) => take('five-tone-scale', 80, `2026-10-0${i + 1}`, 2)),
      ...Array.from({ length: 6 }, (_, i) => take('yawn-sigh-descend', 80, `2026-10-0${i + 1}`, -60)),
      ...Array.from({ length: 6 }, (_, i) => take('five-tone-scale', 10, `2026-10-0${i + 1}`, -90, { coverage: 0.1 })),
    ];
    expect(tendency(rs)!.cents).toBeCloseTo(2);
  });

  it('names the weakest kind of exercise', () => {
    const rs = [
      ...Array.from({ length: 4 }, () => take('five-tone-scale', 90, '2026-10-01', 0, { accuracy: 0.9 })),
      ...Array.from({ length: 4 }, () => take('interval-match-1', 60, '2026-10-01', 0, { accuracy: 0.55 })),
      take('octave-leap', 20, '2026-10-01', 0, { accuracy: 0.2 }), // same category, still averaged in
      ...Array.from({ length: 2 }, () => take('nine-tone-scale', 10, '2026-10-01', 0, { accuracy: 0.1 })), // too few to count
    ];
    const w = weakest(rs)!;
    expect(w.category).toBe('intervals');
    expect(w.accuracy).toBeCloseTo((0.55 * 4 + 0.2) / 5);
    expect(insight(rs, labels)).toMatch(/intervals/);
  });

  it('builds a voice map with gaps where there is no evidence', () => {
    const keys = voiceMap({ '50': { n: 10, on: 8, c: -60, cn: 6 }, '51': { n: 1, on: 1, c: 5, cn: 1 } }, 49, 52);
    expect(keys.map((k) => k.midi)).toEqual([49, 50, 51, 52]);
    expect(keys[1]).toMatchObject({ rate: 0.8, cents: -10, n: 10 });
    expect(keys[2].rate).toBeNull(); // one note is not enough
    expect(keys[0]).toMatchObject({ rate: null, cents: null, n: 0 });
    expect(voiceMap(undefined, 60, 61).every((k) => k.rate === null)).toBe(true);
  });

  it('picks the dimmest notes, but only from notes with real evidence', () => {
    const stats = {
      '48': { n: 9, on: 2.7, c: 0, cn: 9 }, // 30%, below the range asked for
      '50': { n: 10, on: 9, c: 0, cn: 10 }, // 90%
      '52': { n: 10, on: 4, c: 0, cn: 10 }, // 40%
      '53': { n: 2, on: 0, c: 0, cn: 2 }, // too few notes to judge
      '55': { n: 6, on: 3.6, c: 0, cn: 6 }, // 60%
      '57': { n: 8, on: 6.4, c: 0, cn: 8 }, // 80%
    };
    expect(dimmestNotes(stats, 50, 60, 3)).toEqual([52, 55, 57]);
    expect(dimmestNotes(stats, 50, 60)).toEqual([52, 55, 57, 50]);
    expect(dimmestNotes({ '50': { n: 10, on: 9, c: 0, cn: 10 } }, 50, 60)).toEqual([]);
    expect(dimmestNotes(undefined, 50, 60)).toEqual([]);
  });

  it('aims the note-matching exercise at chosen notes', () => {
    const base = BY_ID.get('weak-notes')!;
    const notes = [50, 55, 59];
    let seed = 3;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tl = buildTimeline({ ...base, random: { ...base.random!, notes } }, baritone, { rand });
    expect(tl.targets.length).toBe(8);
    expect(tl.targets.every((t) => notes.includes(t.midi))).toBe(true);
    for (let i = 1; i < tl.targets.length; i++) expect(tl.targets[i].midi).not.toBe(tl.targets[i - 1].midi);
    expect(new Set(tl.targets.map((t) => t.midi)).size).toBe(3);
    // Without chosen notes it is ordinary note matching inside the comfortable middle.
    const plain = buildTimeline(base, baritone, { rand });
    expect(plain.minMidi).toBeGreaterThanOrEqual(baritone.low + 2);
    expect(plain.maxMidi).toBeLessThanOrEqual(baritone.high - 2);
  });

  it('recaps a day against the previous attempt of each exercise', () => {
    const rs = [
      take('five-tone-scale', 70, '2026-10-01'),
      take('hum-sustain', 60, '2026-10-01'),
      take('five-tone-scale', 82, '2026-10-02', 0, { secs: 30, at: '2026-10-02T08:00:00Z' }),
      take('five-tone-scale', 78, '2026-10-02', 0, { secs: 28, at: '2026-10-02T08:05:00Z' }), // a second go: the latest counts
      take('ng-siren', 91, '2026-10-02', 0, { secs: 20 }),
      take('yawn-sigh-descend', 40, '2026-10-02', 0, { secs: 10 }),
    ];
    const r = dayRecap(rs, '2026-10-02');
    expect(r.count).toBe(3);
    expect(r.secs).toBe(88);
    expect(r.avg).toBeCloseTo((78 + 91) / 2); // the cool-down is not scored
    expect(r.best!.exerciseId).toBe('ng-siren');
    expect(r.takes.find((t) => t.result.exerciseId === 'five-tone-scale')!.prev).toBe(70);
    expect(r.takes.find((t) => t.result.exerciseId === 'ng-siren')!.prev).toBeNull();
    expect(dayRecap(rs, '2026-10-09')).toMatchObject({ count: 0, avg: null, best: null });
  });

  it('lays the calendar out in whole weeks ending with this one', () => {
    const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const now = new Date(2026, 11, 18, 15); // a Friday
    const cells = practiceCalendar([take('hum-sustain', 80, '2026-12-18'), take('ng-siren', 80, '2026-12-18'), take('hum-sustain', 80, '2026-12-14')], 3, dayOf, now);
    expect(cells.length).toBe(21);
    expect(cells[0].day).toBe('2026-11-30'); // Monday two weeks before this week's Monday
    expect(cells[14].day).toBe('2026-12-14');
    expect(cells[14].n).toBe(1);
    const today = cells.find((c) => c.today)!;
    expect(today).toMatchObject({ day: '2026-12-18', n: 2, future: false });
    expect(cells.slice(19).every((c) => c.future)).toBe(true);
  });
});
