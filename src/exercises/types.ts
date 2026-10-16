export type Category = 'warmup' | 'pitch' | 'scales' | 'intervals' | 'arpeggios' | 'agility' | 'range' | 'sustain' | 'cooldown';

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
   * chord: root chord, then sing (with the guide if enabled).
   * pattern: call and response, the piano plays the pattern first.
   * note: the starting note only.
   */
  cue: 'chord' | 'pattern' | 'note';
  /** Piano plays along while the singer sings. */
  guide: boolean;
  timbre?: 'piano' | 'soft';
  /** Where the first rep sits inside the comfortable range. */
  start: 'bottom' | 'low' | 'middle' | 'top';
  direction: 'up' | 'down' | 'updown';
  reps: number;
  /** "In tune" window in cents. */
  tolerance: number;
  /** Generates its own notes (single-note pitch matching). */
  random?: { count: number; maxJump: number; beats: number };
  sources?: string[];
}

export interface Range {
  low: number; // MIDI, lowest comfortable
  high: number; // MIDI, highest comfortable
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
  kind: 'cue' | 'guide';
}

export interface Timeline {
  targets: Target[];
  sounds: CueEvent[];
  /** Spans when the singer is expected to sing (for leakage/assessment windows). */
  singSpans: { t0: number; t1: number; rep: number; root: number }[];
  repStarts: number[];
  duration: number;
  roots: number[];
  minMidi: number;
  maxMidi: number;
}
