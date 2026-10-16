// Turns an exercise + the singer's range into concrete, timed notes.
import type { CueEvent, Exercise, Range, Target, Timeline } from './types';

const LEAD_IN = 0.6; // seconds of quiet before the first cue

export function repRoots(ex: Exercise, range: Range): number[] {
  const offsets = ex.pattern.filter((s) => !s.rest).map((s) => s.o);
  const lo = Math.min(...offsets);
  const hi = Math.max(...offsets);
  const minRoot = range.low - lo;
  const maxRoot = range.high - hi;
  if (maxRoot <= minRoot) {
    // Pattern wider than the range: centre it once.
    return [Math.round((range.low + range.high) / 2 - (lo + hi) / 2)];
  }
  const span = maxRoot - minRoot;
  let first: number;
  switch (ex.start) {
    case 'bottom':
      first = minRoot;
      break;
    case 'low':
      first = minRoot + Math.round(span * 0.15);
      break;
    case 'middle':
      first = minRoot + Math.round(span * 0.4);
      break;
    case 'top':
      first = maxRoot;
      break;
  }
  const roots: number[] = [];
  if (ex.direction === 'down') {
    const top = ex.start === 'top' ? maxRoot : Math.min(maxRoot, first + ex.reps - 1);
    for (let r = top; roots.length < ex.reps && r >= minRoot; r--) roots.push(r);
  } else if (ex.direction === 'up') {
    for (let r = first; roots.length < ex.reps && r <= maxRoot; r++) roots.push(r);
  } else {
    const up = Math.ceil(ex.reps / 2);
    for (let r = first; roots.length < up && r <= maxRoot; r++) roots.push(r);
    const peak = roots[roots.length - 1];
    for (let r = peak - 1; roots.length < ex.reps && r >= minRoot; r--) roots.push(r);
  }
  // A narrow range may leave very few reps; repeat the comfortable middle instead of going outside it.
  while (roots.length < Math.min(ex.reps, 3)) roots.push(roots[roots.length - 1]);
  return roots;
}

export function buildTimeline(ex: Exercise, range: Range, opts: { guide?: boolean; rand?: () => number } = {}): Timeline {
  const beat = 60 / ex.bpm;
  const guide = opts.guide ?? ex.guide;
  const targets: Target[] = [];
  const sounds: CueEvent[] = [];
  const singSpans: Timeline['singSpans'] = [];
  const repStarts: number[] = [];
  let t = LEAD_IN;

  const patterns: { root: number; steps: Exercise['pattern'] }[] = ex.random
    ? randomNotes(ex, range, opts.rand ?? Math.random)
    : repRoots(ex, range).map((root) => ({ root, steps: ex.pattern }));

  patterns.forEach(({ root, steps }, rep) => {
    repStarts.push(t);
    // Cue
    if (ex.cue === 'chord') {
      sounds.push({ t, dur: beat * 1.6, midis: [root - 12, root, root + 4, root + 7], kind: 'cue' });
      t += beat * 2;
    } else if (ex.cue === 'note') {
      const first = steps.find((s) => !s.rest)!;
      sounds.push({ t, dur: beat * 1.6, midis: [root + first.o], kind: 'cue' });
      t += beat * 2;
    } else {
      for (const s of steps) {
        if (!s.rest) sounds.push({ t, dur: s.b * beat * 0.95, midis: [root + s.o], kind: 'cue' });
        t += s.b * beat;
      }
      t += beat; // breath before answering
    }

    // Sing
    const spanStart = t;
    let prev: number | undefined;
    steps.forEach((s, index) => {
      const dur = s.b * beat;
      if (!s.rest) {
        const midi = root + s.o;
        const target: Target = { t0: t, t1: t + dur, midi, rep, index };
        if (s.glide && prev !== undefined) target.fromMidi = prev;
        targets.push(target);
        if (guide && !s.glide) sounds.push({ t, dur: dur * 0.95, midis: [midi], kind: 'guide' });
        prev = midi;
      }
      t += dur;
    });
    singSpans.push({ t0: spanStart, t1: t, rep, root });
    t += beat; // breath between reps
  });

  const midis = targets.flatMap((x) => (x.fromMidi !== undefined ? [x.midi, x.fromMidi] : [x.midi]));
  return {
    targets,
    sounds,
    singSpans,
    repStarts,
    duration: t + 0.4,
    roots: patterns.map((p) => p.root),
    minMidi: Math.min(...midis),
    maxMidi: Math.max(...midis),
  };
}

function randomNotes(ex: Exercise, range: Range, rand: () => number): { root: number; steps: Exercise['pattern'] }[] {
  const { count, maxJump, beats } = ex.random!;
  const out: { root: number; steps: Exercise['pattern'] }[] = [];
  // Keep pitch matching inside the easy middle of the range.
  const lo = range.low + 1;
  const hi = Math.max(lo, range.high - 2);
  let cur = Math.round((lo + hi) / 2);
  for (let i = 0; i < count; i++) {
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
