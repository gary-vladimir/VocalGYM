import { useEffect, useRef, useState } from 'preact/hooks';
import { decodeTake, engine } from '../audio/engine';
import { midiToName } from '../audio/music';
import { SoundScheduler } from '../audio/scheduler';
import { BY_ID } from '../exercises/library';
import type { Assessment } from '../exercises/score';
import type { Exercise } from '../exercises/types';
import { getData, type Settings, type VocalRange } from '../store';
import { Bar, Icon, Stars } from './bits';
import { Lane } from './lane';
import type { TakeData } from './Player';

interface Props {
  exercise: Exercise;
  result: Assessment;
  take: TakeData;
  tolerance: number;
  settings: Settings;
  onAgain: () => void;
  nextHref?: string;
  backHref: string;
  doneHref?: string;
  notice?: string;
  rangeMoved?: 'high' | 'low' | null;
  range?: VocalRange;
  prevBest: number;
  position?: { index: number; total: number };
}

export function Summary({ exercise, result: a, take, tolerance, settings, onAgain, nextHref, backHref, doneHref, notice, rangeMoved, range, prevBest, position }: Props) {
  const circ = 2 * Math.PI * 70;
  const metrics = [
    { label: 'Pitch accuracy', value: `${pct(a.accuracy)}%`, k: a.accuracy },
    { label: 'Time on the note', value: `${pct(a.timeOnNote)}%`, k: a.timeOnNote },
    { label: 'Steadiness', value: Number.isFinite(a.stabilityCents) ? `±${Math.round(a.stabilityCents)}¢` : `${pct(a.stability)}%`, k: a.stability },
    { label: 'Landing each note', value: `${pct(a.transitions)}%`, k: a.transitions },
    { label: 'Voice heard', value: `${pct(a.coverage)}%`, k: a.coverage },
  ];
  const primaryHref = nextHref ?? doneHref ?? backHref;
  const primaryLabel = nextHref ? 'Next exercise' : doneHref ? 'Finish workout' : 'Done';

  // Enter moves on, R retries.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter') location.hash = primaryHref;
      else if (e.key === 'r' || e.key === 'R') onAgain();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [primaryHref]);

  // How close the harder variation is: three takes in a row at 85 or more.
  const next = exercise.next ? BY_ID.get(exercise.next) : undefined;
  let strong = 0;
  if (next) {
    const mine = getData().results.filter((r) => r.exerciseId === exercise.id);
    for (let i = mine.length - 1; i >= 0 && mine[i].score >= 85 && strong < 3; i--) strong++;
  }

  return (
    <div class="summary fade-in">
      <div class="summary-hero">
        <svg class="score-ring" viewBox="0 0 168 168" role="img" aria-label={`Score ${a.score} out of 100`}>
          <circle cx="84" cy="84" r="70" fill="none" stroke="var(--line)" stroke-width="12" />
          <circle
            cx="84"
            cy="84"
            r="70"
            fill="none"
            stroke={a.score >= 60 ? 'var(--gold)' : 'var(--cool)'}
            stroke-width="12"
            stroke-linecap="round"
            transform="rotate(-90 84 84)"
            stroke-dasharray={circ}
            style={{ strokeDashoffset: circ * (1 - a.score / 100), animation: 'ring 1.2s cubic-bezier(.2,.8,.2,1) both', ['--circ' as string]: circ }}
          />
          <text x="84" y="97" text-anchor="middle" font-size="50" font-weight="520" fill="var(--text)">
            {a.score}
          </text>
        </svg>
        <div class="summary-text">
          <span class="dim small">
            {position ? `${position.index + 1} of ${position.total} done` : 'Take complete'}
          </span>
          <h1 class="h1-sm">{exercise.name}</h1>
          <div class="hstack" style={{ gap: '10px 14px' }}>
            <Stars n={a.stars} />
            {prevBest >= 0 && a.score > prevBest && <span class="chip gold num">New best, up from {prevBest}</span>}
            {prevBest >= 0 && a.score <= prevBest && <span class="dim small num">Your best is {prevBest}</span>}
          </div>
          <p class="sub">{a.tip}</p>
        </div>
      </div>

      {notice && <div class="notice warn">{notice}</div>}
      {rangeMoved && range && (
        <div class="notice">
          <span>
            Your comfortable range grew: the {rangeMoved === 'high' ? 'top' : 'bottom'} is now <b>{midiToName(rangeMoved === 'high' ? range.high : range.low)}</b>. Exercises will follow gently.
          </span>
        </div>
      )}
      {next && strong > 0 && (
        <div class="notice">
          <span>{strong >= 3 ? `Three strong takes in a row. “${next.name}” takes this exercise’s place in your workout.` : `${strong} of 3 strong takes in a row toward unlocking “${next.name}”.`}</span>
        </div>
      )}

      <Replay take={take} settings={settings} timbre={exercise.timbre ?? 'piano'} />

      <div class="metrics">
        {metrics.map((m) => (
          <div class="card metric" key={m.label}>
            <span class="card-label">{m.label}</span>
            <span class="big-num">{m.value}</span>
            <Bar value={m.k} />
          </div>
        ))}
      </div>

      {a.byIndex.length > 1 && a.byIndex.length <= 24 && (
        <div class="card">
          <span class="card-label">{exercise.random ? 'How far off you landed on each note' : 'How far off you landed on each note of the pattern, averaged over the reps'}</span>
          <NoteChart bars={a.byIndex} tolerance={tolerance} names={!!exercise.random} />
          <span class="dim tiny">The band is ±{tolerance} cents, your in-tune zone. Above the line is sharp, below is flat.</span>
        </div>
      )}

      <div class="dock">
        <a href={primaryHref} class="btn primary">
          {primaryLabel} <Icon name="next" size={18} />
        </a>
        <button class="btn" onClick={onAgain}>
          Try again
        </button>
        {(nextHref || doneHref) && (
          <a href={backHref} class="btn quiet">
            Back to today
          </a>
        )}
      </div>
    </div>
  );
}

/** The whole take on one strip, with the recording behind a play button. */
function Replay({ take, settings, timbre }: { take: TakeData; settings: Settings; timbre: 'piano' | 'soft' }) {
  const scroller = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lane = useRef<Lane | null>(null);
  const live = useRef<{ src: AudioBufferSourceNode; sched: SoundScheduler | null; raf: number } | null>(null);
  const buffer = useRef<AudioBuffer | null>(null);
  const [playing, setPlaying] = useState(false);
  const [piano, setPiano] = useState(true);
  const [failed, setFailed] = useState(false);
  const cursor = useRef(-1);

  const draw = () => lane.current?.draw({ now: cursor.current, trace: take.trace });

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = scroller.current;
    if (!canvas || !box) return;
    const l = new Lane(canvas, take.tl, { fit: true, gutter: false });
    l.hits = take.hits;
    l.lit = take.lit;
    lane.current = l;
    const size = () => {
      // Short takes fill the card; long ones scroll sideways so notes stay readable.
      canvas.style.width = `${Math.max(box.clientWidth, Math.ceil(take.tl.duration * 34))}px`;
      draw();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(box);
    void document.fonts?.ready.then(draw);
    return () => {
      ro.disconnect();
      stop();
    };
  }, []);

  const stop = () => {
    const p = live.current;
    live.current = null;
    if (p) {
      cancelAnimationFrame(p.raf);
      p.src.onended = null;
      try {
        p.src.stop();
      } catch {
        /* already stopped */
      }
      p.sched?.stop();
    }
    setPlaying(false);
  };

  const play = async (fromE?: number) => {
    if (!take.audio) return;
    stop();
    const { ctx, synth } = engine.output();
    try {
      buffer.current ??= await decodeTake(ctx, take.audio.blob);
    } catch {
      setFailed(true);
      return;
    }
    const buf = buffer.current;
    const first = Math.max(0, take.audioFrom);
    let startE = Math.max(first, fromE ?? first);
    if (startE >= take.end - 0.3) startE = first;
    const t0 = ctx.currentTime + 0.12;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(t0, Math.max(0, startE - take.audioFrom));
    let sched: SoundScheduler | null = null;
    if (piano) {
      synth.volume = settings.guideVolume * 0.7;
      sched = new SoundScheduler(ctx, synth, take.tl.sounds, { timbre, a4: settings.a4 });
      sched.until = take.end;
      sched.start(t0 - startE, startE);
    }
    const p = { src, sched, raf: 0 };
    live.current = p;
    src.onended = () => live.current === p && finish();
    const finish = () => {
      stop();
      cursor.current = -1;
      draw();
    };
    const frame = () => {
      if (live.current !== p) return;
      const e = startE + (ctx.currentTime - t0) - engine.outputDelay;
      cursor.current = e;
      draw();
      // Keep the cursor in view on long takes.
      const box = scroller.current;
      const canvas = canvasRef.current;
      if (box && canvas && canvas.clientWidth > box.clientWidth) {
        const x = (e / take.tl.duration) * canvas.clientWidth;
        if (x > box.scrollLeft + box.clientWidth * 0.85 || x < box.scrollLeft) box.scrollLeft = Math.max(0, x - box.clientWidth * 0.15);
      }
      if (e >= take.end + 0.3) return finish();
      p.raf = requestAnimationFrame(frame);
    };
    p.raf = requestAnimationFrame(frame);
    setPlaying(true);
  };

  return (
    <div class="card take">
      <div class="take-head">
        <div class="hstack" style={{ gap: '8px 18px' }}>
          <span class="card-label">Your take</span>
          <span class="legend">
            <span>
              <span class="sw" style={{ background: 'var(--gold)' }} />
              on the note
            </span>
            <span>
              <span class="sw" style={{ background: 'var(--cool)' }} />
              off it
            </span>
          </span>
        </div>
        {take.audio && !failed && (
          <div class="hstack" style={{ gap: '14px' }}>
            <label class="mini-toggle">
              <input type="checkbox" class="switch" checked={piano} disabled={playing} onChange={(e) => setPiano((e.target as HTMLInputElement).checked)} />
              With the piano
            </label>
            <button class="btn small" onClick={() => (playing ? stop() : void play())}>
              <Icon name={playing ? 'stop' : 'play'} size={14} /> {playing ? 'Stop' : 'Listen back'}
            </button>
          </div>
        )}
      </div>
      <div class="take-scroll" ref={scroller}>
        <canvas
          ref={canvasRef}
          aria-label="Your whole take: target notes with your pitch drawn over them"
          onClick={(e) => take.audio && !failed && lane.current && void play(lane.current.timeAtX(e.clientX))}
          style={{ cursor: take.audio && !failed ? 'pointer' : 'default' }}
        />
      </div>
      {take.audio && !failed ? (
        <span class="dim tiny">Click anywhere on the strip to hear that moment. The recording stays in this tab’s memory and is gone when you leave this screen.</span>
      ) : (
        <span class="dim tiny">{failed ? 'The recording could not be played back in this browser.' : 'Recording is not available in this browser, so there is nothing to play back.'}</span>
      )}
    </div>
  );
}

/** Signed error per note, drawn at the card's real width so nothing is ever scaled or clipped. */
function NoteChart({ bars, tolerance, names }: { bars: Assessment['byIndex']; tolerance: number; names: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.round(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 172;
  const mid = 74;
  const max = 80; // cents shown before a bar is capped
  const k = 54 / max; // px per cent
  const slot = W / bars.length;
  const bw = Math.max(6, Math.min(44, slot - 8));
  return (
    <div ref={box} style={{ minHeight: `${H}px` }}>
      {W > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Average error in cents for each note" style={{ display: 'block' }}>
          <rect x="0" y={mid - Math.min(max, tolerance) * k} width={W} height={Math.min(max, tolerance) * 2 * k} rx="6" fill="var(--gold)" fill-opacity=".07" />
          <line x1="0" y1={mid} x2={W} y2={mid} stroke="var(--line-2)" />
          {bars.map((b, i) => {
            const has = Number.isFinite(b.cents);
            const c = has ? Math.max(-max, Math.min(max, b.cents)) : 0;
            const h = Math.max(3, Math.abs(c) * k);
            const x = i * slot + (slot - bw) / 2;
            const good = has && Math.abs(b.cents) <= tolerance;
            const up = c >= 0;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={up ? mid - h : mid}
                  width={bw}
                  height={h}
                  rx={Math.min(5, bw / 2)}
                  fill={!has ? 'var(--line-2)' : good ? 'var(--gold)' : 'var(--cool)'}
                  style={{ transformBox: 'fill-box', transformOrigin: up ? 'bottom' : 'top', animation: `grow .5s ${(i * 0.03).toFixed(2)}s cubic-bezier(.2,.8,.2,1) both` }}
                />
                {has && slot >= 30 && (
                  <text x={x + bw / 2} y={up ? mid - h - 6 : mid + h + 14} text-anchor="middle" font-size="11.5" fill="var(--muted)" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {b.cents > 0 ? '+' : b.cents < 0 ? '−' : ''}
                    {Math.abs(Math.round(b.cents))}
                  </text>
                )}
                {(slot >= 22 || i % 2 === 0) && (
                  <text x={x + bw / 2} y={H - 4} text-anchor="middle" font-size="12" fill="var(--dim)" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {names ? midiToName(b.midi) : i + 1}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

const pct = (x: number) => Math.round(x * 100);
