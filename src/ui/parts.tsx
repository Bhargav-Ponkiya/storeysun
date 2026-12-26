import { useEffect, type ReactNode } from 'react';
import type { Building, Flat } from '../building/plan.ts';
import { MONTHS } from '../sun/clock.ts';
import type { SunNow } from '../scene/light.ts';
import { useStore } from '../store.ts';
import { floorPatches } from '../scene/light.ts';

export const money = (value: number, currency: string) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
export const hours = (value: number) => `${value.toFixed(1)} h`;
export const STATUS = { available: 'For sale', reserved: 'Reserved', sold: 'Sold' } as const;

const LINKS = [
  ['/', 'Explore'],
  ['/your-window', 'Check your window'],
  ['/sales', 'Sales desk'],
  ['/studios', 'For studios'],
] as const;

export function Header() {
  return (
    <header className="header">
      <a className="mark" href="/" aria-label="Storeysun, home">
        <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
          <circle cx="21.5" cy="9" r="6" fill="var(--sun)" />
          <path d="M3 13h13v4H3zM3 19h18v4H3zM3 25h24v4H3z" fill="currentColor" />
        </svg>
        Storeysun
      </a>
      <nav aria-label="Pages">
        {LINKS.map(([href, label]) => (
          <a key={href} href={href} aria-current={location.pathname === href ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}

/** Twelve bars, one a month. */
export function MonthBars({ values, current, label }: { values: number[]; current?: number; label: string }) {
  const top = Math.max(4, ...values);
  return (
    <figure className="months">
      <figcaption>{label}</figcaption>
      <ol>
        {values.map((value, i) => (
          <li key={MONTHS[i]} aria-current={current === i ? 'true' : undefined}>
            <span className="value">{value.toFixed(1)}</span>
            <span className="track">
              <span className="bar" style={{ height: `${(value / top) * 100}%` }} />
            </span>
            <abbr title={MONTHS[i]}>{MONTHS[i]!.slice(0, 1)}</abbr>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** A flat floor plan with the sunlight that is on the floor right now. Works without 3D. */
export function Plan({ building, flat, sun }: { building: Building; flat: Flat; sun: SunNow }) {
  const x0 = Math.min(...flat.rooms.map((r) => r.rect[0]));
  const z0 = Math.min(...flat.rooms.map((r) => r.rect[1]));
  const x1 = Math.max(...flat.rooms.map((r) => r.rect[0] + r.rect[2]));
  const z1 = Math.max(...flat.rooms.map((r) => r.rect[1] + r.rect[3]));
  const patches = sun.altitude > 0 ? floorPatches(building, flat, sun.direction) : [];
  const lit = [...new Set(patches.map((p) => flat.rooms[p.room]!.name))];
  // The plan is turned so the room side people look out of is at the bottom, so north needs its own arrow.
  const north = -building.data.bearing;
  return (
    <figure className="plan">
      <svg
        viewBox={`${x0 - 0.6} ${z0 - 0.6} ${x1 - x0 + 1.2} ${z1 - z0 + 1.2}`}
        role="img"
        aria-label={`Floor plan. ${lit.length ? `Sun now in: ${lit.join(', ')}` : 'No direct sun now'}`}
      >
        {flat.rooms.map(({ rect: [x, z, w, d], name, kind }, i) => (
          <g key={name + i}>
            <clipPath id={`room${i}`}>
              <rect x={x} y={z} width={w} height={d} />
            </clipPath>
            <rect className="room" x={x} y={z} width={w} height={d} />
            <g clipPath={`url(#room${i})`}>
              {patches
                .filter((p) => p.room === i)
                .map((p, n) => (
                  <polygon key={n} className="patch" points={p.points.map((q) => q.join()).join(' ')} />
                ))}
            </g>
            <rect className="wall" x={x} y={z} width={w} height={d} />
            {kind !== 'hall' && kind !== 'bath' && (
              <text x={x + w / 2} y={z + d / 2} textAnchor="middle">
                {name
                  .replace(' and kitchen', '')
                  .replace(' room', '')
                  .replace('Main bedroom', 'Bed 1')
                  .replace('Bedroom ', 'Bed ')}
              </text>
            )}
          </g>
        ))}
        {flat.rooms
          .flatMap((r) => r.windows)
          .map((w, i) => (
            <line
              key={i}
              className="opening"
              {...(w.axis === 'x'
                ? { x1: w.from, x2: w.to, y1: w.line, y2: w.line }
                : { x1: w.line, x2: w.line, y1: w.from, y2: w.to })}
            />
          ))}
      </svg>
      <figcaption>
        <svg viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true" style={{ rotate: `${north}deg` }}>
          <path d="M0-10 5 8 0 4-5 8z" fill="currentColor" />
        </svg>
        <span>
          {lit.length
            ? `Sun now in the ${lit.map((n) => n.toLowerCase().replace(' and kitchen', '')).join(', ')}.`
            : 'No direct sun in this flat right now.'}
        </span>
      </figcaption>
    </figure>
  );
}

/** Three.js needs WebGL 2. Without it, pictures are shown instead. */
export function canDraw3D(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

const HOURS = [8, 12, 17, 21];
/** Pictures of the building at four times of day, made from the 3D model. */
export function Stills({ building, children }: { building: Building; children?: ReactNode }) {
  const hour = useStore(({ minute }) => HOURS.reduce((a, b) => (Math.abs(b * 60 - minute) < Math.abs(a * 60 - minute) ? b : a)));
  const { id, name } = building.data;
  return (
    <div className="stills">
      <img src={`/stills/${id}-${hour}.webp`} alt={`${name} at ${hour}:00, drawn from the model`} />
      {children}
    </div>
  );
}

export function Maker() {
  return (
    <p className="note maker">
      Made by <a href="https://bhargav-ponkiya-dev.vercel.app">Bhargav Ponkiya</a>.{' '}
      <a href="https://github.com/Bhargav-Ponkiya/storeysun">Read the code</a>.
    </p>
  );
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}
