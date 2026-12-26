import { useMemo, useState } from 'react';
import { MONTHS, toUtc } from '../sun/clock.ts';
import { CITIES } from '../sun/cities.ts';
import { YEAR } from '../sun/flats.ts';
import { BALCONY, EYE, OPPOSITE_WIDTH, ownWindowSun, STOREY, type OwnWindow } from '../sun/own-window.ts';
import { sunPosition } from '../sun/position.ts';
import { Maker, MonthBars, useTitle } from '../ui/parts.tsx';

const WAYS = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'];

/** A city near the visitor, from the browser's own time zone. Nothing is sent anywhere. */
function likelyCity() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const same = zone === 'Asia/Calcutta' ? 'Asia/Kolkata' : zone;
  return CITIES.find((c) => c[3] === same)?.[0] ?? 'London';
}

export function YourWindow() {
  useTitle('How much sun does your window get? | Storeysun');
  const [city, setCity] = useState(likelyCity);
  const [facing, setFacing] = useState(225);
  const [floor, setFloor] = useState(3);
  const [oppositeFloors, setOppositeFloors] = useState(6);
  const [distance, setDistance] = useState(20);
  const [balconyAbove, setBalcony] = useState(false);
  const [, latitude, longitude, timeZone] = CITIES.find((c) => c[0] === city)!;
  const own: OwnWindow = useMemo(
    () => ({ latitude, longitude, timeZone, facing, floor, oppositeFloors, distance, balconyAbove }),
    [latitude, longitude, timeZone, facing, floor, oppositeFloors, distance, balconyAbove],
  );
  const { months, average } = useMemo(() => ownWindowSun(own), [own]);
  const open = useMemo(() => ownWindowSun({ ...own, oppositeFloors: 0, balconyAbove: false }).average.total, [own]);
  const totals = months.map((m) => m.total);
  const best = totals.indexOf(Math.max(...totals));
  const worst = totals.indexOf(Math.min(...totals));
  const parts = [
    ['before 11:00', average.morning],
    ['between 11:00 and 16:00', average.midday],
    ['after 16:00', average.evening],
  ] as const;
  const most = parts.reduce((a, b) => (b[1] > a[1] ? b : a));
  const lost = open - average.total;

  const range = (label: string, value: number, set: (n: number) => void, max: number, text: string, min = 0) => (
    <label className="slide">
      <span>
        {label} <strong>{text}</strong>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} aria-valuetext={text} />
    </label>
  );

  return (
    <main className="page window-page">
      <section className="ask-window">
        <h1>How much sun does your window get?</h1>
        <p className="lead">Six questions about a home you have or want. Nothing you enter leaves this page.</p>
        <label className="pick">
          City
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            {CITIES.map(([name]) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <fieldset className="rose">
          <legend>
            The window faces <strong>{WAYS[facing / 45]!.toLowerCase()}</strong>
          </legend>
          <div>
            {WAYS.map((way, i) => (
              <label key={way} style={{ '--turn': `${i * 45}deg` } as React.CSSProperties}>
                <input
                  type="radio"
                  name="facing"
                  value={i * 45}
                  checked={facing === i * 45}
                  onChange={() => setFacing(i * 45)}
                  aria-label={way}
                />
                <span aria-hidden="true">
                  {way
                    .split('-')
                    .map((p) => p[0]!.toUpperCase())
                    .join('')}
                </span>
              </label>
            ))}
            <i aria-hidden="true" style={{ rotate: `${facing}deg` }} />
          </div>
          <p className="note">Stand at the window with a compass app open and read which way you are looking.</p>
        </fieldset>
        {range('Your floor', floor, setFloor, 30, floor === 0 ? 'ground' : String(floor))}
        {range(
          'Building opposite',
          oppositeFloors,
          setOppositeFloors,
          40,
          oppositeFloors === 0
            ? 'none'
            : `${oppositeFloors} ${oppositeFloors === 1 ? 'floor' : 'floors'}, about ${oppositeFloors * STOREY} m`,
        )}
        {oppositeFloors > 0 && range('Distance to it', distance, setDistance, 100, `${distance} m`, 3)}
        <label className="tick-box">
          <input type="checkbox" checked={balconyAbove} onChange={(e) => setBalcony(e.target.checked)} />
          There is a balcony right above the window
        </label>
      </section>
      <section className="answer" aria-live="polite">
        <p className="big">
          <strong>{average.total.toFixed(1)}</strong> hours of direct sun a day, as a yearly average
          <span>Estimate, for clear skies</span>
        </p>
        <p>
          {average.total < 0.1
            ? 'Almost no direct sun reaches this window. Daylight still does.'
            : `Most of it comes ${most[0]}. ${MONTHS[best]} is best with ${totals[best]!.toFixed(1)} hours, ${MONTHS[worst]} is lowest with ${totals[worst]!.toFixed(1)}.`}
          {lost > 0.2 &&
            ` Without ${oppositeFloors > 0 && balconyAbove ? 'the building opposite and the balcony' : oppositeFloors > 0 ? 'the building opposite' : 'the balcony'} it would be ${open.toFixed(1)}.`}
        </p>
        <MonthBars values={totals} label="Hours of direct sun a day, on the 21st of each month" />
        <Section own={own} />
        <details>
          <summary>What this estimate leaves out</summary>
          <p>
            Clouds, trees, hills, and buildings to the side. It assumes floors of {STOREY} m, a building opposite that is{' '}
            {OPPOSITE_WIDTH} m wide and straight ahead, a balcony {BALCONY} m deep, and checks the middle of the window, {EYE} m
            above your floor. The sun's position is checked against NASA data and is within 0.05 degrees.
          </p>
        </details>
        <p className="note">
          Want real buildings on a map? <a href="https://www.shadowmap.org/">Shadowmap</a> and{' '}
          <a href="https://shademap.app/">ShadeMap</a> do that.
        </p>
        <Maker />
      </section>
    </main>
  );
}

/** A cut through the street: your window, the building opposite, and the highest sun in June and December. */
function Section({ own }: { own: OwnWindow }) {
  const eye = own.floor * STOREY + EYE;
  const top = own.oppositeFloors * STOREY;
  const wide = Math.max(34, own.distance + 16);
  const high = Math.max(eye + 9, top + 5, 24);
  const RAD = Math.PI / 180;
  // The sun's height as seen in this cut, at the moment in the day when it is most nearly straight ahead.
  const ray = (month: number) => {
    let best: { angle: number; ahead: number } | null = null;
    for (let minute = 0; minute < 1440; minute += 10) {
      const sun = sunPosition(toUtc({ year: YEAR, month, day: 21 }, minute, own.timeZone), own.latitude, own.longitude);
      const ahead = Math.cos((sun.azimuth - own.facing) * RAD);
      if (sun.altitude <= 0 || ahead < 0.2) continue;
      if (!best || ahead > best.ahead) best = { angle: Math.atan2(Math.tan(sun.altitude * RAD), ahead), ahead };
    }
    return best && best.ahead > 0.85 ? best.angle : null;
  };
  const rays = (
    [
      [6, 'June'],
      [12, 'December'],
    ] as const
  ).map(([month, name]) => ({ name, angle: ray(month) }));
  const scale = 100 / wide;
  const Y = (h: number) => (high - h) * scale;
  return (
    <figure className="section">
      <svg
        viewBox={`-12 -6 124 ${high * scale + 9}`}
        role="img"
        aria-label="A cut through the street with your window on the left and the building opposite on the right"
      >
        {rays.map(({ name, angle }) => {
          if (angle === null) return null;
          const reach = Math.min(wide / Math.cos(angle), (high - eye - 3) / Math.sin(angle));
          const at = [Math.cos(angle) * reach, eye + Math.sin(angle) * reach] as const;
          const blocked =
            own.oppositeFloors > 0 && eye + Math.tan(angle) * own.distance < top && Math.cos(angle) * reach > own.distance;
          return (
            <g key={name} className="ray" data-blocked={blocked || undefined}>
              <line x1={0} y1={Y(eye)} x2={at[0] * scale} y2={Y(at[1])} />
              <circle cx={at[0] * scale} cy={Y(at[1])} r="2.2" />
              <text x={Math.min(92, at[0] * scale + 4)} y={Y(at[1]) + 1.2}>
                {name}
              </text>
            </g>
          );
        })}
        <rect className="mass" x={-12} y={Y(Math.max(eye + 7, 9))} width={12} height={Math.max(eye + 7, 9) * scale} />
        {own.balconyAbove && <rect className="mass" x={0} y={Y(eye + 1.4)} width={BALCONY * scale} height={0.8} />}
        <rect className="pane" x={-1.2} y={Y(eye + 0.9)} width={1.6} height={1.9 * scale} />
        {own.oppositeFloors > 0 && <rect className="mass" x={own.distance * scale} y={Y(top)} width={112} height={top * scale} />}
        <line className="street" x1={-12} x2={112} y1={Y(0)} y2={Y(0)} />
      </svg>
      <figcaption>
        {rays.every((r) => r.angle === null)
          ? 'The sun never stands straight in front of this window, so it only comes from the side.'
          : `The sun on 21 ${rays
              .filter((r) => r.angle !== null)
              .map((r) => r.name)
              .join(' and 21 ')}, at the moment it is most nearly straight in front of the window. A dashed line is blocked.`}
        {rays.some((r) => r.angle === null) &&
          !rays.every((r) => r.angle === null) &&
          ` In ${rays.find((r) => r.angle === null)!.name} it never is.`}
      </figcaption>
    </figure>
  );
}
