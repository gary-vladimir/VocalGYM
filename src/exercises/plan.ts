// Daily routines, variant progression and "for you" picks (docs/exercise-research.md §4).
import { BY_ID, EXERCISES } from './library';
import type { Exercise } from './types';

export type RoutineKind = 'quick' | 'beginner' | 'intermediate' | 'advanced' | 'light';

export interface PlanItem {
  id: string;
  reps?: number;
}

interface ResultLike {
  exerciseId: string;
  score: number;
  day: string;
  strained?: boolean;
}

export const ROUTINES: Record<RoutineKind, { name: string; blurb: string; slots: PlanItem[] }> = {
  quick: {
    name: 'Quick 5',
    blurb: 'A short maintenance session',
    slots: [
      { id: 'hum-sustain', reps: 3 },
      { id: 'lip-trill-siren', reps: 3 },
      { id: 'lip-trill-5-tone', reps: 6 },
      { id: 'pitch-match-single', reps: 6 },
      { id: 'three-tone-scale', reps: 6 },
      { id: 'yawn-sigh-descend', reps: 3 },
    ],
  },
  beginner: {
    name: 'Daily 10',
    blurb: 'Warm-up, pitch, scales and a gentle cool-down',
    slots: [
      { id: 'hum-sustain', reps: 4 },
      { id: 'lip-trill-siren', reps: 3 },
      { id: 'lip-trill-5-tone', reps: 8 },
      { id: 'ng-siren', reps: 3 },
      { id: 'slide-1-3-1', reps: 5 },
      { id: 'three-tone-scale', reps: 8 },
      { id: 'pitch-match-single', reps: 8 },
      { id: 'messa-di-voce-hold', reps: 4 },
      { id: 'arpeggio-1-3-5-3-1', reps: 6 },
      { id: 'yawn-sigh-descend', reps: 3 },
      { id: 'descending-5-tone-cooldown', reps: 5 },
    ],
  },
  intermediate: {
    name: 'Daily 15',
    blurb: 'Wider scales, intervals and range work',
    slots: [
      { id: 'straw-phonation', reps: 3 },
      { id: 'lip-trill-5-tone', reps: 8 },
      { id: 'ng-siren', reps: 3 },
      { id: 'vfe-sustained-ee', reps: 2 },
      { id: 'five-tone-scale', reps: 8 },
      { id: 'major-scale-octave', reps: 6 },
      { id: 'interval-match-1', reps: 10 },
      { id: 'arpeggio-1-3-5-8', reps: 8 },
      { id: 'octave-leap', reps: 6 },
      { id: 'sls-mum-octave-and-half', reps: 8 },
      { id: 'lip-trill-octave-and-half', reps: 8 },
      { id: 'messa-di-voce-hold', reps: 4 },
      { id: 'yawn-sigh-descend', reps: 3 },
      { id: 'descending-5-tone-cooldown', reps: 5 },
    ],
  },
  advanced: {
    name: 'Daily 20',
    blurb: 'The full workout: agility, bridging and range edges',
    slots: [
      { id: 'straw-phonation', reps: 3 },
      { id: 'lip-trill-siren', reps: 3 },
      { id: 'ng-siren', reps: 3 },
      { id: 'range-edge-low', reps: 4 },
      { id: 'vfe-power-notes', reps: 1 },
      { id: 'major-scale-octave', reps: 6 },
      { id: 'interval-match-2', reps: 10 },
      { id: 'staccato-arpeggio', reps: 6 },
      { id: 'descending-arpeggio', reps: 6 },
      { id: 'nine-tone-scale', reps: 6 },
      { id: 'sls-nay-octave-repeat', reps: 6 },
      { id: 'sls-mum-octave-and-half', reps: 6 },
      { id: 'lip-trill-octave-and-half', reps: 8 },
      { id: 'range-edge-high', reps: 4 },
      { id: 'messa-di-voce-hold', reps: 3 },
      { id: 'pitch-match-single', reps: 10 },
      { id: 'yawn-sigh-descend', reps: 3 },
      { id: 'fricative-glide-down', reps: 3 },
      { id: 'descending-5-tone-cooldown', reps: 5 },
    ],
  },
  light: {
    name: 'Light day',
    blurb: 'Soft sounds only, for a tired voice',
    slots: [
      { id: 'hum-sustain', reps: 3 },
      { id: 'straw-phonation', reps: 2 },
      { id: 'lip-trill-siren', reps: 3 },
      { id: 'descending-5-tone-cooldown', reps: 5 },
    ],
  },
};

export function routineFor(level: 1 | 2 | 3): RoutineKind {
  return level === 1 ? 'beginner' : level === 2 ? 'intermediate' : 'advanced';
}

/** A variant is mastered after 3 sessions in a row scoring 85 or more. */
export function mastered(id: string, results: ResultLike[]): boolean {
  const last = results.filter((r) => r.exerciseId === id).slice(-3);
  return last.length === 3 && last.every((r) => r.score >= 85);
}

/** Follow the `next` chain as far as the singer has earned. */
export function resolveVariant(id: string, results: ResultLike[]): string {
  let cur = id;
  const seen = new Set<string>();
  while (!seen.has(cur)) {
    seen.add(cur);
    const ex = BY_ID.get(cur);
    if (!ex?.next || !mastered(cur, results)) break;
    cur = ex.next;
  }
  return cur;
}

/**
 * The melody that closes today's set: it rotates daily, never needs more room than the singer's
 * comfortable range, and gets harder with the routine. Jingle Bells only turns up in December.
 */
export function songOfTheDay(kind: RoutineKind, range: { low: number; high: number }, day = new Date()): string | undefined {
  if (kind === 'quick' || kind === 'light') return undefined;
  const maxDifficulty = kind === 'beginner' ? 1 : kind === 'intermediate' ? 2 : 3;
  const pool = EXERCISES.filter((e) => {
    if (e.category !== 'songs' || e.difficulty > maxDifficulty) return false;
    if (e.id === 'song-jingle-bells' && day.getMonth() !== 11) return false;
    const offsets = e.pattern.map((s) => s.o);
    return Math.max(...offsets) - Math.min(...offsets) <= range.high - range.low;
  });
  if (!pool.length) return undefined;
  const dayNumber = Math.floor((day.getTime() - day.getTimezoneOffset() * 60000) / 864e5);
  return pool[dayNumber % pool.length].id;
}

export function buildPlan(kind: RoutineKind, results: ResultLike[], goal: 'balanced' | 'pitch' | 'range', opts: { range?: { low: number; high: number }; day?: Date } = {}): PlanItem[] {
  const items = ROUTINES[kind].slots.map((s) => ({ ...s, id: resolveVariant(s.id, results) }));
  const song = opts.range && songOfTheDay(kind, opts.range, opts.day);
  if (song) {
    // The tune comes after the work and before the cool-down.
    const cool = items.findIndex((i) => BY_ID.get(i.id)?.category === 'cooldown');
    items.splice(cool < 0 ? items.length : cool, 0, { id: song, reps: 1 });
  }
  if (kind === 'intermediate' && goal === 'range') {
    // Range goal: add the gentle edge touches before the cool-down.
    const cool = items.findIndex((i) => BY_ID.get(i.id)?.category === 'cooldown');
    items.splice(cool, 0, { id: 'range-edge-high', reps: 4 });
    items.splice(3, 0, { id: 'range-edge-low', reps: 4 });
  }
  if (goal === 'pitch' && kind !== 'light' && !items.some((i) => i.id === 'pitch-match-single')) {
    const cool = items.findIndex((i) => BY_ID.get(i.id)?.category === 'cooldown');
    items.splice(cool, 0, { id: 'pitch-match-single', reps: 8 });
  }
  return items;
}

/** Up to `n` extra exercises worth doing: weakest categories first, never-tried next, nothing too hard. */
export function forYou(results: ResultLike[], level: 1 | 2 | 3, exclude: string[], n = 3): Exercise[] {
  const recent = results.slice(-200);
  const avg = (id: string) => {
    const rs = recent.filter((r) => r.exerciseId === id);
    return rs.length ? rs.reduce((a, r) => a + r.score, 0) / rs.length : NaN;
  };
  const lastDay = (id: string) => recent.filter((r) => r.exerciseId === id).map((r) => r.day).sort().pop() ?? '';
  // Skip variants of exercises already in the plan (e.g. the 5-note scale when the 3-note one is planned).
  const related = new Set(exclude);
  for (const id of exclude) {
    for (let e = BY_ID.get(id); e?.next && !related.has(e.next); e = BY_ID.get(e.next)) related.add(e.next);
  }
  for (const e of EXERCISES) if (e.next && related.has(e.next)) related.add(e.id);
  return EXERCISES.filter((e) => e.difficulty <= level + 1 && !related.has(e.id) && e.category !== 'cooldown' && e.category !== 'warmup' && e.category !== 'songs')
    .map((e) => {
      const a = avg(e.id);
      // Lower = more worth doing.
      const score = Number.isNaN(a) ? 60 + e.difficulty * 5 : a + (lastDay(e.id) ? 0 : -10);
      return { e, score, last: lastDay(e.id) };
    })
    .sort((x, y) => x.score - y.score || x.last.localeCompare(y.last))
    .slice(0, n)
    .map((x) => x.e);
}

/** Suggest a level change from the rolling average of the last 15 scored results. */
export function levelSuggestion(results: ResultLike[], level: 1 | 2 | 3): 'up' | 'down' | null {
  const scored = results.filter((r) => BY_ID.get(r.exerciseId)?.category !== 'cooldown').slice(-15);
  if (scored.length < 15) return null;
  const avg = scored.reduce((a, r) => a + r.score, 0) / scored.length;
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const strains = results.filter((r) => r.strained && r.day >= weekAgo).length;
  if ((avg < 55 || strains >= 2) && level > 1) return 'down';
  if (avg >= 80 && level < 3) return 'up';
  return null;
}

/** Semitones to keep away from the top after a recent "strained" report on this exercise. */
export function topPenalty(id: string, results: ResultLike[]): number {
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  return results.some((r) => r.exerciseId === id && r.strained && r.day >= weekAgo) ? 2 : 0;
}

export function estimateSeconds(ex: Exercise, reps?: number): number {
  const beat = 60 / ex.bpm;
  const patternBeats = ex.pattern.reduce((a, s) => a + s.b, 0);
  const n = ex.random ? ex.random.count : (reps ?? ex.reps);
  const cue = ex.cue === 'pattern' ? patternBeats * beat + Math.max(0.8, beat) : Math.max(1.6, beat * 2);
  return 1 + n * (cue + patternBeats * beat + Math.max(0.9, beat * 1.2)) + 8; // + reading the instructions
}
