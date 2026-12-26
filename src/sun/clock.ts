// Clock time in a place, without a date library. A clock change is applied to the whole day it happens on.

export interface Day {
  year: number;
  /** 1 to 12 */
  month: number;
  day: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Minutes that a place's clock is ahead of UTC at noon on a day. */
export function offsetMinutes({ year, month, day }: Day, timeZone: string): number {
  const noon = Date.UTC(year, month - 1, day, 12);
  const part = Object.fromEntries(
    formatter(timeZone)
      .formatToParts(noon)
      .map((p) => [p.type, Number(p.value)]),
  );
  return (Date.UTC(part.year!, part.month! - 1, part.day, part.hour, part.minute) - noon) / 60_000;
}

/** Milliseconds since 1970 when a place's clock shows this many minutes after midnight. */
export function toUtc(date: Day, minutes: number, timeZone: string): number {
  return Date.UTC(date.year, date.month - 1, date.day) + (minutes - offsetMinutes(date, timeZone)) * 60_000;
}

export function formatTime(minutes: number) {
  const whole = Math.round(minutes);
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

export const MONTHS = 'January February March April May June July August September October November December'.split(' ');

/** Day 1 is 1 January. */
export function dayOfYear({ year, month, day }: Day): number {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86_400_000) + 1;
}

export function fromDayOfYear(year: number, n: number): Day {
  const d = new Date(Date.UTC(year, 0, n));
  return { year, month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}
