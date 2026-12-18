export type Category = 'warmup' | 'pitch' | 'scales' | 'intervals' | 'arpeggios' | 'agility' | 'range' | 'sustain' | 'songs' | 'cooldown';

/** One note of a pattern: semitone offset from the rep's root, length in beats. */
export interface Step {
  o: number;
  b: number;
  /** Slide continuously from the previous step's pitch to this one. */
  glide?: boolean;
  /** Silence (offset ignored). */
  rest?: boolean;
}

export interface Exercise {
  id: string;
  name: string;
  category: Category;
  purpose: string;
  difficulty: 1 | 2 | 3;
  /** What to sing, e.g. "mm", "brr (lip trill)", "ah". */
  syllable: string;
  instructions: string;
  pattern: Step[];
  bpm: number;
  /**
   * What plays before each rep.
   * chord: root chord, then sing along with the guide.
   * pattern: call and response, the piano plays the pattern first, then you echo it.
   * note: the starting note only.
   */
  cue: 'chord' | 'pattern' | 'note';
  /** Piano plays along while the singer sings. */
  guide: boolean;
  timbre?: 'piano' | 'soft';
  /**
   * Where the first rep sits inside the allowed range.
   * approachTop / approachBottom: the last rep lands exactly on the allowed edge.
   */
  start: 'bottom' | 'low' | 'middle' | 'top' | 'approachTop' | 'approachBottom';
  direction: 'up' | 'down' | 'updown';
  reps: number;
  /** Semitones between reps (default 1, 0 = repeat the same key). */
  step?: number;
  /** Semitones the pattern may go past the comfortable top (negative keeps it below). Never past full range − 1. */
  topAllowance?: number;
  /** Same for the bottom. */
  bottomAllowance?: number;
  /** Extra cents of tolerance for noisy sounds (lip trills, straws, hums, staccato, fast runs). */
  toleranceBonus?: number;
  /** Generates its own notes: single-note matching or intervals. */
  /** `notes` pins the targets to specific MIDI pitches (practising the singer's weakest notes). */
  random?: { count: number; maxJump: number; beats: number; intervals?: number[]; notes?: number[] };
  /** Harder variant unlocked after 3 sessions in a row at 85+. */
  next?: string;
  sources?: string[];
  /** Melodies: who wrote the tune and when (all are in the public domain). */
  credit?: string;
}

export interface Range {
  low: number; // MIDI, lowest comfortable
  high: number; // MIDI, highest comfortable
  fullLow?: number; // absolute extremes
  fullHigh?: number;
}

/** One scheduled target the singer should produce. Times in seconds from exercise start. */
export interface Target {
  t0: number;
  t1: number;
  midi: number;
  fromMidi?: number; // set for glides
  rep: number;
  index: number; // position inside the pattern
}

export interface CueEvent {
  t: number;
  dur: number;
  midis: number[];
  /** Slide from midis[0] to this pitch over the event. */
  toMidi?: number;
  kind: 'cue' | 'guide';
}

export interface Timeline {
  targets: Target[];
  sounds: CueEvent[];
  /** Spans when the singer is expected to sing. */
  singSpans: { t0: number; t1: number; rep: number; root: number }[];
  repStarts: number[];
  duration: number;
  roots: number[];
  minMidi: number;
  maxMidi: number;
}
