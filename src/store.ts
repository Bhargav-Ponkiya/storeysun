import { create } from 'zustand';
import { buildings, findBuilding } from './building/index.ts';
import type { Building } from './building/plan.ts';
import type { Status } from './building/types.ts';
import { dayOfYear } from './sun/clock.ts';
import { STEP, YEAR, type SunTable } from './sun/flats.ts';
import { daylight } from './sun/hours.ts';
import { fromDayOfYear } from './sun/clock.ts';

export type View =
  | { kind: 'building' }
  | { kind: 'floor'; floor: number }
  | { kind: 'flat'; flat: string }
  | { kind: 'window'; flat: string; room: number };

export interface Offer {
  price: number;
  status: Status;
}

interface State {
  building: Building;
  view: View;
  /** Day of the year, 1 to 365. */
  day: number;
  /** Clock time in the building's city, minutes after midnight. */
  minute: number;
  playing: boolean;
  offers: Record<string, Offer>;
  sun: SunTable | null;
  /** Flats that match the search, or null when nothing is being searched for. */
  matches: Set<string> | null;
  pointed: string | null;
  /** True when this device can't move the 3D picture smoothly, even at its lowest quality. */
  slow: boolean;
  set: (change: Partial<State>) => void;
  openBuilding: (id: string) => void;
  open: (view: View) => void;
}

const listOffers = (building: Building) =>
  Object.fromEntries(building.flats.map((f) => [f.id, { price: f.listPrice, status: f.listStatus }]));

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What the address says: the building, the open flat, the date and the hour. */
function readAddress() {
  const query = new URLSearchParams(location.search);
  const number = (name: string, low: number, high: number) => {
    const value = Number(query.get(name) ?? NaN);
    return value >= low && value <= high ? Math.round(value) : undefined;
  };
  const building = findBuilding(query.get('building'));
  const flat = building.flats.find((f) => f.id === query.get('flat'));
  const view: View = flat ? { kind: 'flat', flat: flat.id } : { kind: 'building' };
  return { building, view, day: number('day', 1, 365), minute: number('minute', 0, 1439) };
}
const first = readAddress();
const now = new Date();

export const useStore = create<State>((set, get) => ({
  building: first.building,
  view: first.view,
  day: first.day ?? dayOfYear({ year: YEAR, month: now.getMonth() + 1, day: now.getDate() }),
  minute: first.minute ?? 960,
  playing: false,
  offers: listOffers(first.building),
  sun: null,
  matches: null,
  pointed: null,
  slow: false,
  set,
  openBuilding(id) {
    const building = findBuilding(id);
    set({ building, view: { kind: 'building' }, offers: listOffers(building), sun: null, matches: null, pointed: null });
    computeSun();
    const url = new URL(location.href);
    url.search = building === buildings[0] ? '' : `?building=${building.data.id}`;
    history.replaceState(null, '', url);
  },
  open(view) {
    const { building, day, minute, view: before } = get();
    set({ view, pointed: null });
    const url = new URL(location.href);
    url.search = '';
    if (building !== buildings[0]) url.searchParams.set('building', building.data.id);
    if (view.kind === 'flat' || view.kind === 'window') {
      url.searchParams.set('flat', view.flat);
      url.searchParams.set('day', String(day));
      url.searchParams.set('minute', String(Math.round(minute)));
    }
    // Opening or closing a flat is a step that the browser's Back button can undo.
    if (flatOf(building, before) !== flatOf(building, view)) history.pushState(null, '', url);
    else history.replaceState(null, '', url);
  },
}));

addEventListener('popstate', () => {
  const { building, view } = readAddress();
  if (building !== useStore.getState().building) {
    useStore.setState({ building, offers: listOffers(building), sun: null, matches: null });
    computeSun();
  }
  useStore.setState({ view, pointed: null });
});

export const flatOf = (building: Building, view: View) =>
  view.kind === 'flat' || view.kind === 'window' ? building.flats.find((f) => f.id === view.flat) : undefined;
export const floorNumber = (building: Building, view: View) =>
  view.kind === 'floor' ? view.floor : flatOf(building, view)?.floor;

export const dateOf = (day: number) => fromDayOfYear(YEAR, day);

let lastDaylight: { building: Building; day: number; times: { rise: number; set: number } } | undefined;
/** Finding sunrise means looking at every minute of the day, so the answer is kept until the date changes. */
export function daylightOf(building: Building, day: number) {
  if (lastDaylight?.building !== building || lastDaylight.day !== day) {
    lastDaylight = { building, day, times: daylight(dateOf(day), building.place) ?? { rise: 0, set: 1439 } };
  }
  return lastDaylight.times;
}

let worker: Worker | undefined;
/** Works out the hours of sun for every flat, away from the main thread so the picture never stutters. */
export function computeSun() {
  worker ??= new Worker(new URL('./sun/worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<{ id: string; table: SunTable; milliseconds: number }>) => {
    if (data.id !== useStore.getState().building.data.id) return;
    useStore.setState({ sun: data.table });
    performance.measure('sun table', { start: performance.now() - data.milliseconds, duration: data.milliseconds });
  };
  worker.postMessage(useStore.getState().building.data);
}

/** Runs the clock from sunrise to sunset, or between two times, and stops. */
export function playDay(from?: number, to?: number, seconds = 14) {
  const { building, day } = useStore.getState();
  const { rise, set } = daylightOf(building, day);
  const start = from ?? rise - 20;
  const end = to ?? set + 40;
  let begun: number | undefined;
  useStore.setState({ playing: true, minute: start });
  const frame = (time: number) => {
    if (!useStore.getState().playing) return;
    begun ??= time;
    const t = Math.min(1, (time - begun) / (seconds * 1000));
    useStore.setState({ minute: start + (end - start) * t, playing: t < 1 });
    if (t < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
export const stopPlaying = () => useStore.setState({ playing: false });
export { STEP };
