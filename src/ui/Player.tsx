import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { engine, type Take } from '../audio/engine';
import { midiToName } from '../audio/music';
import { SoundScheduler } from '../audio/scheduler';
import { buildTimeline, demoPitch, targetAt, targetMidiAt } from '../exercises/timeline';
import { assess, type Assessment, type Observation } from '../exercises/score';
import { topPenalty } from '../exercises/plan';
import type { Exercise, Range, Timeline } from '../exercises/types';
import { getData, progressRange, recordNotes, toleranceFor, today, update } from '../store';
import { Lane, type TracePoint } from './lane';
import { CATEGORY_LABEL, Icon, roughMinutes } from './bits';
import { Summary } from './Summary';

type Phase = 'intro' | 'count' | 'run' | 'paused' | 'done';

interface Props {
  exercise: Exercise;
  range: Range;
  position?: { index: number; total: number };
  nextHref?: string;
  backHref: string;
  /** Where "finish workout" goes after the last exercise of a set. */
  doneHref?: string;
}

interface RunState {
  startAt: number; // AudioContext time of exercise time 0
  obs: Observation[];
  trace: TracePoint[];
  counts: { good: number; all: number }[];
  /** The newest voice frame, for the dot and the readout: its error is measured against the target at its own moment. */
  cur: { t: number; raw: number; shown: number; lit: boolean; cents: number; idx: number } | null;
  pausedAt: number;
  hint: number;
  shift: number; // semitones the drawn voice is folded by (singing an octave away)
  failedTops: number;
  checkedRep: number;
  stopAt: number; // exercise time to end early (auto-stop), Infinity otherwise
  demo: boolean;
  demoT: number;
  /** A recording stopped by pausing, waiting to be used if the singer finishes from the pause. */
  pending: Promise<Take | null> | null;
}

/** Everything the results screen needs to replay a take. */
export interface TakeData {
  tl: Timeline;
  trace: TracePoint[];
  hits: Float32Array;
  lit: number[][];
  end: number;
  audio: Take | null;
  /** Exercise time at which the recording starts. */
  audioFrom: number;
}

interface Done {
  result: Assessment;
  take: TakeData;
  notice: string;
  rangeMoved: 'high' | 'low' | null;
  prevBest: number;
}

export function Player({ exercise, range, position, nextHref, backHref, doneHref }: Props) {
  const settings = useMemo(() => getData().settings, []);
  const tol = toleranceFor(settings, exercise.toleranceBonus ?? 0);
  const [guide, setGuide] = useState(settings.speakers ? false : settings.guide && exercise.guide);
  const [runId, setRunId] = useState(0);
  // Keyed on the range's numbers: the store hands out a fresh object on every save.
  const tl: Timeline = useMemo(
    () =>
      buildTimeline(exercise, range, {
        guide,
        // Without headphones, the mic would hear the piano: switch sing-along to call and response.
        cue: settings.speakers && exercise.cue === 'chord' ? 'pattern' : undefined,
        topPenalty: topPenalty(exercise.id, getData().results),
      }),
    [exercise, range.low, range.high, range.fullLow, range.fullHigh, guide, runId],
  );
  const [phase, setPhase] = useState<Phase>('intro');
  const [seq, setSeq] = useState(0); // bumps whenever a run (re)starts
  const [count, setCount] = useState(3);
  const [error, setError] = useState('');
  const [micOk, setMicOk] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [repLabel, setRepLabel] = useState('');
  const [toast, setToast] = useState<{ id: number; body: ComponentChildren; sticky?: boolean } | null>(null);
  const [demo, setDemo] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLSpanElement>(null);
  const youRef = useRef<HTMLSpanElement>(null);
  const centsRef = useRef<HTMLSpanElement>(null);
  const coachRef = useRef<HTMLSpanElement>(null);
  const needleRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const laneRef = useRef<Lane | null>(null);
  const run = useRef<RunState | null>(null);
  const sched = useRef<SoundScheduler | null>(null);
  const timers = useRef<number[]>([]);
  const finishing = useRef(false);
  const notice = useRef('');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const clearTimers = () => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  };
  const say = (body: ComponentChildren, sticky = false) => setToast({ id: Date.now(), body, sticky });

  // Start the microphone as soon as the player opens so the first note is never missed.
  useEffect(() => {
    let live = true;
    engine
      .start({ deviceId: settings.deviceId, echoCancellation: settings.speakers })
      .then(() => {
        engine.tracker.a4 = settings.a4;
        engine.tracker.sensitivity = settings.sensitivity;
        if (live) setMicOk(true);
      })
      .catch((e: Error) => live && setError(micError(e)));
    return () => {
      live = false;
      clearTimers();
      sched.current?.stop();
      engine.cancelRecording();
    };
  }, []);

  /** Draw the lane while nothing is running: the first notes before a start, the frozen take while paused. */
  const drawIdle = () => {
    const lane = laneRef.current;
    if (!lane || phaseRef.current === 'run') return;
    const r = run.current;
    const now = r && r.pausedAt ? r.pausedAt : Math.max(0, (tl.singSpans[0]?.t0 ?? 1.2) - 1.2);
    lane.draw({ now, trace: r?.trace ?? [], voice: null, aim: null });
  };

  // One lane per timeline. It redraws itself whenever its box changes size, so it never shows a stretched picture.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    laneRef.current = new Lane(canvas, tl);
    drawIdle();
    const ro = new ResizeObserver(drawIdle);
    ro.observe(canvas);
    void document.fonts?.ready.then(drawIdle);
    return () => ro.disconnect();
  }, [tl]);

  useEffect(() => {
    if (phase !== 'run') drawIdle();
    if (phase === 'intro' || phase === 'count') resetHud();
    if (phase === 'paused') resetHud(true);
  }, [phase]);

  // Phones dim the screen after a few seconds without touches; keep it on while singing.
  const singing = phase === 'run' || phase === 'count';
  useEffect(() => {
    if (!singing || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const acquire = () =>
      navigator.wakeLock
        .request('screen')
        .then((l) => (live ? (lock = l) : void l.release()))
        .catch(() => undefined);
    const onVisible = () => document.visibilityState === 'visible' && acquire();
    acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [singing]);

  // Leaving the tab mid-exercise pauses it: timers and drawing stall in the background.
  useEffect(() => {
    const onHide = () => {
      if (!document.hidden) return;
      if (phaseRef.current === 'run') pause();
      else if (phaseRef.current === 'count') cancelCount();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  });

  // Space starts, pauses and resumes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.code !== 'Space' || tag === 'INPUT' || tag === 'SELECT' || e.repeat) return;
      e.preventDefault();
      if (phaseRef.current === 'run') pause();
      else if (phaseRef.current === 'paused') resumeFromRep();
      else if (phaseRef.current === 'intro' && micOk) begin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Clear the live readout so nothing stale is left showing; `keepPlace` leaves the progress and target alone (pausing). */
  const resetHud = (keepPlace = false) => {
    if (trackRef.current && !keepPlace) trackRef.current.style.transform = 'scaleX(0)';
    if (targetRef.current && !keepPlace) targetRef.current.textContent = '—';
    if (youRef.current) {
      youRef.current.textContent = '–';
      youRef.current.className = 'hud-val';
    }
    if (centsRef.current) centsRef.current.textContent = '';
    if (coachRef.current) {
      coachRef.current.textContent = '';
      coachRef.current.className = 'coach';
    }
    needleRef.current?.classList.remove('on', 'lit');
    if (statusRef.current) {
      statusRef.current.textContent = '';
      statusRef.current.className = 'lane-status';
    }
  };

  const begin = (asDemo = false) => {
    if (phaseRef.current === 'count' || phaseRef.current === 'run') return;
    if (!asDemo && !micOk) return;
    // Browsers keep audio suspended until a click; Start is that click.
    const { ctx, synth } = engine.output();
    synth.volume = settings.speakers ? settings.guideVolume * 0.6 : settings.guideVolume;
    clearTimers();
    finishing.current = false;
    notice.current = '';
    run.current = null;
    laneRef.current?.resetFrom(0);
    setDemo(asDemo);
    setToast(null);
    setRepLabel('');
    setDone(null);
    setPhase('count');
    setCount(3);
    let n = 3;
    const tick = () => {
      n--;
      if (n > 0) {
        setCount(n);
        synth.click(ctx.currentTime + 0.01);
        timers.current.push(window.setTimeout(tick, 600));
      } else startRun(0, asDemo);
    };
    synth.click(ctx.currentTime + 0.01, true);
    timers.current.push(window.setTimeout(tick, 600));
  };

  const cancelCount = () => {
    clearTimers();
    setPhase('intro');
  };

  const startRun = (fromE: number, asDemo = run.current?.demo ?? false) => {
    const lane = laneRef.current;
    if (!lane) return;
    const { ctx, synth } = engine.output();
    const prev = run.current;
    const keep = !!prev && fromE > 0;
    const startAt = ctx.currentTime + 0.25 - fromE;
    lane.resetFrom(fromE);
    run.current = {
      startAt,
      obs: keep ? prev!.obs.filter((o) => o.t < fromE) : [],
      trace: keep ? prev!.trace.filter((o) => o.t < fromE) : [],
      counts: tl.targets.map((tg, i) => (keep && tg.t1 <= fromE ? prev!.counts[i] : { good: 0, all: 0 })),
      cur: null,
      pausedAt: 0,
      hint: 0,
      shift: 0,
      failedTops: keep ? prev!.failedTops : 0,
      checkedRep: tl.repStarts.filter((x) => x < fromE - 0.001).length - 1,
      stopAt: Infinity,
      demo: asDemo,
      demoT: fromE,
      pending: null,
    };
    sched.current?.stop();
    sched.current = new SoundScheduler(ctx, synth, tl.sounds, { timbre: exercise.timbre ?? 'piano', a4: settings.a4 });
    sched.current.start(startAt, fromE);
    if (!asDemo) engine.startRecording();
    if (import.meta.env.DEV) (window as unknown as { __player: unknown }).__player = { tl, run: run.current };
    setPhase('run');
    setSeq((n) => n + 1);
  };

  // Main loop while running: collect the voice, light the notes, draw.
  useEffect(() => {
    const r = run.current;
    const lane = laneRef.current;
    const ctx = engine.ctx;
    if (phase !== 'run' || !r || !lane || !ctx) return;
    const targets = tl.targets;
    const goodAt = (i: number) => (targets[i].fromMidi !== undefined ? tol.good * 2 : tol.good);
    const grace = (i: number) => Math.max(0.1, (targets[i].t1 - targets[i].t0) * 0.15);

    /** One voice frame, already on the exercise clock (midi NaN = no voice). */
    const onVoice = (t: number, midi: number) => {
      if (t < 0) return;
      const i = targetAt(targets, t, r.hint);
      if (i >= 0) r.hint = i;
      const voiced = !Number.isNaN(midi);
      let lit = false;
      let shown = midi;
      let cents = NaN;
      if (i >= 0) {
        const c = r.counts[i];
        const tg = targets[i];
        const counted = t > tg.t0 + grace(i);
        if (counted) c.all++;
        if (voiced) {
          const want = targetMidiAt(tg, t);
          const d = midi - want;
          // A whole octave away is a range question, not a tuning one: judge and draw inside the target's octave.
          r.shift = Math.abs(d) > 6.5 ? -12 * Math.round(d / 12) : 0;
          shown = midi + r.shift;
          cents = 100 * (shown - want);
          lit = Math.abs(cents) <= goodAt(i);
          if (lit) {
            if (counted) c.good++;
            lane.markLit(i, t);
          }
        }
        lane.hits[i] = c.all ? c.good / c.all : 0;
      } else if (voiced) shown = midi + r.shift;
      r.obs.push({ t, midi });
      r.trace.push({ t, midi: shown, lit });
      // Unvoiced frames do not clear it: the readout holds for a moment instead of flickering on every dropout.
      if (voiced) r.cur = { t, raw: midi, shown, lit, cents, idx: i };
    };

    const off = r.demo ? () => undefined : engine.onPitch((s) => onVoice(s.t - r.startAt - engine.roundTrip, s.voiced ? s.midi : NaN));

    const inSpan = (o: Observation, a: number, b: number) => o.t >= a && o.t < b;

    // Safety: two reps in a row where the top note is missing or more than 100 cents off ends the ascent.
    const checkTop = (rep: number) => {
      if (exercise.random || exercise.direction === 'down' || exercise.category === 'cooldown' || exercise.category === 'songs') return;
      const notes = targets.filter((x) => x.rep === rep);
      const top = notes.reduce((a, b) => (b.midi > a.midi ? b : a), notes[0]);
      if (!top || top.midi <= range.low + 4) return;
      const cents = r.obs.filter((o) => inSpan(o, top.t0 + 0.1, top.t1) && !Number.isNaN(o.midi)).map((o) => fold(100 * (o.midi - targetMidiAt(top, o.t))));
      const frames = r.obs.filter((o) => inSpan(o, top.t0 + 0.1, top.t1)).length || 1;
      // Only judge the top if the singer actually sang the rest of the rep (silence is not strain).
      const span = tl.singSpans[rep];
      const others = r.obs.filter((o) => inSpan(o, span.t0, span.t1) && !inSpan(o, top.t0, top.t1));
      const sang = others.length > 0 && others.filter((o) => !Number.isNaN(o.midi)).length / others.length >= 0.5;
      if (!sang) return;
      const bad = cents.length / frames < 0.3 || Math.abs(median(cents)) > 100;
      r.failedTops = bad ? r.failedTops + 1 : 0;
      if (r.failedTops >= 2 && rep < tl.roots.length - 1) {
        r.stopAt = tl.repStarts[rep + 1];
        if (sched.current) sched.current.until = r.stopAt;
        notice.current = 'We stopped early: the top notes got hard two reps in a row. That is today’s ceiling, and that is fine.';
        say('Stopping here. The top got hard twice in a row; that is today’s ceiling.', true);
      }
    };

    const repDone = (rep: number) => {
      let good = 0;
      let all = 0;
      targets.forEach((tg, i) => {
        if (tg.rep !== rep) return;
        good += r.counts[i].good;
        all += r.counts[i].all;
      });
      if (!all || r.stopAt !== Infinity) return;
      const pct = Math.round((100 * good) / all);
      say(
        <>
          {exercise.random ? 'Note' : 'Rep'} {rep + 1} <b>{pct}%</b> on the note
        </>,
      );
    };

    let raf = 0;
    let lastRep = -1;
    let popped = targets.filter((tg) => tg.t1 <= ctx.currentTime - r.startAt).length - 1;
    let needle = 0;
    let coachAt = 0;
    let awaySince = 0;
    const text = { target: '', you: '', youCls: '', cents: '', coach: '', coachCls: '', status: '' };
    const set = (el: HTMLElement | null, key: 'target' | 'you' | 'cents' | 'coach' | 'status', v: string) => {
      if (el && text[key] !== v) {
        text[key] = v;
        el.textContent = v;
      }
    };

    const frame = () => {
      if (finishing.current) return;
      const now = ctx.currentTime - r.startAt - engine.outputDelay;
      if (r.demo) {
        for (let t = r.demoT + 0.01; t <= now; t += 0.01) {
          onVoice(t, demoPitch(targets, t, r.hint));
          r.demoT = t;
        }
      }
      const ai = targetAt(targets, now, 0);
      const active = ai >= 0 ? targets[ai] : undefined;
      const shownTarget = active ?? targets.find((tg) => tg.t0 > now);
      const span = tl.singSpans.find((sp) => now >= sp.t0 && now < sp.t1);
      const rep = tl.repStarts.filter((x) => x <= now).length - 1;
      if (rep !== lastRep && rep >= 0) {
        lastRep = rep;
        setRepLabel(exercise.random ? `${rep + 1} of ${tl.roots.length}` : tl.roots.length > 1 ? `Rep ${rep + 1} of ${tl.roots.length}` : '');
      }

      // A note that just ended lit gets a ring.
      for (let i = popped + 1; i < targets.length && targets[i].t1 <= now; i++) {
        popped = i;
        if (lane.hits[i] >= 0.5) lane.pops.push({ at: performance.now(), midi: targets[i].midi });
      }

      // Evaluate a rep once its sing span (plus the latency) has passed.
      const finished = tl.singSpans.filter((sp) => sp.t1 + 0.3 < now).length - 1;
      if (finished > r.checkedRep) {
        for (let k = r.checkedRep + 1; k <= finished; k++) {
          if (!r.demo) {
            checkTop(k);
            if (tl.roots.length > 1) repDone(k);
          }
        }
        r.checkedRep = finished;
      }

      // The newest frame is a few hundredths of a second old. Its error was measured against the target as it
      // was then, so on a slide the readout does not lag; the dot keeps that same distance from the target now.
      const cur = r.cur && now - r.cur.t < 0.18 ? r.cur : null;
      const cents = cur ? cur.cents : NaN;
      const lit = !!cur && cur.lit;
      const away = !Number.isNaN(cents) && !lit;
      const ts = performance.now();
      if (!away) awaySince = ts;
      const dot = cur && active && cur.idx === ai && !Number.isNaN(cents) ? targetMidiAt(active, now) + cents / 100 : cur?.shown;
      lane.draw({
        now,
        trace: r.trace,
        // The arrow toward the note waits a moment too, so quick note changes do not flash it.
        voice: cur ? { midi: dot!, lit, hint: away && ts - awaySince > 200 ? (cents < 0 ? 1 : -1) : 0 } : null,
        aim: active ? targetMidiAt(active, now) : null,
      });

      if (trackRef.current) trackRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, now / tl.duration)).toFixed(4)})`;
      set(targetRef.current, 'target', shownTarget ? midiToName(Math.round(targetMidiAt(shownTarget, Math.max(now, shownTarget.t0)))) : '—');
      set(youRef.current, 'you', cur ? midiToName(cur.raw) : '–');
      const youCls = lit ? 'hud-val lit' : away ? 'hud-val off' : 'hud-val';
      if (youRef.current && text.youCls !== youCls) youRef.current.className = text.youCls = youCls;
      const octave = cur && r.shift ? (r.shift < 0 ? ' · an octave up' : ' · an octave down') : '';
      const rc = Math.round(cents);
      set(centsRef.current, 'cents', Number.isNaN(cents) ? '' : `${rc > 0 ? '+' : rc < 0 ? '−' : ''}${Math.abs(rc)}¢${octave}`);

      // Coaching words: "on the note" shows at once; a correction only after the voice has stayed off
      // for a moment, so the slide between two notes never flashes advice.
      let coach = text.coach;
      let coachCls = text.coachCls;
      if (lit) {
        coach = 'On the note';
        coachCls = 'coach lit';
      } else if (away) {
        if (ts - awaySince > 260) {
          const near = Math.abs(cents) <= goodAt(Math.max(0, cur!.idx)) + 40;
          coach = cents < 0 ? (near ? 'A touch higher' : 'Higher') : near ? 'A touch lower' : 'Lower';
          coachCls = 'coach off';
        }
      } else if (ts - coachAt > 400) {
        coach = !r.demo && span ? `Sing “${exercise.syllable}”` : '';
        coachCls = 'coach';
      }
      if (coach !== text.coach) {
        coachAt = ts;
        set(coachRef.current, 'coach', coach);
        if (coachRef.current && text.coachCls !== coachCls) coachRef.current.className = text.coachCls = coachCls;
      }

      const el = needleRef.current;
      if (el) {
        if (Number.isNaN(cents)) el.classList.remove('on', 'lit');
        else {
          const want = Math.max(-1, Math.min(1, cents / 100));
          needle += (want - needle) * 0.4;
          el.style.left = `${(50 + needle * 50).toFixed(2)}%`;
          el.classList.add('on');
          el.classList.toggle('lit', lit);
        }
      }

      const lastSpan = tl.singSpans[tl.singSpans.length - 1];
      const waiting = rep < 0 ? 'Get ready' : now < (tl.singSpans[rep]?.t0 ?? 0) ? 'Listen' : lastSpan && now >= lastSpan.t1 ? '' : 'Breathe';
      const word = span ? 'Sing' : waiting;
      const status = r.demo && word ? `${word} · demo` : word;
      if (statusRef.current && text.status !== status) {
        set(statusRef.current, 'status', status);
        statusRef.current.className = r.demo ? 'lane-status demo' : span ? 'lane-status sing' : 'lane-status';
      }

      if (now >= Math.min(tl.duration, r.stopAt)) {
        void finish(false);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      off();
    };
  }, [phase, tl, seq]);

  const finish = async (strained: boolean) => {
    const r = run.current;
    const ctx = engine.ctx;
    const lane = laneRef.current;
    if (!r || !ctx || !lane || finishing.current) return;
    finishing.current = true;
    sched.current?.stop();
    clearTimers();
    const now = r.pausedAt || ctx.currentTime - r.startAt - engine.outputDelay;
    const end = Math.min(now, r.stopAt, tl.duration);
    const reached = tl.targets.filter((t) => t.t0 < end);
    if (r.demo || reached.length === 0) {
      engine.cancelRecording();
      run.current = null;
      lane.resetFrom(0);
      lane.snap();
      finishing.current = false;
      setRepLabel('');
      setPhase('intro');
      setDemo(false);
      if (r.demo) say('That is how it goes. Your turn.');
      return;
    }
    const audio = await (r.pending ?? engine.stopRecording());
    const a = assess(reached, r.obs, tol);
    const notes = reached.map((t) => t.midi);
    let edgePass: boolean | undefined;
    if (exercise.id === 'range-edge-high' || exercise.id === 'range-edge-low') {
      const past = a.notes.filter((n) => (exercise.id === 'range-edge-high' ? n.target.midi > range.high : n.target.midi < range.low) && n.target.fromMidi === undefined);
      edgePass = past.some((n) => n.inTune * (n.target.t1 - n.target.t0) >= 0.7);
    }
    const prevBest = Math.max(-1, ...getData().results.filter((x) => x.exerciseId === exercise.id).map((x) => x.score));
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
        secs: Math.round(reached.reduce((s, t) => s + (Math.min(t.t1, end) - t.t0), 0)),
      });
      recordNotes(
        d,
        a.notes.map((n) => ({ midi: n.target.midi, glide: n.target.fromMidi !== undefined, coverage: n.coverage, inTune: n.inTune, cents: n.medianCents })),
      );
      if (edgePass !== undefined) moved = progressRange(d);
    });
    setDone({
      result: a,
      take: { tl, trace: r.trace, hits: lane.hits, lit: lane.lit, end, audio, audioFrom: audio ? audio.startedAt - r.startAt - engine.roundTrip : 0 },
      notice: strained ? 'Good call. This exercise stays lower for the next week. Sip some water, and rest your voice if it still feels tight.' : notice.current,
      rangeMoved: moved,
      prevBest,
    });
    setPhase('done');
  };

  const pause = () => {
    const r = run.current;
    const ctx = engine.ctx;
    if (!r || !ctx || phaseRef.current !== 'run') return;
    if (r.demo) {
      void finish(false);
      return;
    }
    sched.current?.stop();
    r.pausedAt = ctx.currentTime - r.startAt - engine.outputDelay;
    r.pending = engine.stopRecording();
    setPhase('paused');
  };

  const repStartAt = (t: number) => {
    const starts = tl.repStarts.filter((x) => x <= t);
    return starts.length ? starts[starts.length - 1] : 0;
  };

  const resumeFromRep = () => {
    const r = run.current;
    if (r) startRun(repStartAt(r.pausedAt));
  };

  const restartRep = () => {
    const r = run.current;
    const ctx = engine.ctx;
    if (!r || !ctx || phaseRef.current !== 'run' || r.demo) return;
    startRun(repStartAt(ctx.currentTime - r.startAt - engine.outputDelay));
  };

  const again = () => {
    run.current = null;
    finishing.current = false;
    setDone(null);
    setRunId((n) => n + 1);
    setPhase('intro');
  };

  if (phase === 'done' && done) {
    return (
      <Summary
        exercise={exercise}
        result={done.result}
        take={done.take}
        tolerance={tol.good}
        settings={settings}
        onAgain={again}
        nextHref={nextHref}
        backHref={backHref}
        doneHref={doneHref}
        notice={done.notice}
        rangeMoved={done.rangeMoved}
        range={getData().range}
        prevBest={done.prevBest}
        position={position}
      />
    );
  }

  const busy = phase === 'run' || phase === 'count';
  const trials = exercise.random ? 'notes' : tl.roots.length === 1 ? 'time through' : 'reps';
  return (
    <div class="player fade-in">
      <header key="head" class="player-head">
        <a href={backHref} class="icon-btn back-btn" aria-label="Back">
          <Icon name="back" size={18} />
        </a>
        <div class="player-titles">
          <span class="player-kicker">
            {position ? `${position.index + 1} of ${position.total} · ` : ''}
            {CATEGORY_LABEL[exercise.category]}
          </span>
          <h2 class="player-title">{exercise.name}</h2>
        </div>
        <div class="player-chips">
          <span class="chip">
            Sing <b>{exercise.syllable}</b>
          </span>
          {repLabel && phase !== 'intro' && <span class="chip num">{repLabel}</span>}
        </div>
      </header>

      <div key="track" class="track" role="presentation">
        <div ref={trackRef} />
      </div>

      <div key="lane" class="lane">
        <canvas key="canvas" ref={canvasRef} aria-label="Pitch lane: target notes as bars that light up when your voice is on them" />
        <div key="status" ref={statusRef} class="lane-status" aria-live="off" />
        {toast && (phase === 'run' || phase === 'intro') && (
          <div key={toast.id} class={toast.sticky ? 'lane-toast sticky' : 'lane-toast'} role="status">
            {toast.body}
          </div>
        )}
        {phase === 'intro' && (
          <div class="overlay">
            <div class="intro-card">
              <p class="howto">{exercise.instructions}</p>
              <span class="meta">
                {tl.roots.length} {trials} · {roughMinutes(tl.duration)} · {midiToName(tl.minMidi)} to {midiToName(tl.maxMidi)}
              </span>
              <div class="hstack" style={{ justifyContent: 'center' }}>
                <button class="btn primary" onClick={() => begin()} disabled={!micOk}>
                  <Icon name="play" size={16} /> Start
                </button>
                <button class="btn" onClick={() => begin(true)}>
                  <Icon name="eye" size={18} /> Watch a demo
                </button>
              </div>
              {error ? <div class="notice warn" style={{ textAlign: 'left' }}>{error} You can still watch the demo.</div> : <MicLine ready={micOk} />}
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
            <div class="intro-card">
              <h2>Paused</h2>
              <button class="btn primary" onClick={resumeFromRep}>
                <Icon name="play" size={16} /> Resume from this rep
              </button>
              <button class="btn" onClick={() => void finish(false)}>
                Finish and see results
              </button>
            </div>
          </div>
        )}
      </div>

      <div key="hud" class="hud">
        <div class="hud-note target">
          <span class="hud-label">Target</span>
          <span ref={targetRef} class="hud-val" />
        </div>
        <div class="tuner" role="img" aria-label="Tuning meter: flat on the left, sharp on the right">
          <div class="tuner-track">
            <div class="tuner-zone" style={{ width: `${Math.min(100, tol.good)}%` }} />
            <div class="tuner-mid" />
            <div ref={needleRef} class="tuner-needle" />
          </div>
          <div class="tuner-ends">
            <span>flat</span>
            <span ref={coachRef} class="coach" />
            <span>sharp</span>
          </div>
        </div>
        <div class="hud-note you">
          <span class="hud-label">You</span>
          <span ref={youRef} class="hud-val" />
          <span ref={centsRef} class="hud-sub" />
        </div>
      </div>

      <div key="transport" class="transport">
        <div class="transport-side">
          <label class="mini-toggle" title="Piano plays along while you sing">
            <input type="checkbox" class="switch" checked={guide} disabled={busy || phase === 'paused' || !exercise.guide} onChange={(e) => setGuide((e.target as HTMLInputElement).checked)} aria-label="Piano plays along" />
            <span>Piano plays along</span>
          </label>
        </div>
        <div class="transport-mid">
          <button class="icon-btn" aria-label="Restart this rep" title="Restart this rep" onClick={restartRep} disabled={phase !== 'run' || demo}>
            <Icon name="restart" />
          </button>
          {phase === 'run' ? (
            <button class="icon-btn big" aria-label={demo ? 'Stop the demo' : 'Pause'} title={demo ? 'Stop the demo (space)' : 'Pause (space)'} onClick={pause}>
              <Icon name={demo ? 'stop' : 'pause'} size={24} />
            </button>
          ) : (
            <button class="icon-btn big" aria-label="Start" title="Start (space)" onClick={phase === 'paused' ? resumeFromRep : () => begin()} disabled={phase === 'count' || !micOk}>
              <Icon name="play" size={24} />
            </button>
          )}
          <button class="icon-btn" aria-label="Finish now" title="Finish now and see results" onClick={() => void finish(false)} disabled={phase !== 'run' && phase !== 'paused'}>
            <Icon name="skip" />
          </button>
        </div>
        <div class="transport-side end">
          <button class="btn small warn" onClick={() => void finish(true)} disabled={(phase !== 'run' && phase !== 'paused') || demo} title="Stop now and keep this exercise lower for a week">
            <span class="desktop-only">It feels strained</span>
            <span class="mobile-only">Strained</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** "Is my mic working?" answered before the first note: the dot lights whenever a voice is heard. */
function MicLine({ ready }: { ready: boolean }) {
  const dot = useRef<HTMLSpanElement>(null);
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const id = setInterval(() => {
      const on = engine.voicedNow(0.25);
      dot.current?.classList.toggle('live', on);
      if (on) setHeard(true);
    }, 80);
    return () => clearInterval(id);
  }, [ready]);
  const name = engine.deviceLabel.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '');
  return (
    <span class="mic-line">
      <span ref={dot} class="mic-dot" />
      {!ready ? 'Waiting for the microphone…' : heard ? `We can hear you${name ? ` on ${name}` : ''}` : `Listening${name ? ` on ${name}` : ''}. Hum a note to check.`}
    </span>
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

export function micError(e: Error): string {
  if (e.name === 'NotAllowedError') return 'The browser blocked the microphone. Allow it for this page from the address bar, then reload.';
  if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') return 'No microphone was found. Plug one in, or pick another input in Settings.';
  return `The microphone could not start: ${e.message}`;
}
