import { type BufferGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { SLAB, SLAB_EDGE, type Building, type Flat, type Floor } from '../building/plan.ts';
import type { Rect } from '../building/types.ts';
import { Mesher } from './mesher.ts';

export const PLASTER = '#f3efe8';
export const CUT = 1.35;
const CUT_FACE = '#2a535e';
const OUTER = 0.2;
const INNER = 0.08;

/** Several whole floors as one shape, so they cost one draw call. */
export function floorsGeometry(building: Building, floors: Floor[]) {
  const m = new Mesher();
  for (const floor of floors) addFloor(m, building, floor);
  return m.build();
}
export const cutGeometry = (building: Building, floor: Floor) => addFloor(new Mesher(), building, floor, CUT).build();

/**
 * One floor: slab, walls, window frames and balconies. With `cut`, everything above that height is left out and
 * the cut walls get a dark top, as on an architect's plan.
 */
function addFloor(m: Mesher, building: Building, floor: Floor, cut?: number): Mesher {
  const { wall, slab, frame } = building.data.colours;
  const y0 = floor.base;
  const limit = cut === undefined ? Infinity : y0 + cut;
  const box = (x0: number, a: number, z0: number, x1: number, b: number, z1: number, hex: string) =>
    m.box(x0, a, z0, x1, Math.min(b, limit), z1, hex);

  const below = building.floors[floor.number - 2]?.layout.plate ?? [];
  const slabRect = ([x, z, w, d]: Rect, drop: number) =>
    m.box(x - SLAB_EDGE, y0 - SLAB, z - SLAB_EDGE, x + w + SLAB_EDGE, y0 - drop, z + d + SLAB_EDGE, slab);
  for (const rect of below) slabRect(rect, 0.03);
  for (const rect of floor.layout.plate) slabRect(rect, 0);
  if (cut === undefined && floor.number === building.floors.length) {
    const top = y0 + floor.height;
    for (const [x, z, w, d] of floor.layout.plate) {
      m.box(x - 0.5, top - SLAB, z - 0.5, x + w + 0.5, top, z + d + 0.5, slab);
      m.box(x + 1, top, z + 1, x + w - 1, top + 0.12, z + d - 1, '#b9c4bd');
    }
    const [x, z, w, d] = floor.layout.core;
    m.box(x + 1, top, z + 0.6, x + w - 1, top + 2.3, z + d - 1, wall);
  }

  if (cut !== undefined) {
    const [x, z, w, d] = floor.layout.core;
    m.box(x, limit, z, x + w, limit + 0.01, z + d, CUT_FACE);
  }

  for (const piece of floor.walls) {
    const { axis, line, from, to, outside } = piece;
    const a = y0 + piece.sill;
    const b = y0 + piece.top;
    if (a >= limit) continue;
    const slice = (l0: number, l1: number, grow: number, hex: string) =>
      axis === 'x'
        ? box(from - grow, a, line + l0, to + grow, b, line + l1, hex)
        : box(line + l0, a, from - grow, line + l1, b, to + grow, hex);
    const cap = (l0: number, l1: number, grow: number) => {
      if (b < limit) return;
      if (axis === 'x') m.box(from - grow, limit, line + l0, to + grow, limit + 0.012, line + l1, CUT_FACE);
      else m.box(line + l0, limit, from - grow, line + l1, limit + 0.012, to + grow, CUT_FACE);
    };
    if (outside) {
      const sign = outside === 's' || outside === 'e' ? 1 : -1;
      const band = (near: number, far: number): [number, number] => (sign > 0 ? [near, far] : [-far, -near]);
      // Only the ends of a full-height run turn a corner; pieces over a window must stay inside the hole.
      const corner = piece.sill === 0 && piece.top > 2.6 ? OUTER : 0;
      const ends = floor.windows.some((w) => w.axis === axis && w.line === line && (w.to === from || w.from === to));
      slice(...band(0, OUTER), ends ? 0 : corner, wall);
      if (ends && corner) {
        // One end meets a window, the other may be a corner of the building.
        const free = floor.windows.some((w) => w.axis === axis && w.line === line && w.to === from) ? 1 : -1;
        const both = free === 1 && floor.windows.some((w) => w.axis === axis && w.line === line && w.from === to);
        if (!both) {
          const [l0, l1] = band(0, OUTER);
          const [p, q] = free === 1 ? [to, to + OUTER] : [from - OUTER, from];
          if (axis === 'x') box(p, a, line + l0, q, b, line + l1, wall);
          else box(line + l0, a, p, line + l1, b, q, wall);
        }
      }
      slice(...band(-INNER, 0), 0, PLASTER);
      cap(...band(-INNER, OUTER), 0);
    } else {
      slice(-0.06, 0.06, 0, PLASTER);
      cap(-0.06, 0.06, 0);
    }
  }

  for (const w of floor.windows) {
    const bar = 0.06;
    const depth = 0.05;
    const upright = (at: number) =>
      w.axis === 'x'
        ? box(at, y0 + w.sill, w.line - depth, at + bar, y0 + w.top, w.line + depth, frame)
        : box(w.line - depth, y0 + w.sill, at, w.line + depth, y0 + w.top, at + bar, frame);
    const rail = (y: number) =>
      y < limit &&
      (w.axis === 'x'
        ? box(w.from, y, w.line - depth, w.to, y + bar, w.line + depth, frame)
        : box(w.line - depth, y, w.from, w.line + depth, y + bar, w.to, frame));
    const panes = Math.max(1, Math.round((w.to - w.from) / 1.3));
    for (let i = 0; i <= panes; i++) upright(w.from + ((w.to - w.from - bar) * i) / panes);
    rail(y0 + w.sill);
    rail(y0 + w.top - bar);
  }

  for (const [x, z, w, d] of floor.layout.balconies) {
    m.box(x, y0 - SLAB, z, x + w, y0, z + d, slab);
    // Railing on the sides that do not touch the building.
    const touches = (px: number, pz: number) =>
      floor.layout.plate.some(([a, b, c, e]) => px >= a - 0.01 && px <= a + c + 0.01 && pz >= b - 0.01 && pz <= b + e + 0.01);
    const sides: [number, number, number, number][] = [
      [x, z, x + w, z],
      [x, z + d, x + w, z + d],
      [x, z, x, z + d],
      [x + w, z, x + w, z + d],
    ];
    for (const [ax, az, bx, bz] of sides) {
      if (touches((ax + bx) / 2, (az + bz) / 2)) continue;
      const inX = ax === x + w ? -0.05 : 0;
      const inZ = az === z + d ? -0.05 : 0;
      m.box(ax + inX, y0 + 1.02, az + inZ, bx + inX + 0.05, y0 + 1.07, bz + inZ + 0.05, frame);
      const length = bx - ax + bz - az;
      const count = Math.round(length / 0.16);
      for (let i = 0; i <= count; i++) {
        const px = ax + inX + ((bx - ax) * i) / count;
        const pz = az + inZ + ((bz - az) * i) / count;
        m.box(px, y0, pz, px + 0.025, y0 + 1.02, pz + 0.025, frame);
      }
    }
  }
  return m;
}

export function glassGeometry(floors: Floor[], cut?: number) {
  const m = new Mesher();
  for (const [floor, w] of floors.flatMap((f) => f.windows.map((v) => [f, v] as const))) {
    const top = cut === undefined ? w.top : Math.min(w.top, cut);
    const [a, b] = [floor.base + w.sill, floor.base + top];
    if (w.axis === 'x') m.box(w.from, a, w.line - 0.01, w.to, b, w.line + 0.01, '#ffffff');
    else m.box(w.line - 0.01, a, w.from, w.line + 0.01, b, w.to, '#ffffff');
  }
  return m.build();
}

/** Floor finish inside the flats, a little above the slab. */
export function finishGeometry(floor: Floor, wet: boolean) {
  const m = new Mesher();
  for (const unit of floor.layout.units) {
    for (const { kind, rect } of unit.rooms) {
      if ((kind === 'bath') !== wet) continue;
      const [x, z, w, d] = rect;
      m.box(x, floor.base, z, x + w, floor.base + 0.015, z + d, '#ffffff');
    }
  }
  return m.build();
}

/** The space a flat takes up, for picking and highlighting it. */
export function flatVolume(flat: Flat, floor: Floor, grow = 0.24) {
  const m = new Mesher();
  for (const {
    rect: [x, z, w, d],
  } of flat.rooms) {
    m.box(x - grow, floor.base, z - grow, x + w + grow, floor.base + floor.height - SLAB, z + d + grow, '#ffffff');
  }
  return m.build();
}

export function veilGeometry(building: Building, flat: Flat | undefined) {
  const m = new Mesher();
  const others = flat ? building.flats.filter((f) => f.floor === flat.floor && f !== flat) : [];
  for (const other of others) {
    const y = building.floors[other.floor - 1]!.base + CUT + 0.02;
    for (const {
      rect: [x, z, w, d],
    } of other.rooms)
      m.box(x, y, z, x + w, y + 0.005, z + d, '#ffffff');
  }
  return m.build();
}

/** Small repeatable random numbers, so the far city looks the same every time. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const inside = ([x, z, w, d]: Rect, px: number, pz: number, margin: number) =>
  px > x - margin && px < x + w + margin && pz > z - margin && pz < z + d + margin;

/** Keeps the window pattern on the walls and off the roofs. */
function plainRoofs(geometry: BufferGeometry) {
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) if (normal.getY(i) !== 0) uv.setXY(i, 0, 0);
  return geometry;
}

export function neighbourGeometry(building: Building) {
  const m = new Mesher();
  for (const [x, z, w, d, h] of building.data.surroundings.blocks) {
    m.box(x, 0, z, x + w, h, z + d, '#e9ebe8');
    m.box(x - 0.25, h, z - 0.25, x + w + 0.25, h + 0.5, z + d + 0.25, '#f4f4f0');
  }
  return plainRoofs(m.build());
}

export function farGeometry(building: Building) {
  const { far, water } = building.data.surroundings;
  const next = random(far.seed);
  const m = new Mesher();
  for (let i = 0; i < far.count; i++) {
    const angle = next() * Math.PI * 2;
    const distance = far.from + (far.to - far.from) * Math.sqrt(next());
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const w = 14 + next() * 22;
    const d = 14 + next() * 22;
    const h = far.low + (far.high - far.low) * next() ** 2;
    if (water && inside(water, x, z, 24)) continue;
    m.box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, '#e4e8e6');
  }
  return plainRoofs(m.build());
}

export function treeGeometry(building: Building) {
  const m = new Mesher();
  const crown = new IcosahedronGeometry(1, 2);
  const trunk = new CylinderGeometry(0.12, 0.18, 1, 6);
  const next = random(3);
  const none = new Quaternion();
  for (const [x, z, h] of building.data.surroundings.trees) {
    const r = h * 0.3;
    m.add(trunk, new Matrix4().compose(new Vector3(x, h * 0.25, z), none, new Vector3(1, h * 0.5, 1)), '#6b5a4c');
    for (let i = 0; i < 4; i++) {
      const s = r * (0.65 + next() * 0.4);
      const at = new Vector3(x + (next() - 0.5) * r * 1.3, h - r * 1.1 + (next() - 0.4) * r, z + (next() - 0.5) * r * 1.3);
      m.add(crown, new Matrix4().compose(at, none, new Vector3(s, s * 0.92, s)), next() > 0.5 ? '#7d9483' : '#8aa08c');
    }
  }
  return m.build();
}
