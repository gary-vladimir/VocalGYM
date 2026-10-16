// Voice types (docs/exercise-research.md §2.1) and the stepped range test (§2.3).

export interface VoiceType {
  name: string;
  full: [number, number];
  comfortable: [number, number];
}

export const VOICE_TYPES: VoiceType[] = [
  { name: 'Bass', full: [40, 64], comfortable: [43, 60] },
  { name: 'Baritone', full: [43, 67], comfortable: [45, 64] },
  { name: 'Tenor', full: [48, 72], comfortable: [50, 67] },
  { name: 'Alto', full: [53, 77], comfortable: [55, 72] },
  { name: 'Mezzo-soprano', full: [57, 81], comfortable: [59, 76] },
  { name: 'Soprano', full: [60, 84], comfortable: [62, 79] },
];

/** Closest voice type by distance of range edges. */
export function classify(low: number, high: number): VoiceType {
  let best = VOICE_TYPES[0];
  let bestD = Infinity;
  for (const v of VOICE_TYPES) {
    const d = Math.abs(v.comfortable[0] - low) + Math.abs(v.comfortable[1] - high);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

/** Comfortable range from the extremes found: 3 semitones in from each edge, unless that leaves under an octave. */
export function comfortableFrom(fullLow: number, fullHigh: number): { low: number; high: number } {
  if (fullHigh - 3 - (fullLow + 3) >= 12) return { low: fullLow + 3, high: fullHigh - 3 };
  if (fullHigh - fullLow >= 4) return { low: fullLow + 1, high: fullHigh - 1 };
  return { low: fullLow, high: fullHigh };
}

/**
 * One step of the range test: a note is played, then the singer has a few seconds to
 * hold it for 1 s within ±50 cents. Pure so it can be tested without audio.
 */
export class RangeStepper {
  note: number;
  passed: number[] = [];
  fails = 0;
  held = 0; // seconds held in tune for the current note
  done = false;
  private lastT = NaN;

  constructor(
    start: number,
    readonly dir: -1 | 1,
    readonly limit: number,
    readonly holdNeeded = 1.0,
  ) {
    this.note = start;
  }

  get best(): number | undefined {
    return this.passed.length ? (this.dir < 0 ? Math.min(...this.passed) : Math.max(...this.passed)) : undefined;
  }

  /** Feed a voice frame (midi NaN when unvoiced). Returns 'pass' when the note is passed. */
  push(t: number, midi: number): 'pass' | null {
    if (this.done) return null;
    const dt = Number.isNaN(this.lastT) ? 0 : Math.min(0.05, t - this.lastT);
    this.lastT = t;
    if (!Number.isNaN(midi) && Math.abs(midi - this.note) * 100 <= 50) this.held += dt;
    if (this.held >= this.holdNeeded) {
      this.passed.push(this.note);
      this.fails = 0;
      this.next(this.note + this.dir);
      return 'pass';
    }
    return null;
  }

  /** The listening window ran out without a pass. */
  fail(): void {
    this.fails++;
    if (this.fails >= 2) this.done = true;
    else this.next(this.note); // one more try on the same note
  }

  private next(n: number): void {
    this.held = 0;
    this.lastT = NaN;
    this.note = n;
    if ((this.dir < 0 && n < this.limit) || (this.dir > 0 && n > this.limit)) this.done = true;
  }
}
