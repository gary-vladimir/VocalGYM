import { useEffect, useMemo, useState } from 'preact/hooks';
import { dimmestNotes } from './exercises/insights';
import { BY_ID } from './exercises/library';
import type { Exercise } from './exercises/types';
import { getData, today, update, useData } from './store';
import { Header } from './ui/bits';
import { Library } from './ui/Library';
import { Player } from './ui/Player';
import { Progress } from './ui/Progress';
import { RangeTest } from './ui/RangeTest';
import { Recap } from './ui/Recap';
import { Settings } from './ui/Settings';
import { Today, ensurePlan } from './ui/Today';
import { Tuner } from './ui/Tuner';

function useRoute(): string {
  const get = () => location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => {
      setRoute(get());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function App() {
  const route = useRoute();
  const data = useData();
  const parts = route.split('/').filter(Boolean);
  const inPlayer = (parts[0] === 'workout' || parts[0] === 'play') && !!data.range;

  let page;
  if ((parts[0] === 'workout' || parts[0] === 'play') && !data.range) {
    page = (
      <div class="page">
        <div class="page-head">
          <h1>First, your range</h1>
          <p class="sub">Every exercise is moved into the notes your voice can reach, so the app needs your range before you start.</p>
        </div>
        <div class="hstack">
          <a class="btn primary block-m" href="#/range">
            Find my range
          </a>
          <a class="btn block-m" href="#/">
            Not now
          </a>
        </div>
      </div>
    );
  } else if (parts[0] === 'workout') {
    page = <WorkoutItem index={Number(parts[1])} />;
  } else if (parts[0] === 'play') {
    page = <Solo id={parts[1] ?? ''} route={route} />;
  } else if (parts[0] === 'library') page = <Library />;
  else if (parts[0] === 'progress') page = <Progress />;
  else if (parts[0] === 'settings') page = <Settings />;
  else if (parts[0] === 'range') page = <RangeTest onDone={() => (location.hash = '#/')} />;
  else if (parts[0] === 'sing') page = <Tuner />;
  else if (parts[0] === 'recap') page = <Recap />;
  else if (!parts.length) page = <Today />;
  else page = <NotFound />;

  return (
    <div class={inPlayer ? 'wrap in-player' : 'wrap'}>
      {!inPlayer && <Header route={route} />}
      <main>{page}</main>
    </div>
  );
}

function WorkoutItem({ index }: { index: number }) {
  const data = useData();
  useEffect(() => {
    if (data.plan?.day !== today()) update((d) => ensurePlan(d));
  }, []);
  const plan = data.plan;
  const item = plan?.items[index];
  const ex = useMemo<Exercise | undefined>(() => {
    const base = item && BY_ID.get(item.id);
    if (!base) return undefined;
    if (!item!.reps) return base;
    return base.random ? { ...base, random: { ...base.random, count: item!.reps } } : { ...base, reps: item!.reps };
  }, [item?.id, item?.reps]);
  if (!plan || !ex) return <NotFound />;
  const next = index + 1 < plan.items.length ? `#/workout/${index + 1}` : undefined;
  return <Player key={`${plan.day}-${index}`} exercise={ex} range={data.range!} position={{ index, total: plan.items.length }} nextHref={next} backHref="#/" doneHref="#/recap" />;
}

/** One exercise on its own, from the library or a suggestion. */
function Solo({ id, route }: { id: string; route: string }) {
  const data = useData();
  const ex = useMemo<Exercise | undefined>(() => {
    const base = BY_ID.get(id);
    if (!base || id !== 'weak-notes' || !base.random || !data.range) return base;
    // Aim this one at the notes the voice map shows as least reliable.
    const notes = dimmestNotes(getData().noteStats, data.range.low, data.range.high);
    return notes.length ? { ...base, random: { ...base.random, notes } } : base;
  }, [id]);
  return ex ? <Player key={route} exercise={ex} range={data.range!} backHref={id === 'weak-notes' ? '#/progress' : '#/library'} /> : <NotFound />;
}

function NotFound() {
  return (
    <div class="page">
      <h1>Nothing here</h1>
      <div>
        <a class="btn" href="#/">
          Back to today
        </a>
      </div>
    </div>
  );
}
