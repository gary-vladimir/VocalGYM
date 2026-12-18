// The pitch lane: target notes scroll toward the playhead and light up gold where the voice is on them.
// One renderer serves the live player, the free-sing page (no timeline) and the take replay (whole take fitted).
import { isBlackKey, midiToName } from '../audio/music';
import type { Target, Timeline } from '../exercises/types';
import { targetAt, targetMidiAt } from '../exercises/timeline';

export interface TracePoint {
  t: number; // exercise clock
  midi: number; // pitch as drawn (already folded into the target's octave); NaN = gap
  lit: boolean; // on the target
}

export interface LaneFrame {
  /** Exercise time at the playhead (or the replay cursor when fitted; negative hides it). */
  now: number;
  trace: TracePoint[];
  /** The voice right now. `hint` points toward the target: 1 = sing higher, -1 = lower. */
  voice?: { midi: number; lit: boolean; hint?: -1 | 0 | 1 } | null;
  /** Pitch to aim for, shown as a ring on the playhead while the singer is silent. */
  aim?: number | null;
}

export interface LaneOptions {
  /** Squeeze the whole take into the canvas instead of scrolling. */
  fit?: boolean;
  gutter?: boolean;
}

const C = {
  bg: '#0a1714',
  rowA: '#0e201b',
  rowB: '#0a1916',
  octave: 'rgba(244,238,221,0.07)',
  gutter: '#0c1b17',
  gutterLine: '#1b332b',
  label: '#5f766a',
  labelC: '#8fa398',
  text: '#f4eedd',
  muted: '#a5b6a9',
  bar: '#173128',
  barLine: '#34594b',
  barDim: '#11251f',
  barDimLine: '#244237',
  litFill: '#3a3215',
  gold: '#ffcb52',
  goldGlow: 'rgba(255,203,82,0.2)',
  thread: '#fff1c4',
  cool: '#9ab6ff',
  listen: 'rgba(244,238,221,0.035)',
  ghost: 'rgba(244,238,221,0.34)',
  playhead: 'rgba(244,238,221,0.3)',
};

const FONT = '"Instrument Sans Variable", system-ui, sans-serif';

/** Consecutive targets joined by a slide are drawn as one ribbon; everything else is its own pill. */
interface Group {
  a: number; // first target index
  b: number; // last target index
  t0: number;
  t1: number;
  pts: { t: number; m: number }[]; // centre line
}

export class Lane {
  /** Fraction of each target sung in tune so far (−1 = not reached). */
  hits: Float32Array;
  /** Per target, flat [from, to, from, to…] exercise-time spans that were in tune. */
  lit: number[][];
  /** Notes that just finished lit: a ring pops at the playhead. */
  pops: { at: number; midi: number }[] = [];
  /** Free mode: a reference pitch drawn across the lane. */
  drone: number | null = null;

  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 0;
  private lo = 48;
  private hi = 62;
  private fresh = true;
  private lastDraw = 0;
  private groups: Group[] = [];
  private widths = new Map<string, number>();

  constructor(
    private canvas: HTMLCanvasElement,
    private tl: Timeline | null,
    private opts: LaneOptions = {},
  ) {
    this.ctx = canvas.getContext('2d')!;
    const n = tl?.targets.length ?? 0;
    this.hits = new Float32Array(n).fill(-1);
    this.lit = Array.from({ length: n }, () => []);
    if (tl) this.groups = buildGroups(tl.targets);
  }

  /** Record that target `i` was in tune at exercise time `t`. */
  markLit(i: number, t: number): void {
    const a = this.lit[i];
    if (!a) return;
    if (a.length && t - a[a.length - 1] < 0.07) a[a.length - 1] = t;
    else a.push(t - 0.006, t);
  }

  /** Forget everything from exercise time `from` on (restarting a rep). */
  resetFrom(from: number): void {
    if (!this.tl) return;
    this.tl.targets.forEach((tg, i) => {
      if (tg.t1 > from) {
        this.hits[i] = -1;
        this.lit[i] = [];
      }
    });
    this.pops = [];
  }

  /** Jump the view straight to where it wants to be on the next draw. */
  snap(): void {
    this.fresh = true;
  }

  /** Fitted lanes: the exercise time under a pointer. */
  timeAtX(clientX: number): number {
    const rect = this.canvas.getBoundingClientRect();
    if (!this.tl || !rect.width) return 0;
    return Math.max(0, Math.min(this.tl.duration, ((clientX - rect.left) / rect.width) * this.tl.duration));
  }

  private measure(): boolean {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w < 60 || h < 40) return false; // hidden or collapsed
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w;
      this.h = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.widths.clear();
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  draw(f: LaneFrame): void {
    if (!this.measure()) return;
    const { ctx, w, h, tl } = this;
    const fit = !!this.opts.fit && !!tl;
    const now = f.now;
    const gut = this.opts.gutter === false ? 0 : w < 520 ? 34 : 44;
    const plotW = w - gut;

    // ── Time axis ──
    let pxPerSec: number;
    let x0: number;
    let xOf: (t: number) => number;
    let tMin: number;
    let tMax: number;
    if (fit) {
      pxPerSec = plotW / tl!.duration;
      xOf = (t) => gut + t * pxPerSec;
      x0 = xOf(now);
      tMin = 0;
      tMax = tl!.duration;
    } else {
      pxPerSec = Math.max(64, Math.min(150, plotW / 7.5));
      x0 = gut + plotW * (tl ? 0.3 : 0.74);
      xOf = (t) => x0 + (t - now) * pxPerSec;
      tMin = now - (x0 - gut) / pxPerSec;
      tMax = now + (w - x0) / pxPerSec;
    }

    // ── Pitch axis: follow the notes that matter now, gliding rather than jumping ──
    const t = performance.now();
    const dt = Math.min(0.1, (t - this.lastDraw) / 1000);
    this.lastDraw = t;
    const k = this.fresh ? 1 : 1 - Math.exp(-dt / 0.3);
    const minSpan = Math.max(10, Math.min(16, h / 40));
    if (fit) {
      this.lo = tl!.minMidi - 2.5;
      this.hi = tl!.maxMidi + 2.5;
    } else if (tl) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const tg of tl.targets) {
        if (tg.t1 < now - 1.5) continue;
        if (tg.t0 > now + 4.5) break;
        lo = Math.min(lo, tg.midi, tg.fromMidi ?? tg.midi);
        hi = Math.max(hi, tg.midi, tg.fromMidi ?? tg.midi);
      }
      if (lo !== Infinity) {
        const span = Math.max(minSpan, hi - lo + 5);
        const mid = (lo + hi) / 2;
        this.lo += (mid - span / 2 - this.lo) * k;
        this.hi += (mid + span / 2 - this.hi) * k;
        this.fresh = false;
      }
    } else {
      // Free singing: keep the voice inside the middle of the view.
      const span = Math.max(12, Math.min(20, h / 30));
      let mid = this.fresh ? (this.drone ?? 57) : (this.lo + this.hi) / 2;
      const v = f.voice?.midi;
      if (v !== undefined && !Number.isNaN(v)) {
        if (this.fresh && this.drone === null) mid = v;
        const edge = span * 0.3;
        if (v > mid + edge) mid = v - edge;
        else if (v < mid - edge) mid = v + edge;
      }
      const cur = (this.lo + this.hi) / 2;
      const next = this.fresh ? mid : cur + (mid - cur) * (1 - Math.exp(-dt / 0.18));
      this.lo = next - span / 2;
      this.hi = next + span / 2;
      this.fresh = false;
    }
    const lo = this.lo;
    const hi = this.hi;
    const rowH = h / (hi - lo);
    const yOf = (m: number) => h - (m - lo) * rowH;

    // ── Rows ──
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const mFrom = Math.ceil(lo - 0.5);
    const mTo = Math.floor(hi + 0.5);
    for (let m = mFrom; m <= mTo; m++) {
      const yTop = Math.round(yOf(m + 0.5));
      const yBot = Math.round(yOf(m - 0.5));
      ctx.fillStyle = isBlackKey(m) ? C.rowB : C.rowA;
      ctx.fillRect(gut, yTop, plotW, yBot - yTop);
      if (((m % 12) + 12) % 12 === 0 && !fit) {
        ctx.fillStyle = C.octave;
        ctx.fillRect(gut, yBot - 1, plotW, 1);
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(gut, 0, plotW, h);
    ctx.clip();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const barH = fit ? Math.max(3, Math.min(11, rowH * 0.8)) : Math.max(6, Math.min(26, rowH * 0.72));

    if (tl) {
      // ── Listening stretches: the piano plays, the singer waits ──
      for (let r = 0; r < tl.repStarts.length; r++) {
        const a = tl.repStarts[r];
        const b = tl.singSpans[r]?.t0 ?? a;
        if (b <= tMin || a >= tMax || b - a < 0.05) continue;
        const xa = Math.max(gut, xOf(a));
        const xb = xOf(b);
        ctx.fillStyle = C.listen;
        ctx.fillRect(xa, 0, xb - xa, h);
        if (!fit && xb - xa > 64) {
          ctx.font = `600 12px ${FONT}`;
          ctx.fillStyle = 'rgba(244,238,221,0.42)';
          ctx.fillText('Listen', Math.max(xa, xOf(a)) + 10, h - 14);
        }
      }

      // ── What the piano plays before you sing, as dashed ghosts ──
      ctx.strokeStyle = C.ghost;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(fit ? [2, 3] : [4, 4]);
      for (const s of tl.sounds) {
        if (s.kind !== 'cue' || s.t > tMax || s.t + s.dur < tMin) continue;
        const xa = xOf(s.t);
        const xb = xOf(s.t + s.dur);
        if (s.toMidi !== undefined) {
          ctx.beginPath();
          ctx.moveTo(xa, yOf(s.midis[0]));
          ctx.lineTo(xb, yOf(s.toMidi));
          ctx.stroke();
          continue;
        }
        const gh = Math.max(3, barH * 0.8);
        for (const m of new Set(s.midis)) {
          if (m < lo - 1 || m > hi + 1) continue;
          pill(ctx, xa + 1, yOf(m) - gh / 2, Math.max(gh, xb - xa - 2), gh);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);

      // ── Targets ──
      const insetT = (barH / 2 + 1) / pxPerSec;
      const litW = Math.max(2, barH - (fit ? 2 : 5));
      const litR = litW / 2 / pxPerSec;
      const litPath = new Path2D();
      let anyLit = false;
      ctx.font = `600 11.5px ${FONT}`;
      for (const g of this.groups) {
        if (g.t0 > tMax || g.t1 < tMin) continue;
        let a = g.t0 + insetT;
        let b = g.t1 - insetT;
        if (b < a) a = b = (g.t0 + g.t1) / 2;
        const hit = this.groupHit(g);
        // A fitted lane shows the finished take, wherever its cursor is.
        const done = fit ? hit >= 0 : now >= g.t1;
        const active = !fit && now >= g.t0 && now < g.t1;
        let outer = C.barLine;
        let inner = C.bar;
        if (done && hit >= 0.5) {
          outer = C.gold;
          inner = C.litFill;
        } else if (done && hit >= 0) {
          outer = C.barDimLine;
          inner = C.barDim;
        } else if (active) {
          outer = C.text;
        }
        ctx.beginPath();
        tracePath(ctx, g, a, b, xOf, yOf);
        ctx.lineWidth = barH;
        ctx.strokeStyle = outer;
        ctx.stroke();
        ctx.lineWidth = Math.max(1, barH - (fit ? 1.5 : 3));
        ctx.strokeStyle = inner;
        ctx.stroke();

        for (let i = g.a; i <= g.b; i++) {
          const spans = this.lit[i];
          for (let s = 0; s < spans.length; s += 2) {
            const from = spans[s];
            const to = spans[s + 1];
            if (to < tMin || from > tMax) continue;
            let s2 = Math.max(from + litR, a);
            let e2 = Math.min(to - litR, b);
            if (e2 < s2) {
              if (to - from < 0.03) continue;
              s2 = e2 = Math.max(a, Math.min(b, (from + to) / 2));
            }
            tracePath(litPath, g, s2, e2, xOf, yOf);
            anyLit = true;
          }
        }

        // Name the note ahead of the playhead; on the active note the name rides beside the dot.
        if (!fit && g.a === g.b && barH >= 13 && !done) {
          const tg = tl.targets[g.a];
          const name = midiToName(tg.midi);
          const tw = this.textWidth(name);
          const x1 = xOf(tg.t0);
          const x2 = xOf(tg.t1);
          const x = active ? Math.max(x1 + 9, x0 + 14) : x1 + 9;
          if (x + tw <= x2 - 7) {
            ctx.fillStyle = active ? C.text : C.muted;
            ctx.fillText(name, x, yOf(tg.midi) + 0.5);
          }
        }
      }
      if (anyLit) {
        if (!fit) {
          ctx.lineWidth = litW + 9;
          ctx.strokeStyle = C.goldGlow;
          ctx.stroke(litPath);
        }
        ctx.lineWidth = litW;
        ctx.strokeStyle = C.gold;
        ctx.stroke(litPath);
      }
    } else if (this.drone !== null) {
      // Free singing with a reference note: one long target.
      const y = yOf(this.drone);
      const on = !!f.voice?.lit;
      ctx.lineWidth = barH;
      ctx.strokeStyle = on ? C.gold : C.barLine;
      ctx.beginPath();
      ctx.moveTo(gut - 40, y);
      ctx.lineTo(w + 40, y);
      ctx.stroke();
      ctx.lineWidth = barH - 3;
      ctx.strokeStyle = on ? C.litFill : C.bar;
      ctx.stroke();
      ctx.font = `600 11.5px ${FONT}`;
      ctx.fillStyle = on ? C.gold : C.muted;
      ctx.fillText(midiToName(this.drone), x0 + 16, y + 0.5);
    }

    // ── The voice ──
    const cool = new Path2D();
    const gold = new Path2D();
    let prev: TracePoint | null = null;
    let prevLit: boolean | null = null;
    const trace = f.trace;
    for (let i = firstAfter(trace, tMin - 0.2); i < trace.length; i++) {
      const p = trace[i];
      if (p.t > tMax) break;
      if (prev && !Number.isNaN(prev.midi) && !Number.isNaN(p.midi) && p.t - prev.t < 0.08) {
        const path = p.lit ? gold : cool;
        if (prevLit !== p.lit) path.moveTo(xOf(prev.t), yOf(prev.midi));
        path.lineTo(xOf(p.t), yOf(p.midi));
        prevLit = p.lit;
      } else {
        prevLit = null;
      }
      prev = p;
    }
    const v = f.voice && !Number.isNaN(f.voice.midi) ? f.voice : null;
    if (v && !fit) {
      // Join the trace to the dot on the playhead.
      const last = trace[trace.length - 1];
      if (last && !Number.isNaN(last.midi) && now - last.t < 0.15 && now >= last.t) {
        const path = v.lit ? gold : cool;
        path.moveTo(xOf(last.t), yOf(last.midi));
        path.lineTo(x0, yOf(v.midi));
      }
    }
    const lw = fit ? 2 : 3.5;
    ctx.lineWidth = lw;
    ctx.strokeStyle = C.cool;
    ctx.globalAlpha = 0.9;
    ctx.stroke(cool);
    ctx.globalAlpha = 1;
    if (!fit) {
      ctx.lineWidth = lw + 7;
      ctx.strokeStyle = C.goldGlow;
      ctx.stroke(gold);
    }
    // Paler than the lit notes, so the line still reads as a bright thread where it runs through one.
    ctx.lineWidth = fit ? lw : lw - 0.5;
    ctx.strokeStyle = C.thread;
    ctx.stroke(gold);

    // History dissolves into the note column instead of being cut off.
    if (!fit && gut) {
      const fade = ctx.createLinearGradient(gut, 0, gut + 36, 0);
      fade.addColorStop(0, 'rgba(10,23,20,0.95)');
      fade.addColorStop(1, 'rgba(10,23,20,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(gut, 0, 36, h);
    }

    // ── Playhead ──
    if (now >= 0 || !fit) {
      ctx.fillStyle = fit ? C.text : C.playhead;
      ctx.fillRect(Math.round(x0) - 1, 0, fit ? 1.5 : 2, h);
    }

    if (!fit) {
      // Rings where notes finished lit
      for (let i = this.pops.length - 1; i >= 0; i--) {
        const age = (t - this.pops[i].at) / 480;
        if (age >= 1) {
          this.pops.splice(i, 1);
          continue;
        }
        const e = 1 - (1 - age) * (1 - age);
        ctx.strokeStyle = `rgba(255,203,82,${(0.7 * (1 - age)).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x0, yOf(this.pops[i].midi), 9 + 22 * e, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (v) {
        const col = v.lit ? C.gold : C.cool;
        const yRaw = yOf(v.midi);
        const y = Math.max(12, Math.min(h - 12, yRaw));
        const out = yRaw !== y;
        const pulse = v.lit ? 20 + 3 * Math.sin(t / 140) : 15;
        const g = ctx.createRadialGradient(x0, y, 0, x0, y, pulse);
        g.addColorStop(0, v.lit ? 'rgba(255,203,82,0.6)' : 'rgba(154,182,255,0.4)');
        g.addColorStop(1, v.lit ? 'rgba(255,203,82,0)' : 'rgba(154,182,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x0, y, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        if (out) {
          // The voice is beyond the view: an arrow on the edge instead of a dot.
          chevron(ctx, x0, y, yRaw < y ? -1 : 1, 8);
        } else {
          ctx.beginPath();
          ctx.arc(x0, y, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = C.bg;
          ctx.beginPath();
          ctx.arc(x0, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
          if (v.hint) {
            ctx.fillStyle = col;
            chevron(ctx, x0, y - v.hint * 17, -v.hint as -1 | 1, 5);
          }
        }
      } else if (f.aim !== undefined && f.aim !== null) {
        ctx.strokeStyle = 'rgba(244,238,221,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x0, yOf(f.aim), 7.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // ── Note column ──
    if (gut) {
      ctx.fillStyle = C.gutter;
      ctx.fillRect(0, 0, gut, h);
      const aim = f.aim !== undefined && f.aim !== null ? Math.round(f.aim) : null;
      const size = Math.max(9.5, Math.min(12, rowH * 0.62));
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      for (let m = mFrom; m <= mTo; m++) {
        const yc = yOf(m);
        const black = isBlackKey(m);
        if (black) {
          ctx.fillStyle = C.rowB;
          ctx.fillRect(0, Math.round(yOf(m + 0.5)), gut, Math.round(yOf(m - 0.5)) - Math.round(yOf(m + 0.5)));
        }
        const isAim = aim === m;
        const isC = ((m % 12) + 12) % 12 === 0;
        if (isAim) {
          ctx.font = `700 ${size}px ${FONT}`;
          ctx.fillStyle = C.text;
          ctx.fillText(midiToName(m), 7, yc + 0.5);
          ctx.beginPath();
          ctx.moveTo(gut - 1, yc);
          ctx.lineTo(gut - 6, yc - 4);
          ctx.lineTo(gut - 6, yc + 4);
          ctx.closePath();
          ctx.fill();
        } else if (!black && (rowH >= 14 || isC) && rowH >= 8) {
          ctx.font = `500 ${size}px ${FONT}`;
          ctx.fillStyle = isC ? C.labelC : C.label;
          ctx.fillText(midiToName(m), 7, yc + 0.5);
        }
      }
      ctx.fillStyle = C.gutterLine;
      ctx.fillRect(gut - 1, 0, 1, h);
    }
  }

  private groupHit(g: Group): number {
    if (g.a === g.b) return this.hits[g.a];
    let sum = 0;
    let dur = 0;
    for (let i = g.a; i <= g.b; i++) {
      if (this.hits[i] < 0) continue;
      const d = this.tl!.targets[i].t1 - this.tl!.targets[i].t0;
      sum += this.hits[i] * d;
      dur += d;
    }
    return dur ? sum / dur : -1;
  }

  private textWidth(s: string): number {
    let wd = this.widths.get(s);
    if (wd === undefined) {
      wd = this.ctx.measureText(s).width;
      this.widths.set(s, wd);
    }
    return wd;
  }
}

function buildGroups(targets: Target[]): Group[] {
  const out: Group[] = [];
  let cur: Group | null = null;
  targets.forEach((tg, i) => {
    const prev = targets[i - 1];
    const joined = !!cur && !!prev && prev.rep === tg.rep && Math.abs(tg.t0 - prev.t1) < 1e-6 && (tg.fromMidi !== undefined || prev.fromMidi !== undefined);
    if (!joined) {
      cur = { a: i, b: i, t0: tg.t0, t1: tg.t1, pts: [] };
      out.push(cur);
    }
    const g = cur!;
    g.b = i;
    g.t1 = tg.t1;
    const startM = tg.fromMidi ?? tg.midi;
    const last = g.pts[g.pts.length - 1];
    if (!last || last.m !== startM || last.t !== tg.t0) g.pts.push({ t: tg.t0, m: startM });
    g.pts.push({ t: tg.t1, m: tg.midi });
  });
  return out;
}

/** Add the stretch of a group's centre line between times a and b to a path. */
function tracePath(path: CanvasRenderingContext2D | Path2D, g: Group, a: number, b: number, xOf: (t: number) => number, yOf: (m: number) => number): void {
  const pts = g.pts;
  let started = false;
  for (let k = 0; k < pts.length - 1; k++) {
    const p = pts[k];
    const q = pts[k + 1];
    if (q.t < a || p.t > b) continue;
    const span = q.t - p.t || 1;
    const ta = Math.max(a, p.t);
    const tb = Math.min(b, q.t);
    const ma = p.m + ((q.m - p.m) * (ta - p.t)) / span;
    const mb = p.m + ((q.m - p.m) * (tb - p.t)) / span;
    if (!started) {
      path.moveTo(xOf(ta), yOf(ma));
      started = true;
    }
    // A zero-length stretch still needs a nudge so round caps draw a dot.
    path.lineTo(xOf(tb) + (tb - ta < 1e-9 ? 0.01 : 0), yOf(mb));
    if (q.t >= b) break;
  }
  if (!started && pts.length) {
    const p = pts[0];
    path.moveTo(xOf(a), yOf(p.m));
    path.lineTo(xOf(a) + 0.01, yOf(p.m));
  }
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const r = Math.min(h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A small arrowhead centred on (x, y); dir −1 points up, 1 points down. */
function chevron(ctx: CanvasRenderingContext2D, x: number, y: number, dir: -1 | 1, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + dir * s * 0.7);
  ctx.lineTo(x - s, y - dir * s * 0.6);
  ctx.lineTo(x + s, y - dir * s * 0.6);
  ctx.closePath();
  ctx.fill();
}

/** Index of the first trace point at or after time t (the trace is sorted). */
function firstAfter(trace: TracePoint[], t: number): number {
  let lo = 0;
  let hi = trace.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (trace[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export { targetAt, targetMidiAt };
