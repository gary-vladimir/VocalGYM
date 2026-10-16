import { useState } from 'preact/hooks';
import { EXERCISES } from '../exercises/library';
import { estimateSeconds, mastered } from '../exercises/plan';
import type { Category } from '../exercises/types';
import { useData } from '../store';
import { CATEGORY_COLOR, CATEGORY_LABEL, formatDuration } from './bits';

const ORDER: Category[] = ['warmup', 'pitch', 'scales', 'intervals', 'arpeggios', 'agility', 'range', 'sustain', 'cooldown'];

export function Library() {
  const data = useData();
  const [cat, setCat] = useState<Category | 'all'>('all');
  const list = EXERCISES.filter((e) => cat === 'all' || e.category === cat).sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || a.difficulty - b.difficulty);
  const best = (id: string) => Math.max(-1, ...data.results.filter((r) => r.exerciseId === id).map((r) => r.score));

  return (
    <div class="stack fade-in" style={{ gap: '24px' }}>
      <div class="stack">
        <span class="eyebrow">{EXERCISES.length} exercises</span>
        <h1>Exercises</h1>
        <p class="sub">Every exercise is transposed to your range. Pick one to practise on its own.</p>
      </div>
      <div class="filters" role="group" aria-label="Filter by category">
        <button class={cat === 'all' ? 'on' : ''} onClick={() => setCat('all')}>
          All
        </button>
        {ORDER.map((c) => (
          <button key={c} class={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
            <span class="dot" style={{ background: CATEGORY_COLOR[c], width: '8px', height: '8px', display: 'inline-block', marginRight: '6px' }} />
            {CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>
      <div class="grid">
        {list.map((e) => {
          const b = best(e.id);
          return (
            <a key={e.id} href={`#/play/${e.id}`} class="card ex-card" style={{ textDecoration: 'none', color: 'var(--text)' }}>
              <div class="hstack" style={{ justifyContent: 'space-between' }}>
                <span class="hstack" style={{ gap: '8px', fontSize: '13px', color: 'var(--dim)' }}>
                  <span class="dot" style={{ background: CATEGORY_COLOR[e.category] }} />
                  {CATEGORY_LABEL[e.category]}
                </span>
                <span title={`Difficulty ${e.difficulty} of 3`} aria-label={`Difficulty ${e.difficulty} of 3`} class="hstack" style={{ gap: '3px' }}>
                  {[1, 2, 3].map((n) => (
                    <span key={n} style={{ width: '6px', height: '14px', borderRadius: '3px', background: n <= e.difficulty ? 'var(--muted)' : 'var(--line-2)' }} />
                  ))}
                </span>
              </div>
              <span style={{ fontSize: '17px', fontWeight: 600 }}>{e.name}</span>
              <span class="dim" style={{ fontSize: '14px', lineHeight: 1.5, flex: 1 }}>
                {e.purpose}
              </span>
              <div class="hstack" style={{ justifyContent: 'space-between', fontSize: '13px' }}>
                <span class="chip" style={{ padding: '4px 10px', fontSize: '12px' }}>
                  {e.syllable}
                </span>
                <span class="mono dim">
                  {b >= 0 ? `best ${b}` : 'new'}
                  {mastered(e.id, data.results) ? ' · mastered' : ''} · {formatDuration(estimateSeconds(e))}
                </span>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
