// Pitch math. A4 = 440 Hz unless the user changes the reference.

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function freqToMidi(freq: number, a4 = 440): number {
  return 69 + 12 * Math.log2(freq / a4);
}

export function midiToFreq(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

/** Positive = sharp, negative = flat. */
export function centsOff(detectedHz: number, targetHz: number): number {
  return 1200 * Math.log2(detectedHz / targetHz);
}

export function midiToName(midi: number): string {
  const m = Math.round(midi);
  return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}

export function nameToMidi(name: string): number {
  const match = /^([A-G])(#|b)?(-?\d)$/.exec(name.trim());
  if (!match) throw new Error(`Bad note name: ${name}`);
  const [, letter, acc, oct] = match;
  let pc = NOTE_NAMES.indexOf(letter);
  if (acc === '#') pc += 1;
  if (acc === 'b') pc -= 1;
  return (Number(oct) + 1) * 12 + pc;
}

export function isBlackKey(midi: number): boolean {
  return NOTE_NAMES[((Math.round(midi) % 12) + 12) % 12].includes('#');
}
