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
}

export interface Data {
  v: 1;
  level: 1 | 2 | 3;
  goal: 'balanced' | 'pitch' | 'range';
  range?: VocalRange;
  settings: Settings;
  results: ResultRecord[];
  rangeHistory: { day: string; low: number; high: number }[];
}

const KEY = 'vocal-gym';

const defaults: Data = {
  v: 1,
  level: 1,
  goal: 'balanced',
  settings: { guide: true, guideVolume: 0.6, strictness: 'normal', speakers: false, sensitivity: 0.5, a4: 440 },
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

export function toleranceCents(s: Settings): number {
  return s.strictness === 'easy' ? 50 : s.strictness === 'strict' ? 15 : 25;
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
