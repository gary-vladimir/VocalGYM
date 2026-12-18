import { useState } from 'preact/hooks';
import { EXERCISES } from '../exercises/library';
import { estimateSeconds, mastered } from '../exercises/plan';
import type { Category } from '../exercises/types';
import { useData } from '../store';
import { CATEGORY_COLOR, CATEGORY_LABEL, CATEGORY_ORDER, formatDuration } from './bits';

export function Library() {
  const data = useData();
  const [cat, setCat] = useState<Category | 'all'>('all');
  const list = EXERCISES.filter((e) => cat === 'all' || e.category === cat).sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.difficulty - b.difficulty);
  const best = new Map<string, number>();
  for (const r of data.results) best.set(r.exerciseId, Math.max(best.get(r.exerciseId) ?? -1, r.score));
  const span = data.range ? data.range.high - data.range.low : Infinity;

  return (
    <div class="page fade-in">
      <div class="page-head">
        <h1>Exercises</h1>
        <p class="sub">
          {EXERCISES.length} exercises and melodies, each moved into your range. Pick one to practise on its own, or watch its demo first.
        </p>
      </div>
      <div class="filters scroll-m" role="group" aria-label="Filter by kind">
        <button class={cat === 'all' ? 'on' : ''} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>
          All
        </button>
        {CATEGORY_ORDER.map((c) => (
          <button key={c} class={cat === c ? 'on' : ''} aria-pressed={cat === c} onClick={() => setCat(c)}>
            <span class="dot" style={{ background: CATEGORY_COLOR[c] }} />
            {CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>
      <div class="grid">
        {list.map((e) => {
          const b = best.get(e.id) ?? -1;
          const offsets = e.pattern.filter((s) => !s.rest).map((s) => s.o);
          const wide = Math.max(...offsets) - Math.min(...offsets) > span;
          return (
            <a key={e.id} href={`#/play/${e.id}`} class="card ex-card">
              <div class="hstack between">
                <span class="hstack small dim" style={{ gap: '8px' }}>
                  <span class="dot" style={{ background: CATEGORY_COLOR[e.category] }} />
                  {CATEGORY_LABEL[e.category]}
                </span>
                <span class="diff" title={`Difficulty ${e.difficulty} of 3`} aria-label={`Difficulty ${e.difficulty} of 3`}>
                  {[1, 2, 3].map((n) => (
                    <i key={n} class={n <= e.difficulty ? 'on' : ''} />
                  ))}
                </span>
              </div>
              <span class="name">{e.name}</span>
              <span class="purpose">
                {e.purpose}
                {e.credit ? ` ${e.credit}.` : ''}
                {wide ? ' Wider than your comfortable range, so it will reach a little past it.' : ''}
              </span>
              <div class="foot">
                <span class="chip" style={{ padding: '3px 10px', fontSize: '12.5px' }}>
                  {e.syllable}
                </span>
                <span>
                  {mastered(e.id, data.results) ? 'mastered · ' : ''}
                  {b >= 0 ? `best ${b}` : 'not tried yet'} · {formatDuration(estimateSeconds(e))}
                </span>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
