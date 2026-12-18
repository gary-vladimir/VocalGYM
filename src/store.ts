// Everything is kept in this browser's localStorage. No accounts, no server.
import { useEffect, useState } from 'preact/hooks';

export interface VocalRange {
  low: number; // comfortable, MIDI
  high: number;
  fullLow: number; // absolute extremes found in the test
  fullHigh: number;
  measuredAt: string;
  manual?: boolean;
}

export interface Settings {
  deviceId?: string;
  guide: boolean; // piano plays along while you sing
  guideVolume: number; // 0..1
  strictness: 'easy' | 'normal' | 'strict';
  speakers: boolean; // no headphones: enable echo cancellation, quieter guide
  sensitivity: number; // 0..1
  a4: number;
}

export interface ResultRecord {
  at: string; // ISO time
  day: string; // YYYY-MM-DD local
  exerciseId: string;
  score: number;
  accuracy: number;
  timeOnNote: number;
  stability: number;
  coverage: number;
  meanCents: number;
  lowest: number; // lowest / highest target note reached
  highest: number;
  strained?: boolean;
  /** Range-edge exercises: did the note past the comfortable edge hold ≥ 0.7 s in tune? */
  edgePass?: boolean;
  /** Seconds of notes sung in this take. */
  secs?: number;
}

/** What we know about one pitch of the singer's voice, summed over every note sung there. */
export interface NoteStat {
  n: number; // notes attempted
  on: number; // summed share of each note that was in tune
  c: number; // summed signed error in cents (notes with a reading)
  cn: number; // notes with a reading
}

export interface DayPlan {
  day: string;
  kind: string;
  items: { id: string; reps?: number }[];
  /** Plan format; an older plan for today is rebuilt once so new parts of the set show up. */
  v?: number;
}

export interface Data {
  v: 1;
  level: 1 | 2 | 3;
  goal: 'balanced' | 'pitch' | 'range';
  range?: VocalRange;
  settings: Settings;
  results: ResultRecord[];
  rangeHistory: { day: string; low: number; high: number }[];
  plan?: DayPlan;
  headphonesTipSeen?: boolean;
  lastRangeBump?: string;
  /** Per MIDI note: how well the singer lands it. Feeds the voice map. */
  noteStats?: Record<string, NoteStat>;
}

const KEY = 'vocal-gym';

const defaults: Data = {
  v: 1,
  level: 1,
  goal: 'balanced',
  settings: { guide: true, guideVolume: 0.6, strictness: 'easy', speakers: false, sensitivity: 0.5, a4: 440 },
  results: [],
  rangeHistory: [],
};

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(defaults);
    const parsed = JSON.parse(raw) as Partial<Data>;
    return { ...structuredClone(defaults), ...parsed, settings: { ...defaults.settings, ...parsed.settings } };
  } catch {
    return structuredClone(defaults);
  }
}

let data = load();
const subs = new Set<() => void>();

export function getData(): Data {
  return data;
}

export function update(fn: (d: Data) => void): void {
  const next = structuredClone(data);
  fn(next);
  data = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
  subs.forEach((s) => s());
}

export function useData(): Data {
  const [, force] = useState(0);
  useEffect(() => {
    const s = () => force((n) => n + 1);
    subs.add(s);
    return () => void subs.delete(s);
  }, []);
  return data;
}

/**
 * Fold one take's notes into the voice map. Slides are skipped, as are notes the singer did not attempt.
 * Old evidence fades: once a pitch has plenty of notes, everything there is halved.
 */
export function recordNotes(d: Data, notes: { midi: number; glide: boolean; coverage: number; inTune: number; cents: number }[]): void {
  const stats = (d.noteStats ??= {});
  for (const n of notes) {
    if (n.glide || n.coverage < 0.3) continue;
    const s = (stats[String(n.midi)] ??= { n: 0, on: 0, c: 0, cn: 0 });
    s.n += 1;
    s.on += n.inTune;
    if (Number.isFinite(n.cents)) {
      s.c += n.cents;
      s.cn += 1;
    }
    if (s.n > 80) {
      s.n /= 2;
      s.on /= 2;
      s.c /= 2;
      s.cn /= 2;
    }
  }
}

/** Research tiers: beginner 20/50, intermediate 15/35, advanced 10/25 cents (perfect/good). */
export function toleranceFor(s: Settings, bonus = 0): { perfect: number; good: number } {
  const t = s.strictness === 'easy' ? { perfect: 20, good: 50 } : s.strictness === 'strict' ? { perfect: 10, good: 25 } : { perfect: 15, good: 35 };
  return { perfect: t.perfect + bonus, good: t.good + bonus };
}

export function today(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function streak(results: ResultRecord[], now = new Date()): number {
  const days = new Set(results.map((r) => r.day));
  let count = 0;
  const d = new Date(now);
  if (!days.has(today(d))) d.setDate(d.getDate() - 1); // today not done yet still keeps yesterday's streak
  while (days.has(today(d))) {
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

/**
 * Raise the comfortable top (or lower the bottom) by one semitone when the edge touch passed in
 * 3 of the last 5 sessions, at most once a week and never past full range − 1.
 */
export function progressRange(d: Data): 'high' | 'low' | null {
  const r = d.range;
  if (!r) return null;
  const weekAgo = today(new Date(Date.now() - 7 * 864e5));
  if (d.lastRangeBump && d.lastRangeBump > weekAgo) return null;
  const passes = (id: string) =>
    d.results
      .filter((x) => x.exerciseId === id && x.edgePass !== undefined)
      .slice(-5)
      .filter((x) => x.edgePass && !x.strained).length >= 3;
  let moved: 'high' | 'low' | null = null;
  if (passes('range-edge-high') && r.high + 1 <= r.fullHigh - 1) {
    r.high += 1;
    moved = 'high';
  } else if (passes('range-edge-low') && r.low - 1 >= r.fullLow + 1) {
    r.low -= 1;
    moved = 'low';
  }
  if (moved) {
    d.lastRangeBump = today();
    d.rangeHistory.push({ day: today(), low: r.low, high: r.high });
  }
  return moved;
}
