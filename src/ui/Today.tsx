import { useEffect } from 'preact/hooks';
import { midiToName } from '../audio/music';
import { BY_ID } from '../exercises/library';
import { ROUTINES, buildPlan, estimateSeconds, forYou, levelSuggestion, routineFor, type RoutineKind } from '../exercises/plan';
import { classify } from '../exercises/voice';
import { streak, today, update, useData, type Data } from '../store';
import { CATEGORY_COLOR, CATEGORY_LABEL, Card, Icon, formatDuration } from './bits';
import { Keyboard } from './Keyboard';

export function ensurePlan(d: Data, kind?: RoutineKind): void {
  if (!kind && d.plan?.day === today()) return;
  const k = kind ?? routineFor(d.level);
  d.plan = { day: today(), kind: k, items: buildPlan(k, d.results, d.goal) };
}

export function Today() {
  const data = useData();
  useEffect(() => {
    if (data.plan?.day !== today()) update((d) => ensurePlan(d));
  }, []);

  if (!data.range) return <Welcome data={data} />;
  const plan = data.plan?.day === today() ? data.plan : null;
  if (!plan) return null;

  const doneToday = new Set(data.results.filter((r) => r.day === today()).map((r) => r.exerciseId));
  const items = plan.items.map((it, i) => ({ ...it, ex: BY_ID.get(it.id)!, i, done: doneToday.has(it.id) }));
  const nextIdx = items.findIndex((x) => !x.done);
  const total = items.reduce((a, x) => a + estimateSeconds(x.ex, x.reps), 0);
  const routine = ROUTINES[plan.kind as RoutineKind];
  const s = streak(data.results);
  const suggestion = levelSuggestion(data.results, data.level);
  const picks = forYou(data.results, data.level, plan.items.map((x) => x.id));
  const dayNum = new Set(data.results.map((r) => r.day)).size + (doneToday.size ? 0 : 1);
  const weekday = new Date().toLocaleDateString(undefined, { weekday: 'long' });

  const setKind = (k: RoutineKind) => update((d) => ensurePlan(d, k));

  return (
    <div class="row fade-in" style={{ gap: '32px' }}>
      <section class="main-col">
        <div class="stack">
          <span class="eyebrow">
            {weekday} · day {dayNum}
          </span>
          <h1>Today’s workout</h1>
          <p class="sub">
            {routine?.name ?? 'Routine'} · {items.length} exercises · about {Math.round(total / 60)} minutes · tuned to {midiToName(data.range.low)}–{midiToName(data.range.high)}
          </p>
        </div>

        {!data.headphonesTipSeen && (
          <div class="notice">
            <b>Tip:</b> wear headphones. The mic then hears only you, not the piano, and the feedback is far more accurate. No headphones? Turn on “Singing without headphones” in{' '}
            <a href="#/settings">Settings</a>.{' '}
            <button class="btn small" style={{ marginLeft: '6px', minHeight: '32px' }} onClick={() => update((d) => void (d.headphonesTipSeen = true))}>
              Got it
            </button>
          </div>
        )}
        {suggestion && (
          <div class="notice">
            {suggestion === 'up' ? 'You have been scoring 80+ consistently. Ready for the next level?' : 'This level looks tough at the moment. A gentler routine may help you progress.'}{' '}
            <button
              class="btn small"
              style={{ marginLeft: '6px', minHeight: '32px' }}
              onClick={() =>
                update((d) => {
                  d.level = Math.max(1, Math.min(3, d.level + (suggestion === 'up' ? 1 : -1))) as 1 | 2 | 3;
                  ensurePlan(d, routineFor(d.level));
                })
              }
            >
              {suggestion === 'up' ? 'Level up' : 'Go gentler'}
            </button>
          </div>
        )}

        <ol class="ex-list">
          {items.map((x) => (
            <li key={x.i}>
              <a class={`ex-item ${x.done ? 'done' : ''}`} href={`#/workout/${x.i}`}>
                <span class="n">{String(x.i + 1).padStart(2, '0')}</span>
                <span class="dot" style={{ background: CATEGORY_COLOR[x.ex.category] }} />
                <span class="body">
                  <span class="name">{x.ex.name}</span>
                  <span class="meta">
                    {CATEGORY_LABEL[x.ex.category]} · {x.ex.syllable}
                  </span>
                </span>
                <span class="right">{x.done ? <span class="check"><Icon name="check" size={18} /></span> : formatDuration(estimateSeconds(x.ex, x.reps))}</span>
              </a>
            </li>
          ))}
        </ol>

        <div class="hstack">
          {nextIdx >= 0 ? (
            <a class="btn primary" href={`#/workout/${nextIdx}`}>
              <Icon name="play" size={16} /> {nextIdx === 0 ? 'Start workout' : 'Continue workout'}
            </a>
          ) : (
            <span class="chip" style={{ color: 'var(--good)' }}>
              <Icon name="check" size={16} /> Workout complete. See you tomorrow!
            </span>
          )}
          {plan.kind !== 'quick' && (
            <button class="btn" onClick={() => setKind('quick')}>
              Short on time (5 min)
            </button>
          )}
          {plan.kind !== 'light' && (
            <button class="btn" onClick={() => setKind('light')}>
              Voice feels tired
            </button>
          )}
          {(plan.kind === 'quick' || plan.kind === 'light') && (
            <button class="btn" onClick={() => setKind(routineFor(data.level))}>
              Full routine
            </button>
          )}
        </div>
        {plan.kind === 'light' && <p class="dim" style={{ fontSize: '13px', margin: 0 }}>Soft sounds only today. If hoarseness lasts more than two weeks, see an ENT doctor.</p>}
      </section>

      <aside class="side-col">
        <Card label="Streak">
          <div class="hstack" style={{ justifyContent: 'space-between' }}>
            <span class="big-num">
              {s} <span class="muted" style={{ fontSize: '14px', fontWeight: 400 }}>{s === 1 ? 'day' : 'days'}</span>
            </span>
          </div>
          <WeekDots data={data} />
        </Card>
        <Card label="Your range" right={<a href="#/range" style={{ fontSize: '13px' }}>Retest</a>}>
          <span class="mono" style={{ fontSize: '24px', fontWeight: 600 }}>
            {midiToName(data.range.low)} <span class="dim">—</span> {midiToName(data.range.high)}
          </span>
          <Keyboard from={Math.min(36, data.range.fullLow - 2)} to={Math.max(84, data.range.fullHigh + 2)} full={[data.range.fullLow, data.range.fullHigh]} comfortable={[data.range.low, data.range.high]} height={44} />
          <span class="dim" style={{ fontSize: '13px' }}>Closest to {classify(data.range.low, data.range.high).name.toLowerCase()} · measured {data.range.measuredAt}</span>
        </Card>
        {picks.length > 0 && (
          <Card label="For you">
            <div class="stack" style={{ gap: '6px' }}>
              {picks.map((e) => (
                <a key={e.id} class="ex-item" href={`#/play/${e.id}`} style={{ padding: '10px 12px' }}>
                  <span class="dot" style={{ background: CATEGORY_COLOR[e.category] }} />
                  <span class="body">
                    <span class="name" style={{ fontSize: '14px' }}>
                      {e.name}
                    </span>
                    <span class="meta">{CATEGORY_LABEL[e.category]}</span>
                  </span>
                </a>
              ))}
            </div>
          </Card>
        )}
      </aside>
    </div>
  );
}

function WeekDots({ data }: { data: Data }) {
  const days = new Set(data.results.map((r) => r.day));
  const now = new Date();
  const cells = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (6 - i));
    return { key: today(d), label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), on: days.has(today(d)), isToday: i === 6 };
  });
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '6px' }}>
      {cells.map((c) => (
        <div key={c.key} class="stack" style={{ alignItems: 'center', gap: '6px' }} title={c.key}>
          <span style={{ width: '100%', aspectRatio: '1', borderRadius: '8px', background: c.on ? 'var(--good)' : 'var(--line)', outline: c.isToday ? '1px solid var(--line-2)' : 'none', outlineOffset: '2px', transition: 'background .4s' }} />
          <span style={{ fontSize: '11px', color: 'var(--faint)' }}>{c.label}</span>
        </div>
      ))}
    </div>
  );
}

function Welcome({ data }: { data: Data }) {
  const levels: { v: 1 | 2 | 3; name: string; text: string }[] = [
    { v: 1, name: 'New to singing', text: '10 minutes of gentle warm-ups, pitch matching and simple scales.' },
    { v: 2, name: 'Some experience', text: '15 minutes with wider scales, intervals and gentle range work.' },
    { v: 3, name: 'Experienced', text: '20 minutes with agility, bridging and range-edge exercises.' },
  ];
  const goals: { v: Data['goal']; name: string }[] = [
    { v: 'balanced', name: 'All-round' },
    { v: 'pitch', name: 'Sing more in tune' },
    { v: 'range', name: 'Expand my range' },
  ];
  return (
    <div class="stack fade-in" style={{ gap: '28px', maxWidth: '820px' }}>
      <div class="stack" style={{ gap: '12px' }}>
        <span class="eyebrow">Welcome</span>
        <h1>Your daily vocal workout</h1>
        <p class="sub">
          Vocal Gym listens through your microphone and shows, note by note, whether you are in tune. Practise a little every day: warm-ups, scales, intervals and gentle range work, all
          transposed to your voice. Everything stays on this computer.
        </p>
      </div>
      <div class="card">
        <span class="card-label">1 · Where are you starting?</span>
        <div class="grid">
          {levels.map((l) => (
            <button
              key={l.v}
              class="card"
              style={{ textAlign: 'left', cursor: 'pointer', borderColor: data.level === l.v ? 'var(--good)' : 'var(--line)', background: data.level === l.v ? '#17241e' : 'var(--panel-2)' }}
              onClick={() => update((d) => void (d.level = l.v))}
              aria-pressed={data.level === l.v}
            >
              <span style={{ fontWeight: 600 }}>{l.name}</span>
              <span class="dim" style={{ fontSize: '14px', lineHeight: 1.5 }}>
                {l.text}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div class="card">
        <span class="card-label">2 · What matters most?</span>
        <div class="filters">
          {goals.map((g) => (
            <button key={g.v} class={data.goal === g.v ? 'on' : ''} onClick={() => update((d) => void (d.goal = g.v))}>
              {g.name}
            </button>
          ))}
        </div>
      </div>
      <div class="card">
        <span class="card-label">3 · Find your range</span>
        <p class="sub" style={{ fontSize: '15px' }}>
          A two-minute test so every exercise fits your voice. Plug in headphones if you have them.
        </p>
        <div>
          <a class="btn primary" href="#/range">
            <Icon name="mic" size={18} /> Start the range test
          </a>
        </div>
      </div>
    </div>
  );
}
