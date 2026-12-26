import { floorOf, sunWindows, windowPoint, type Building } from '../building/plan.ts';
import { directSun, sunPath, type DaySun } from './hours.ts';

export const STEP = 10;
export const YEAR = 2026;

export interface FlatSun {
  /** Hours on the 21st of each month, January first. */
  months: DaySun[];
  /** Average over the 12 months. */
  average: DaySun;
}
export type SunTable = Record<string, FlatSun>;

export const averageSun = (months: DaySun[]): DaySun => {
  const mean = (part: keyof DaySun) => months.reduce((sum, m) => sum + m[part], 0) / months.length;
  return { total: mean('total'), morning: mean('morning'), midday: mean('midday'), evening: mean('evening') };
};

/** Direct sun for every flat in a building. A flat counts as sunny while at least one of its windows is. */
export function sunTable(building: Building): SunTable {
  const paths = Array.from({ length: 12 }, (_, m) => sunPath({ year: YEAR, month: m + 1, day: 21 }, building.place, STEP));
  return Object.fromEntries(
    building.flats.map((flat) => {
      const base = floorOf(building, flat).base;
      const points = flat.rooms.flatMap(sunWindows).map((w) => windowPoint(w, base));
      const months = paths.map((path) => directSun(points, path, building.blockers, STEP));
      return [flat.id, { months, average: averageSun(months) }];
    }),
  );
}
