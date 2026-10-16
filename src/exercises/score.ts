// Post-exercise assessment from target notes and voice observations.
import { targetMidiAt } from './timeline';
import type { Target } from './types';

/** A voice observation already shifted onto the exercise clock. */
export interface Observation {
  t: number;
  midi: number; // NaN when unvoiced
}

export interface NoteResult {
  target: Target;
  coverage: number; // fraction of the note with any voice
  inTune: number; // fraction of the note within tolerance
  meanCents: number; // signed, voiced frames only (NaN if none)
  spread: number; // std-dev of cents
  onset: number; // seconds until first in-tune frame (Infinity if never)
}

export interface Assessment {
  score: number; // 0..100
  accuracy: number; // 0..1 graded closeness on voiced frames
  timeOnNote: number; // 0..1
  stability: number; // 0..1 (sustained notes)
  stabilityCents: number;
  transitions: number; // 0..1
  coverage: number; // 0..1
  meanCents: number;
  notes: NoteResult[];
  /** Mean signed error per pattern position, for the summary chart. */
  byIndex: { index: number; midi: number; cents: number }[];
  tip: string;
}

export function assess(targets: Target[], obs: Observation[], tolerance: number): Assessment {
  const notes = targets.map((tg) => assessNote(tg, obs, tolerance));
  const sung = notes.filter((n) => n.coverage > 0.05);
  const totalDur = sum(notes.map((n) => dur(n.target)));
  const w = (n: NoteResult) => dur(n.target) / (totalDur || 1);

  const coverage = sum(notes.map((n) => n.coverage * w(n)));
  const timeOnNote = sum(notes.map((n) => n.inTune * w(n)));

  let accNum = 0;
  let accDen = 0;
  for (const n of sung) {
    const c = Math.abs(n.meanCents);
    const closeness = c <= tolerance ? 1 : Math.max(0, 1 - (c - tolerance) / (100 - tolerance));
    accNum += closeness * dur(n.target) * n.coverage;
    accDen += dur(n.target) * n.coverage;
  }
  const accuracy = accDen ? accNum / accDen : 0;

  const held = sung.filter((n) => dur(n.target) >= 0.7 && n.target.fromMidi === undefined && Number.isFinite(n.spread));
  const stabilityCents = held.length ? mean(held.map((n) => n.spread)) : NaN;
  const stability = Number.isNaN(stabilityCents) ? accuracy : clamp01(1 - (stabilityCents - 8) / 32);

  const onsets = sung.filter((n) => n.target.fromMidi === undefined).map((n) => Math.min(n.onset, dur(n.target)));
  const meanOnset = onsets.length ? mean(onsets) : 1;
  const transitions = sung.length ? clamp01(1 - (meanOnset - 0.15) / 0.45) : 0;

  const score = Math.round(100 * (0.35 * accuracy + 0.3 * timeOnNote + 0.15 * stability + 0.1 * transitions + 0.1 * coverage));

  const voicedCents = sung.filter((n) => Number.isFinite(n.meanCents));
  const meanCents = voicedCents.length ? mean(voicedCents.map((n) => n.meanCents)) : 0;

  const groups = new Map<number, { midi: number; cents: number[] }>();
  for (const n of notes) {
    const g = groups.get(n.target.index) ?? { midi: n.target.midi, cents: [] };
    if (Number.isFinite(n.meanCents)) g.cents.push(n.meanCents);
    groups.set(n.target.index, g);
  }
  const byIndex = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, g]) => ({ index, midi: g.midi, cents: g.cents.length ? mean(g.cents) : NaN }));

  const result = { score, accuracy, timeOnNote, stability, stabilityCents, transitions, coverage, meanCents, notes, byIndex, tip: '' };
  result.tip = tipFor(result, tolerance);
  return result;
}

function assessNote(tg: Target, obs: Observation[], tolerance: number): NoteResult {
  const d = tg.t1 - tg.t0;
  // Ignore the attack: nobody lands a note in the first instant.
  const grace = tg.fromMidi !== undefined ? 0.05 : Math.min(0.15, d * 0.25);
  const frames = obs.filter((o) => o.t >= tg.t0 && o.t < tg.t1);
  const scored = frames.filter((o) => o.t >= tg.t0 + grace);
  const voiced = scored.filter((o) => !Number.isNaN(o.midi));
  const cents = voiced.map((o) => foldOctave(100 * (o.midi - targetMidiAt(tg, o.t))));
  const tol = tg.fromMidi !== undefined ? tolerance * 2 : tolerance;
  const good = cents.filter((c) => Math.abs(c) <= tol).length;
  const firstGood = frames.find((o) => !Number.isNaN(o.midi) && Math.abs(foldOctave(100 * (o.midi - targetMidiAt(tg, o.t)))) <= tol);
  return {
    target: tg,
    coverage: scored.length ? voiced.length / scored.length : 0,
    inTune: scored.length ? good / scored.length : 0,
    meanCents: cents.length ? mean(cents) : NaN,
    spread: cents.length > 3 ? std(cents) : NaN,
    onset: firstGood ? firstGood.t - tg.t0 : Infinity,
  };
}

/**
 * Singing a whole octave away (e.g. a high voice on a low pattern) is a range issue, not a tuning one:
 * judge the pitch class only when the singer is clearly an octave off.
 */
function foldOctave(c: number): number {
  if (Math.abs(c) < 600) return c;
  return c - 1200 * Math.round(c / 1200);
}

function tipFor(a: Omit<Assessment, 'tip'>, tolerance: number): string {
  if (a.coverage < 0.4) return 'We barely heard you. Move closer to the mic, sing a bit louder, or check the input in Settings.';
  const flatHigh = a.byIndex.filter((b) => b.cents < -tolerance).length > a.byIndex.length / 3;
  const sharp = a.byIndex.filter((b) => b.cents > tolerance).length > a.byIndex.length / 3;
  if (a.meanCents < -tolerance && flatHigh) return 'You tend to sing a little flat. Think of each note as slightly higher and keep the breath moving.';
  if (a.meanCents > tolerance && sharp) return 'You tend to push a little sharp. Relax the throat and let the notes settle rather than reaching.';
  if (a.transitions < 0.5) return 'Notes take a moment to land. Hear the next pitch in your head just before you move to it.';
  if (a.stability < 0.5) return 'Held notes wobble a bit. Keep a steady, gentle airflow from the belly and avoid squeezing.';
  if (a.score >= 85) return 'Excellent and steady. You are ready for a harder variation.';
  if (a.score >= 70) return 'Solid work. A few notes drifted; another round will lock them in.';
  return 'Good effort. Take it slow, listen to the cue, and aim for the centre of each note.';
}

const dur = (t: Target) => t.t1 - t.t0;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => sum(xs) / xs.length;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
function std(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}
