import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import { midiToName } from '../audio/music';
import { getData, toleranceFor } from '../store';
import { Icon } from './bits';
import { Lane, type TracePoint } from './lane';
import { micError } from './Player';

/** No exercise, no score: sing anything and watch the line. Optionally hold a reference note to tune against. */
export function Tuner() {
  const data = getData();
  const settings = data.settings;
  const tol = toleranceFor(settings);
  const [error, setError] = useState('');
  const [droneOn, setDroneOn] = useState(false);
  const [note, setNote] = useState(data.range ? Math.round((data.range.low + data.range.high) / 2) : 57);
  const [stats, setStats] = useState<{ low: number; high: number; hold: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const refRef = useRef<HTMLSpanElement>(null);
  const youRef = useRef<HTMLSpanElement>(null);
  const subRef = useRef<HTMLSpanElement>(null);
  const needleRef = useRef<HTMLDivElement>(null);
  const coachRef = useRef<HTMLSpanElement>(null);
  const live = useRef({ drone: null as number | null, trace: [] as TracePoint[], low: Infinity, high: -Infinity, hold: 0, runNote: NaN, runSince: 0 });
  const stopDrone = useRef<(() => void) | null>(null);

  live.current.drone = droneOn ? note : null;

  // The reference tone follows the toggle and the chosen note.
  useEffect(() => {
    stopDrone.current?.();
    stopDrone.current = null;
    if (droneOn) {
      const { synth } = engine.output();
      synth.volume = settings.speakers ? settings.guideVolume * 0.6 : settings.guideVolume;
      stopDrone.current = synth.drone(note, settings.a4);
    }
  }, [droneOn, note]);
  useEffect(() => () => stopDrone.current?.(), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const lane = new Lane(canvas, null);
    const st = live.current;
    let alive = true;
    engine
      .start({ deviceId: settings.deviceId, echoCancellation: settings.speakers })
      .then(() => {
        engine.tracker.a4 = settings.a4;
        engine.tracker.sensitivity = settings.sensitivity;
      })
      .catch((e: Error) => alive && setError(micError(e)));

    /** Signed cents from what the singer is aiming at: the reference note, or else the nearest semitone. */
    const centsOf = (midi: number) => {
      const target = st.drone ?? Math.round(midi);
      let c = 100 * (midi - target);
      if (Math.abs(c) >= 600) c -= 1200 * Math.round(c / 1200);
      return c;
    };
    const window_ = () => (st.drone !== null ? tol.good : tol.perfect);

    const off = engine.onPitch((s) => {
      if (!s.voiced) {
        st.trace.push({ t: s.t, midi: NaN, lit: false });
        st.runNote = NaN;
        return;
      }
      st.trace.push({ t: s.t, midi: s.midi, lit: Math.abs(centsOf(s.midi)) <= window_() });
      if (st.trace.length > 9000) st.trace.splice(0, 3000);
      // A note only counts for the session's range once it has been held for a moment.
      const n = Math.round(s.midi);
      if (n !== st.runNote) {
        st.runNote = n;
        st.runSince = s.t;
      } else if (s.t - st.runSince >= 0.3) {
        st.low = Math.min(st.low, n);
        st.high = Math.max(st.high, n);
        st.hold = Math.max(st.hold, s.t - st.runSince);
      }
    });

    let raf = 0;
    let needle = 0;
    const text = { ref: '', you: '', cls: '', sub: '', coach: '' };
    const put = (el: HTMLElement | null, key: 'ref' | 'you' | 'sub' | 'coach', v: string) => {
      if (el && text[key] !== v) {
        text[key] = v;
        el.textContent = v;
      }
    };
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const ctx = engine.ctx;
      const s = engine.last;
      const fresh = !!ctx && !!s && s.voiced && ctx.currentTime - s.t < 0.15;
      const now = ctx ? ctx.currentTime - 0.02 : 0;
      lane.drone = st.drone;
      let cents = NaN;
      let lit = false;
      if (fresh) {
        cents = centsOf(s!.midi);
        lit = Math.abs(cents) <= window_();
      }
      lane.draw({ now, trace: st.trace, voice: fresh ? { midi: s!.midi, lit } : null });

      put(refRef.current, 'ref', st.drone !== null ? midiToName(st.drone) : fresh ? midiToName(s!.midi) : '—');
      put(youRef.current, 'you', fresh ? midiToName(s!.midi) : '–');
      const cls = lit ? 'hud-val lit' : fresh ? 'hud-val off' : 'hud-val';
      if (youRef.current && text.cls !== cls) youRef.current.className = text.cls = cls;
      const rc = Math.round(cents);
      put(subRef.current, 'sub', fresh ? `${rc > 0 ? '+' : rc < 0 ? '−' : ''}${Math.abs(rc)}¢ · ${s!.freq.toFixed(1)} Hz` : '');
      put(coachRef.current, 'coach', !fresh ? '' : lit ? (st.drone !== null ? 'On the note' : 'Centred') : cents < 0 ? 'Flat' : 'Sharp');
      const coachCls = !fresh ? 'coach' : lit ? 'coach lit' : 'coach off';
      if (coachRef.current && coachRef.current.className !== coachCls) coachRef.current.className = coachCls;
      const el = needleRef.current;
      if (el) {
        if (!fresh) el.classList.remove('on', 'lit');
        else {
          const scale = st.drone !== null ? 100 : 50;
          needle += (Math.max(-1, Math.min(1, cents / scale)) - needle) * 0.4;
          el.style.left = `${(50 + needle * 50).toFixed(2)}%`;
          el.classList.add('on');
          el.classList.toggle('lit', lit);
        }
      }
    };
    raf = requestAnimationFrame(frame);

    const poll = setInterval(() => {
      if (st.low !== Infinity) setStats((p) => (p && p.low === st.low && p.high === st.high && Math.abs(p.hold - st.hold) < 0.2 ? p : { low: st.low, high: st.high, hold: st.hold }));
    }, 400);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearInterval(poll);
      off();
    };
  }, []);

  const clear = () => {
    const st = live.current;
    st.trace.length = 0;
    st.low = Infinity;
    st.high = -Infinity;
    st.hold = 0;
    setStats(null);
  };

  const zone = droneOn ? Math.min(100, tol.good) : Math.min(100, tol.perfect * 2);
  return (
    <div class="page sing-page fade-in">
      <div key="head" class="page-head">
        <h1>Free sing</h1>
        <p class="sub">No exercise and no score. Sing anything and watch your pitch draw itself. Turn on a reference note to practise holding one pitch: the line turns gold while you are on it.</p>
      </div>

      {error && (
        <div key="error" class="notice warn">
          {error}
        </div>
      )}

      {/* Keyed, so a notice appearing above never makes the lane's canvas get rebuilt under the drawing loop. */}
      <div key="lane" class="lane">
        <canvas ref={canvasRef} aria-label="Your pitch over the last few seconds" />
      </div>

      <div key="hud" class="hud">
        <div class="hud-note target">
          <span class="hud-label">{droneOn ? 'Reference' : 'Nearest note'}</span>
          <span ref={refRef} class="hud-val" />
        </div>
        <div class="tuner" role="img" aria-label="Tuning meter: flat on the left, sharp on the right">
          <div class="tuner-track">
            <div class="tuner-zone" style={{ width: `${zone}%` }} />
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
          <span ref={subRef} class="hud-sub" />
        </div>
      </div>

      <div key="controls" class="hstack between">
        <div class="hstack">
          <label class="mini-toggle" style={{ color: 'var(--text)' }}>
            <input type="checkbox" class="switch" checked={droneOn} onChange={(e) => setDroneOn((e.target as HTMLInputElement).checked)} />
            Reference note
          </label>
          <div class="stepper" role="group" aria-label="Reference note">
            <button aria-label="Lower" onClick={() => setNote((n) => Math.max(36, n - 1))}>
              −
            </button>
            <span>{midiToName(note)}</span>
            <button aria-label="Higher" onClick={() => setNote((n) => Math.min(88, n + 1))}>
              +
            </button>
          </div>
          {droneOn && !settings.speakers && (
            <span class="dim small">
              <Icon name="headphones" size={16} /> Best with headphones, so the microphone hears only you.
            </span>
          )}
        </div>
        <div class="hstack">
          {stats && (
            <span class="dim small num">
              This session: {midiToName(stats.low)} to {midiToName(stats.high)}, longest steady note {stats.hold.toFixed(1)} s
            </span>
          )}
          <button class="btn small" onClick={clear}>
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
