import type { Day } from './clock.ts';
import { averageSun, STEP, YEAR } from './flats.ts';
import { directSun, sunPath, type Box, type DaySun, type WindowPoint } from './hours.ts';

export interface OwnWindow {
  latitude: number;
  longitude: number;
  timeZone: string;
  /** Compass degrees the window faces. */
  facing: number;
  /** 0 is the ground floor. */
  floor: number;
  /** Floors of the building opposite; 0 for none. */
  oppositeFloors: number;
  /** Metres to it. */
  distance: number;
  balconyAbove: boolean;
}

export const STOREY = 3;
export const EYE = 1.5;
export const OPPOSITE_WIDTH = 40;
export const BALCONY = 1.5;

/** Turns the answers into a window that faces plan "north", with the building opposite straight ahead. */
export function windowScene(w: OwnWindow): { point: WindowPoint; boxes: Box[] } {
  const height = w.floor * STOREY + EYE;
  const boxes: Box[] = [];
  if (w.oppositeFloors > 0) {
    boxes.push([-OPPOSITE_WIDTH / 2, 0, -w.distance - 15, OPPOSITE_WIDTH / 2, w.oppositeFloors * STOREY, -w.distance]);
  }
  if (w.balconyAbove) boxes.push([-2.5, height + 1.2, -BALCONY, 2.5, height + 1.4, 0]);
  return { point: { at: [0, height, 0], facing: [0, -1] }, boxes };
}

export function ownWindowSun(w: OwnWindow): { months: DaySun[]; average: DaySun } {
  const { point, boxes } = windowScene(w);
  const place = { latitude: w.latitude, longitude: w.longitude, timeZone: w.timeZone, bearing: w.facing };
  const months = Array.from({ length: 12 }, (_, m) => {
    const day: Day = { year: YEAR, month: m + 1, day: 21 };
    return directSun([point], sunPath(day, place, STEP), boxes, STEP);
  });
  return { months, average: averageSun(months) };
}
