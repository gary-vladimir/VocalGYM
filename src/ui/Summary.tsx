import { midiToName } from '../audio/music';
import type { Assessment } from '../exercises/score';
import type { Exercise } from '../exercises/types';
import type { VocalRange } from '../store';
import { Bar } from './bits';

interface Props {
  exercise: Exercise;
  result: Assessment;
  tolerance: number;
  onAgain: () => void;
  nextHref?: string;
  backHref: string;
  notice?: string;
  rangeMoved?: 'high' | 'low' | null;
  range?: VocalRange;
}

function Stars({ n }: { n: number }) {
  return (
    <div class="hstack" style={{ gap: '6px' }} role="img" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <svg key={i} width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" style={{ animation: `pop .5s ${0.6 + i * 0.18}s both` }}>
          <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill={i < n ? '#FFD36B' : '#222632'} stroke={i < n ? '#FFD36B' : '#2C3140'} stroke-linejoin="round" />
        </svg>
      ))}
    </div>
  );
}

export function Summary({ exercise, result: a, tolerance, onAgain, nextHref, backHref, notice, rangeMoved, range }: Props) {
  const circ = 2 * Math.PI * 80;
  const metrics = [
    { label: 'Pitch accuracy', value: `${pct(a.accuracy)}%`, k: a.accuracy, color: 'var(--good)' },
    { label: 'Time on note', value: `${pct(a.timeOnNote)}%`, k: a.timeOnNote, color: 'var(--good)' },
    { label: 'Stability', value: Number.isFinite(a.stabilityCents) ? `±${Math.round(a.stabilityCents)}¢` : `${pct(a.stability)}%`, k: a.stability, color: 'var(--blue)' },
    { label: 'Note changes', value: `${pct(a.transitions)}%`, k: a.transitions, color: 'var(--blue)' },
    { label: 'Voice detected', value: `${pct(a.coverage)}%`, k: a.coverage, color: 'var(--blue)' },
  ];
  const bars = a.byIndex;
  const scale = 1.1; // px per cent
  const chartW = Math.max(320, bars.length * 70);

  return (
    <div class="stack fade-in" style={{ gap: '28px', maxWidth: '960px', margin: '0 auto', width: '100%' }}>
      <div class="row" style={{ alignItems: 'center', gap: '32px' }}>
        <svg width="200" height="200" viewBox="0 0 200 200" role="img" aria-label={`Score ${a.score}`}>
          <circle cx="100" cy="100" r="80" fill="none" stroke="#1F2330" stroke-width="16" />
          <circle
            cx="100"
            cy="100"
            r="80"
            fill="none"
            stroke={a.score >= 60 ? '#7CF2B0' : '#FFB86B'}
            stroke-width="16"
            stroke-linecap="round"
            transform="rotate(-90 100 100)"
            stroke-dasharray={circ}
            style={{ strokeDashoffset: circ * (1 - a.score / 100), animation: 'ring 1.4s cubic-bezier(.2,.8,.2,1) both', ['--circ' as string]: circ }}
          />
          <text x="100" y="106" text-anchor="middle" font-size="46" font-weight="600" fill="#ECEAE3">
            {a.score}
          </text>
          <text x="100" y="132" text-anchor="middle" font-size="13" fill="#8A90A0">
            score
          </text>
        </svg>
        <div class="stack" style={{ flex: '1 1 320px', minWidth: 0, gap: '10px' }}>
          <span class="eyebrow">Exercise complete</span>
          <h1 style={{ fontSize: '38px' }}>{exercise.name}</h1>
          <Stars n={a.stars} />
          <p class="sub">{a.tip}</p>
        </div>
      </div>

      {notice && <div class="notice">{notice}</div>}
      {rangeMoved && range && (
        <div class="notice">
          Your comfortable range grew: the {rangeMoved === 'high' ? 'top' : 'bottom'} is now <b>{midiToName(rangeMoved === 'high' ? range.high : range.low)}</b>. Exercises will follow
          gently.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
        {metrics.map((m) => (
          <div class="card" key={m.label}>
            <span class="card-label">{m.label}</span>
            <span class="big-num" style={{ fontSize: '26px' }}>
              {m.value}
            </span>
            <Bar value={m.k} color={m.color} />
          </div>
        ))}
      </div>

      {bars.length > 1 && (
        <div class="card">
          <span class="card-label">Average pitch error per note of the pattern</span>
          <div style={{ overflowX: 'auto' }}>
            <svg viewBox={`0 0 ${chartW} 170`} style={{ width: '100%', minWidth: `${Math.min(chartW, 600)}px`, height: 'auto' }} role="img" aria-label="Average cents error per pattern note">
              <rect x="0" y={75 - tolerance * scale} width={chartW} height={tolerance * 2 * scale} fill="#7CF2B0" fill-opacity=".07" />
              <line x1="0" y1="75" x2={chartW} y2="75" stroke="#2C3140" />
              {bars.map((b, i) => {
                const c = Number.isFinite(b.cents) ? Math.max(-60, Math.min(60, b.cents)) : 0;
                const h = Math.max(3, Math.abs(c) * scale);
                const x = 10 + i * (chartW / bars.length);
                const w = Math.min(56, chartW / bars.length - 14);
                const good = Number.isFinite(b.cents) && Math.abs(b.cents) <= tolerance;
                return (
                  <g key={i}>
                    <rect x={x} y={c >= 0 ? 75 - h : 75} width={w} height={h} rx="5" fill={!Number.isFinite(b.cents) ? '#353B4C' : good ? '#7CF2B0' : '#FFB86B'} style={{ animation: `fadein .5s ${i * 0.05}s both` }} />
                    <text x={x + w / 2} y="160" text-anchor="middle" font-size="12" fill="#8A90A0" font-family="JetBrains Mono, monospace">
                      {exercise.random ? midiToName(b.midi) : i + 1}
                    </text>
                    {Number.isFinite(b.cents) && (
                      <text x={x + w / 2} y={c >= 0 ? 75 - h - 6 : 75 + h + 14} text-anchor="middle" font-size="11" fill="#A3A8B5" font-family="JetBrains Mono, monospace">
                        {b.cents > 0 ? '+' : ''}
                        {Math.round(b.cents)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          <span class="dim" style={{ fontSize: '12px' }}>
            Green band = ±{tolerance} cents. Above the line is sharp, below is flat.
          </span>
        </div>
      )}

      <div class="hstack">
        {nextHref ? (
          <a href={nextHref} class="btn primary">
            Next exercise
          </a>
        ) : (
          <a href={backHref} class="btn primary">
            Done
          </a>
        )}
        <button class="btn" onClick={onAgain}>
          Try again
        </button>
        {nextHref && (
          <a href={backHref} class="btn">
            Back to today
          </a>
        )}
      </div>
    </div>
  );
}

const pct = (x: number) => Math.round(x * 100);
