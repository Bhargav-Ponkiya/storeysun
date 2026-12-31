import { memo, useMemo } from 'react';
import type { Building } from '../building/plan.ts';
import { sunNow } from '../scene/light.ts';
import { dateOf, daylightOf, playDay, stopPlaying, useStore } from '../store.ts';
import { dayOfYear, formatTime, MONTHS } from '../sun/clock.ts';
import { YEAR } from '../sun/flats.ts';

const TOP = 72;
const RISE = 0.95;
const MARKS = [
  ['21 Mar', 3, 21],
  ['21 Jun', 6, 21],
  ['21 Dec', 12, 21],
] as const;

/** The day as a curve: the higher the line, the higher the sun. Drag the sun to change the hour. */
export function TimeRail() {
  const building = useStore((s) => s.building);
  const day = useStore((s) => s.day);
  const minute = useStore((s) => s.minute);
  const playing = useStore((s) => s.playing);
  const { rise, set } = daylightOf(building, day);
  const sun = sunNow(building, day, minute);
  const date = dateOf(day);
  const change = (value: number) => {
    stopPlaying();
    useStore.setState({ minute: value });
  };
  const y = TOP - Math.max(-5, sun.altitude) * RISE;
  const spoken = `${formatTime(minute)}, ${sun.altitude > 0 ? `sun ${Math.round(sun.altitude)} degrees up` : 'sun is down'}`;
  return (
    <section className="rail" aria-label="Date and time">
      <div className="now">
        <button
          type="button"
          className="play"
          onClick={() => (playing ? stopPlaying() : playDay())}
          aria-label={playing ? 'Pause' : 'Play the day from sunrise to sunset'}
        >
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            {playing ? <path d="M5 3h4v14H5zM11 3h4v14h-4z" /> : <path d="M5 2.5 17 10 5 17.5z" />}
          </svg>
        </button>
        <p>
          <strong>{formatTime(minute)}</strong>
          <span>
            {date.day} {MONTHS[date.month - 1]}, {building.data.city}
          </span>
        </p>
      </div>
      <div className="day">
        <Curve building={building} day={day} />
        <span
          className="sun"
          style={{ left: `${(minute / 1440) * 100}%`, top: `${y}%` }}
          data-down={sun.altitude < 0 || undefined}
        />
        <input
          type="range"
          min={0}
          max={1439}
          step={5}
          value={Math.round(minute)}
          onChange={(e) => change(Number(e.target.value))}
          aria-label="Time of day"
          aria-valuetext={spoken}
        />
        <span className="tick" hidden={Math.abs(minute - rise) < 70} style={{ left: `${(rise / 1440) * 100}%` }}>
          {formatTime(rise)}
        </span>
        <span className="tick" hidden={Math.abs(minute - set) < 70} style={{ left: `${(set / 1440) * 100}%` }}>
          {formatTime(set)}
        </span>
      </div>
      <Year day={day} />
    </section>
  );
}

const Curve = memo(function Curve({ building, day }: { building: Building; day: number }) {
  const curve = useMemo(() => {
    const points: string[] = [];
    for (let m = 0; m <= 1440; m += 10)
      points.push(`${m},${(TOP - Math.max(-5, sunNow(building, day, m).altitude) * RISE).toFixed(1)}`);
    return points.join(' ');
  }, [building, day]);
  return (
    <svg viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <clipPath id="up">
          <rect x="0" y="0" width="1440" height={TOP} />
        </clipPath>
      </defs>
      <polygon points={`0,${TOP} ${curve} 1440,${TOP}`} clipPath="url(#up)" className="light" />
      <polyline points={curve} />
      <line x1="0" x2="1440" y1={TOP} y2={TOP} />
    </svg>
  );
});

const Year = memo(function Year({ day }: { day: number }) {
  const date = dateOf(day);
  return (
    <div className="year">
      <label>
        <span>Date</span>
        <input
          type="range"
          min={1}
          max={365}
          value={day}
          onChange={(e) => useStore.setState({ day: Number(e.target.value) })}
          aria-valuetext={`${date.day} ${MONTHS[date.month - 1]}`}
        />
      </label>
      <div className="marks">
        {MARKS.map(([label, month, d]) => {
          const n = dayOfYear({ year: YEAR, month, day: d });
          return (
            <button
              key={label}
              type="button"
              style={{ '--at': (n - 1) / 364 } as React.CSSProperties}
              aria-pressed={n === day}
              onClick={() => useStore.setState({ day: n })}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
});
