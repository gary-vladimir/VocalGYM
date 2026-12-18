import { useEffect } from 'preact/hooks';
import { midiToName } from '../audio/music';
import { dayRecap, insight } from '../exercises/insights';
import { BY_ID } from '../exercises/library';
import { ROUTINES, buildPlan, estimateSeconds, forYou, levelSuggestion, routineFor, type RoutineKind } from '../exercises/plan';
import { classify } from '../exercises/voice';
import { streak, today, update, useData, type Data } from '../store';
import { CATEGORY_COLOR, CATEGORY_LABEL, Card, Choices, Icon, Ring, Segmented, formatDuration, roughMinutes } from './bits';
import { Keyboard } from './Keyboard';

const PLAN_VERSION = 2;

/** True when today's set exists and is current. */
export function planIsFresh(d: Data): boolean {
  return d.plan?.day === today() && d.plan.v === PLAN_VERSION;
}

export function ensurePlan(d: Data, kind?: RoutineKind): void {
  if (!kind && planIsFresh(d)) return;
  // A set made today by an older version keeps its kind (full, short or tired voice) when it is rebuilt.
  const sameDay = d.plan?.day === today() && d.plan.kind in ROUTINES ? (d.plan.kind as RoutineKind) : undefined;
  const k = kind ?? sameDay ?? routineFor(d.level);
  d.plan = { day: today(), kind: k, items: buildPlan(k, d.results, d.goal, { range: d.range }), v: PLAN_VERSION };
}

export function Today() {
  const data = useData();
  useEffect(() => {
    if (data.range && !planIsFresh(data)) update((d) => ensurePlan(d));
  }, [data.range]);

  if (!data.range) return <Welcome data={data} />;
  const plan = data.plan?.day === today() ? data.plan : null;
  if (!plan) return null;

  // The latest score today for each exercise in the set.
  const scoreToday = new Map<string, number>();
  for (const r of data.results) if (r.day === today()) scoreToday.set(r.exerciseId, r.score);
  const items = plan.items.map((it, i) => ({ ...it, ex: BY_ID.get(it.id)!, i, done: scoreToday.has(it.id), score: scoreToday.get(it.id) })).filter((x) => x.ex);
  const nextIdx = items.findIndex((x) => !x.done);
  const next = nextIdx >= 0 ? items[nextIdx] : null;
  const doneCount = items.filter((x) => x.done).length;
  const left = items.filter((x) => !x.done).reduce((a, x) => a + estimateSeconds(x.ex, x.reps), 0);
  const total = items.reduce((a, x) => a + estimateSeconds(x.ex, x.reps), 0);
  const routine = ROUTINES[plan.kind as RoutineKind];
  const s = streak(data.results);
  const suggestion = levelSuggestion(data.results, data.level);
  const picks = forYou(data.results, data.level, plan.items.map((x) => x.id));
  const practised = new Set(data.results.map((r) => r.day));
  const dayNum = practised.size + (practised.has(today()) ? 0 : 1);
  const weekday = new Date().toLocaleDateString(undefined, { weekday: 'long' });
  const kindNow: 'full' | 'quick' | 'light' = plan.kind === 'quick' || plan.kind === 'light' ? plan.kind : 'full';
  const note = insight(data.results, CATEGORY_LABEL);
  const recap = dayRecap(data.results, today());

  return (
    <div class="row fade-in">
      <section class="main-col">
        <div class="page-head">
          <span class="kicker">
            {weekday}, day {dayNum} of practice
          </span>
          <h1>Today’s workout</h1>
          <p class="sub">
            {routine?.name ?? 'Routine'}: {items.length} exercises, {roughMinutes(total)}, in your range {midiToName(data.range.low)} to {midiToName(data.range.high)}.
          </p>
        </div>

        <div class="card hero">
          <div class="hero-top">
            <Ring value={items.length ? doneCount / items.length : 0} label={`${doneCount} of ${items.length} exercises done`}>
              {doneCount}/{items.length}
            </Ring>
            <div class="stack" style={{ gap: '3px', minWidth: 0, flex: 1 }}>
              <span class="card-label">{next ? (doneCount === 0 ? 'First up' : 'Up next') : 'All done for today'}</span>
              <span class="hero-name">{next ? next.ex.name : 'Workout complete'}</span>
              <span class="hero-meta num">
                {next ? (
                  <>
                    <span class="dot" style={{ background: CATEGORY_COLOR[next.ex.category] }} />
                    {CATEGORY_LABEL[next.ex.category]}, {roughMinutes(left)} left
                  </>
                ) : (
                  <>
                    {recap.avg !== null ? `Average score ${Math.round(recap.avg)}` : 'Nicely done'}
                    {recap.secs > 0 ? `, ${formatDuration(recap.secs)} of singing` : ''}
                  </>
                )}
              </span>
            </div>
          </div>
          {next ? (
            <a class="btn primary" href={`#/workout/${nextIdx}`}>
              <Icon name="play" size={16} /> {doneCount === 0 ? 'Start workout' : 'Continue'}
            </a>
          ) : (
            <a class="btn" href="#/recap">
              See today’s recap
            </a>
          )}
        </div>

        {!data.headphonesTipSeen && (
          <div class="notice">
            <span>
              Wear headphones if you can. The microphone then hears only you, not the piano, and the feedback is far more accurate. No headphones? Turn on “Singing without headphones” in{' '}
              <a href="#/settings">Settings</a>.
            </span>
            <button class="btn small" onClick={() => update((d) => void (d.headphonesTipSeen = true))}>
              Got it
            </button>
          </div>
        )}
        {suggestion && (
          <div class="notice">
            <span>{suggestion === 'up' ? 'You have been scoring 80 or more for a while. Ready for the next level?' : 'This level looks tough at the moment. A gentler routine may get you further.'}</span>
            <button
              class="btn small"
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

        <div class="stack" style={{ gap: '10px' }}>
          <Segmented
            label="How much today"
            value={kindNow}
            options={[
              { v: 'full', label: 'Full routine' },
              { v: 'quick', label: 'Short, 5 min' },
              { v: 'light', label: 'Tired voice' },
            ]}
            onChange={(v) => v !== kindNow && update((d) => ensurePlan(d, v === 'full' ? routineFor(d.level) : v))}
          />
          {plan.kind === 'light' && (
            <p class="dim small" style={{ margin: 0 }}>
              Soft sounds only today. If hoarseness lasts more than two weeks, see an ENT doctor.
            </p>
          )}
        </div>

        <ol class="setlist">
          {items.map((x) => (
            <li key={x.i}>
              <a class={`set-item${x.done ? ' done' : ''}${x.i === nextIdx ? ' next' : ''}`} href={`#/workout/${x.i}`}>
                <span class="n">{x.i + 1}</span>
                <span class="dot" style={{ background: CATEGORY_COLOR[x.ex.category] }} />
                <span class="body">
                  <span class="name">{x.ex.name}</span>
                  <span class="meta">
                    {x.ex.category === 'songs' ? 'Today’s melody' : CATEGORY_LABEL[x.ex.category]}, on “{x.ex.syllable}”
                  </span>
                </span>
                <span class="right">{x.done ? <span class={x.score! >= 60 ? 'lit-score' : 'lit-score low'}>{x.score}</span> : formatDuration(estimateSeconds(x.ex, x.reps))}</span>
              </a>
            </li>
          ))}
        </ol>
      </section>

      <aside class="side-col">
        <Card label="Streak">
          <span class="big-num">
            {s}
            <span class="unit">{s === 1 ? 'day in a row' : 'days in a row'}</span>
          </span>
          <WeekDots days={practised} />
        </Card>
        <Card
          label="Your range"
          right={
            <a href="#/range" class="small">
              Retest
            </a>
          }
        >
          <span class="big-num" style={{ fontSize: '28px' }}>
            {midiToName(data.range.low)} to {midiToName(data.range.high)}
          </span>
          <Keyboard from={Math.min(36, data.range.fullLow - 2)} to={Math.max(84, data.range.fullHigh + 2)} full={[data.range.fullLow, data.range.fullHigh]} comfortable={[data.range.low, data.range.high]} height={40} />
          <span class="dim small">
            Closest to {classify(data.range.low, data.range.high).name.toLowerCase()}. Measured {data.range.measuredAt}.
          </span>
        </Card>
        {(note || picks.length > 0) && (
          <Card label="Worth a few extra minutes">
            {note && (
              <p class="small" style={{ margin: 0, color: 'var(--text-2)' }}>
                {note}
              </p>
            )}
            {picks.length > 0 && (
              <ul class="setlist" style={{ background: 'var(--bg-2)' }}>
                {picks.map((e) => (
                  <li key={e.id}>
                    <a class="set-item compact" href={`#/play/${e.id}`}>
                      <span class="dot" style={{ background: CATEGORY_COLOR[e.category] }} />
                      <span class="body">
                        <span class="name">{e.name}</span>
                        <span class="meta">{CATEGORY_LABEL[e.category]}</span>
                      </span>
                      <span class="right">{formatDuration(estimateSeconds(e))}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </aside>
    </div>
  );
}

/** The last seven days; a lit bar for each day with practice. */
export function WeekDots({ days }: { days: Set<string> }) {
  const now = new Date();
  const cells = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (6 - i));
    return { key: today(d), label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), on: days.has(today(d)), isToday: i === 6 };
  });
  return (
    <div class="weekdots" role="img" aria-label={`Practised on ${cells.filter((c) => c.on).length} of the last 7 days`}>
      {cells.map((c) => (
        <div key={c.key} class={c.isToday ? 'today' : ''} title={c.key}>
          <i class={c.on ? 'on' : ''} />
          {c.label}
        </div>
      ))}
    </div>
  );
}

function Welcome({ data }: { data: Data }) {
  return (
    <div class="page fade-in" style={{ maxWidth: '780px' }}>
      <div class="page-head">
        <h1>A daily workout for your voice</h1>
        <p class="sub">
          Vocal Gym listens through your microphone and lights each note up when you are on it. A few minutes a day of warm-ups, scales, intervals and gentle range work, all moved into the
          notes your voice can reach. Nothing leaves this computer.
        </p>
      </div>
      <div class="card">
        <span class="card-label">1. Where are you starting?</span>
        <Choices
          label="Experience"
          value={data.level}
          onChange={(v) => update((d) => void (d.level = v))}
          options={[
            { v: 1 as const, label: 'New to singing', hint: '10 minutes of gentle warm-ups, pitch matching and simple scales.' },
            { v: 2 as const, label: 'Some experience', hint: '15 minutes with wider scales, intervals and gentle range work.' },
            { v: 3 as const, label: 'Experienced', hint: '20 minutes with agility, bridging and range-edge exercises.' },
          ]}
        />
      </div>
      <div class="card">
        <span class="card-label">2. What matters most?</span>
        <Choices
          label="Goal"
          value={data.goal}
          onChange={(v) => update((d) => void (d.goal = v))}
          options={[
            { v: 'balanced' as const, label: 'A bit of everything' },
            { v: 'pitch' as const, label: 'Sing more in tune' },
            { v: 'range' as const, label: 'Expand my range' },
          ]}
        />
      </div>
      <div class="card">
        <span class="card-label">3. Find your range</span>
        <p class="sub" style={{ fontSize: '15.5px' }}>
          A two-minute test so every exercise fits your voice. Plug in headphones if you have them.
        </p>
        <div>
          <a class="btn primary block-m" href="#/range">
            <Icon name="mic" size={18} /> Find my range
          </a>
        </div>
      </div>
    </div>
  );
}
