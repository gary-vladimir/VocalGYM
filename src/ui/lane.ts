// Canvas piano-roll: target notes scroll toward the playhead, the voice draws a trace behind it.
import { isBlackKey, midiToName } from '../audio/music';
import type { Target, Timeline } from '../exercises/types';
import { targetMidiAt } from '../exercises/timeline';

export interface TracePoint {
  t: number; // exercise clock
  midi: number; // NaN = gap
  state: 0 | 1 | 2; // 0 no target, 1 in tune, 2 off
}

const C = {
  rowA: '#141822',
  rowB: '#0f1218',
  label: '#5c6272',
  labelC: '#8a90a0',
  bar: '#20242f',
  barStroke: '#353b4c',
  active: '#2a3040',
  activeStroke: '#8892aa',
  hit: '#1e3a30',
  hitStroke: '#3f7a60',
  miss: '#3a2b1f',
  missStroke: '#7a5a3a',
  cue: 'rgba(127,178,255,0.10)',
  cueStroke: 'rgba(127,178,255,0.45)',
  good: '#7CF2B0',
  warn: '#FFB86B',
  neutral: '#7FB2FF',
  playhead: 'rgba(236,234,227,0.35)',
  text: '#ECEAE3',
};

export class Lane {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private lo = 48;
  private hi = 60;
  private fresh = true;
  readonly secondsVisible = 7;
  readonly playheadX = 0.32;
  /** Per-target fraction of frames sung in tune so far (−1 = not reached yet). */
  hits: Float32Array;

  constructor(private canvas: HTMLCanvasElement, private tl: Timeline) {
    this.ctx = canvas.getContext('2d')!;
    this.hits = new Float32Array(tl.targets.length).fill(-1);
    const mid = (tl.targets[0]?.midi ?? 54) + 3;
    this.lo = mid - 7;
    this.hi = mid + 7;
  }

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  draw(now: number, trace: TracePoint[], current: { midi: number; state: 0 | 1 | 2 } | null, phase: string): void {
    this.resize();
    const { ctx, w, h, tl } = this;
    if (w < 120 || h < 40) return; // hidden or collapsed
    const pxPerSec = (w - 48) / this.secondsVisible;
    const x0 = 48 + (w - 48) * this.playheadX;
    const xOf = (t: number) => x0 + (t - now) * pxPerSec;
    const tMin = now - this.playheadX * this.secondsVisible;
    const tMax = now + (1 - this.playheadX) * this.secondsVisible;

    // Follow the notes that matter now, never jumping.
    let lo = Infinity;
    let hi = -Infinity;
    for (const tg of tl.targets) {
      if (tg.t1 < now - 1.5 || tg.t0 > now + 4) continue;
      lo = Math.min(lo, tg.midi, tg.fromMidi ?? tg.midi);
      hi = Math.max(hi, tg.midi, tg.fromMidi ?? tg.midi);
    }
    for (const s of tl.sounds) {
      if (s.kind !== 'cue' || s.t + s.dur < now - 1 || s.t > now + 4 || s.midis.length > 1) continue;
      lo = Math.min(lo, s.midis[0]);
      hi = Math.max(hi, s.midis[0]);
    }
    if (current && !Number.isNaN(current.midi) && lo !== Infinity) {
      lo = Math.min(lo, Math.max(current.midi, lo - 5));
      hi = Math.max(hi, Math.min(current.midi, hi + 5));
    }
    if (lo !== Infinity) {
      const span = Math.max(11, hi - lo + 4);
      const mid = (lo + hi) / 2;
      const wantLo = mid - span / 2;
      const wantHi = mid + span / 2;
      const k = this.fresh ? 1 : 0.06;
      this.lo += (wantLo - this.lo) * k;
      this.hi += (wantHi - this.hi) * k;
      this.fresh = false;
    }
    const rowH = h / (this.hi - this.lo);
    const yOf = (m: number) => h - (m - this.lo) * rowH;

    ctx.clearRect(0, 0, w, h);

    // Semitone rows
    ctx.font = '11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    for (let m = Math.floor(this.lo); m <= Math.ceil(this.hi); m++) {
      const yc = yOf(m);
      ctx.fillStyle = isBlackKey(m) ? C.rowB : C.rowA;
      ctx.fillRect(44, yc - rowH / 2, w - 44, rowH);
      const name = midiToName(m);
      if (!isBlackKey(m) && rowH > 9) {
        ctx.fillStyle = name.startsWith('C') && !name.startsWith('C#') ? C.labelC : C.label;
        ctx.fillText(name, 6, yc);
      }
    }

    // Cue notes (listen) as ghost bars
    for (const s of tl.sounds) {
      if (s.kind !== 'cue' || s.t > tMax || s.t + s.dur < tMin) continue;
      if (s.midis.length > 1) {
        // Chord cue: a soft band
        ctx.fillStyle = C.cue;
        roundRect(ctx, xOf(s.t), 6, s.dur * pxPerSec, 18, 9);
        ctx.fill();
        ctx.fillStyle = C.neutral;
        ctx.fillText('♪ chord', xOf(s.t) + 10, 15);
        continue;
      }
      const y = yOf(s.midis[0]);
      ctx.strokeStyle = C.cueStroke;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      roundRect(ctx, xOf(s.t), y - rowH * 0.36, s.dur * pxPerSec, rowH * 0.72, Math.min(10, rowH * 0.36));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Targets
    const barH = Math.max(8, Math.min(26, rowH * 0.74));
    tl.targets.forEach((tg, i) => {
      if (tg.t0 > tMax || tg.t1 < tMin) return;
      const x1 = xOf(tg.t0);
      const x2 = xOf(tg.t1);
      const active = now >= tg.t0 && now < tg.t1;
      const hit = this.hits[i];
      let fill = C.bar;
      let stroke = C.barStroke;
      if (now >= tg.t1 && hit >= 0) {
        fill = hit >= 0.5 ? C.hit : C.miss;
        stroke = hit >= 0.5 ? C.hitStroke : C.missStroke;
      } else if (active) {
        fill = C.active;
        stroke = C.activeStroke;
      }
      if (tg.fromMidi !== undefined) {
        ctx.strokeStyle = stroke;
        ctx.lineCap = 'round';
        ctx.lineWidth = barH;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(x1, yOf(tg.fromMidi));
        ctx.lineTo(x2, yOf(tg.midi));
        ctx.stroke();
        ctx.lineWidth = barH - 3;
        ctx.strokeStyle = fill;
        ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      const y = yOf(tg.midi);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      roundRect(ctx, x1 + 1, y - barH / 2, Math.max(4, x2 - x1 - 2), barH, barH / 2);
      ctx.fill();
      ctx.stroke();
      // Progress fill on the active note
      if (active && hit > 0) {
        ctx.save();
        ctx.beginPath();
        roundRect(ctx, x1 + 1, y - barH / 2, Math.max(4, x2 - x1 - 2), barH, barH / 2);
        ctx.clip();
        ctx.fillStyle = 'rgba(124,242,176,0.22)';
        ctx.fillRect(x1, y - barH / 2, (x0 - x1) * hit, barH);
        ctx.restore();
      }
      if (x2 - x1 > 34 && barH >= 14) {
        ctx.fillStyle = active ? C.text : C.labelC;
        ctx.fillText(midiToName(tg.midi), x1 + 10, y + 0.5);
      }
    });

    // Voice trace
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    let prev: TracePoint | null = null;
    for (const p of trace) {
      if (p.t < tMin - 0.1) continue;
      if (prev && !Number.isNaN(prev.midi) && !Number.isNaN(p.midi) && p.t - prev.t < 0.08) {
        ctx.strokeStyle = p.state === 1 ? C.good : p.state === 2 ? C.warn : C.neutral;
        ctx.beginPath();
        ctx.moveTo(xOf(prev.t), yOf(prev.midi));
        ctx.lineTo(xOf(p.t), yOf(p.midi));
        ctx.stroke();
      }
      prev = p;
    }

    // Playhead
    ctx.strokeStyle = C.playhead;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 8]);
    ctx.lineDashOffset = -((now * 24) % 12);
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0, h);
    ctx.stroke();
    ctx.setLineDash([]);

    // Current pitch: glowing dot on the playhead, joined to the end of the trace
    if (current && !Number.isNaN(current.midi)) {
      const y = yOf(current.midi);
      const col = current.state === 1 ? C.good : current.state === 2 ? C.warn : C.neutral;
      const last = trace[trace.length - 1];
      if (last && !Number.isNaN(last.midi) && now - last.t < 0.15) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(xOf(last.t), yOf(last.midi));
        ctx.lineTo(x0, y);
        ctx.stroke();
      }
      const pulse = 8 + 2.5 * Math.sin(performance.now() / 120);
      const g = ctx.createRadialGradient(x0, y, 0, x0, y, pulse * 2.6);
      g.addColorStop(0, col + 'aa');
      g.addColorStop(1, col + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x0, y, pulse * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x0, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Phase label
    if (phase) {
      ctx.font = '600 13px Sora, system-ui, sans-serif';
      ctx.fillStyle = phase === 'SING' ? C.good : C.neutral;
      ctx.textAlign = 'right';
      ctx.fillText(phase, w - 16, 18);
      ctx.textAlign = 'left';
    }
  }
}

/** Find the target sounding at exercise time t (targets are sorted). */
export function targetAt(targets: Target[], t: number, hint = 0): number {
  for (let i = Math.max(0, hint - 1); i < targets.length; i++) {
    if (targets[i].t0 > t) return -1;
    if (t < targets[i].t1) return i;
  }
  return -1;
}

export { targetMidiAt };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
