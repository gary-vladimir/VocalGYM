import { useEffect, useMemo, useState } from 'preact/hooks';
import { BY_ID } from './exercises/library';
import type { Exercise } from './exercises/types';
import { today, update, useData } from './store';
import { Header } from './ui/bits';
import { Library } from './ui/Library';
import { Player } from './ui/Player';
import { Progress } from './ui/Progress';
import { RangeTest } from './ui/RangeTest';
import { Settings } from './ui/Settings';
import { Today, ensurePlan } from './ui/Today';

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
  const inPlayer = parts[0] === 'workout' || parts[0] === 'play';

  let page;
  if (inPlayer && !data.range) {
    page = (
      <div class="stack" style={{ gap: '16px' }}>
        <h1>First, your range</h1>
        <p class="sub">Exercises are transposed to your voice, so we need your range before you start.</p>
        <div>
          <a class="btn primary" href="#/range">
            Take the range test
          </a>
        </div>
      </div>
    );
  } else if (parts[0] === 'workout') {
    page = <WorkoutItem index={Number(parts[1])} />;
  } else if (parts[0] === 'play') {
    const ex = BY_ID.get(parts[1] ?? '');
    page = ex ? <Player key={route} exercise={ex} range={data.range!} backHref="#/library" /> : <NotFound />;
  } else if (parts[0] === 'library') page = <Library />;
  else if (parts[0] === 'progress') page = <Progress />;
  else if (parts[0] === 'settings') page = <Settings />;
  else if (parts[0] === 'range') page = <RangeTest onDone={() => (location.hash = '#/')} />;
  else if (!parts.length) page = <Today />;
  else page = <NotFound />;

  return (
    <div class="wrap">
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
  return <Player key={`${plan.day}-${index}`} exercise={ex} range={data.range!} position={{ index, total: plan.items.length }} nextHref={next} backHref="#/" />;
}

function NotFound() {
  return (
    <div class="stack" style={{ gap: '16px' }}>
      <h1>Nothing here</h1>
      <a href="#/">Back to today</a>
    </div>
  );
}
