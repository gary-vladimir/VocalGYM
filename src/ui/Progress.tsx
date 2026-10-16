import { useState } from 'preact/hooks';
import { midiToName } from '../audio/music';
import { BY_ID } from '../exercises/library';
import type { Category } from '../exercises/types';
import { streak, today, useData } from '../store';
import { CATEGORY_LABEL, Card } from './bits';
import { Keyboard } from './Keyboard';

export function Progress() {
  const data = useData();
  const results = data.results;
  if (!results.length) {
    return (
      <div class="stack fade-in" style={{ gap: '16px' }}>
        <h1>Progress</h1>
        <p class="sub">Finish your first exercise and your scores, streak and range history will show up here.</p>
        <div>
          <a class="btn primary" href="#/">
            Go to today’s workout
          </a>
        </div>
      </div>
    );
  }

  // Daily average score, last 30 days
  const days: { day: string; avg: number | null; n: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = today(d);
    const rs = results.filter((r) => r.day === key && BY_ID.get(r.exerciseId)?.category !== 'cooldown');
    days.push({ day: key, avg: rs.length ? rs.reduce((a, r) => a + r.score, 0) / rs.length : null, n: rs.length });
  }
  const last7 = avg(days.slice(-7));
  const prev7 = avg(days.slice(-14, -7));
  const practiced = new Set(results.map((r) => r.day)).size;

  const cats = new Map<Category, number[]>();
  for (const r of results.slice(-300)) {
    const c = BY_ID.get(r.exerciseId)?.category;
    if (!c || c === 'cooldown') continue;
    cats.set(c, [...(cats.get(c) ?? []), r.accuracy]);
  }

  return (
    <div class="stack fade-in" style={{ gap: '24px' }}>
      <div class="stack">
        <span class="eyebrow">Your progress</span>
        <h1>Progress</h1>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        <Stat label="Current streak" value={`${streak(results)}`} unit="days" />
        <Stat label="Days practised" value={`${practiced}`} />
        <Stat label="Exercises done" value={`${results.length}`} />
        <Stat
          label="Avg score · 7 days"
          value={last7 === null ? '—' : `${Math.round(last7)}`}
          delta={last7 !== null && prev7 !== null ? Math.round(last7 - prev7) : null}
        />
      </div>

      <Card label="Average score per day · last 30 days">
        <LineChart days={days} />
      </Card>

      <div class="row" style={{ gap: '16px' }}>
        <div style={{ flex: '1 1 380px', minWidth: 0 }}>
          <Card label="Pitch accuracy by category">
            <div class="stack" style={{ gap: '10px' }}>
              {[...cats.entries()].map(([c, xs]) => {
                const v = xs.reduce((a, b) => a + b, 0) / xs.length;
                return (
                  <div key={c} class="hstack" style={{ gap: '12px', flexWrap: 'nowrap' }} title={`${CATEGORY_LABEL[c]}: ${Math.round(v * 100)}% over ${xs.length} exercises`}>
                    <span style={{ width: '90px', fontSize: '13px', color: 'var(--muted)' }}>{CATEGORY_LABEL[c]}</span>
                    <div style={{ flex: 1, height: '10px', background: 'var(--line)', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{ width: `${v * 100}%`, height: '100%', background: 'var(--good)', borderRadius: '4px', transition: 'width .8s' }} />
                    </div>
                    <span class="mono" style={{ width: '42px', textAlign: 'right', fontSize: '13px' }}>
                      {Math.round(v * 100)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
        {data.range && (
          <div style={{ flex: '1 1 380px', minWidth: 0 }}>
            <Card label="Comfortable range over time">
              <Keyboard full={[data.range.fullLow, data.range.fullHigh]} comfortable={[data.range.low, data.range.high]} height={48} />
              <div class="stack" style={{ gap: '4px', fontSize: '13px' }}>
                {data.rangeHistory
                  .slice(-6)
                  .reverse()
                  .map((h, i) => (
                    <div key={i} class="hstack" style={{ justifyContent: 'space-between' }}>
                      <span class="dim mono">{h.day}</span>
                      <span class="mono">
                        {midiToName(h.low)} – {midiToName(h.high)} <span class="dim">({h.high - h.low} st)</span>
                      </span>
                    </div>
                  ))}
              </div>
            </Card>
          </div>
        )}
      </div>

      <Card label="Recent exercises">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr style={{ color: 'var(--dim)', textAlign: 'left' }}>
                <th style={th}>Date</th>
                <th style={th}>Exercise</th>
                <th style={th}>Score</th>
                <th style={th}>Accuracy</th>
                <th style={th}>Notes</th>
              </tr>
            </thead>
            <tbody>
              {results
                .slice(-15)
                .reverse()
                .map((r) => (
                  <tr key={r.at} style={{ borderTop: '1px solid var(--line)' }}>
                    <td style={td} class="mono dim">
                      {r.day}
                    </td>
                    <td style={td}>{BY_ID.get(r.exerciseId)?.name ?? r.exerciseId}</td>
                    <td style={td} class="mono">
                      {r.score}
                      {r.strained ? <span style={{ color: 'var(--warn)' }}> · strained</span> : ''}
                    </td>
                    <td style={td} class="mono">
                      {Math.round(r.accuracy * 100)}%
                    </td>
                    <td style={td} class="mono dim">
                      {midiToName(r.lowest)}–{midiToName(r.highest)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

const th = { padding: '8px 10px', fontWeight: 500 } as const;
const td = { padding: '10px' } as const;

function avg(xs: { avg: number | null; n: number }[]): number | null {
  const v = xs.filter((x) => x.avg !== null);
  if (!v.length) return null;
  const n = v.reduce((a, x) => a + x.n, 0);
  return v.reduce((a, x) => a + x.avg! * x.n, 0) / n;
}

function Stat({ label, value, unit, delta }: { label: string; value: string; unit?: string; delta?: number | null }) {
  return (
    <div class="card">
      <span class="card-label">{label}</span>
      <span class="big-num">
        {value} {unit && <span class="muted" style={{ fontSize: '14px', fontWeight: 400 }}>{unit}</span>}
      </span>
      {delta !== undefined && delta !== null && (
        <span class="mono" style={{ fontSize: '13px', color: 'var(--muted)' }}>
          {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} pts vs previous 7 days
        </span>
      )}
    </div>
  );
}

/** Single-series line with a hover crosshair and tooltip. */
function LineChart({ days }: { days: { day: string; avg: number | null; n: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 880;
  const H = 200;
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const x = (i: number) => pad.l + (i / (days.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
  const pts = days.map((d, i) => (d.avg === null ? null : { x: x(i), y: y(d.avg), i }));
  let path = '';
  let pen = false;
  for (const p of pts) {
    if (!p) {
      pen = false;
      continue;
    }
    path += `${pen ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    pen = true;
  }
  const h = hover !== null ? days[hover] : null;
  return (
    <div style={{ position: 'relative' }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="Average score per day for the last 30 days"
        onMouseMove={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (days.length - 1));
          setHover(Math.max(0, Math.min(days.length - 1, i)));
        }}
        onMouseLeave={() => setHover(null)}
      >
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#222632" stroke-width="1" />
            <text x={pad.l - 8} y={y(v) + 4} text-anchor="end" font-size="11" fill="#6B7180" font-family="JetBrains Mono, monospace">
              {v}
            </text>
          </g>
        ))}
        {[0, 14, 29].map((i) => (
          <text key={i} x={x(i)} y={H - 6} text-anchor={i === 0 ? 'start' : i === 29 ? 'end' : 'middle'} font-size="11" fill="#6B7180" font-family="JetBrains Mono, monospace">
            {days[i].day.slice(5)}
          </text>
        ))}
        <path d={path} fill="none" stroke="#7CF2B0" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
        {pts.map((p) => p && <circle key={p.i} cx={p.x} cy={p.y} r={hover === p.i ? 5 : 3.5} fill="#7CF2B0" stroke="#161921" stroke-width="2" />)}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#ECEAE3" stroke-opacity=".25" stroke-width="1" />}
      </svg>
      {h && (
        <div
          style={{
            position: 'absolute',
            left: `${(x(hover!) / W) * 100}%`,
            top: '0',
            transform: `translateX(${hover! > 22 ? '-105%' : '8px'})`,
            background: '#1A1E27',
            border: '1px solid var(--line-2)',
            borderRadius: '10px',
            padding: '8px 12px',
            fontSize: '13px',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          <div class="mono dim">{h.day}</div>
          <div>{h.avg === null ? 'No practice' : `Avg score ${Math.round(h.avg)} · ${h.n} exercises`}</div>
        </div>
      )}
    </div>
  );
}
