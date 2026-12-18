import { useEffect, useState } from 'preact/hooks';
import { engine, type MicInfo } from '../audio/engine';
import { midiToName } from '../audio/music';
import { classify } from '../exercises/voice';
import { getData, update, useData, type Settings as S } from '../store';
import { Card, Choices, Level, useTick } from './bits';
import { Keyboard } from './Keyboard';
import { micError } from './Player';

export function Settings() {
  const data = useData();
  const s = data.settings;
  const [mics, setMics] = useState<MicInfo[]>([]);
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const set = <K extends keyof S>(k: K, v: S[K]) => update((d) => void (d.settings[k] = v));

  const startMic = async (deviceId?: string) => {
    setError('');
    try {
      const cur = getData().settings;
      await engine.start({ deviceId: deviceId ?? cur.deviceId, echoCancellation: cur.speakers });
      engine.tracker.sensitivity = cur.sensitivity;
      engine.tracker.a4 = cur.a4;
      setMics(await engine.listMics());
    } catch (e) {
      setError(micError(e as Error));
    }
  };

  useEffect(() => {
    void startMic();
  }, []);

  const testTone = () => {
    const { ctx, synth } = engine.output();
    synth.volume = s.guideVolume;
    const t = ctx.currentTime + 0.05;
    [0, 4, 7, 12].forEach((o, i) => synth.note(57 + o, t + i * 0.35, 0.4, { a4: s.a4 }));
  };

  return (
    <div class="page fade-in" style={{ maxWidth: '760px' }}>
      <div class="page-head">
        <h1>Settings</h1>
      </div>

      {error && <div class="notice warn">{error}</div>}

      <Card
        label="Your range"
        right={
          <a href="#/range" class="small">
            {data.range ? 'Retest or adjust' : 'Find my range'}
          </a>
        }
      >
        {data.range ? (
          <>
            <span class="big-num" style={{ fontSize: '28px' }}>
              {midiToName(data.range.low)} to {midiToName(data.range.high)}
            </span>
            <Keyboard from={Math.min(36, data.range.fullLow - 2)} to={Math.max(84, data.range.fullHigh + 2)} full={[data.range.fullLow, data.range.fullHigh]} comfortable={[data.range.low, data.range.high]} height={44} />
            <span class="dim small">
              Closest to {classify(data.range.low, data.range.high).name.toLowerCase()}. Measured {data.range.measuredAt}. Every exercise is moved into these notes.
            </span>
          </>
        ) : (
          <span class="dim small">Not measured yet. The range test takes about two minutes.</span>
        )}
      </Card>

      <Card label="Microphone">
        <div class="field">
          <label for="mic">Input</label>
          <select
            id="mic"
            value={engine.currentDeviceId()}
            onChange={async (e) => {
              const id = (e.target as HTMLSelectElement).value;
              set('deviceId', id);
              engine.stopMic();
              await startMic(id);
            }}
          >
            {mics.length === 0 && <option value="">No microphone available</option>}
            {mics.map((m) => (
              <option key={m.deviceId} value={m.deviceId}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <MicCheck />
        <div class="field">
          <label for="sens">Sensitivity: {s.sensitivity < 0.34 ? 'for a noisy room' : s.sensitivity > 0.66 ? 'for quiet singing' : 'normal'}</label>
          <input
            id="sens"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={s.sensitivity}
            onInput={(e) => {
              const v = Number((e.target as HTMLInputElement).value);
              set('sensitivity', v);
              engine.tracker.sensitivity = v;
            }}
          />
        </div>
      </Card>

      <Card label="Sound">
        <label class="toggle">
          <span>
            Singing without headphones
            <span class="hint">Turns on echo cancellation, plays each pattern before you sing instead of along with you, and keeps the piano quieter.</span>
          </span>
          <input
            type="checkbox"
            class="switch"
            checked={s.speakers}
            onChange={async (e) => {
              set('speakers', (e.target as HTMLInputElement).checked);
              engine.stopMic();
              await startMic();
            }}
          />
        </label>
        <label class="toggle">
          <span>Piano plays along while I sing</span>
          <input type="checkbox" class="switch" checked={s.guide} onChange={(e) => set('guide', (e.target as HTMLInputElement).checked)} />
        </label>
        <div class="field">
          <label for="vol">Piano volume</label>
          <div class="hstack" style={{ flexWrap: 'nowrap' }}>
            <input id="vol" type="range" min="0" max="1" step="0.05" value={s.guideVolume} onInput={(e) => set('guideVolume', Number((e.target as HTMLInputElement).value))} />
            <button class="btn small" onClick={testTone}>
              Play a test
            </button>
          </div>
        </div>
        <div class="field">
          <label for="a4">Reference tuning (A4)</label>
          <select id="a4" value={String(s.a4)} onChange={(e) => set('a4', Number((e.target as HTMLSelectElement).value))}>
            {[432, 436, 438, 440, 442, 444].map((f) => (
              <option key={f} value={f}>
                {f} Hz{f === 440 ? ' (standard)' : ''}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <Card label="Training">
        <div class="field">
          <span class="field-label">How close counts as in tune</span>
          <Choices
            label="How close counts as in tune"
            value={s.strictness}
            onChange={(v) => set('strictness', v)}
            options={[
              { v: 'easy' as const, label: 'Forgiving', hint: 'Within 50 cents, half a semitone' },
              { v: 'normal' as const, label: 'Standard', hint: 'Within 35 cents' },
              { v: 'strict' as const, label: 'Strict', hint: 'Within 25 cents' },
            ]}
          />
        </div>
        <div class="field">
          <span class="field-label">Daily routine</span>
          <Choices
            label="Daily routine"
            value={data.level}
            onChange={(v) =>
              update((d) => {
                d.level = v;
                d.plan = undefined;
              })
            }
            options={[
              { v: 1 as const, label: 'Beginner', hint: 'About 10 minutes' },
              { v: 2 as const, label: 'Intermediate', hint: 'About 15 minutes' },
              { v: 3 as const, label: 'Advanced', hint: 'About 20 minutes' },
            ]}
          />
        </div>
        <div class="field">
          <span class="field-label">Goal</span>
          <Choices
            label="Goal"
            value={data.goal}
            onChange={(v) =>
              update((d) => {
                d.goal = v;
                d.plan = undefined;
              })
            }
            options={[
              { v: 'balanced' as const, label: 'A bit of everything' },
              { v: 'pitch' as const, label: 'Sing more in tune' },
              { v: 'range' as const, label: 'Expand my range' },
            ]}
          />
        </div>
      </Card>

      <Card label="Looking after your voice">
        <p class="small" style={{ margin: 0, lineHeight: 1.6, color: 'var(--text-2)' }}>
          Nothing here should hurt. Stop if you feel pain or strain, sip water while you practise, and keep range work light. Rest when you are hoarse. See an ENT doctor if hoarseness lasts
          more than two weeks, you lose high notes, your voice suddenly sounds deeper, or talking takes effort.
        </p>
      </Card>

      <Card label="Your data">
        <p class="dim small" style={{ margin: 0 }}>
          Everything is stored in this browser only: {data.results.length} takes so far. Recordings are never saved.
        </p>
        <div class="hstack">
          {!confirmReset ? (
            <button class="btn small" onClick={() => setConfirmReset(true)}>
              Delete all data
            </button>
          ) : (
            <>
              <span class="small">Delete your range, history and settings? This cannot be undone.</span>
              <button
                class="btn small warn"
                onClick={() => {
                  localStorage.removeItem('vocal-gym');
                  location.hash = '#/';
                  location.reload();
                }}
              >
                Yes, delete everything
              </button>
              <button class="btn small" onClick={() => setConfirmReset(false)}>
                Keep it
              </button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

/** Live level and detected note. It refreshes on its own, so the rest of the page (and open menus) stay still. */
function MicCheck() {
  useTick(100);
  const last = engine.last;
  const voiced = engine.voicedNow();
  return (
    <div class="stack" style={{ gap: '6px' }}>
      <span class="dim small">Sing or speak to test. The bar should reach about the middle when you sing; if it turns coral, lower the gain on your interface.</span>
      <Level />
      <span class="small num" style={{ minHeight: '21px', color: voiced ? 'var(--gold)' : 'var(--dim)' }}>
        {engine.suspended ? 'Click anywhere to switch the microphone on.' : voiced ? `${midiToName(last!.midi)} · ${last!.freq.toFixed(1)} Hz · clarity ${(last!.confidence * 100).toFixed(0)}%` : 'No voice detected'}
      </span>
    </div>
  );
}
