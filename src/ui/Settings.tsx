import { useEffect, useState } from 'preact/hooks';
import { engine, type MicInfo } from '../audio/engine';
import { midiToName } from '../audio/music';
import { getData, update, useData, type Settings as S } from '../store';
import { Card, LevelMeter } from './bits';
import { micError } from './Player';

export function Settings() {
  const data = useData();
  const s = data.settings;
  const [mics, setMics] = useState<MicInfo[]>([]);
  const [error, setError] = useState('');
  const [, setTick] = useState(0);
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
    startMic();
    let raf = 0;
    const loop = () => {
      setTick((n) => (n + 1) % 1e6);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const last = engine.last;
  const voiced = last?.voiced && engine.ctx && engine.ctx.currentTime - last.t < 0.15;
  const currentId = engine.currentDeviceId();

  const testTone = () => {
    if (!engine.ctx || !engine.synth) return;
    engine.synth.volume = s.guideVolume;
    const t = engine.ctx.currentTime + 0.05;
    [0, 4, 7, 12].forEach((o, i) => engine.synth!.note(57 + o, t + i * 0.35, 0.4, { a4: s.a4 }));
  };

  return (
    <div class="stack fade-in" style={{ gap: '24px', maxWidth: '820px' }}>
      <div class="stack">
        <span class="eyebrow">Settings</span>
        <h1>Settings</h1>
      </div>

      {error && <div class="notice warn">{error}</div>}

      <Card label="Microphone">
        <div class="field">
          <label for="mic">Input device</label>
          <select
            id="mic"
            value={currentId}
            onChange={async (e) => {
              const id = (e.target as HTMLSelectElement).value;
              set('deviceId', id);
              engine.stopMic();
              await startMic(id);
            }}
          >
            {mics.map((m) => (
              <option key={m.deviceId} value={m.deviceId}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        {engine.suspended && (
          <div>
            <button class="btn small" onClick={() => engine.resume()}>
              Activate microphone
            </button>
          </div>
        )}
        <div class="stack" style={{ gap: '6px' }}>
          <span class="dim" style={{ fontSize: '13px' }}>
            Sing or speak to test. Level should reach the middle when you sing; it turns orange if it is too loud (lower the gain on your interface).
          </span>
          <LevelMeter level={last?.rms ?? 0} />
          <span class="mono" style={{ fontSize: '14px', minHeight: '20px' }}>
            {voiced ? `${midiToName(last!.midi)} · ${last!.freq.toFixed(1)} Hz · clarity ${(last!.confidence * 100).toFixed(0)}%` : 'No voice detected'}
          </span>
        </div>
        <div class="field">
          <label for="sens">Sensitivity: {s.sensitivity < 0.34 ? 'noisy room' : s.sensitivity > 0.66 ? 'quiet singing' : 'normal'}</label>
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

      <Card label="Playback">
        <label class="toggle">
          <span>
            Singing without headphones
            <br />
            <span class="dim" style={{ fontSize: '13px' }}>
              Turns on echo cancellation, plays the pattern before you sing instead of with you, and keeps the piano quiet.
            </span>
          </span>
          <input
            type="checkbox"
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
          <input type="checkbox" checked={s.guide} onChange={(e) => set('guide', (e.target as HTMLInputElement).checked)} />
        </label>
        <div class="field">
          <label for="vol">Piano volume</label>
          <div class="hstack" style={{ flexWrap: 'nowrap' }}>
            <input id="vol" type="range" min="0" max="1" step="0.05" value={s.guideVolume} onInput={(e) => set('guideVolume', Number((e.target as HTMLInputElement).value))} />
            <button class="btn small" onClick={testTone}>
              Test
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
          <label>How strict is “in tune”?</label>
          <div class="filters">
            {(
              [
                ['easy', 'Beginner · ±50¢'],
                ['normal', 'Intermediate · ±35¢'],
                ['strict', 'Advanced · ±25¢'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} class={s.strictness === v ? 'on' : ''} onClick={() => set('strictness', v)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div class="field">
          <label>Level (sets the daily routine)</label>
          <div class="filters">
            {(
              [
                [1, 'Beginner · 10 min'],
                [2, 'Intermediate · 15 min'],
                [3, 'Advanced · 20 min'],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                class={data.level === v ? 'on' : ''}
                onClick={() =>
                  update((d) => {
                    d.level = v;
                    d.plan = undefined;
                  })
                }
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div class="field">
          <label>Goal</label>
          <div class="filters">
            {(
              [
                ['balanced', 'All-round'],
                ['pitch', 'Sing more in tune'],
                ['range', 'Expand my range'],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                class={data.goal === v ? 'on' : ''}
                onClick={() =>
                  update((d) => {
                    d.goal = v;
                    d.plan = undefined;
                  })
                }
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card label="Voice health">
        <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.6, color: 'var(--text-2)' }}>
          Nothing here should hurt. Stop if you feel pain or strain, sip water during practice, and keep range work light. Rest when you are hoarse. See an ENT doctor if hoarseness lasts more than
          two weeks, you lose high notes, your voice suddenly sounds deeper, or talking takes effort.
        </p>
      </Card>

      <Card label="Data">
        <p class="dim" style={{ margin: 0, fontSize: '14px' }}>
          Everything is stored in this browser only. {data.results.length} results saved.
        </p>
        <div class="hstack">
          {!confirmReset ? (
            <button class="btn small" onClick={() => setConfirmReset(true)}>
              Reset all data
            </button>
          ) : (
            <>
              <span style={{ fontSize: '14px' }}>Delete range, history and settings?</span>
              <button
                class="btn small"
                style={{ color: 'var(--warn)', borderColor: '#5a4326' }}
                onClick={() => {
                  localStorage.removeItem('vocal-gym');
                  location.hash = '#/';
                  location.reload();
                }}
              >
                Yes, delete
              </button>
              <button class="btn small" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
