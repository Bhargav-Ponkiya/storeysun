import type { Box, Place, WindowPoint } from '../sun/hours.ts';
import type { BuildingData, Layout, Rect, RoomKind, Side, Status } from './types.ts';

export const SLAB = 0.25;
export const SLAB_EDGE = 0.3;
const DOOR_TOP = 2.1;

export const FACING: Record<Side, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

export interface Opening {
  /** 'x' for a wall that runs along x, 'z' for one that runs along z. */
  axis: 'x' | 'z';
  line: number;
  from: number;
  to: number;
  sill: number;
  top: number;
}
export interface PlanWindow extends Opening {
  unit: string;
  room: number;
  side: Side;
}
export interface WallPiece extends Opening {
  /** For an outside wall, the side the weather is on. */
  outside: Side | null;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

function edge([x, z, w, d]: Rect, side: Side) {
  return side === 'n' || side === 's'
    ? { axis: 'x' as const, line: round(side === 'n' ? z : z + d), start: x, end: round(x + w) }
    : { axis: 'z' as const, line: round(side === 'w' ? x : x + w), start: z, end: round(z + d) };
}

/** Turns a layout's rooms into walls with holes for windows and doors. */
export function planWalls(layout: Layout, height: number): { walls: WallPiece[]; windows: PlanWindow[]; doors: Opening[] } {
  const windows: PlanWindow[] = [];
  const doors: Opening[] = [];
  const edges: { axis: 'x' | 'z'; line: number; start: number; end: number; side: Side; open: boolean }[] = [];

  for (const unit of layout.units) {
    unit.rooms.forEach((room, index) => {
      for (const side of ['n', 'e', 's', 'w'] as const) {
        edges.push({ ...edge(room.rect, side), side, open: room.open?.includes(side) ?? false });
      }
      for (const [side, at, width, sill = 0, top = 2.45] of room.windows ?? []) {
        const e = edge(room.rect, side);
        const from = round(e.start + at);
        windows.push({ axis: e.axis, line: e.line, from, to: round(from + width), sill, top, unit: unit.key, room: index, side });
      }
      for (const [side, at, width] of room.doors ?? []) {
        const e = edge(room.rect, side);
        const from = round(e.start + at);
        doors.push({ axis: e.axis, line: e.line, from, to: round(from + width), sill: 0, top: DOOR_TOP });
      }
    });
  }
  for (const side of ['n', 'e', 's', 'w'] as const) edges.push({ ...edge(layout.core, side), side, open: false });

  const walls: WallPiece[] = [];
  const lines = new Map<string, typeof edges>();
  for (const e of edges) {
    const key = `${e.axis}${e.line}`;
    lines.set(key, [...(lines.get(key) ?? []), e]);
  }
  for (const group of lines.values()) {
    const { axis, line } = group[0]!;
    const cuts = [...new Set(group.flatMap((e) => [e.start, e.end]))].sort((a, b) => a - b);
    // Straight runs of wall that are the same kind from end to end.
    const runs: { from: number; to: number; outside: Side | null }[] = [];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const from = cuts[i]!;
      const to = cuts[i + 1]!;
      const here = group.filter((e) => e.start <= from && e.end >= to);
      if (!here.length || (here.length > 1 && here.some((e) => e.open))) continue;
      const outside = here.length === 1 ? here[0]!.side : null;
      const last = runs.at(-1);
      if (last && last.to === from && last.outside === outside) last.to = to;
      else runs.push({ from, to, outside });
    }
    const holes = [...windows, ...doors].filter((h) => h.axis === axis && h.line === line);
    for (const run of runs) {
      const piece = { axis, line, outside: run.outside };
      let at = run.from;
      for (const hole of holes.filter((h) => h.from < run.to && h.to > run.from).sort((a, b) => a.from - b.from)) {
        if (hole.from > at) walls.push({ ...piece, from: at, to: hole.from, sill: 0, top: height });
        if (hole.sill > 0) walls.push({ ...piece, from: hole.from, to: hole.to, sill: 0, top: hole.sill });
        if (hole.top < height) walls.push({ ...piece, from: hole.from, to: hole.to, sill: hole.top, top: height });
        at = hole.to;
      }
      if (at < run.to) walls.push({ ...piece, from: at, to: run.to, sill: 0, top: height });
    }
  }
  return { walls, windows, doors };
}

export interface Room {
  name: string;
  kind: RoomKind;
  rect: Rect;
  windows: PlanWindow[];
}

export interface Flat {
  id: string;
  /** 1 is the ground floor. */
  floor: number;
  key: string;
  rooms: Room[];
  bedrooms: number;
  area: number;
  /** Sides its living room windows face, by the compass: "south-west". */
  facing: string[];
  listPrice: number;
  listStatus: Status;
}

export interface Floor {
  number: number;
  base: number;
  height: number;
  layout: Layout;
  walls: WallPiece[];
  windows: PlanWindow[];
  doors: Opening[];
}

export interface Building {
  data: BuildingData;
  place: Place;
  floors: Floor[];
  flats: Flat[];
  height: number;
  /** Middle of the building on the plan. */
  centre: [number, number];
  blockers: Box[];
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const SIDE_DEGREES: Record<Side, number> = { n: 0, e: 90, s: 180, w: 270 };
export const compass = (degrees: number) => COMPASS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8]!;

const isHome = (kind: RoomKind) => kind === 'living' || kind === 'dining' || kind === 'bed' || kind === 'study';

export function windowPoint(w: PlanWindow, base: number): WindowPoint {
  const facing = FACING[w.side];
  const along = (w.from + w.to) / 2;
  const out = 0.02;
  const x = w.axis === 'x' ? along : w.line + facing[0] * out;
  const z = w.axis === 'x' ? w.line + facing[1] * out : along;
  return { at: [x, base + (w.sill + w.top) / 2, z], facing };
}

/** The windows that count for a flat's sun: living rooms, bedrooms and studies, not bathrooms. */
export const sunWindows = (room: Room) => (isHome(room.kind) ? room.windows : []);

const grow = ([x, z, w, d]: Rect, by: number, y0: number, y1: number): Box => [x - by, y0, z - by, x + w + by, y1, z + d + by];

export function buildBuilding(data: BuildingData): Building {
  const floors: Floor[] = [];
  const flats: Flat[] = [];
  const blockers: Box[] = [];
  let base = 0;

  data.floors.forEach((name, index) => {
    const layout = data.layouts[name];
    if (!layout) throw new Error(`${data.id}: floor ${index + 1} uses the layout "${name}", which is not in "layouts"`);
    const height = index === 0 ? data.groundHeight : data.storeyHeight;
    const number = index + 1;
    const plan = planWalls(layout, height - SLAB);
    floors.push({ number, base, height, layout, ...plan });

    for (const rect of layout.plate) {
      blockers.push(grow(rect, 0, base, base + height));
      blockers.push(grow(rect, SLAB_EDGE, base + height - SLAB, base + height));
    }
    for (const rect of layout.balconies) blockers.push(grow(rect, 0, base - SLAB, base));

    for (const unit of layout.units) {
      if (!unit.key) continue;
      const rooms = unit.rooms.map((room, i) => ({
        name: room.name,
        kind: room.kind,
        rect: room.rect,
        windows: plan.windows.filter((w) => w.unit === unit.key && w.room === i),
      }));
      const id = `${number}${unit.key}`;
      const prices = data.prices[name];
      const price = typeof prices === 'object' ? prices[unit.key] : undefined;
      if (price === undefined) throw new Error(`${data.id}: no price for flat type ${unit.key} in the layout "${name}"`);
      const living = rooms.filter((r) => r.kind === 'living').flatMap((r) => r.windows);
      flats.push({
        id,
        floor: number,
        key: unit.key,
        rooms,
        bedrooms: rooms.filter((r) => r.kind === 'bed').length,
        area: Math.round(rooms.reduce((sum, r) => sum + r.rect[2] * r.rect[3], 0)),
        facing: [...new Set(living.map((w) => compass(SIDE_DEGREES[w.side] + data.bearing)))],
        listPrice: price + data.prices.perFloor * index,
        listStatus: data.sold.includes(id) ? 'sold' : data.reserved.includes(id) ? 'reserved' : 'available',
      });
    }
    base += height;
  });
  for (const [x, z, w, d, h] of data.surroundings.blocks) blockers.push([x, 0, z, x + w, h, z + d]);

  const plate = data.layouts[data.floors[1] ?? data.floors[0]!]!.plate;
  const x0 = Math.min(...plate.map((r) => r[0]));
  const x1 = Math.max(...plate.map((r) => r[0] + r[2]));
  const z0 = Math.min(...plate.map((r) => r[1]));
  const z1 = Math.max(...plate.map((r) => r[1] + r[3]));
  return {
    data,
    place: { latitude: data.latitude, longitude: data.longitude, timeZone: data.timeZone, bearing: data.bearing },
    floors,
    flats,
    height: base,
    centre: [(x0 + x1) / 2, (z0 + z1) / 2],
    blockers,
  };
}

export const floorOf = (building: Building, flat: Flat) => building.floors[flat.floor - 1]!;
