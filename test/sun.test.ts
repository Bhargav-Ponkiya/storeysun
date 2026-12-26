import { describe, expect, it } from 'vitest';
import { offsetMinutes, toUtc } from '../src/sun/clock.ts';
import { daylight, directSun, hitsBox, sunPath, type Box, type Place, type WindowPoint } from '../src/sun/hours.ts';
import { sunPosition } from '../src/sun/position.ts';
import horizons from './fixtures/horizons.json' with { type: 'json' };

const RAD = Math.PI / 180;

/** Angle between two directions in the sky. */
function apart(a: { azimuth: number; altitude: number }, b: { azimuth: number; altitude: number }) {
  const cos =
    Math.sin(a.altitude * RAD) * Math.sin(b.altitude * RAD) +
    Math.cos(a.altitude * RAD) * Math.cos(b.altitude * RAD) * Math.cos((a.azimuth - b.azimuth) * RAD);
  return Math.acos(Math.min(1, cos)) / RAD;
}

describe('sun position against NASA JPL Horizons', () => {
  it('is within 1 degree everywhere, and in fact within 0.05', () => {
    let worst = 0;
    for (const row of horizons.rows) {
      const gap = apart(sunPosition(Date.parse(row.utc), row.lat, row.lon), row);
      expect(gap, `${row.city} ${row.utc}`).toBeLessThan(1);
      worst = Math.max(worst, gap);
    }
    console.log(`Largest gap over ${horizons.rows.length} positions: ${worst.toFixed(4)} degrees`);
    expect(worst).toBeLessThan(0.05);
  });
});

describe('clock', () => {
  it('knows summer time in both hemispheres', () => {
    expect(offsetMinutes({ year: 2026, month: 6, day: 21 }, 'Europe/Lisbon')).toBe(60);
    expect(offsetMinutes({ year: 2026, month: 12, day: 21 }, 'Europe/Lisbon')).toBe(0);
    expect(offsetMinutes({ year: 2026, month: 12, day: 21 }, 'Australia/Melbourne')).toBe(660);
    expect(offsetMinutes({ year: 2026, month: 6, day: 21 }, 'Asia/Kolkata')).toBe(330);
    const oneOClock = toUtc({ year: 2026, month: 6, day: 21 }, 780, 'Europe/Lisbon');
    expect(new Date(oneOClock).toISOString()).toBe('2026-06-21T12:00:00.000Z');
  });
});

// On the equator on 20 March 2026 the sun rises due east, passes overhead and sets due west, 12 hours later.
// So the answers below can be worked out with a pencil.
const equator: Place = { latitude: 0, longitude: 0, timeZone: 'UTC', bearing: 0 };
const equinox = { year: 2026, month: 3, day: 20 };
const path = sunPath(equinox, equator, 5);
const east: WindowPoint = { at: [0, 0, 0], facing: [1, 0] };
const west: WindowPoint = { at: [0, 0, 0], facing: [-1, 0] };
const sun = (points: WindowPoint[], boxes: Box[] = []) => directSun(points, path, boxes, 5);
const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThan(0.25);

describe('hours of direct sun against cases worked out by hand', () => {
  it('gives an open east window the 6 hours before noon', () => {
    near(sun([east]).total, 6);
    expect(sun([east]).evening).toBe(0);
  });
  it('gives an open west window the 6 hours after noon', () => {
    near(sun([west]).total, 6);
    expect(sun([west]).morning).toBe(0);
  });
  it('counts an hour once when two windows are lit, and adds separate hours', () => {
    expect(sun([east, east]).total).toBe(sun([east]).total);
    near(sun([east, west]).total, 12);
  });
  it('loses 3 of 6 hours to a wall as high as it is far, because the sun clears 45 degrees at 9:00', () => {
    near(sun([east], [[10, -5, -1000, 11, 10, 1000]]).total, 3);
  });
  it('loses 2 of 6 hours to a wall at 30 degrees (10 m high, 17.32 m away)', () => {
    near(sun([east], [[17.32, -5, -1000, 18, 10, 1000]]).total, 4);
  });
  it('loses the high sun to a balcony above: 1 m out and 1 m up leaves the 3 hours below 45 degrees', () => {
    near(sun([east], [[0, 1, -1000, 1, 1.2, 1000]]).total, 3);
  });
  it('is not shaded by a building behind the window', () => {
    expect(sun([east], [[-20, -5, -20, -10, 50, 20]]).total).toBe(sun([east]).total);
  });
  it('gives a north window in Lisbon nothing in December and something in June', () => {
    const lisbon: Place = { latitude: 38.72, longitude: -9.14, timeZone: 'Europe/Lisbon', bearing: 0 };
    const north: WindowPoint = { at: [0, 0, 0], facing: [0, -1] };
    const hours = (month: number) =>
      directSun([north], sunPath({ year: 2026, month, day: 21 }, lisbon, 5), [], 5).total;
    expect(hours(12)).toBe(0);
    expect(hours(6)).toBeGreaterThan(3);
  });
  it('gives a north window in Melbourne sun all day in winter', () => {
    const melbourne: Place = { latitude: -37.81, longitude: 144.96, timeZone: 'Australia/Melbourne', bearing: 0 };
    const north: WindowPoint = { at: [0, 0, 0], facing: [0, -1] };
    const day = { year: 2026, month: 6, day: 21 };
    const light = daylight(day, melbourne)!;
    near(directSun([north], sunPath(day, melbourne, 5), [], 5).total, (light.set - light.rise) / 60);
  });
});

describe('sunrise and sunset', () => {
  it('lasts about 12 hours 7 minutes on the equator at the equinox', () => {
    const { rise, set } = daylight(equinox, equator)!;
    expect(set - rise).toBeGreaterThan(725);
    expect(set - rise).toBeLessThan(730);
  });
  it('has no sunrise where the sun does not set', () => {
    const tromso = { latitude: 69.65, longitude: 18.96, timeZone: 'Europe/Oslo' };
    expect(daylight({ year: 2026, month: 6, day: 21 }, tromso)).toBeNull();
  });
});

describe('box test', () => {
  it('sees a box ahead and not one behind or beside', () => {
    expect(hitsBox([0, 0, 0], [1, 0, 0], [2, -1, -1, 3, 1, 1])).toBe(true);
    expect(hitsBox([0, 0, 0], [-1, 0, 0], [2, -1, -1, 3, 1, 1])).toBe(false);
    expect(hitsBox([0, 5, 0], [1, 0, 0], [2, -1, -1, 3, 1, 1])).toBe(false);
  });
});
