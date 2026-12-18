// Feeds a timeline's reference sounds to the synth a little ahead of the audio clock.
import type { CueEvent } from '../exercises/types';
import type { Synth, Timbre } from './synth';

export class SoundScheduler {
  /** Sounds at or after this exercise time are dropped (auto-stop). */
  until = Infinity;
  private idx = 0;
  private timer = 0;
  private startAt = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly synth: Synth,
    private readonly sounds: CueEvent[],
    private readonly opts: { timbre: Timbre; a4: number },
  ) {}

  /** `startAt` is the AudioContext time of exercise time 0; playback begins at exercise time `from`. */
  start(startAt: number, from = 0): void {
    this.stop(false);
    this.startAt = startAt;
    this.idx = this.sounds.findIndex((s) => s.t >= from - 0.001);
    if (this.idx < 0) this.idx = this.sounds.length;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 40);
  }

  stop(silence = true): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
    if (silence) this.synth.stopAll();
  }

  private tick(): void {
    // Background tabs throttle timers to about 1 s, so look further ahead there.
    const horizon = this.ctx.currentTime - this.startAt + (document.hidden ? 1.5 : 0.3);
    const { timbre, a4 } = this.opts;
    while (this.idx < this.sounds.length && this.sounds[this.idx].t < horizon) {
      const s = this.sounds[this.idx++];
      if (s.t >= this.until) continue;
      const when = this.startAt + s.t;
      const gain = s.kind === 'guide' ? 0.75 : 1;
      if (s.toMidi !== undefined) this.synth.glide(s.midis[0], s.toMidi, when, s.dur, { a4, gain });
      else if (s.midis.length > 1) this.synth.chord(s.midis, when, s.dur, { timbre, a4 });
      else this.synth.note(s.midis[0], when, s.dur, { timbre, a4, gain });
    }
  }
}
