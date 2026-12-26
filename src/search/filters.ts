// What a search can ask for. The page, the AI and the plain word reader all end in this one shape,
// and only the code below ever picks flats.
import type { Status } from '../building/types.ts';
import type { DaySun } from '../sun/hours.ts';

export const SUN_TIMES = ['morning', 'midday', 'evening'] as const;
export const SORTS = ['sun', 'price', 'size', 'height'] as const;
export const DIRECTIONS = ['north', 'east', 'south', 'west'] as const;

export interface Filters {
  minBedrooms: number | null;
  maxBedrooms: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  minArea: number | null;
  minFloor: number | null;
  maxFloor: number | null;
  sunTime: (typeof SUN_TIMES)[number] | null;
  /** Hours of direct sun a day, averaged over the year. */
  minSunHours: number | null;
  facing: (typeof DIRECTIONS)[number] | null;
  includeSold: boolean;
  sort: (typeof SORTS)[number] | null;
}

export const NO_FILTERS: Filters = {
  minBedrooms: null,
  maxBedrooms: null,
  minPrice: null,
  maxPrice: null,
  minArea: null,
  minFloor: null,
  maxFloor: null,
  sunTime: null,
  minSunHours: null,
  facing: null,
  includeSold: false,
  sort: null,
};

/** "Evening sun" means at least this many hours after 16:00, averaged over the year. The same for the others. */
export const SUNNY_HOURS = 1.5;

const LIMITS = {
  minBedrooms: [0, 9],
  maxBedrooms: [0, 9],
  minPrice: [1, 1e8],
  maxPrice: [1, 1e8],
  minArea: [1, 2000],
  minFloor: [1, 200],
  maxFloor: [1, 200],
  minSunHours: [0.5, 16],
} as const;

/** Keeps only values that make sense. Anything else, from a model or a visitor, is dropped. */
export function cleanFilters(input: unknown): Filters {
  const from = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const out: Filters = { ...NO_FILTERS };
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const raw = from[key];
    if (raw === null || raw === undefined || raw === '') continue;
    const value = Number(raw);
    const [low, high] = LIMITS[key];
    if (Number.isFinite(value) && value >= low && value <= high) out[key] = value;
  }
  const pick = <T extends string>(options: readonly T[], value: unknown) => options.find((o) => o === value) ?? null;
  out.sunTime = pick(SUN_TIMES, from.sunTime);
  out.facing = pick(DIRECTIONS, from.facing);
  out.sort = pick(SORTS, from.sort);
  out.includeSold = from.includeSold === true;
  if (out.minPrice !== null && out.maxPrice !== null && out.minPrice > out.maxPrice) out.minPrice = null;
  if (out.minBedrooms !== null && out.maxBedrooms !== null && out.minBedrooms > out.maxBedrooms) out.maxBedrooms = null;
  if (out.minFloor !== null && out.maxFloor !== null && out.minFloor > out.maxFloor) out.maxFloor = null;
  return out;
}

export const isEmpty = (f: Filters) => Object.entries(f).every(([, value]) => value === null || value === false);

export interface Facts {
  id: string;
  floor: number;
  bedrooms: number;
  area: number;
  facing: string[];
  price: number;
  status: Status;
  sun: DaySun;
}

/** Picks and orders flats. It can only return flats it was given. */
export function applyFilters(flats: readonly Facts[], f: Filters): Facts[] {
  const least = (value: number, limit: number | null) => limit === null || value >= limit;
  const most = (value: number, limit: number | null) => limit === null || value <= limit;
  const found = flats.filter(
    (flat) =>
      (f.includeSold || flat.status === 'available') &&
      least(flat.bedrooms, f.minBedrooms) &&
      most(flat.bedrooms, f.maxBedrooms) &&
      least(flat.price, f.minPrice) &&
      most(flat.price, f.maxPrice) &&
      least(flat.area, f.minArea) &&
      least(flat.floor, f.minFloor) &&
      most(flat.floor, f.maxFloor) &&
      least(flat.sun.total, f.minSunHours) &&
      (f.sunTime === null || flat.sun[f.sunTime] >= SUNNY_HOURS) &&
      (f.facing === null || flat.facing.some((side) => side.split('-').includes(f.facing!))),
  );
  const order: Record<NonNullable<Filters['sort']>, (a: Facts, b: Facts) => number> = {
    sun: (a, b) => b.sun[f.sunTime ?? 'total'] - a.sun[f.sunTime ?? 'total'],
    price: (a, b) => a.price - b.price,
    size: (a, b) => b.area - a.area,
    height: (a, b) => b.floor - a.floor,
  };
  return found.sort(order[f.sort ?? (f.sunTime ? 'sun' : 'price')]);
}
