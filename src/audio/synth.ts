// Reference sounds rendered with Web Audio: no samples to load, nothing to download.
import { midiToFreq } from './music';

export type Timbre = 'piano' | 'soft';

export class Synth {
  readonly out: GainNode;
  private readonly comp: DynamicsCompressorNode;
  private readonly voices = new Set<AudioScheduledSourceNode>();

  constructor(private readonly ctx: AudioContext, volume = 0.7) {
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 4;
    this.out = ctx.createGain();
    this.out.gain.value = volume;
    this.out.connect(this.comp).connect(ctx.destination);
  }

  set volume(v: number) {
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  /** Schedule one note. `when` and `dur` are in AudioContext seconds. */
  note(midi: number, when: number, dur: number, opts: { timbre?: Timbre; gain?: number; a4?: number } = {}): void {
    const ctx = this.ctx;
    const f0 = midiToFreq(midi, opts.a4 ?? 440);
    const gain = (opts.gain ?? 1) * (opts.timbre === 'soft' ? 0.22 : 0.3);
    const env = ctx.createGain();
    env.connect(this.out);
    const start = Math.max(when, ctx.currentTime);
    const end = start + dur;
    env.gain.setValueAtTime(0, start);

    if (opts.timbre === 'soft') {
      // Rounded sustained tone for holds and hums.
      env.gain.linearRampToValueAtTime(gain, start + 0.06);
      env.gain.setTargetAtTime(gain * 0.8, start + 0.06, 0.3);
      env.gain.setTargetAtTime(0, end, 0.08);
      this.osc('sine', f0, 1, start, end + 0.5, env);
      this.osc('triangle', f0, 0.25, start, end + 0.5, env);
      this.osc('sine', f0 * 2, 0.08, start, end + 0.5, env);
      return;
    }

    // Piano-like: bright attack, harmonics that fade faster than the fundamental.
    env.gain.linearRampToValueAtTime(gain, start + 0.005);
    env.gain.setTargetAtTime(gain * 0.45, start + 0.005, 0.25);
    env.gain.setTargetAtTime(0, end, 0.09);
    const partials = [1, 0.55, 0.32, 0.2, 0.12, 0.08, 0.05];
    partials.forEach((amp, i) => {
      const k = i + 1;
      const f = f0 * k * Math.sqrt(1 + 0.0004 * k * k);
      if (f > 12000) return;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, start);
      g.gain.setTargetAtTime(amp * 0.15, start, 0.5 / k);
      g.connect(env);
      this.osc('sine', f, 1, start, end + 0.6, g);
    });
  }

  /** A soft sliding tone for sirens and slides. */
  glide(fromMidi: number, toMidi: number, when: number, dur: number, opts: { a4?: number; gain?: number } = {}): void {
    const ctx = this.ctx;
    const start = Math.max(when, ctx.currentTime);
    const end = start + dur;
    const f0 = midiToFreq(fromMidi, opts.a4 ?? 440);
    const f1 = midiToFreq(toMidi, opts.a4 ?? 440);
    const gain = 0.2 * (opts.gain ?? 1);
    const env = ctx.createGain();
    env.connect(this.out);
    env.gain.setValueAtTime(gain, start);
    env.gain.setValueAtTime(gain, end - 0.02);
    env.gain.linearRampToValueAtTime(0, end + 0.04);
    for (const [type, mult, amp] of [['sine', 1, 1], ['triangle', 1, 0.25], ['sine', 2, 0.08]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0 * mult, start);
      o.frequency.exponentialRampToValueAtTime(f1 * mult, end);
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g).connect(env);
      o.start(start);
      o.stop(end + 0.1);
      this.voices.add(o);
      o.onended = () => this.voices.delete(o);
    }
  }

  chord(midis: number[], when: number, dur: number, opts: { timbre?: Timbre; a4?: number } = {}): void {
    midis.forEach((m) => this.note(m, when, dur, { ...opts, gain: 0.55 }));
  }

  click(when: number, accent = false): void {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(accent ? 0.25 : 0.14, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    g.connect(this.out);
    this.osc('square', accent ? 1760 : 1320, 0.3, when, when + 0.06, g);
  }

  /** A soft tone that sounds until the returned function is called: the reference note for free singing. */
  drone(midi: number, a4 = 440): () => void {
    const ctx = this.ctx;
    const f0 = midiToFreq(midi, a4);
    const env = ctx.createGain();
    env.connect(this.out);
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.25);
    const oscs = ([['sine', 1, 1], ['triangle', 1, 0.22], ['sine', 2, 0.07]] as const).map(([type, mult, amp]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f0 * mult;
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g).connect(env);
      o.start(now);
      return o;
    });
    return () => {
      const t = ctx.currentTime;
      env.gain.cancelScheduledValues(t);
      env.gain.setTargetAtTime(0, t, 0.06);
      oscs.forEach((o) => o.stop(t + 0.4));
    };
  }

  stopAll(): void {
    const now = this.ctx.currentTime;
    for (const v of this.voices) {
      try {
        v.stop(now + 0.02);
      } catch {
        /* already stopped */
      }
    }
    this.voices.clear();
  }

  private osc(type: OscillatorType, freq: number, amp: number, start: number, stop: number, dest: AudioNode): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    let node: AudioNode = o;
    if (amp !== 1) {
      const g = this.ctx.createGain();
      g.gain.value = amp;
      o.connect(g);
      node = g;
    }
    node.connect(dest);
    o.start(start);
    o.stop(stop);
    this.voices.add(o);
    o.onended = () => this.voices.delete(o);
  }
}
