import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import { midiToFreq, midiToName } from '../audio/music';
import { RangeStepper, VOICE_TYPES, classify, comfortableFrom } from '../exercises/voice';
import { getData, today, update } from '../store';
import { Icon, LevelMeter } from './bits';
import { Keyboard } from './Keyboard';
import { micError } from './Player';

type Step = 'intro' | 'speak' | 'low' | 'high' | 'result';

const LISTEN_SECONDS = 4.5;
const TONE_SECONDS = 1.2;

export function RangeTest({ onDone }: { onDone: () => void }) {
  const settings = getData().settings;
  const existing = getData().range;
  const [step, setStep] = useState<Step>('intro');
  const [error, setError] = useState('');
  const [, setTick] = useState(0);
  const [speak, setSpeak] = useState<number | null>(null);
  const [full, setFull] = useState<[number, number] | null>(existing ? [existing.fullLow, existing.fullHigh] : null);
  const [comfy, setComfy] = useState<[number, number] | null>(existing ? [existing.low, existing.high] : null);
  const [lowFound, setLowFound] = useState<number | undefined>();
  const st = useRef<{ stepper: RangeStepper | null; listenFrom: number; listenUntil: number; speech: number[]; speakStart: number }>({
    stepper: null,
    listenFrom: Infinity,
    listenUntil: 0,
    speech: [],
    speakStart: 0,
  });

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setTick((n) => (n + 1) % 1e6);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const ensureMic = async () => {
    try {
      await engine.start({ deviceId: settings.deviceId, echoCancellation: settings.speakers });
      engine.tracker.a4 = settings.a4;
      engine.tracker.sensitivity = settings.sensitivity;
      return true;
    } catch (e) {
      setError(micError(e as Error));
      return false;
    }
  };

  const playTone = (midi: number) => {
    const ctx = engine.ctx!;
    const when = ctx.currentTime + 0.05;
    engine.synth!.note(midi, when, TONE_SECONDS, { timbre: 'piano', a4: settings.a4 });
    // Do not listen while the tone sounds, so the mic never "passes" on the piano itself.
    st.current.listenFrom = when + TONE_SECONDS + engine.outputDelay + 0.15;
    st.current.listenUntil = st.current.listenFrom + LISTEN_SECONDS;
  };

  // Voice frames drive the test.
  useEffect(() => {
    const off = engine.onPitch((s) => {
      const c = st.current;
      if (step === 'speak') {
        if (s.voiced) c.speech.push(s.midi);
        return;
      }
      if ((step === 'low' || step === 'high') && c.stepper && !c.stepper.done) {
        if (s.t < c.listenFrom) return;
        const res = c.stepper.push(s.t, s.voiced ? s.midi : NaN);
        if (res === 'pass') {
          if (c.stepper.done) finishSide();
          else playTone(c.stepper.note);
        } else if (s.t > c.listenUntil) {
          c.stepper.fail();
          if (c.stepper.done) finishSide();
          else playTone(c.stepper.note);
        }
      }
    });
    return off;
  }, [step]);

  // Speaking pitch: wait for ~1.2 s of voiced speech.
  useEffect(() => {
    if (step !== 'speak') return;
    st.current.speech = [];
    st.current.speakStart = performance.now();
    const id = setInterval(() => {
      const sp = st.current.speech;
      const elapsed = (performance.now() - st.current.speakStart) / 1000;
      if (sp.length * 0.0053 > 1.2 && elapsed > 3) {
        const sorted = [...sp].sort((a, b) => a - b);
        const S = Math.round(sorted[sorted.length >> 1]);
        setSpeak(S);
        clearInterval(id);
        startSide('low', S);
      }
    }, 200);
    return () => clearInterval(id);
  }, [step]);

  const startSide = (side: 'low' | 'high', S: number) => {
    const startNote = side === 'low' ? S - 1 : S + 2;
    st.current.stepper = new RangeStepper(startNote, side === 'low' ? -1 : 1, side === 'low' ? 28 : 96);
    setStep(side);
    setTimeout(() => playTone(startNote), 400);
  };

  const finishSide = () => {
    const c = st.current;
    const best = c.stepper?.best;
    engine.synth?.stopAll();
    if (step === 'low' || c.stepper?.dir === -1) {
      const lo = best ?? (speak ?? 50) - 1;
      setLowFound(lo);
      startSide('high', speak ?? lo + 4);
    } else {
      const lo = lowFound ?? (speak ?? 50) - 3;
      const hi = best ?? Math.max(lo + 8, (speak ?? 50) + 4);
      const f: [number, number] = [lo, Math.max(hi, lo + 4)];
      const cf = comfortableFrom(f[0], f[1]);
      setFull(f);
      setComfy([cf.low, cf.high]);
      setStep('result');
    }
  };

  const start = async () => {
    setError('');
    if (await ensureMic()) setStep('speak');
  };

  const skipSpeak = () => {
    setSpeak(50);
    startSide('low', 50);
  };

  const save = () => {
    if (!full || !comfy) return;
    update((d) => {
      d.range = {
        low: comfy[0],
        high: comfy[1],
        fullLow: Math.min(full[0], comfy[0]),
        fullHigh: Math.max(full[1], comfy[1]),
        measuredAt: today(),
        manual: step !== 'result' || undefined,
      };
      d.rangeHistory.push({ day: today(), low: comfy[0], high: comfy[1] });
      d.lastRangeBump = undefined;
    });
    onDone();
  };

  const pickType = (name: string) => {
    const v = VOICE_TYPES.find((x) => x.name === name)!;
    setFull([v.full[0], v.full[1]]);
    setComfy([v.comfortable[0], v.comfortable[1]]);
    setStep('result');
  };

  const nudge = (which: 0 | 1, d: number) => {
    if (!comfy || !full) return;
    const next: [number, number] = [...comfy];
    next[which] += d;
    if (next[1] - next[0] < 5) return;
    setComfy(next);
    // Comfortable must sit inside full range.
    setFull([Math.min(full[0], next[0]), Math.max(full[1], next[1])]);
  };

  const s = engine.last;
  const voiced = s?.voiced && engine.ctx && engine.ctx.currentTime - s.t < 0.15;
  const stepper = st.current.stepper;
  const listening = engine.ctx && engine.ctx.currentTime >= st.current.listenFrom;

  return (
    <div class="stack fade-in" style={{ gap: '28px', maxWidth: '980px', margin: '0 auto', width: '100%' }}>
      <div class="stack" style={{ gap: '10px' }}>
        <span class="eyebrow">
          Range test{step === 'speak' ? ' · step 1 of 3' : step === 'low' ? ' · step 2 of 3' : step === 'high' ? ' · step 3 of 3' : ''}
        </span>
        <h1 style={{ fontSize: '38px' }}>
          {step === 'intro' && 'Find your comfortable range'}
          {step === 'speak' && 'Talk to me for a moment'}
          {step === 'low' && 'Now, how low can you go comfortably?'}
          {step === 'high' && 'And how high?'}
          {step === 'result' && 'Your range'}
        </h1>
        <p class="sub" style={{ maxWidth: '660px' }}>
          {step === 'intro' && 'About 2 minutes. You will hear a note, sing it back on “ah” and hold it for a second. Each note steps lower, then higher. Stay comfortable: this measures easy singing, not extremes. It works best before a long singing session.'}
          {step === 'speak' && 'Say “uh-huh”, then count “one, two, three, four, five” in your normal speaking voice. This gives us your starting note.'}
          {step === 'low' && 'Listen to the note, then sing it on a relaxed “ah” or “uh” and hold it. Each pass steps one semitone lower. When it gets croaky or breathy, press “That’s my lowest”.'}
          {step === 'high' && 'Same again going up. Light head voice or falsetto is fine up top; do not strain. Press “That’s my highest” whenever it stops feeling easy.'}
          {step === 'result' && 'Exercises are built inside the green part. You can nudge it if it feels too high or low, and retest any time.'}
        </p>
      </div>

      {error && <div class="notice warn">{error}</div>}

      {step === 'intro' && (
        <div class="stack" style={{ gap: '24px' }}>
          <div class="hstack">
            <button class="btn primary" onClick={start}>
              <Icon name="mic" size={18} /> Start the test
            </button>
            {existing && (
              <button class="btn" onClick={() => setStep('result')}>
                Adjust my current range
              </button>
            )}
          </div>
          <div class="card">
            <span class="card-label">Or pick a voice type instead</span>
            <div class="filters">
              {VOICE_TYPES.map((v) => (
                <button key={v.name} onClick={() => pickType(v.name)}>
                  {v.name} · {midiToName(v.comfortable[0])}–{midiToName(v.comfortable[1])}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {(step === 'speak' || step === 'low' || step === 'high') && (
        <div class="row" style={{ gap: '20px' }}>
          <div class="main-col card" style={{ alignItems: 'center', padding: '28px', gap: '16px', background: 'var(--panel-2)' }}>
            <Wave active={!!voiced} />
            <span style={{ fontSize: '96px', fontWeight: 600, letterSpacing: '-0.05em', lineHeight: 1, minHeight: '96px' }}>{voiced ? midiToName(s!.midi) : '–'}</span>
            <span class="mono muted" style={{ fontSize: '15px', minHeight: '20px' }}>
              {voiced ? `${s!.freq.toFixed(1)} Hz` : step === 'speak' ? 'listening…' : listening ? 'your turn' : 'listen…'}
            </span>
            {stepper && step !== 'speak' && (
              <>
                <span class="sub">
                  Sing <b style={{ color: 'var(--good)' }}>{midiToName(stepper.note)}</b> <span class="dim mono">({midiToFreq(stepper.note, settings.a4).toFixed(0)} Hz)</span>
                </span>
                <div style={{ width: '100%', maxWidth: '360px' }}>
                  <div class="bar" style={{ height: '8px' }}>
                    <div style={{ width: `${Math.min(100, (stepper.held / stepper.holdNeeded) * 100)}%`, background: 'var(--good)' }} />
                  </div>
                </div>
              </>
            )}
            <div style={{ width: '100%', maxWidth: '360px' }}>
              <LevelMeter level={s?.rms ?? 0} />
            </div>
          </div>
          <aside class="side-col">
            <div class="card">
              <span class="card-label">Speaking note</span>
              <span class="big-num mono">{speak !== null ? midiToName(speak) : '…'}</span>
            </div>
            <div class="card">
              <span class="card-label">Lowest</span>
              <span class="big-num mono">{step === 'low' ? (stepper?.best !== undefined ? midiToName(stepper.best) : '…') : lowFound !== undefined ? midiToName(lowFound) : '—'}</span>
            </div>
            <div class="card">
              <span class="card-label">Highest</span>
              <span class="big-num mono">{step === 'high' && stepper?.best !== undefined ? midiToName(stepper.best) : '—'}</span>
            </div>
            {step === 'speak' && (
              <button class="btn" onClick={skipSpeak}>
                Skip this step
              </button>
            )}
            {(step === 'low' || step === 'high') && (
              <>
                <button class="btn primary" onClick={finishSide}>
                  That’s my {step === 'low' ? 'lowest' : 'highest'}
                </button>
                <button class="btn small" onClick={() => stepper && playTone(stepper.note)}>
                  Play the note again
                </button>
              </>
            )}
          </aside>
        </div>
      )}

      {(step === 'speak' || step === 'low' || step === 'high') && (
        <Keyboard marks={stepper?.passed ?? []} current={step !== 'speak' ? stepper?.note : undefined} full={step === 'high' && lowFound !== undefined ? [lowFound, lowFound] : undefined} />
      )}

      {step === 'result' && full && comfy && (
        <div class="stack" style={{ gap: '20px' }}>
          <div class="row" style={{ gap: '16px' }}>
            <div class="card" style={{ flex: '1 1 260px' }}>
              <span class="card-label">Comfortable</span>
              <span class="big-num mono" style={{ fontSize: '34px' }}>
                {midiToName(comfy[0])} <span class="dim">—</span> {midiToName(comfy[1])}
              </span>
              <span class="dim" style={{ fontSize: '14px' }}>
                Closest voice type: {classify(comfy[0], comfy[1]).name}
              </span>
            </div>
            <div class="card" style={{ flex: '1 1 200px' }}>
              <span class="card-label">Full range found</span>
              <span class="big-num mono">
                {midiToName(full[0])} — {midiToName(full[1])}
              </span>
              <span class="dim" style={{ fontSize: '14px' }}>{full[1] - full[0]} semitones</span>
            </div>
            <div class="card" style={{ flex: '1 1 260px' }}>
              <span class="card-label">Adjust by hand</span>
              <Nudger label="Bottom" value={comfy[0]} onDown={() => nudge(0, -1)} onUp={() => nudge(0, 1)} />
              <Nudger label="Top" value={comfy[1]} onDown={() => nudge(1, -1)} onUp={() => nudge(1, 1)} />
            </div>
          </div>
          <Keyboard full={full} comfortable={comfy} />
          <div class="hstack">
            <button class="btn primary" onClick={save}>
              Save range
            </button>
            <button class="btn" onClick={() => setStep('intro')}>
              Redo the test
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Nudger({ label, value, onDown, onUp }: { label: string; value: number; onDown: () => void; onUp: () => void }) {
  return (
    <div class="hstack" style={{ gap: '8px', justifyContent: 'space-between' }}>
      <span class="dim" style={{ fontSize: '14px', width: '56px' }}>
        {label}
      </span>
      <button class="icon-btn" style={{ width: '44px', height: '44px', borderRadius: '12px' }} aria-label={`${label} lower`} onClick={onDown}>
        −
      </button>
      <span class="mono" style={{ flex: 1, textAlign: 'center', fontSize: '18px' }}>
        {midiToName(value)}
      </span>
      <button class="icon-btn" style={{ width: '44px', height: '44px', borderRadius: '12px' }} aria-label={`${label} higher`} onClick={onUp}>
        +
      </button>
    </div>
  );
}

/** Animated bars: they dance while a voice is detected and rest otherwise. */
function Wave({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 320 80" style={{ width: '100%', maxWidth: '320px', height: '80px' }} aria-hidden="true">
      {Array.from({ length: 21 }, (_, i) => (
        <rect
          key={i}
          x={4 + i * 15}
          y="10"
          width="8"
          height="60"
          rx="4"
          fill={active ? '#7CF2B0' : '#2C3140'}
          style={{ transformOrigin: 'center', transformBox: 'fill-box', animation: active ? `breathe 1s ${(i * 0.07).toFixed(2)}s ease-in-out infinite` : 'none', transform: active ? undefined : 'scaleY(0.2)', transition: 'fill .2s' }}
        />
      ))}
    </svg>
  );
}
