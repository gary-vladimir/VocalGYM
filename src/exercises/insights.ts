// What the practice history says about the singer: tendencies, weak spots, the voice map.
import { BY_ID } from './library';
import type { Category } from './types';

interface ResultLike {
  at: string;
  day: string;
  exerciseId: string;
  score: number;
  accuracy: number;
  coverage: number;
  meanCents: number;
  secs?: number;
}

interface NoteStatLike {
  n: number;
  on: number;
  c: number;
  cn: number;
}

const scored = (r: ResultLike) => BY_ID.get(r.exerciseId)?.category !== 'cooldown' && r.coverage >= 0.5;

/** Average signed error (cents) over the last takes: negative means the singer tends flat. */
export function tendency(results: ResultLike[], last = 30): { cents: number; n: number } | null {
  const rs = results.filter(scored).slice(-last);
  if (rs.length < 5) return null;
  return { cents: rs.reduce((a, r) => a + r.meanCents, 0) / rs.length, n: rs.length };
}

/** The category with the lowest pitch accuracy lately (needs a few takes to count). */
export function weakest(results: ResultLike[]): { category: Category; accuracy: number } | null {
  const by = new Map<Category, number[]>();
  for (const r of results.slice(-150)) {
    const c = BY_ID.get(r.exerciseId)?.category;
    if (!c || c === 'cooldown' || c === 'warmup' || c === 'songs' || r.coverage < 0.5) continue;
    by.set(c, [...(by.get(c) ?? []), r.accuracy]);
  }
  let out: { category: Category; accuracy: number } | null = null;
  for (const [category, xs] of by) {
    if (xs.length < 3) continue;
    const accuracy = xs.reduce((a, b) => a + b, 0) / xs.length;
    if (!out || accuracy < out.accuracy) out = { category, accuracy };
  }
  return out;
}

export interface VoiceKey {
  midi: number;
  /** Share of the time this note is sung in tune, or null with too little evidence. */
  rate: number | null;
  cents: number | null;
  n: number;
}

/** One entry per semitone from lo to hi. */
export function voiceMap(stats: Record<string, NoteStatLike> | undefined, lo: number, hi: number): VoiceKey[] {
  const out: VoiceKey[] = [];
  for (let midi = lo; midi <= hi; midi++) {
    const s = stats?.[String(midi)];
    const enough = !!s && s.n >= 2;
    out.push({ midi, rate: enough ? s.on / s.n : null, cents: enough && s.cn > 0 ? s.c / s.cn : null, n: s ? Math.round(s.n) : 0 });
  }
  return out;
}

export interface DayRecap {
  count: number;
  avg: number | null;
  secs: number;
  best: ResultLike | null;
  /** Latest take of each exercise today, with the previous attempt's score for comparison. */
  takes: { result: ResultLike; prev: number | null }[];
}

export function dayRecap(results: ResultLike[], day: string): DayRecap {
  const todays = results.filter((r) => r.day === day);
  const latest = new Map<string, ResultLike>();
  for (const r of todays) latest.set(r.exerciseId, r);
  const takes = [...latest.values()].map((result) => {
    const before = results.filter((r) => r.exerciseId === result.exerciseId && r.day < day);
    return { result, prev: before.length ? before[before.length - 1].score : null };
  });
  const counted = takes.map((t) => t.result).filter((r) => BY_ID.get(r.exerciseId)?.category !== 'cooldown');
  return {
    count: takes.length,
    avg: counted.length ? counted.reduce((a, r) => a + r.score, 0) / counted.length : null,
    secs: todays.reduce((a, r) => a + (r.secs ?? 0), 0),
    best: counted.length ? counted.reduce((a, b) => (b.score > a.score ? b : a)) : null,
    takes,
  };
}

/** The last `weeks` weeks as columns of Monday-to-Sunday cells, ending with the current week. */
export function practiceCalendar(results: ResultLike[], weeks: number, dayOf: (d: Date) => string, now = new Date()): { day: string; n: number; future: boolean; today: boolean }[] {
  const count = new Map<string, number>();
  for (const r of results) count.set(r.day, (count.get(r.day) ?? 0) + 1);
  const start = new Date(now);
  start.setHours(12, 0, 0, 0);
  const weekday = (start.getDay() + 6) % 7; // Monday = 0
  start.setDate(start.getDate() - weekday - (weeks - 1) * 7);
  const todayKey = dayOf(now);
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const day = dayOf(d);
    return { day, n: count.get(day) ?? 0, future: day > todayKey, today: day === todayKey };
  });
}

/** One sentence worth saying on the home screen, or null when there is nothing useful yet. */
export function insight(results: ResultLike[], labels: Record<Category, string>): string | null {
  const t = tendency(results);
  if (t && Math.abs(t.cents) >= 8) {
    const by = Math.round(Math.abs(t.cents));
    return t.cents < 0
      ? `Lately you land about ${by} cents flat. Aim a hair above each note and keep the air moving.`
      : `Lately you land about ${by} cents sharp. Let each note settle instead of reaching for it.`;
  }
  const w = weakest(results);
  if (w && w.accuracy < 0.8) return `${labels[w.category]} is where you lose the most notes right now (${Math.round(w.accuracy * 100)}% accuracy). A little extra there pays off fastest.`;
  if (t) return 'Your pitch is centred: no lean toward flat or sharp over your last takes.';
  return null;
}

/** The notes inside lo..hi that the singer lands least reliably: the targets for "Your dimmest notes". */
export function dimmestNotes(stats: Record<string, NoteStatLike> | undefined, lo: number, hi: number, n = 4): number[] {
  const known = voiceMap(stats, lo, hi).filter((k) => k.rate !== null && k.n >= 3);
  if (known.length < 2) return [];
  return known
    .sort((a, b) => a.rate! - b.rate!)
    .slice(0, n)
    .map((k) => k.midi);
}
