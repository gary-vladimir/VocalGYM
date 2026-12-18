import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../audio/engine';
import type { Category } from '../exercises/types';

export const CATEGORY_COLOR: Record<Category, string> = {
  warmup: '#8fd6a8',
  pitch: '#86c5ff',
  scales: '#ffb070',
  intervals: '#ead27a',
  arpeggios: '#ff9aa8',
  agility: '#6fe0d6',
  range: '#e59cf0',
  sustain: '#b9a8ff',
  songs: '#ffd9c2',
  cooldown: '#9aa4c4',
};

export const CATEGORY_LABEL: Record<Category, string> = {
  warmup: 'Warm-up',
  pitch: 'Pitch',
  scales: 'Scales',
  intervals: 'Intervals',
  arpeggios: 'Arpeggios',
  agility: 'Agility',
  range: 'Range',
  sustain: 'Sustain',
  songs: 'Melodies',
  cooldown: 'Cool-down',
};

export const CATEGORY_ORDER: Category[] = ['warmup', 'pitch', 'scales', 'intervals', 'arpeggios', 'agility', 'range', 'sustain', 'songs', 'cooldown'];

/** Three notes of a lane; the one being sung is lit. */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#111836" />
      <rect x="10" y="38" width="16" height="9" rx="4.5" fill="#333f76" />
      <rect class="logo-lit" x="24" y="27.5" width="20" height="9" rx="4.5" fill="#ffcb52" />
      <rect x="42" y="17" width="12" height="9" rx="4.5" fill="#333f76" />
    </svg>
  );
}

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: '#/', label: 'Today', icon: 'today' },
  { href: '#/library', label: 'Exercises', icon: 'library' },
  { href: '#/sing', label: 'Free sing', icon: 'sing' },
  { href: '#/progress', label: 'Progress', icon: 'progress' },
  { href: '#/settings', label: 'Settings', icon: 'settings' },
];

export function Header({ route }: { route: string }) {
  const isOn = (href: string) => route === href.slice(1) || (href === '#/' && (route === '/' || route === '/recap')) || (href === '#/settings' && route === '/range');
  return (
    <>
      <header class="top">
        <a class="brand" href="#/">
          <Logo />
          Vocal Gym
        </a>
        <nav class="nav" aria-label="Main">
          {TABS.map((t) => (
            <a key={t.href} href={t.href} class={isOn(t.href) ? 'on' : ''} aria-current={isOn(t.href) ? 'page' : undefined}>
              {t.label}
            </a>
          ))}
        </nav>
      </header>
      {/* Phones: the same destinations as a thumb-reach tab bar. */}
      <nav class="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <a key={t.href} href={t.href} class={isOn(t.href) ? 'on' : ''} aria-current={isOn(t.href) ? 'page' : undefined}>
            <Icon name={t.icon} size={22} />
            <span>{t.label}</span>
          </a>
        ))}
      </nav>
    </>
  );
}

/** A row of mutually exclusive options. */
export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: ComponentChildren }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={value === o.v} class={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A list of described options where one is chosen. */
export function Choices<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; label: string; hint?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={value === o.v} class={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>
          <span>{o.label}</span>
          {o.hint && <span class="hint">{o.hint}</span>}
        </button>
      ))}
    </div>
  );
}

export type IconName =
  | 'play'
  | 'pause'
  | 'back'
  | 'restart'
  | 'skip'
  | 'stop'
  | 'mic'
  | 'check'
  | 'today'
  | 'library'
  | 'progress'
  | 'sing'
  | 'settings'
  | 'flame'
  | 'close'
  | 'chevron'
  | 'eye'
  | 'next'
  | 'headphones'
  | 'piano'
  | 'up'
  | 'down';

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      {name === 'today' && (
        <g {...p}>
          <rect x="2.5" y="11" width="6" height="3.6" rx="1.8" />
          <rect x="7" y="6.2" width="7" height="3.6" rx="1.8" fill="currentColor" />
          <rect x="12.5" y="11" width="5" height="3.6" rx="1.8" />
        </g>
      )}
      {name === 'library' && (
        <g {...p}>
          <rect x="3" y="3" width="5.5" height="5.5" rx="1.6" />
          <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.6" />
          <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.6" />
          <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.6" />
        </g>
      )}
      {name === 'sing' && <path d="M2 10c1.1-4.6 2.2-4.6 3.3 0s2.2 4.6 3.3 0 2.3-4.6 3.4 0 2.2 4.6 3.3 0 1.7-3.4 2.7-1.4" {...p} />}
      {name === 'progress' && <path d="M3 16.5h14M5.5 13V10M10 13V5.5M14.5 13V8" {...p} stroke-width={2} />}
      {name === 'settings' && <path d="M4 6h7M15 6h1M4 14h1M9 14h7M13 4v4M7 12v4" {...p} />}
      {name === 'flame' && <path d="M10 2.5c.5 3 4.5 4.5 4.5 9a4.5 4.5 0 0 1-9 0c0-2 1-3.2 2-4 .2 1.5.8 2.5 2 3-.6-3 .2-5.8.5-8z" fill="currentColor" />}
      {name === 'close' && <path d="M5 5l10 10M15 5L5 15" {...p} />}
      {name === 'chevron' && <path d="M8 4.5l5.5 5.5L8 15.5" {...p} />}
      {name === 'next' && <path d="M4 10h11.5M11 5l5 5-5 5" {...p} stroke-width={2} />}
      {name === 'play' && <path d="M6.5 3.8v12.4a.6.6 0 0 0 .92.5l9.6-6.2a.6.6 0 0 0 0-1L7.42 3.3a.6.6 0 0 0-.92.5z" fill="currentColor" />}
      {name === 'pause' && (
        <g fill="currentColor">
          <rect x="5" y="4" width="3.6" height="12" rx="1.3" />
          <rect x="11.4" y="4" width="3.6" height="12" rx="1.3" />
        </g>
      )}
      {name === 'back' && <path d="M12 4 6 10l6 6" {...p} stroke-width={2} />}
      {name === 'restart' && <path d="M4 10a6 6 0 1 0 2-4.5M4 3v3.5h3.5" {...p} />}
      {name === 'skip' && <path d="M5 4.5l7.5 5.5L5 15.5zM15 4.5v11" {...p} />}
      {name === 'stop' && <rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor" />}
      {name === 'mic' && <path d="M10 2.5a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0V5A2.5 2.5 0 0 0 10 2.5zM5 9.5a5 5 0 0 0 10 0M10 14.5v3" {...p} />}
      {name === 'check' && <path d="M4.5 10.5l3.5 3.5 7.5-8" {...p} stroke-width={2.2} />}
      {name === 'eye' && (
        <g {...p}>
          <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z" />
          <circle cx="10" cy="10" r="2.3" />
        </g>
      )}
      {name === 'headphones' && <path d="M4 12.5V10a6 6 0 0 1 12 0v2.5M4 12h2.2v4.5H5.2A1.2 1.2 0 0 1 4 15.3zM16 12h-2.2v4.5h1a1.2 1.2 0 0 0 1.2-1.2z" {...p} />}
      {name === 'piano' && (
        <g {...p}>
          <rect x="2.5" y="4" width="15" height="12" rx="2" />
          <path d="M7.5 10.5V16M12.5 10.5V16" />
          <path d="M6 4v6.5h3V4M11 4v6.5h3V4" fill="currentColor" stroke="none" />
        </g>
      )}
      {name === 'up' && <path d="M10 15.5v-11M5 9.5l5-5 5 5" {...p} stroke-width={2} />}
      {name === 'down' && <path d="M10 4.5v11M5 10.5l5 5 5-5" {...p} stroke-width={2} />}
    </svg>
  );
}

export function Bar({ value, color }: { value: number; color?: string }) {
  return (
    <div class="bar" role="presentation">
      <div style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, background: color }} />
    </div>
  );
}

export function Card({ label, children, right, class: cls }: { label?: string; children: ComponentChildren; right?: ComponentChildren; class?: string }) {
  return (
    <div class={cls ? `card ${cls}` : 'card'}>
      {(label || right) && (
        <div class="hstack between">
          <span class="card-label">{label}</span>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

/** Progress as a ring with a number inside. */
export function Ring({ value, label, size = 68, children }: { value: number; label: string; size?: number; children?: ComponentChildren }) {
  const r = 26;
  const circ = 2 * Math.PI * r;
  const k = Math.max(0, Math.min(1, value));
  return (
    <svg class="ring" width={size} height={size} viewBox="0 0 68 68" role="img" aria-label={label}>
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--line)" stroke-width="6" />
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--gold)" stroke-width="6" stroke-linecap="round" transform="rotate(-90 34 34)" stroke-dasharray={circ} style={{ strokeDashoffset: circ * (1 - k), transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      <text class="ring-text" x="34" y="39" text-anchor="middle" font-size="15" fill="var(--text)">
        {children}
      </text>
    </svg>
  );
}

export function Stars({ n }: { n: number }) {
  return (
    <div class="stars" role="img" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <svg key={i} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" style={{ animation: `pop .5s ${0.5 + i * 0.16}s both` }}>
          <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" fill={i < n ? 'var(--gold)' : 'transparent'} stroke={i < n ? 'var(--gold)' : 'var(--line-2)'} stroke-width="1.4" stroke-linejoin="round" />
        </svg>
      ))}
    </div>
  );
}

/** Re-render the calling component every `ms` (for slow live readouts; fast ones update the DOM directly). */
export function useTick(ms: number): void {
  const [, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => (n + 1) % 1e6), ms);
    return () => clearInterval(id);
  }, [ms]);
}

const levelOf = (rms: number) => Math.max(0, Math.min(1, (20 * Math.log10(Math.max(rms, 1e-5)) + 60) / 54));

/** Live input level as a bar; it turns coral when the signal is close to clipping. */
export function Level() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let shown = 0;
    const loop = () => {
      const k = levelOf(engine.last?.rms ?? 0);
      shown += (k - shown) * (k > shown ? 0.6 : 0.15);
      const el = ref.current;
      if (el) {
        el.style.transform = `scaleX(${shown.toFixed(3)})`;
        el.classList.toggle('hot', shown > 0.92);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div class="level" role="presentation">
      <div ref={ref} />
    </div>
  );
}

/** The last couple of seconds of input level as bars: gold while a voice is heard. */
export function LiveBars({ bars = 36 }: { bars?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const hist = new Float32Array(bars);
    const voiced = new Uint8Array(bars);
    let raf = 0;
    let last = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts - last < 55) return;
      last = ts;
      hist.copyWithin(0, 1);
      voiced.copyWithin(0, 1);
      hist[bars - 1] = levelOf(engine.last?.rms ?? 0);
      voiced[bars - 1] = engine.voicedNow() ? 1 : 0;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const step = w / bars;
      const bw = Math.max(2, Math.min(8, step * 0.55));
      for (let i = 0; i < bars; i++) {
        const bh = Math.max(bw, hist[i] * h);
        ctx.fillStyle = voiced[i] ? '#ffcb52' : '#333f76';
        ctx.beginPath();
        ctx.roundRect(i * step + (step - bw) / 2, (h - bh) / 2, bw, bh, bw / 2);
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [bars]);
  return <canvas ref={ref} class="livebars" aria-hidden="true" />;
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** "about 9 minutes", "under a minute". */
export function roughMinutes(sec: number): string {
  const m = Math.round(sec / 60);
  return m < 1 ? 'under a minute' : `about ${m} ${m === 1 ? 'minute' : 'minutes'}`;
}
