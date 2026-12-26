import { offsetMinutes, toUtc, type Day } from './clock.ts';
import { sunDirection, sunPosition } from './position.ts';

export type Vec3 = [number, number, number];

export interface Place {
  latitude: number;
  longitude: number;
  timeZone: string;
  /** Degrees that the plan's "north" side is turned clockwise from true north. */
  bearing: number;
}

/** A box that blocks the sun: smallest corner, then largest corner, in metres. */
export type Box = [number, number, number, number, number, number];

/** One point on a window, and the way the window faces (a unit vector on the ground plane). */
export interface WindowPoint {
  at: Vec3;
  facing: [number, number];
}

/** True if a line from `from` going in `direction` meets the box. */
export function hitsBox(from: Vec3, direction: Vec3, box: Box): boolean {
  let near = 1e-4;
  let far = Infinity;
  for (let axis = 0; axis < 3; axis++) {
    const start = from[axis]!;
    const step = direction[axis]!;
    const low = box[axis]!;
    const high = box[axis + 3]!;
    if (Math.abs(step) < 1e-9) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const a = (low - start) / step;
    const b = (high - start) / step;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near >= far) return false;
  }
  return true;
}

/** Direct sun on one window point: the sun is up, in front of the glass, and nothing is in the way. */
export function isLit(point: WindowPoint, toSun: Vec3, boxes: readonly Box[]): boolean {
  if (toSun[1] <= 0) return false;
  if (toSun[0] * point.facing[0] + toSun[2] * point.facing[1] <= 0.01) return false;
  for (const box of boxes) if (hitsBox(point.at, toSun, box)) return false;
  return true;
}

export interface SunStep {
  /** Clock time, minutes after midnight, in the middle of the step. */
  minute: number;
  direction: Vec3;
}

/** The sun's path over one day, for the times it is above the horizon. */
export function sunPath(day: Day, place: Place, stepMinutes: number): SunStep[] {
  const steps: SunStep[] = [];
  const start = toUtc(day, 0, place.timeZone);
  for (let minute = stepMinutes / 2; minute < 1440; minute += stepMinutes) {
    const sun = sunPosition(start + minute * 60_000, place.latitude, place.longitude);
    if (sun.altitude > 0) steps.push({ minute, direction: sunDirection(sun, place.bearing) });
  }
  return steps;
}

export interface DaySun {
  total: number;
  /** Before 11:00, 11:00 to 16:00, and after 16:00, by the clock. */
  morning: number;
  midday: number;
  evening: number;
}

/** Hours in a day when at least one of the window points gets direct sun. */
export function directSun(
  points: readonly WindowPoint[],
  path: readonly SunStep[],
  boxes: readonly Box[],
  stepMinutes: number,
): DaySun {
  const hours = stepMinutes / 60;
  const sun: DaySun = { total: 0, morning: 0, midday: 0, evening: 0 };
  for (const { minute, direction } of path) {
    if (!points.some((p) => isLit(p, direction, boxes))) continue;
    sun.total += hours;
    sun[minute < 660 ? 'morning' : minute < 960 ? 'midday' : 'evening'] += hours;
  }
  return sun;
}

/** Sunrise and sunset by the clock, to the minute, or null where the sun stays up or down all day. */
export function daylight(
  day: Day,
  place: Pick<Place, 'latitude' | 'longitude' | 'timeZone'>,
): { rise: number; set: number } | null {
  const start = Date.UTC(day.year, day.month - 1, day.day) - offsetMinutes(day, place.timeZone) * 60_000;
  // Sunrise is when the top edge of the sun shows, which with bent light is at -0.833 degrees.
  const up = (minute: number) =>
    sunPosition(start + minute * 60_000, place.latitude, place.longitude).altitude > -0.833;
  let rise = -1;
  let set = -1;
  for (let minute = 1; minute < 1440; minute++) {
    if (up(minute) && !up(minute - 1)) rise = minute;
    if (!up(minute) && up(minute - 1)) set = minute;
  }
  return rise < 0 || set < 0 ? null : { rise, set };
}
