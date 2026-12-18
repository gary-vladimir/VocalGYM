import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import { midiToFreq, midiToName } from '../audio/music';
import { RangeStepper, VOICE_TYPES, classify, comfortableFrom } from '../exercises/voice';
import { getData, today, update } from '../store';
import { Icon, Level, LiveBars, useTick } from './bits';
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
  const [speak, setSpeak] = useState<number | null>(null);
  const [full, setFull] = useState<[number, number] | null>(existing ? [existing.fullLow, existing.fullHigh] : null);
  const [comfy, setComfy] = useState<[number, number] | null>(existing ? [existing.low, existing.high] : null);
  const [lowFound, setLowFound] = useState<number | undefined>();
  const st = useRef<{ stepper: RangeStepper | null; listenFrom: number; listenUntil: number; speech: number[]; speakStart: number; timer: number }>({
    stepper: null,
    listenFrom: Infinity,
    listenUntil: 0,
    speech: [],
    speakStart: 0,
    timer: 0,
  });

  // The live readout refreshes 20 times a second: plenty for a note name, and far lighter than every frame.
  useTick(step === 'speak' || step === 'low' || step === 'high' ? 50 : 100000);

  useEffect(
    () => () => {
      clearTimeout(st.current.timer);
      engine.synth?.stopAll();
    },
    [],
  );

  const ensureMic = async () => {
    try {
      await engine.start({ deviceId: settings.deviceId, echoCancellation: settings.speakers });
      engine.tracker.a4 = settings.a4;
      engine.tracker.sensitivity = settings.sensitivity;
      engine.output().synth.volume = settings.guideVolume;
      return true;
    } catch (e) {
      setError(micError(e as Error));
      return false;
    }
  };

  const playTone = (midi: number) => {
    const { ctx, synth } = engine.output();
    const when = ctx.currentTime + 0.05;
    synth.note(midi, when, TONE_SECONDS, { timbre: 'piano', a4: settings.a4 });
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
    st.current.listenFrom = Infinity;
    setStep(side);
    clearTimeout(st.current.timer);
    st.current.timer = window.setTimeout(() => playTone(startNote), 400);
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
      // Today's set was built for the old range; build it again.
      d.plan = undefined;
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
  const voiced = engine.voicedNow();
  const stepper = st.current.stepper;
  const listening = !!engine.ctx && engine.ctx.currentTime >= st.current.listenFrom;
  const live = step === 'speak' || step === 'low' || step === 'high';
  const onIt = voiced && !!stepper && step !== 'speak' && Math.abs(s!.midi - stepper.note) <= 0.5;
  const stepNo = step === 'speak' ? 1 : step === 'low' ? 2 : step === 'high' ? 3 : 0;

  return (
    <div class="page fade-in" style={{ maxWidth: '900px', margin: '0 auto', width: '100%' }}>
      <div class="page-head">
        {stepNo > 0 && <span class="kicker">Step {stepNo} of 3</span>}
        <h1 class="h1-sm">
          {step === 'intro' && 'Find your comfortable range'}
          {step === 'speak' && 'Talk for a moment'}
          {step === 'low' && 'How low can you go, comfortably?'}
          {step === 'high' && 'And how high?'}
          {step === 'result' && 'Your range'}
        </h1>
        <p class="sub">
          {step === 'intro' && 'About two minutes. You hear a note, sing it back on “ah” and hold it for a second. The notes step lower, then higher. Stay comfortable: this measures easy singing, not extremes.'}
          {step === 'speak' && 'Say “uh-huh”, then count from one to five in your normal speaking voice. That gives the test its starting note.'}
          {step === 'low' && 'Listen to the note, then sing it on a relaxed “ah” and hold it. Each pass steps one semitone lower. When it turns croaky or breathy, stop there.'}
          {step === 'high' && 'The same, going up. Light head voice or falsetto is fine at the top; do not strain. Stop as soon as it no longer feels easy.'}
          {step === 'result' && 'Exercises stay inside the bright keys. Nudge the edges if it feels too high or too low; you can retest any time.'}
        </p>
      </div>

      {error && <div class="notice warn">{error}</div>}

      {step === 'intro' && (
        <>
          <div class="hstack">
            <button class="btn primary block-m" onClick={start}>
              <Icon name="mic" size={18} /> Start the test
            </button>
            {existing && (
              <button class="btn block-m" onClick={() => setStep('result')}>
                Adjust my current range
              </button>
            )}
          </div>
          <div class="card">
            <span class="card-label">Or pick the voice type closest to yours</span>
            <div class="filters">
              {VOICE_TYPES.map((v) => (
                <button key={v.name} onClick={() => pickType(v.name)}>
                  {v.name}, {midiToName(v.comfortable[0])} to {midiToName(v.comfortable[1])}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {live && (
        <>
          <div class="card range-stage">
            <div style={{ width: '100%', maxWidth: '340px' }}>
              <LiveBars />
            </div>
            <span class={onIt ? 'range-note lit' : 'range-note'}>{voiced ? midiToName(s!.midi) : '–'}</span>
            <span class="muted num" style={{ minHeight: '24px' }}>
              {step === 'speak' ? (voiced ? `${s!.freq.toFixed(0)} Hz` : 'Listening…') : !stepper ? '' : !listening ? 'Listen…' : (
                <>
                  Your turn: sing <b style={{ color: 'var(--gold)' }}>{midiToName(stepper.note)}</b> <span class="dim">({midiToFreq(stepper.note, settings.a4).toFixed(0)} Hz)</span>
                </>
              )}
            </span>
            {stepper && step !== 'speak' && (
              <div style={{ width: '100%', maxWidth: '340px' }} title="Hold the note until the bar fills">
                <div class="bar" style={{ height: '8px' }}>
                  <div style={{ width: `${Math.min(100, (stepper.held / stepper.holdNeeded) * 100)}%`, transition: 'none' }} />
                </div>
              </div>
            )}
            <div class="hstack" style={{ justifyContent: 'center', marginTop: '6px' }}>
              {step === 'speak' && (
                <button class="btn" onClick={skipSpeak}>
                  Skip this step
                </button>
              )}
              {(step === 'low' || step === 'high') && (
                <>
                  <button class="btn primary" onClick={finishSide}>
                    That is my {step === 'low' ? 'lowest' : 'highest'}
                  </button>
                  <button class="btn" onClick={() => stepper && playTone(stepper.note)}>
                    Play the note again
                  </button>
                </>
              )}
            </div>
          </div>
          <div class="grid-3">
            <div class="card stat">
              <span class="card-label">Speaking note</span>
              <span class="big-num">{speak !== null ? midiToName(speak) : '…'}</span>
            </div>
            <div class="card stat">
              <span class="card-label">Lowest</span>
              <span class="big-num">{step === 'low' ? (stepper?.best !== undefined ? midiToName(stepper.best) : '…') : lowFound !== undefined ? midiToName(lowFound) : '—'}</span>
            </div>
            <div class="card stat">
              <span class="card-label">Highest</span>
              <span class="big-num">{step === 'high' && stepper?.best !== undefined ? midiToName(stepper.best) : '—'}</span>
            </div>
          </div>
          <Keyboard marks={stepper?.passed ?? []} current={step !== 'speak' ? stepper?.note : undefined} full={step === 'high' && lowFound !== undefined ? [lowFound, lowFound] : undefined} />
        </>
      )}

      {step === 'result' && full && comfy && (
        <>
          <div class="grid-3">
            <div class="card">
              <span class="card-label">Comfortable</span>
              <span class="big-num">
                {midiToName(comfy[0])} to {midiToName(comfy[1])}
              </span>
              <span class="dim small">Closest voice type: {classify(comfy[0], comfy[1]).name.toLowerCase()}</span>
            </div>
            <div class="card">
              <span class="card-label">Full range found</span>
              <span class="big-num">
                {midiToName(full[0])} to {midiToName(full[1])}
              </span>
              <span class="dim small">{full[1] - full[0]} semitones</span>
            </div>
            <div class="card">
              <span class="card-label">Adjust by hand</span>
              <Nudger label="Bottom" value={comfy[0]} onDown={() => nudge(0, -1)} onUp={() => nudge(0, 1)} />
              <Nudger label="Top" value={comfy[1]} onDown={() => nudge(1, -1)} onUp={() => nudge(1, 1)} />
            </div>
          </div>
          <Keyboard from={Math.min(36, full[0] - 2)} to={Math.max(84, full[1] + 2)} full={full} comfortable={comfy} />
          <div class="hstack dock">
            <button class="btn primary" onClick={save}>
              Save range
            </button>
            <button class="btn" onClick={() => setStep('intro')}>
              Redo the test
            </button>
          </div>
        </>
      )}

      {live && (
        <div style={{ maxWidth: '340px' }}>
          <span class="dim tiny">Input level</span>
          <Level />
        </div>
      )}
    </div>
  );
}

function Nudger({ label, value, onDown, onUp }: { label: string; value: number; onDown: () => void; onUp: () => void }) {
  return (
    <div class="nudger">
      <span class="dim small" style={{ width: '56px' }}>
        {label}
      </span>
      <button class="icon-btn" aria-label={`${label} lower`} onClick={onDown}>
        −
      </button>
      <span class="val">{midiToName(value)}</span>
      <button class="icon-btn" aria-label={`${label} higher`} onClick={onUp}>
        +
      </button>
    </div>
  );
}
