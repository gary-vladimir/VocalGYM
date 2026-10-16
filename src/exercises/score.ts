// Post-exercise assessment from target notes and voice observations (docs/exercise-research.md §5).
import { targetMidiAt } from './timeline';
import type { Target } from './types';

/** A voice observation already shifted onto the exercise clock. */
export interface Observation {
  t: number;
  midi: number; // NaN when unvoiced
}

/** perfect = full credit, good = still counts as in tune. In cents. */
export interface Tolerance {
  perfect: number;
  good: number;
}

export interface NoteResult {
  target: Target;
  coverage: number; // fraction of the note with any voice
  inTune: number; // fraction of the note within `good`
  medianCents: number; // signed, voiced frames only (NaN if none)
  spread: number; // std-dev of cents
  onset: number; // seconds until first in-tune frame (Infinity if never)
  score: number; // 0..1
}

export interface Assessment {
  score: number; // 0..100
  stars: 0 | 1 | 2 | 3;
  accuracy: number; // 0..1 duration-weighted note score
  timeOnNote: number; // 0..1
  stability: number; // 0..1 (held notes)
  stabilityCents: number;
  transitions: number; // 0..1
  coverage: number; // 0..1
  meanCents: number;
  notes: NoteResult[];
  /** Mean signed error per pattern position, for the summary chart. */
  byIndex: { index: number; midi: number; cents: number }[];
  tip: string;
}

export function noteScore(absCents: number, tol: Tolerance): number {
  if (absCents <= tol.perfect) return 1;
  if (absCents <= tol.good) return 1 - (0.5 * (absCents - tol.perfect)) / Math.max(1, tol.good - tol.perfect);
  if (absCents <= tol.good + 25) return 0.5 - (0.5 * (absCents - tol.good)) / 25;
  return 0;
}

export function assess(targets: Target[], obs: Observation[], tol: Tolerance): Assessment {
  const notes = targets.map((tg) => assessNote(tg, obs, tol));
  const totalDur = sum(notes.map((n) => dur(n.target))) || 1;
  const w = (n: NoteResult) => dur(n.target) / totalDur;
  const sung = notes.filter((n) => n.coverage >= 0.5);

  const accuracy = sum(notes.map((n) => n.score * w(n)));
  const coverage = sum(notes.map((n) => n.coverage * w(n)));
  const timeOnNote = sum(notes.map((n) => n.inTune * w(n)));

  const held = sung.filter((n) => dur(n.target) >= 0.7 && n.target.fromMidi === undefined && Number.isFinite(n.spread));
  const stabilityCents = held.length ? mean(held.map((n) => n.spread)) : NaN;
  // ≤ 8 cents → 1, ≥ 30 cents → 0
  const stability = Number.isNaN(stabilityCents) ? accuracy : clamp01(1 - (stabilityCents - 8) / 22);

  const onsets = sung.filter((n) => n.target.fromMidi === undefined).map((n) => Math.min(n.onset, dur(n.target)));
  const meanOnset = onsets.length ? mean(onsets) : 1;
  const transitions = sung.length ? clamp01(1 - (meanOnset - 0.15) / 0.45) : 0;

  const score = Math.round(100 * (0.45 * accuracy + 0.25 * timeOnNote + 0.1 * stability + 0.1 * transitions + 0.1 * coverage));
  const stars = score >= 90 ? 3 : score >= 75 ? 2 : score >= 50 ? 1 : 0;

  const voiced = sung.filter((n) => Number.isFinite(n.medianCents));
  const meanCents = voiced.length ? mean(voiced.map((n) => n.medianCents)) : 0;

  const groups = new Map<number, { midi: number; cents: number[] }>();
  for (const n of notes) {
    const g = groups.get(n.target.index) ?? { midi: n.target.midi, cents: [] };
    if (Number.isFinite(n.medianCents)) g.cents.push(n.medianCents);
    groups.set(n.target.index, g);
  }
  const byIndex = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, g]) => ({ index, midi: g.midi, cents: g.cents.length ? mean(g.cents) : NaN }));

  const result = { score, stars, accuracy, timeOnNote, stability, stabilityCents, transitions, coverage, meanCents, notes, byIndex, tip: '' } as Assessment;
  result.tip = tipFor(result, tol);
  return result;
}

function assessNote(tg: Target, obs: Observation[], tol: Tolerance): NoteResult {
  const d = tg.t1 - tg.t0;
  const glide = tg.fromMidi !== undefined;
  // Skip the attack (nobody lands instantly) and the release into the next note.
  const skipStart = glide ? 0.05 : Math.max(0.1, d * 0.15);
  const skipEnd = d > 0.4 ? 0.05 : 0;
  const t0 = tg.t0 + Math.min(skipStart, d * 0.4);
  const t1 = tg.t1 - skipEnd;
  const frames = obs.filter((o) => o.t >= tg.t0 && o.t < tg.t1);
  const scored = frames.filter((o) => o.t >= t0 && o.t < t1);
  const voiced = scored.filter((o) => !Number.isNaN(o.midi));
  const cents = voiced.map((o) => foldOctave(100 * (o.midi - targetMidiAt(tg, o.t))));
  const t = glide ? { perfect: tol.perfect * 2, good: tol.good * 2 } : tol;
  const good = cents.filter((c) => Math.abs(c) <= t.good).length;
  const firstGood = frames.find((o) => !Number.isNaN(o.midi) && Math.abs(foldOctave(100 * (o.midi - targetMidiAt(tg, o.t)))) <= t.good);
  const coverage = scored.length ? voiced.length / scored.length : 0;
  const med = cents.length ? median(cents) : NaN;
  return {
    target: tg,
    coverage,
    inTune: scored.length ? good / scored.length : 0,
    medianCents: med,
    spread: cents.length > 3 ? std(cents) : NaN,
    onset: firstGood ? firstGood.t - tg.t0 : Infinity,
    score: coverage < 0.5 || Number.isNaN(med) ? 0 : noteScore(Math.abs(med), t),
  };
}

/**
 * Singing a whole octave away (e.g. a high voice on a low pattern) is a range issue, not a tuning one:
 * compare inside the target's octave, the way karaoke scorers do.
 */
function foldOctave(c: number): number {
  if (Math.abs(c) < 600) return c;
  return c - 1200 * Math.round(c / 1200);
}

function tipFor(a: Assessment, tol: Tolerance): string {
  if (a.coverage < 0.4) return 'We barely heard you. Move closer to the mic, sing a little louder, or check the input in Settings.';
  const n = a.byIndex.filter((b) => Number.isFinite(b.cents));
  const flat = n.filter((b) => b.cents < -tol.good).length;
  const sharp = n.filter((b) => b.cents > tol.good).length;
  const top = n.length ? n.reduce((x, y) => (y.midi > x.midi ? y : x)) : null;
  if (top && top.cents < -tol.good && flat <= n.length / 3) return 'Your top note sags a little flat. Think light, not heavy, and aim slightly above it.';
  if (a.meanCents < -tol.good / 2 && flat > n.length / 3) return 'You tend to sing a little flat. Think of each note as slightly higher and keep the breath moving.';
  if (a.meanCents > tol.good / 2 && sharp > n.length / 3) return 'You tend to push a little sharp. Relax the throat and let the notes settle rather than reaching.';
  if (a.transitions < 0.5) return 'Notes take a moment to land; you may be scooping. Hear the next pitch in your head just before you move to it.';
  if (a.stability < 0.5) return 'Held notes wobble a bit. Keep a steady, gentle airflow from the belly and avoid squeezing.';
  if (a.score >= 85) return 'Excellent and steady. Three more like this and the harder variation unlocks.';
  if (a.score >= 70) return 'Solid work. A few notes drifted; another round will lock them in.';
  return 'Good effort. Take it slow, listen to the cue, and aim for the centre of each note.';
}

const dur = (t: Target) => t.t1 - t.t0;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => sum(xs) / xs.length;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function std(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}
