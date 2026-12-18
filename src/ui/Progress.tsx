import { useEffect, useRef, useState } from 'preact/hooks';
import { midiToName, isBlackKey } from '../audio/music';
import { dimmestNotes, practiceCalendar, tendency, voiceMap, type VoiceKey } from '../exercises/insights';
import { BY_ID } from '../exercises/library';
import type { Category } from '../exercises/types';
import { streak, today, useData, type Data } from '../store';
import { CATEGORY_COLOR, CATEGORY_LABEL, CATEGORY_ORDER, Bar, Card } from './bits';
import { Keyboard } from './Keyboard';

export function Progress() {
  const data = useData();
  const results = data.results;
  if (!results.length) {
    return (
      <div class="page fade-in">
        <div class="page-head">
          <h1>Progress</h1>
          <p class="sub">Finish your first exercise and your scores, streak, voice map and range history show up here.</p>
        </div>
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
  const delta = last7 !== null && prev7 !== null ? Math.round(last7 - prev7) : null;
  const practised = new Set(results.map((r) => r.day)).size;
  const secs = results.reduce((a, r) => a + (r.secs ?? 0), 0);
  const s = streak(results);

  const cats = new Map<Category, number[]>();
  for (const r of results.slice(-300)) {
    const c = BY_ID.get(r.exerciseId)?.category;
    if (!c || c === 'cooldown') continue;
    cats.set(c, [...(cats.get(c) ?? []), r.accuracy]);
  }
  const lean = tendency(results);

  return (
    <div class="page fade-in">
      <div class="page-head">
        <h1>Progress</h1>
      </div>

      <div class="stats">
        <Stat label="Streak" value={`${s}`} unit={s === 1 ? 'day' : 'days'} />
        <Stat label="Days practised" value={`${practised}`} />
        {secs >= 60 ? (
          <Stat label="Time singing" value={secs >= 3600 ? `${Math.floor(secs / 3600)}:${String(Math.floor((secs % 3600) / 60)).padStart(2, '0')}` : `${Math.round(secs / 60)}`} unit={secs >= 3600 ? 'hours' : 'min'} />
        ) : (
          <Stat label="Takes recorded" value={`${results.length}`} />
        )}
        <Stat label="Average score, last 7 days" value={last7 === null ? '—' : `${Math.round(last7)}`} delta={delta} />
      </div>

      <Card label="Average score per day, last 30 days">
        <LineChart days={days} />
      </Card>

      {data.range && <VoiceMapCard data={data} />}

      <div class="row" style={{ gap: '16px' }}>
        <div style={{ flex: '1 1 340px', minWidth: 0 }}>
          <Card label="Pitch accuracy by kind of exercise">
            <div class="catbars">
              {CATEGORY_ORDER.filter((c) => cats.has(c)).map((c) => {
                const xs = cats.get(c)!;
                const v = xs.reduce((a, b) => a + b, 0) / xs.length;
                return (
                  <div key={c} class="catbar" title={`${CATEGORY_LABEL[c]}: ${Math.round(v * 100)}% over ${xs.length} takes`}>
                    <span>{CATEGORY_LABEL[c]}</span>
                    <Bar value={v} color={CATEGORY_COLOR[c]} />
                    <span>{Math.round(v * 100)}%</span>
                  </div>
                );
              })}
            </div>
            {lean && (
              <p class="dim small" style={{ margin: '4px 0 0' }}>
                {Math.abs(lean.cents) < 5
                  ? `Over your last ${lean.n} takes your pitch is centred, with no lean toward flat or sharp.`
                  : `Over your last ${lean.n} takes you land ${Math.round(Math.abs(lean.cents))} cents ${lean.cents < 0 ? 'flat' : 'sharp'} on average.`}
              </p>
            )}
          </Card>
        </div>
        <div style={{ flex: '1 1 340px', minWidth: 0 }}>
          <Card label="Practice, last 13 weeks">
            <Calendar data={data} />
          </Card>
        </div>
      </div>

      {data.range && (
        <Card
          label="Comfortable range"
          right={
            <a href="#/range" class="small">
              Retest
            </a>
          }
        >
          <Keyboard from={Math.min(36, data.range.fullLow - 2)} to={Math.max(84, data.range.fullHigh + 2)} full={[data.range.fullLow, data.range.fullHigh]} comfortable={[data.range.low, data.range.high]} height={46} />
          <ul class="recent">
            {data.rangeHistory
              .slice(-5)
              .reverse()
              .map((h, i) => (
                <li key={i} style={{ padding: '8px 0' }}>
                  <span class="dim small num">{h.day}</span>
                  <span class="num">
                    {midiToName(h.low)} to {midiToName(h.high)} <span class="dim">· {h.high - h.low} semitones</span>
                  </span>
                </li>
              ))}
          </ul>
        </Card>
      )}

      <Card label="Recent takes">
        <ul class="recent">
          {results
            .slice(-15)
            .reverse()
            .map((r) => (
              <li key={r.at}>
                <span class="stack" style={{ gap: 0, minWidth: 0 }}>
                  <span class="name">{BY_ID.get(r.exerciseId)?.name ?? r.exerciseId}</span>
                  <span class="dim tiny num">
                    {r.day} · {midiToName(r.lowest)} to {midiToName(r.highest)} · {Math.round(r.accuracy * 100)}% accuracy
                    {r.strained ? <span style={{ color: 'var(--coral)' }}> · strained</span> : ''}
                  </span>
                </span>
                <span class={r.score >= 60 ? 'lit-score' : 'lit-score low'}>{r.score}</span>
              </li>
            ))}
        </ul>
      </Card>
    </div>
  );
}

function avg(xs: { avg: number | null; n: number }[]): number | null {
  const v = xs.filter((x) => x.avg !== null);
  if (!v.length) return null;
  const n = v.reduce((a, x) => a + x.n, 0);
  return v.reduce((a, x) => a + x.avg! * x.n, 0) / n;
}

function Stat({ label, value, unit, delta }: { label: string; value: string; unit?: string; delta?: number | null }) {
  return (
    <div class="card stat">
      <span class="card-label">{label}</span>
      <span class="big-num">
        {value}
        {unit && <span class="unit">{unit}</span>}
      </span>
      {delta !== undefined && delta !== null && (
        <span class={delta > 0 ? 'delta up' : 'delta'}>
          {delta === 0 ? 'Same as the week before' : `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta)} on the week before`}
        </span>
      )}
    </div>
  );
}

/**
 * The voice map: every note of the singer's range, brighter the more reliably it is sung in tune.
 * It is the lane's idea turned into a portrait of the voice.
 */
function VoiceMapCard({ data }: { data: Data }) {
  const range = data.range!;
  const keys = voiceMap(data.noteStats, range.fullLow, range.fullHigh);
  const known = keys.filter((k) => k.rate !== null);
  const [sel, setSel] = useState<number | null>(null);
  const k = sel !== null ? keys.find((x) => x.midi === sel) : undefined;
  const brightest = known.length ? known.reduce((a, b) => (b.rate! > a.rate! ? b : a)) : null;
  const dimmest = known.length ? known.reduce((a, b) => (b.rate! < a.rate! ? b : a)) : null;
  const describe = (x: VoiceKey) => {
    if (x.rate === null) return `${midiToName(x.midi)}: not enough notes sung here yet.`;
    const lean = x.cents === null || Math.abs(x.cents) < 6 ? 'centred' : `usually ${Math.round(Math.abs(x.cents))} cents ${x.cents < 0 ? 'flat' : 'sharp'}`;
    return `${midiToName(x.midi)}: on the note ${Math.round(x.rate * 100)}% of the time, ${lean}, over ${x.n} notes.`;
  };
  return (
    <Card label="Your voice map">
      {known.length === 0 ? (
        <p class="sub" style={{ fontSize: '15.5px' }}>
          Each note of your range lights up here as you sing it in tune: bright where you are reliable, dim where a note still gets away. It fills in from your next exercise on.
        </p>
      ) : (
        <>
          <div class="voicemap" onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}>
            {keys.map((x) => {
              const lean = x.cents !== null && Math.abs(x.cents) >= 10 ? (x.cents < 0 ? 'flat' : 'sharp') : '';
              return (
                <button
                  key={x.midi}
                  class={`vm-key${isBlackKey(x.midi) ? ' black' : ''}${sel === x.midi ? ' sel' : ''}${x.midi < range.low || x.midi > range.high ? ' edge' : ''}`}
                  aria-label={describe(x)}
                  onPointerEnter={() => setSel(x.midi)}
                  onFocus={() => setSel(x.midi)}
                  onClick={() => setSel(x.midi)}
                >
                  {x.rate !== null && <i style={{ opacity: (0.12 + 0.88 * x.rate * x.rate).toFixed(3) }} />}
                  {lean && <b class={lean} />}
                </button>
              );
            })}
          </div>
          <div class="voicemap labels" aria-hidden="true">
            {keys.map((x) => (
              <span key={x.midi}>{!isBlackKey(x.midi) && (keys.length <= 30 || x.midi % 12 === 0) ? midiToName(x.midi) : ''}</span>
            ))}
          </div>
          <p class="small" style={{ margin: 0, color: 'var(--text-2)', minHeight: '21px' }}>
            {k
              ? describe(k)
              : brightest && dimmest && brightest.midi !== dimmest.midi
                ? `Your most reliable note is ${midiToName(brightest.midi)} (${Math.round(brightest.rate! * 100)}%). ${midiToName(dimmest.midi)} gets away most often (${Math.round(dimmest.rate! * 100)}%).`
                : 'Point at a note to see how you sing it.'}
          </p>
          <div class="hstack between">
            <span class="dim tiny" style={{ flex: '1 1 300px' }}>
              Brighter means more often in tune. A mark below a note means you usually land under it; a mark above, over it.
            </span>
            {dimmestNotes(data.noteStats, range.low, range.high).length > 0 && (
              <a class="btn small" href="#/play/weak-notes">
                Practise your dimmest notes
              </a>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

function Calendar({ data }: { data: Data }) {
  const cells = practiceCalendar(data.results, 13, today);
  const planSize = Math.max(4, data.plan?.items.length ?? 8);
  const level = (n: number) => (n === 0 ? '' : n < planSize / 2 ? 'l1' : n < planSize ? 'l2' : 'l3');
  const active = cells.filter((c) => c.n > 0).length;
  return (
    <>
      <div class="cal" role="img" aria-label={`Practised on ${active} of the last ${cells.filter((c) => !c.future).length} days`}>
        {cells.map((c) => (
          <i key={c.day} class={`${c.future ? 'future' : level(c.n)}${c.today ? ' now' : ''}`} title={c.future ? '' : `${c.day}: ${c.n ? `${c.n} takes` : 'no practice'}`} />
        ))}
      </div>
      <span class="dim tiny">Each column is a week, Monday at the top. Brighter days had more of the workout done.</span>
    </>
  );
}

/** Single-series line with a hover crosshair and tooltip, drawn at the card's real width. */
function LineChart({ days }: { days: { day: string; avg: number | null; n: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.max(260, Math.round(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 560 ? 180 : 210;
  const pad = { l: 30, r: 10, t: 12, b: 26 };
  const x = (i: number) => pad.l + (i / (days.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
  const pts = days.map((d, i) => (d.avg === null ? null : { x: x(i), y: y(d.avg), i }));
  // Days without practice are bridged with a faint line so the trend stays readable.
  const real = pts.filter((p) => p) as { x: number; y: number; i: number }[];
  const bridge = real.map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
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
  const scrub = (e: PointerEvent) => {
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (days.length - 1));
    setHover(Math.max(0, Math.min(days.length - 1, i)));
  };
  return (
    <div ref={box} style={{ position: 'relative', minHeight: `${H}px` }}>
      {W > 0 && (
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Average score per day for the last 30 days"
          style={{ display: 'block', touchAction: 'pan-y' }}
          onPointerDown={scrub}
          onPointerMove={scrub}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
        >
          {[0, 50, 100].map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--line)" stroke-width="1" />
              <text x={pad.l - 8} y={y(v) + 4} text-anchor="end" font-size="11.5" fill="var(--faint)" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {v}
              </text>
            </g>
          ))}
          {[0, 14, 29].map((i) => (
            <text key={i} x={x(i)} y={H - 6} text-anchor={i === 0 ? 'start' : i === 29 ? 'end' : 'middle'} font-size="11.5" fill="var(--faint)" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {days[i].day.slice(5)}
            </text>
          ))}
          <path d={bridge} fill="none" stroke="var(--gold)" stroke-opacity=".25" stroke-width="1.5" stroke-dasharray="3 4" />
          <path d={path} fill="none" stroke="var(--gold)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />
          {real.map((p) => (
            <circle key={p.i} cx={p.x} cy={p.y} r={hover === p.i ? 5 : 3.2} fill="var(--gold)" stroke="var(--panel)" stroke-width="2" />
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--text)" stroke-opacity=".25" stroke-width="1" />}
        </svg>
      )}
      {h && W > 0 && (
        <div class="chart-tip" style={{ left: `${x(hover!)}px`, transform: `translateX(${hover! > 15 ? 'calc(-100% - 8px)' : '8px'})` }}>
          <div class="dim num">{h.day}</div>
          <div>{h.avg === null ? 'No practice' : `Average score ${Math.round(h.avg)}, ${h.n} ${h.n === 1 ? 'take' : 'takes'}`}</div>
        </div>
      )}
    </div>
  );
}
