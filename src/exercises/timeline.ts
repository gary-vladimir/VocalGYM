// Turns an exercise + the singer's range into concrete, timed notes.
import type { CueEvent, Exercise, Range, Step, Target, Timeline } from './types';

const LEAD_IN = 0.6; // seconds of quiet before the first cue

export interface TimelineOptions {
  guide?: boolean;
  /** Override the cue mode, e.g. call-and-response when singing without headphones. */
  cue?: Exercise['cue'];
  /** Extra semitones to stay away from the top (after a "strained" report). */
  topPenalty?: number;
  rand?: () => number;
}

/** Lowest and highest allowed pitch for this exercise, following the research margins. */
export function allowedBounds(ex: Exercise, range: Range, topPenalty = 0): { lo: number; hi: number } {
  const fullLow = range.fullLow ?? range.low - 3;
  const fullHigh = range.fullHigh ?? range.high + 3;
  const hi = Math.min(range.high + (ex.topAllowance ?? 0) - topPenalty, fullHigh - 1);
  const lo = Math.max(range.low - (ex.bottomAllowance ?? 0), fullLow + 1);
  return { lo, hi: Math.max(hi, lo) };
}

export function repRoots(ex: Exercise, range: Range, topPenalty = 0): number[] {
  const offsets = ex.pattern.filter((s) => !s.rest).map((s) => s.o);
  const lo = Math.min(...offsets);
  const hi = Math.max(...offsets);
  const bounds = allowedBounds(ex, range, topPenalty);
  const minRoot = bounds.lo - lo;
  const maxRoot = bounds.hi - hi;
  if (maxRoot < minRoot) {
    // Pattern wider than the range: centre it once.
    return [Math.round((bounds.lo + bounds.hi) / 2 - (lo + hi) / 2)];
  }
  const step = ex.step ?? 1;
  const span = maxRoot - minRoot;
  const n = ex.reps;
  const first = {
    bottom: minRoot,
    low: minRoot + Math.min(2, Math.round(span * 0.15)),
    middle: minRoot + Math.round(span * 0.4),
    top: maxRoot,
    approachTop: Math.max(minRoot, maxRoot - step * (n - 1)),
    approachBottom: Math.min(maxRoot, minRoot + step * (n - 1)),
  }[ex.start];

  const roots: number[] = [];
  if (step === 0) {
    for (let i = 0; i < n; i++) roots.push(first);
    return roots;
  }
  if (ex.direction === 'down') {
    for (let r = first; roots.length < n && r >= minRoot; r -= step) roots.push(r);
  } else if (ex.direction === 'up') {
    for (let r = first; roots.length < n && r <= maxRoot; r += step) roots.push(r);
  } else {
    const up = Math.ceil(n / 2);
    for (let r = first; roots.length < up && r <= maxRoot; r += step) roots.push(r);
    const peak = roots[roots.length - 1];
    for (let r = peak - step; roots.length < n && r >= minRoot; r -= step) roots.push(r);
  }
  // A narrow range leaves few reps; repeat the last safe key instead of leaving the range.
  while (roots.length < Math.min(n, 3)) roots.push(roots[roots.length - 1]);
  return roots;
}

export function buildTimeline(ex: Exercise, range: Range, opts: TimelineOptions = {}): Timeline {
  const beat = 60 / ex.bpm;
  const guide = opts.guide ?? ex.guide;
  const cue = opts.cue ?? ex.cue;
  const targets: Target[] = [];
  const sounds: CueEvent[] = [];
  const singSpans: Timeline['singSpans'] = [];
  const repStarts: number[] = [];
  let t = LEAD_IN;

  const reps: { root: number; steps: Step[] }[] = ex.random
    ? randomReps(ex, range, opts.rand ?? Math.random)
    : repRoots(ex, range, opts.topPenalty).map((root) => ({ root, steps: ex.pattern }));

  reps.forEach(({ root, steps }, rep) => {
    repStarts.push(t);
    const first = steps.find((s) => !s.rest)!;
    if (cue === 'chord') {
      sounds.push({ t, dur: beat * 1.6, midis: chordFor(root), kind: 'cue' });
      t += beat * 2;
    } else if (cue === 'note') {
      sounds.push({ t, dur: Math.max(1.2, beat * 1.6), midis: [root + first.o], kind: 'cue' });
      t += Math.max(1.6, beat * 2);
    } else {
      t = playSteps(steps, root, t, beat, sounds, 'cue');
      t += Math.max(0.8, beat); // breath before answering
    }

    const spanStart = t;
    let prev: number | undefined;
    steps.forEach((s, index) => {
      const dur = s.b * beat;
      if (!s.rest) {
        const midi = root + s.o;
        const target: Target = { t0: t, t1: t + dur, midi, rep, index };
        if (s.glide && prev !== undefined) target.fromMidi = prev;
        targets.push(target);
        prev = midi;
      }
      t += dur;
    });
    if (guide) playSteps(steps, root, spanStart, beat, sounds, 'guide');
    singSpans.push({ t0: spanStart, t1: t, rep, root });
    t += Math.max(0.9, beat * 1.2); // breath between reps
  });

  const midis = targets.flatMap((x) => (x.fromMidi !== undefined ? [x.midi, x.fromMidi] : [x.midi]));
  return {
    targets,
    sounds,
    singSpans,
    repStarts,
    duration: t + 0.4,
    roots: reps.map((p) => p.root),
    minMidi: Math.min(...midis),
    maxMidi: Math.max(...midis),
  };
}

function playSteps(steps: Step[], root: number, t: number, beat: number, sounds: CueEvent[], kind: CueEvent['kind']): number {
  let prev: number | undefined;
  for (const s of steps) {
    const dur = s.b * beat;
    if (!s.rest) {
      const midi = root + s.o;
      if (s.glide && prev !== undefined) sounds.push({ t, dur, midis: [prev], toMidi: midi, kind });
      else sounds.push({ t, dur: dur * 0.95, midis: [midi], kind });
      prev = midi;
    }
    t += dur;
  }
  return t;
}

/** Root-position major triad, voiced near the singer so it is easy to hear the key. */
function chordFor(root: number): number[] {
  const bass = root - 12 >= 36 ? root - 12 : root;
  return [bass, root, root + 4, root + 7];
}

function randomReps(ex: Exercise, range: Range, rand: () => number): { root: number; steps: Step[] }[] {
  const { count, maxJump, beats, intervals, notes } = ex.random!;
  const out: { root: number; steps: Step[] }[] = [];
  if (notes?.length) {
    // Each chosen note comes round in turn, in a shuffled order, never the same one twice running.
    let last = NaN;
    for (let i = 0; i < count; i++) {
      const pool = notes.length > 1 ? notes.filter((n) => n !== last) : notes;
      last = pool[Math.floor(rand() * pool.length) % pool.length];
      out.push({ root: last, steps: [{ o: 0, b: beats }] });
    }
    return out;
  }
  // Random targets stay in the easy middle: [L+2, H-2].
  const lo = range.low + 2;
  const hi = Math.max(lo, range.high - 2);
  let cur = Math.round((lo + hi) / 2);
  for (let i = 0; i < count; i++) {
    if (intervals) {
      const x = intervals[Math.floor(rand() * intervals.length)];
      const rLo = lo - Math.min(0, x);
      const rHi = hi - Math.max(0, x);
      const root = rHi >= rLo ? rLo + Math.floor(rand() * (rHi - rLo + 1)) : Math.round((lo + hi) / 2 - x / 2);
      out.push({ root, steps: [{ o: 0, b: beats }, { o: x, b: beats }] });
      continue;
    }
    let next = cur;
    for (let tries = 0; tries < 20 && (next === cur || next < lo || next > hi); tries++) {
      next = cur + Math.round((rand() * 2 - 1) * maxJump);
    }
    next = Math.min(hi, Math.max(lo, next));
    out.push({ root: next, steps: [{ o: 0, b: beats }] });
    cur = next;
  }
  return out;
}

export function targetMidiAt(target: Target, t: number): number {
  if (target.fromMidi === undefined) return target.midi;
  const k = Math.min(1, Math.max(0, (t - target.t0) / (target.t1 - target.t0)));
  return target.fromMidi + (target.midi - target.fromMidi) * k;
}

/** Index of the target sounding at exercise time t, or −1 (targets are sorted by time). */
export function targetAt(targets: Target[], t: number, hint = 0): number {
  for (let i = Math.max(0, hint - 1); i < targets.length; i++) {
    if (targets[i].t0 > t) return -1;
    if (t < targets[i].t1) return i;
  }
  return -1;
}

/**
 * The pitch a steady, slightly human singer would produce at time t (NaN while breathing):
 * a quick settle onto each note, legato between joined notes and light vibrato on long ones.
 * Drives the "watch a demo" singer.
 */
export function demoPitch(targets: Target[], t: number, hint = 0): number {
  const i = targetAt(targets, t, hint);
  if (i < 0) return NaN;
  const tg = targets[i];
  const prev = targets[i - 1];
  const next = targets[i + 1];
  const legatoIn = !!prev && prev.rep === tg.rep && Math.abs(prev.t1 - tg.t0) < 1e-6;
  const legatoOut = !!next && next.rep === tg.rep && Math.abs(next.t0 - tg.t1) < 1e-6;
  const local = t - tg.t0;
  if (!legatoIn && local < 0.07) return NaN;
  if (!legatoOut && tg.t1 - t < 0.05) return NaN;
  const want = targetMidiAt(tg, t);
  let m = want;
  if (tg.fromMidi === undefined) {
    const from = legatoIn ? prev.midi : want - 0.45;
    m = want + (from - want) * Math.exp(-(local - (legatoIn ? 0 : 0.07)) / (legatoIn ? 0.035 : 0.05));
    if (tg.t1 - tg.t0 >= 1.2 && local > 0.5) m += 0.14 * Math.min(1, (local - 0.5) / 0.5) * Math.sin(2 * Math.PI * 5.3 * local);
  }
  return m + 0.04 * Math.sin(t * 2.1);
}
