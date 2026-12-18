import { dayRecap } from '../exercises/insights';
import { BY_ID } from '../exercises/library';
import { streak, today, useData } from '../store';
import { CATEGORY_COLOR, CATEGORY_LABEL, Card, formatDuration } from './bits';
import { WeekDots } from './Today';

/** The end of a session: what was sung today, how it went, and how it compares with last time. */
export function Recap() {
  const data = useData();
  const day = today();
  const recap = dayRecap(data.results, day);
  const plan = data.plan?.day === day ? data.plan : null;
  const planned = plan?.items.length ?? 0;
  const doneOfPlan = plan ? plan.items.filter((it) => recap.takes.some((t) => t.result.exerciseId === it.id)).length : 0;
  const complete = planned > 0 && doneOfPlan === planned;
  const s = streak(data.results);
  const practised = new Set(data.results.map((r) => r.day));
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  if (!recap.count) {
    return (
      <div class="page fade-in">
        <div class="page-head">
          <h1>Nothing sung yet today</h1>
          <p class="sub">Finish an exercise and today’s recap fills in here.</p>
        </div>
        <div>
          <a class="btn primary" href="#/">
            Go to today’s workout
          </a>
        </div>
      </div>
    );
  }

  const ups = recap.takes.filter((t) => t.prev !== null && t.result.score > t.prev).length;
  const compared = recap.takes.filter((t) => t.prev !== null).length;
  const best = recap.best ? BY_ID.get(recap.best.exerciseId) : undefined;

  return (
    <div class="page fade-in" style={{ maxWidth: '860px' }}>
      <div class="page-head">
        <span class="kicker">{date}</span>
        <h1>{complete ? 'Workout complete' : 'Today so far'}</h1>
        <p class="sub">
          {complete ? 'That is the whole set.' : `${doneOfPlan} of ${planned} exercises in today’s set are done.`}{' '}
          {compared > 0 && (ups > compared / 2 ? `${ups} of ${compared} exercises went better than last time.` : ups > 0 ? `${ups} of ${compared} exercises beat last time.` : '')}
        </p>
      </div>

      <div class="grid-3">
        <div class="card stat">
          <span class="card-label">Average score</span>
          <span class="big-num">{recap.avg !== null ? Math.round(recap.avg) : '—'}</span>
        </div>
        <div class="card stat">
          <span class="card-label">Time singing</span>
          <span class="big-num">{recap.secs > 0 ? formatDuration(recap.secs) : '—'}</span>
        </div>
        <div class="card stat">
          <span class="card-label">Streak</span>
          <span class="big-num">
            {s}
            <span class="unit">{s === 1 ? 'day' : 'days'}</span>
          </span>
        </div>
      </div>

      <Card label="This week">
        <WeekDots days={practised} />
      </Card>

      <Card label={best && recap.best ? `Best take today: ${best.name}, ${recap.best.score}` : 'Today’s takes'}>
        <ul class="recent">
          {recap.takes.map(({ result: r, prev }) => {
            const ex = BY_ID.get(r.exerciseId);
            const d = prev === null ? null : r.score - prev;
            return (
              <li key={r.at}>
                <span class="hstack" style={{ gap: '12px', minWidth: 0, flexWrap: 'nowrap' }}>
                  <span class="dot" style={{ background: ex ? CATEGORY_COLOR[ex.category] : 'var(--line-2)' }} />
                  <span class="stack" style={{ gap: 0, minWidth: 0 }}>
                    <span class="name">{ex?.name ?? r.exerciseId}</span>
                    <span class="dim tiny">{ex ? CATEGORY_LABEL[ex.category] : ''}</span>
                  </span>
                </span>
                <span class="hstack" style={{ gap: '12px', flexWrap: 'nowrap' }}>
                  <span class={d !== null && d > 0 ? 'delta up' : 'delta'}>{d === null ? 'first time' : d === 0 ? 'same as last time' : `${d > 0 ? '+' : '−'}${Math.abs(d)} vs last time`}</span>
                  <span class={r.score >= 60 ? 'lit-score' : 'lit-score low'}>{r.score}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      <div class="hstack">
        <a class="btn primary" href="#/">
          {complete ? 'Done' : 'Back to the workout'}
        </a>
        <a class="btn" href="#/progress">
          See your progress
        </a>
      </div>
    </div>
  );
}
