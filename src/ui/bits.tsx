import type { ComponentChildren } from 'preact';
import type { Category } from '../exercises/types';

export const CATEGORY_COLOR: Record<Category, string> = {
  warmup: '#7CF2B0',
  pitch: '#7FB2FF',
  scales: '#FFB86B',
  intervals: '#FFD36B',
  arpeggios: '#FF9F8A',
  agility: '#6BE3FF',
  range: '#E58CFF',
  sustain: '#B9A6FF',
  cooldown: '#9AA3B5',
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
  cooldown: 'Cool-down',
};

export function Logo({ still }: { still?: boolean }) {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" class={still ? 'logo-still' : ''}>
      <rect width="34" height="34" rx="10" fill="#1A1E27" />
      <rect class="logo-bar" x="8" y="10" width="3" height="14" rx="1.5" fill="#7CF2B0" />
      <rect class="logo-bar" x="13.5" y="6" width="3" height="22" rx="1.5" fill="#7CF2B0" style="animation-delay:.2s" />
      <rect class="logo-bar" x="19" y="9" width="3" height="16" rx="1.5" fill="#7CF2B0" style="animation-delay:.4s" />
      <rect class="logo-bar" x="24.5" y="12" width="3" height="10" rx="1.5" fill="#7CF2B0" style="animation-delay:.6s" />
    </svg>
  );
}

export function Header({ route }: { route: string }) {
  const tab = (href: string, label: string) => (
    <a href={href} class={route === href.slice(1) || (href === '#/' && route === '/') ? 'on' : ''}>
      {label}
    </a>
  );
  return (
    <header class="top">
      <a class="brand" href="#/">
        <Logo />
        Vocal Gym
      </a>
      <nav class="nav" aria-label="Main">
        {tab('#/', 'Today')}
        {tab('#/library', 'Exercises')}
        {tab('#/progress', 'Progress')}
        {tab('#/range', 'Range')}
        {tab('#/settings', 'Settings')}
      </nav>
    </header>
  );
}

export function Icon({ name, size = 20 }: { name: 'play' | 'pause' | 'back' | 'restart' | 'skip' | 'stop' | 'mic' | 'check'; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      {name === 'play' && <path d="M6 3.5v13l10-6.5z" fill="currentColor" />}
      {name === 'pause' && (
        <g fill="currentColor">
          <rect x="5" y="4" width="3.5" height="12" rx="1.2" />
          <rect x="11.5" y="4" width="3.5" height="12" rx="1.2" />
        </g>
      )}
      {name === 'back' && <path d="M12 4 6 10l6 6" {...p} stroke-width={2} />}
      {name === 'restart' && <path d="M4 10a6 6 0 1 0 2-4.5M4 3v3.5h3.5" {...p} />}
      {name === 'skip' && <path d="M5 4l8 6-8 6zM15 4v12" {...p} />}
      {name === 'stop' && <rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor" />}
      {name === 'mic' && <path d="M10 2.5a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0V5A2.5 2.5 0 0 0 10 2.5zM5 9.5a5 5 0 0 0 10 0M10 14.5v3" {...p} />}
      {name === 'check' && <path d="M4.5 10.5l3.5 3.5 7.5-8" {...p} stroke-width={2.2} />}
    </svg>
  );
}

export function Bar({ value, color = 'var(--good)' }: { value: number; color?: string }) {
  return (
    <div class="bar" role="presentation">
      <div style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, background: color, transition: 'width .8s cubic-bezier(.2,.8,.2,1)' }} />
    </div>
  );
}

export function Card({ label, children, right }: { label?: string; children: ComponentChildren; right?: ComponentChildren }) {
  return (
    <div class="card">
      {(label || right) && (
        <div class="hstack" style={{ justifyContent: 'space-between' }}>
          <span class="card-label">{label}</span>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

/** Live input level, handy for "is my mic working?". */
export function LevelMeter({ level }: { level: number }) {
  const db = 20 * Math.log10(Math.max(level, 1e-5));
  const k = Math.max(0, Math.min(1, (db + 60) / 54));
  return (
    <div class="bar" style={{ height: '8px' }}>
      <div style={{ width: `${k * 100}%`, background: k > 0.92 ? 'var(--warn)' : 'var(--good)', transition: 'width .06s linear' }} />
    </div>
  );
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
