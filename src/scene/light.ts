import { floorOf, windowPoint, type Building, type Flat, type PlanWindow } from '../building/plan.ts';
import { toUtc } from '../sun/clock.ts';
import { isLit, type Vec3 } from '../sun/hours.ts';
import { sunDirection, sunPosition, type SunPosition } from '../sun/position.ts';
import type { Rect } from '../building/types.ts';
import { dateOf } from '../store.ts';

export interface SunNow extends SunPosition {
  direction: Vec3;
}

export function sunNow(building: Building, day: number, minute: number): SunNow {
  const sun = sunPosition(toUtc(dateOf(day), minute, building.place.timeZone), building.place.latitude, building.place.longitude);
  return { ...sun, direction: sunDirection(sun, building.place.bearing) };
}

export interface Beam {
  /** Window corners, then where the light through each one lands. Same order: low-from, low-to, high-to, high-from. */
  from: Vec3[];
  to: Vec3[];
}

/** The light through each sunny window of a flat, down to the floor or the far wall of the room. */
export function beams(building: Building, flat: Flat, toSun: Vec3): Beam[] {
  const base = floorOf(building, flat).base;
  const result: Beam[] = [];
  for (const room of flat.rooms) {
    for (const w of room.windows) {
      if (isLit(windowPoint(w, base), toSun, building.blockers)) result.push(beam(w, room.rect, base, toSun));
    }
  }
  return result;
}

function beam(w: PlanWindow, [rx, rz, rw, rd]: Rect, base: number, s: Vec3): Beam {
  const corners: [number, number][] = [
    [w.from, w.sill],
    [w.to, w.sill],
    [w.to, w.top],
    [w.from, w.top],
  ];
  const from = corners.map(([along, y]): Vec3 => (w.axis === 'x' ? [along, base + y, w.line] : [w.line, base + y, along]));
  const to = from.map((p): Vec3 => {
    let t = (p[1] - base - 0.02) / s[1];
    // Stop at the walls of the room.
    if (s[0] > 1e-6) t = Math.min(t, (p[0] - rx) / s[0]);
    if (s[0] < -1e-6) t = Math.min(t, (p[0] - rx - rw) / s[0]);
    if (s[2] > 1e-6) t = Math.min(t, (p[2] - rz) / s[2]);
    if (s[2] < -1e-6) t = Math.min(t, (p[2] - rz - rd) / s[2]);
    return [p[0] - s[0] * t, p[1] - s[1] * t, p[2] - s[2] * t];
  });
  return { from, to };
}

/** Where the light through a window lands on the floor, seen from above. The room's walls cut it off. */
export function floorPatches(building: Building, flat: Flat, toSun: Vec3): { room: number; points: [number, number][] }[] {
  const base = floorOf(building, flat).base;
  return flat.rooms.flatMap((room, index) =>
    room.windows
      .filter((w) => isLit(windowPoint(w, base), toSun, building.blockers))
      .map((w) => {
        const land = (along: number, height: number): [number, number] => {
          const t = height / toSun[1];
          const [x, z] = w.axis === 'x' ? [along, w.line] : [w.line, along];
          return [x - toSun[0] * t, z - toSun[2] * t];
        };
        return { room: index, points: [land(w.from, w.sill), land(w.to, w.sill), land(w.to, w.top), land(w.from, w.top)] };
      }),
  );
}
