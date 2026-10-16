import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import { midiToName } from '../audio/music';
import { buildTimeline, targetMidiAt } from '../exercises/timeline';
import { assess, type Assessment, type Observation } from '../exercises/score';
import { topPenalty } from '../exercises/plan';
import type { Exercise, Range, Timeline } from '../exercises/types';
import { getData, progressRange, toleranceFor, today, update } from '../store';
import { Lane, targetAt, type TracePoint } from './lane';
import { CATEGORY_COLOR, CATEGORY_LABEL, Icon } from './bits';
import { Summary } from './Summary';

type Phase = 'intro' | 'count' | 'run' | 'paused' | 'done';

interface Props {
  exercise: Exercise;
  range: Range;
  position?: { index: number; total: number };
  nextHref?: string;
  backHref: string;
}

interface RunState {
  startAt: number;
  soundIdx: number;
  obs: Observation[];
  trace: TracePoint[];
  hitCounts: { good: number; all: number }[];
  lane: Lane | null;
  pausedAt: number;
  hint: number;
  failedTops: number;
  checkedRep: number;
  stopAt: number; // exercise time to end early (auto-stop), Infinity otherwise
}

export function Player({ exercise, range, position, nextHref, backHref }: Props) {
  const data = getData();
  const settings = data.settings;
  const tol = toleranceFor(settings, exercise.toleranceBonus ?? 0);
  const [guide, setGuide] = useState(settings.speakers ? false : settings.guide && exercise.guide);
  const [runId, setRunId] = useState(0);
  const tl: Timeline = useMemo(
    () =>
      buildTimeline(exercise, range, {
        guide,
        // Without headphones, the mic would hear the piano: switch sing-along to call and response.
        cue: settings.speakers && exercise.cue === 'chord' ? 'pattern' : undefined,
        topPenalty: topPenalty(exercise.id, data.results),
      }),
    [exercise, range, guide, runId],
  );
  const [phase, setPhase] = useState<Phase>('intro');
  const [count, setCount] = useState(3);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Assessment | null>(null);
  const [repLabel, setRepLabel] = useState('');
  const [notice, setNotice] = useState('');
  const [rangeMoved, setRangeMoved] = useState<'high' | 'low' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLSpanElement>(null);
  const targetRef = useRef<HTMLSpanElement>(null);
  const centsRef = useRef<HTMLSpanElement>(null);
  const needleRef = useRef<SVGLineElement>(null);
  const run = useRef<RunState | null>(null);

  // Start the microphone as soon as the player opens so the first note is never missed.
  useEffect(() => {
    engine
      .start({ deviceId: settings.deviceId, echoCancellation: settings.speakers })
      .then(() => {
        engine.tracker.a4 = settings.a4;
        engine.tracker.sensitivity = settings.sensitivity;
        if (engine.synth) engine.synth.volume = settings.speakers ? settings.guideVolume * 0.6 : settings.guideVolume;
      })
      .catch((e: Error) => setError(micError(e)));
    return () => engine.synth?.stopAll();
  }, []);

  // Before starting, show the first notes so the singer knows what is coming.
  useEffect(() => {
    if ((phase !== 'intro' && phase !== 'count') || !canvasRef.current || !tl.targets.length) return;
    const preview = new Lane(canvasRef.current, tl);
    const draw = () => preview.draw(tl.targets[0].t0 - 1, [], null, '');
    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [phase, tl]);

  // Space toggles pause while the player is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      e.preventDefault();
      if (phase === 'run') pause();
      else if (phase === 'paused') resumeFromRep();
      else if (phase === 'intro' && !error) begin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const begin = () => {
    // Browsers keep audio suspended until a click; Start is that click.
    engine.resume();
    setResult(null);
    setNotice('');
    setPhase('count');
    setCount(3);
    let n = 3;
    const tick = () => {
      n--;
      if (n > 0) {
        setCount(n);
        setTimeout(tick, 600);
      } else startRun(0);
    };
    setTimeout(tick, 600);
  };

  const startRun = (fromE: number) => {
    const ctx = engine.ctx;
    if (!ctx) return;
    const prev = run.current;
    const keep = !!prev && fromE > 0;
    run.current = {
      startAt: ctx.currentTime + 0.25 - fromE,
      soundIdx: Math.max(0, tl.sounds.findIndex((s) => s.t >= fromE - 0.001)),
      obs: keep ? prev!.obs.filter((o) => o.t < fromE) : [],
      trace: keep ? prev!.trace.filter((o) => o.t < fromE) : [],
      hitCounts: tl.targets.map((tg, i) => (keep && tg.t1 <= fromE ? prev!.hitCounts[i] : { good: 0, all: 0 })),
      lane: keep ? prev!.lane : null,
      pausedAt: 0,
      hint: 0,
      failedTops: keep ? prev!.failedTops : 0,
      checkedRep: keep ? prev!.checkedRep : -1,
      stopAt: Infinity,
    };
    if (tl.sounds.every((s) => s.t < fromE - 0.001)) run.current.soundIdx = tl.sounds.length;
    if (run.current.lane) run.current.lane.hits.forEach((_, i) => tl.targets[i].t0 >= fromE && (run.current!.lane!.hits[i] = -1));
    setPhase('run');
  };

  // Main loop while running: schedule sounds just ahead, collect voice, draw.
  useEffect(() => {
    if (phase !== 'run' || !run.current || !engine.ctx || !engine.synth) return;
    const ctx = engine.ctx;
    const synth = engine.synth;
    const r = run.current;
    if (!r.lane && canvasRef.current) r.lane = new Lane(canvasRef.current, tl);
    const lane = r.lane!;
    const timbre = exercise.timbre ?? 'piano';
    const a4 = settings.a4;
    const goodAt = (i: number) => (tl.targets[i].fromMidi !== undefined ? tol.good * 2 : tol.good);
    const grace = (i: number) => Math.max(0.1, (tl.targets[i].t1 - tl.targets[i].t0) * 0.15);

    const schedule = () => {
      const horizon = ctx.currentTime - r.startAt + 0.3;
      while (r.soundIdx < tl.sounds.length && tl.sounds[r.soundIdx].t < horizon) {
        const s = tl.sounds[r.soundIdx++];
        if (s.t >= r.stopAt) continue;
        const when = r.startAt + s.t;
        const gain = s.kind === 'guide' ? 0.75 : 1;
        if (s.toMidi !== undefined) synth.glide(s.midis[0], s.toMidi, when, s.dur, { a4, gain });
        else if (s.midis.length > 1) synth.chord(s.midis, when, s.dur, { timbre, a4 });
        else synth.note(s.midis[0], when, s.dur, { timbre, a4, gain });
      }
    };
    schedule();
    const timer = setInterval(schedule, 40);

    const off = engine.onPitch((s) => {
      const t = s.t - r.startAt - engine.roundTrip;
      if (t < 0) return;
      const i = targetAt(tl.targets, t, r.hint);
      if (i >= 0) r.hint = i;
      let state: 0 | 1 | 2 = 0;
      if (i >= 0) {
        const hc = r.hitCounts[i];
        const tg = tl.targets[i];
        const counted = t > tg.t0 + grace(i);
        if (counted) hc.all++;
        if (s.voiced) {
          const c = fold(100 * (s.midi - targetMidiAt(tg, t)));
          state = Math.abs(c) <= goodAt(i) ? 1 : 2;
          if (state === 1 && counted) hc.good++;
        }
        lane.hits[i] = hc.all ? hc.good / hc.all : 0;
      }
      r.obs.push({ t, midi: s.voiced ? s.midi : NaN });
      r.trace.push({ t, midi: s.voiced ? s.midi : NaN, state });
      if (r.trace.length > 4000) r.trace.splice(0, 1000);
    });

    // Safety: two reps in a row where the top note is missing or more than 100 cents off ends the ascent.
    const checkTop = (rep: number) => {
      if (exercise.random || exercise.direction === 'down' || exercise.category === 'cooldown') return;
      const reps = tl.targets.filter((x) => x.rep === rep);
      const top = reps.reduce((a, b) => (b.midi > a.midi ? b : a), reps[0]);
      if (!top || top.midi <= range.low + 4) return;
      const inSpan = (o: Observation, a: number, b: number) => o.t >= a && o.t < b;
      const cents = r.obs.filter((o) => inSpan(o, top.t0 + 0.1, top.t1) && !Number.isNaN(o.midi)).map((o) => fold(100 * (o.midi - targetMidiAt(top, o.t))));
      const window = r.obs.filter((o) => inSpan(o, top.t0 + 0.1, top.t1)).length || 1;
      // Only judge the top if the singer actually sang the rest of the rep (silence is not strain).
      const span = tl.singSpans[rep];
      const others = r.obs.filter((o) => inSpan(o, span.t0, span.t1) && !inSpan(o, top.t0, top.t1));
      const singing = others.length > 0 && others.filter((o) => !Number.isNaN(o.midi)).length / others.length >= 0.5;
      if (!singing) return;
      const bad = cents.length / window < 0.3 || Math.abs(median(cents)) > 100;
      r.failedTops = bad ? r.failedTops + 1 : 0;
      if (r.failedTops >= 2 && rep < tl.roots.length - 1) {
        r.stopAt = tl.repStarts[rep + 1];
        setNotice('Stopping here: the top notes got hard two reps in a row. That is today’s ceiling, and that is fine.');
      }
    };

    let raf = 0;
    let lastRep = -1;
    const frame = () => {
      const now = ctx.currentTime - r.startAt - engine.outputDelay;
      const ai = targetAt(tl.targets, now, 0);
      const active = ai >= 0 ? tl.targets[ai] : tl.targets.find((tg) => tg.t0 > now);
      const span = tl.singSpans.find((sp) => now >= sp.t0 && now < sp.t1);
      const rep = tl.repStarts.filter((x) => x <= now).length - 1;
      if (rep !== lastRep && rep >= 0) {
        lastRep = rep;
        setRepLabel(exercise.random ? `${rep + 1} / ${tl.roots.length}` : `Rep ${rep + 1} / ${tl.roots.length} · ${midiToName(tl.roots[rep])}`);
      }
      // Evaluate a rep's top note once its sing span (plus the latency) has passed.
      const done = tl.singSpans.filter((sp) => sp.t1 + 0.3 < now).length - 1;
      if (done > r.checkedRep) {
        for (let k = r.checkedRep + 1; k <= done; k++) checkTop(k);
        r.checkedRep = done;
      }

      const s = engine.last;
      const fresh = s && s.voiced && ctx.currentTime - s.t < 0.12;
      let cents = NaN;
      let state: 0 | 1 | 2 = 0;
      if (fresh && active && ai >= 0) {
        cents = fold(100 * (s!.midi - targetMidiAt(active, now)));
        state = Math.abs(cents) <= goodAt(ai) ? 1 : 2;
      }
      lane.draw(now, r.trace, fresh ? { midi: s!.midi, state } : null, span ? 'SING' : now < tl.duration - 0.5 ? 'LISTEN' : '');

      if (progressRef.current) progressRef.current.style.width = `${Math.min(100, (now / tl.duration) * 100)}%`;
      if (targetRef.current) targetRef.current.textContent = active ? midiToName(Math.round(targetMidiAt(active, Math.max(now, active.t0)))) : '—';
      if (noteRef.current) noteRef.current.textContent = fresh ? midiToName(s!.midi) : '–';
      if (centsRef.current) {
        centsRef.current.textContent = Number.isNaN(cents) ? (fresh ? '' : span ? 'sing…' : 'listen…') : `${cents > 0 ? '+' : '−'}${Math.abs(Math.round(cents))}¢ · ${label(cents, tol.good)}`;
        centsRef.current.style.color = state === 1 ? 'var(--good)' : state === 2 ? 'var(--warn)' : 'var(--dim)';
      }
      if (needleRef.current) {
        const deg = Number.isNaN(cents) ? 0 : Math.max(-50, Math.min(50, cents)) * 1.6;
        needleRef.current.style.transform = `rotate(${deg}deg)`;
        needleRef.current.style.stroke = state === 1 ? '#7CF2B0' : state === 2 ? '#FFB86B' : '#5C6272';
      }

      if (now >= Math.min(tl.duration, r.stopAt)) {
        finish(false);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
      off();
    };
  }, [phase, tl]);

  const finish = (strained: boolean) => {
    const r = run.current;
    const ctx = engine.ctx;
    if (!r || !ctx) return;
    engine.synth?.stopAll();
    const now = r.pausedAt || ctx.currentTime - r.startAt - engine.outputDelay;
    const reached = tl.targets.filter((t) => t.t0 < Math.min(now, r.stopAt));
    if (reached.length === 0) {
      setPhase('intro');
      return;
    }
    const a = assess(reached, r.obs, tol);
    setResult(a);
    setPhase('done');
    const notes = reached.map((t) => t.midi);
    let edgePass: boolean | undefined;
    if (exercise.id === 'range-edge-high' || exercise.id === 'range-edge-low') {
      const past = a.notes.filter((n) => (exercise.id === 'range-edge-high' ? n.target.midi > range.high : n.target.midi < range.low) && n.target.fromMidi === undefined);
      edgePass = past.some((n) => n.inTune * (n.target.t1 - n.target.t0) >= 0.7);
    }
    let moved: 'high' | 'low' | null = null;
    update((d) => {
      d.results.push({
        at: new Date().toISOString(),
        day: today(),
        exerciseId: exercise.id,
        score: a.score,
        accuracy: a.accuracy,
        timeOnNote: a.timeOnNote,
        stability: a.stability,
        coverage: a.coverage,
        meanCents: a.meanCents,
        lowest: Math.min(...notes),
        highest: Math.max(...notes),
        strained: strained || undefined,
        edgePass,
      });
      if (edgePass !== undefined) moved = progressRange(d);
    });
    setRangeMoved(moved);
    if (strained) setNotice('Good call. We will keep this exercise lower for the next week. Sip some water and rest your voice if it still feels tight.');
  };

  const pause = () => {
    const r = run.current;
    const ctx = engine.ctx;
    if (!r || !ctx) return;
    engine.synth?.stopAll();
    r.pausedAt = ctx.currentTime - r.startAt - engine.outputDelay;
    setPhase('paused');
  };

  const resumeFromRep = () => {
    const r = run.current;
    if (!r) return;
    const at = r.pausedAt;
    const starts = tl.repStarts.filter((x) => x <= at);
    startRun(starts.length ? starts[starts.length - 1] : 0);
  };

  const restartRep = () => {
    pause();
    setTimeout(resumeFromRep, 0);
  };

  const again = () => {
    run.current = null;
    setRunId((n) => n + 1);
    begin();
  };

  if (phase === 'done' && result) {
    return (
      <Summary exercise={exercise} result={result} tolerance={tol.good} onAgain={again} nextHref={nextHref} backHref={backHref} notice={notice} rangeMoved={rangeMoved} range={getData().range} />
    );
  }

  const color = CATEGORY_COLOR[exercise.category];
  return (
    <div class="stack fade-in" style={{ gap: '20px' }}>
      <header class="top">
        <div class="hstack" style={{ gap: '14px' }}>
          <a href={backHref} class="icon-btn" aria-label="Back" style={{ width: '44px', height: '44px', background: 'var(--chip)', border: 'none' }}>
            <Icon name="back" size={18} />
          </a>
          <div class="stack" style={{ gap: '2px' }}>
            <span class="dim" style={{ fontSize: '13px' }}>
              {position ? `Exercise ${position.index + 1} of ${position.total} · ` : ''}
              {CATEGORY_LABEL[exercise.category]}
            </span>
            <h2>{exercise.name}</h2>
          </div>
        </div>
        <div class="hstack" style={{ gap: '10px' }}>
          <span class="chip">
            Sing <b style={{ color }}>{exercise.syllable}</b>
          </span>
          {repLabel && phase !== 'intro' && (
            <span class="chip mono" style={{ fontSize: '13px' }}>
              {repLabel}
            </span>
          )}
        </div>
      </header>

      <div class="progress">
        <div ref={progressRef} style={{ width: '0%' }} />
      </div>

      {error && <div class="notice warn">{error}</div>}
      {notice && <div class="notice">{notice}</div>}

      <div class="row" style={{ alignItems: 'stretch', gap: '20px' }}>
        <div class="main-col" style={{ gap: 0 }}>
          <div class="lane">
            <canvas ref={canvasRef} aria-label="Pitch lane: target notes as bars, your voice as a line" />
            {phase === 'intro' && (
              <div class="overlay">
                <div class="stack" style={{ alignItems: 'center', gap: '18px', maxWidth: '480px', textAlign: 'center', padding: '24px' }}>
                  <p class="sub" style={{ color: 'var(--text-2)' }}>
                    {exercise.instructions}
                  </p>
                  <button class="btn primary" onClick={begin} disabled={!!error}>
                    <Icon name="play" size={16} /> Start
                  </button>
                  <span class="dim" style={{ fontSize: '13px' }}>
                    {tl.roots.length} {exercise.random ? 'trials' : 'reps'} · about {Math.round(tl.duration)} s · {midiToName(tl.minMidi)}–{midiToName(tl.maxMidi)}
                  </span>
                </div>
              </div>
            )}
            {phase === 'count' && (
              <div class="overlay">
                <span class="countdown" key={count}>
                  {count}
                </span>
              </div>
            )}
            {phase === 'paused' && (
              <div class="overlay">
                <div class="stack" style={{ alignItems: 'center', gap: '14px' }}>
                  <span class="sub">Paused</span>
                  <button class="btn primary" onClick={resumeFromRep}>
                    <Icon name="play" size={16} /> Resume from this rep
                  </button>
                  <button class="btn small" onClick={() => finish(false)}>
                    Finish and see results
                  </button>
                </div>
              </div>
            )}
          </div>
          <div class="legend">
            <span>
              <span class="sw" style={{ background: 'var(--good)' }} />
              in tune (±{tol.good}¢)
            </span>
            <span>
              <span class="sw" style={{ background: 'var(--warn)' }} />
              off
            </span>
            <span>
              <span class="sw" style={{ background: 'var(--blue)' }} />
              between notes
            </span>
            <span>
              <span class="sw" style={{ height: '10px', background: 'transparent', border: '1px dashed #7FB2FF' }} />
              listen
            </span>
          </div>
        </div>

        <aside class="side-col" style={{ flex: '1 1 260px' }}>
          <div class="card readout">
            <span class="dim" style={{ fontSize: '13px' }}>
              Target
            </span>
            <span ref={targetRef} class="mono" style={{ fontSize: '20px', color: 'var(--muted)' }}>
              —
            </span>
            <span ref={noteRef} class="note">
              –
            </span>
            <span ref={centsRef} class="cents dim">
              {phase === 'intro' ? 'press Start' : ''}
            </span>
            <svg viewBox="0 0 220 120" style={{ width: '100%', maxWidth: '220px', marginTop: '6px' }} role="img" aria-label="Tuning meter">
              <path d="M20 110 A 90 90 0 0 1 200 110" fill="none" stroke="#222632" stroke-width="14" stroke-linecap="round" />
              <path d={arc(tol.good)} fill="none" stroke="#3A5A4C" stroke-width="14" stroke-linecap="round" />
              <line x1="110" y1="20" x2="110" y2="34" stroke="#ECEAE3" stroke-opacity=".5" stroke-width="2" />
              <line ref={needleRef} x1="110" y1="110" x2="110" y2="30" stroke="#5C6272" stroke-width="4" stroke-linecap="round" style={{ transformOrigin: '110px 110px', transition: 'transform .08s linear' }} />
              <circle cx="110" cy="110" r="7" fill="#ECEAE3" />
              <text x="10" y="118" font-size="12" fill="#6B7180">
                flat
              </text>
              <text x="180" y="118" font-size="12" fill="#6B7180">
                sharp
              </text>
            </svg>
          </div>
          <div class="card">
            <span class="card-label">How to</span>
            <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, color: 'var(--text-2)' }}>{exercise.instructions}</p>
            <label class="toggle" style={{ fontSize: '14px', minHeight: '36px' }}>
              <span>Piano plays along</span>
              <input type="checkbox" checked={guide} disabled={phase === 'run' || phase === 'count'} onChange={(e) => setGuide((e.target as HTMLInputElement).checked)} />
            </label>
          </div>
        </aside>
      </div>

      <div class="hstack" style={{ justifyContent: 'center', gap: '14px' }}>
        <button class="icon-btn" aria-label="Restart this rep" title="Restart this rep" onClick={restartRep} disabled={phase !== 'run'}>
          <Icon name="restart" />
        </button>
        {phase === 'run' ? (
          <button class="icon-btn big" aria-label="Pause" title="Pause (space)" onClick={pause}>
            <Icon name="pause" size={24} />
          </button>
        ) : (
          <button class="icon-btn big" aria-label="Start" title="Start (space)" onClick={phase === 'paused' ? resumeFromRep : begin} disabled={phase === 'count' || !!error}>
            <Icon name="play" size={24} />
          </button>
        )}
        <button class="icon-btn" aria-label="Finish now" title="Finish now" onClick={() => finish(false)} disabled={phase !== 'run' && phase !== 'paused'}>
          <Icon name="skip" />
        </button>
        <button class="btn small" style={{ marginLeft: '8px', color: 'var(--warn)', borderColor: '#5a4326' }} onClick={() => finish(true)} disabled={phase !== 'run' && phase !== 'paused'}>
          Strained? Stop
        </button>
      </div>
    </div>
  );
}

function fold(c: number): number {
  return Math.abs(c) >= 600 ? c - 1200 * Math.round(c / 1200) : c;
}

function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1];
}

function label(cents: number, tol: number): string {
  if (Math.abs(cents) <= tol) return 'in tune';
  if (Math.abs(cents) <= tol + 30) return cents < 0 ? 'a little flat' : 'a little sharp';
  return cents < 0 ? 'flat' : 'sharp';
}

/** The green "in tune" sector of the meter. */
function arc(tol: number): string {
  const a = (Math.min(50, tol) * 1.6 * Math.PI) / 180;
  const x1 = 110 - 90 * Math.sin(a);
  const x2 = 110 + 90 * Math.sin(a);
  const y = 110 - 90 * Math.cos(a);
  return `M${x1.toFixed(1)} ${y.toFixed(1)} A 90 90 0 0 1 ${x2.toFixed(1)} ${y.toFixed(1)}`;
}

export function micError(e: Error): string {
  if (e.name === 'NotAllowedError') return 'Microphone access was blocked. Allow the microphone for this page in the browser’s address bar, then reload.';
  if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') return 'The selected microphone was not found. Pick another input in Settings.';
  return `Could not start the microphone: ${e.message}`;
}
