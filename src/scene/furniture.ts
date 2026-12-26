import { IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Flat, Floor, Room } from '../building/plan.ts';
import { Mesher } from './mesher.ts';

const OAK = '#b58a63';
const LINEN = '#e9e3d8';
const WHITE = '#f6f4ef';
const SOFA = '#5d7f86';
const RUG = '#d9c8b4';
const CLAY = '#c4785c';
const LEAF = '#5f7d62';
const STONE = '#cfd0ca';

/** Simple furniture for scale, placed by rule from the size of each room. */
export function furnitureGeometry(flats: Flat[], floor: Floor) {
  const m = new Mesher();
  const y = floor.base + 0.015;
  const box = (x: number, z: number, w: number, d: number, h: number, hex: string, up = 0) =>
    m.box(x, y + up, z, x + w, y + up + h, z + d, hex);
  const none = new Quaternion();
  const soft = (x: number, z: number, w: number, d: number, h: number, hex: string, up = 0) => {
    const radius = Math.min(w, d, h) * 0.3;
    const geometry = new RoundedBoxGeometry(w, h, d, 3, radius);
    m.add(geometry, new Matrix4().makeTranslation(x + w / 2, y + up + h / 2, z + d / 2), hex);
  };
  const plant = (x: number, z: number) => {
    box(x - 0.17, z - 0.17, 0.34, 0.34, 0.36, CLAY);
    for (const [dx, dy, dz, s] of [
      [0, 0.75, 0, 0.32],
      [0.14, 1.02, 0.08, 0.24],
      [-0.12, 1, -0.1, 0.22],
    ] as const) {
      const at = new Matrix4().compose(new Vector3(x + dx, y + dy, z + dz), none, new Vector3(s, s, s));
      m.add(new IcosahedronGeometry(1, 1), at, LEAF);
    }
  };

  const rooms: Record<string, (room: Room) => void> = {
    living({ rect: [x, z, w, d], windows }) {
      // Kitchen along the wall furthest from the main window, sofa and rug near the light.
      const main = windows.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a), windows[0]!);
      const alongX = main?.axis !== 'z';
      const kitchenLow = main?.side === 's' || main?.side === 'e';
      if (alongX) {
        const kz = kitchenLow ? z + 0.1 : z + d - 0.7;
        const length = Math.min(3, w * 0.42);
        const kx = w > 6.2 || d < 6 ? x + w - length - 0.15 : x + 0.15;
        box(kx, kz, length, 0.6, 0.88, WHITE);
        box(kx - 0.02, kz - 0.01, length + 0.04, 0.62, 0.04, STONE, 0.88);
        const rz = kitchenLow ? z + d - 3.1 : z + 0.7;
        box(x + 1, rz, 2.9, 2.1, 0.02, RUG);
        soft(x + 0.35, rz + 0.1, 0.92, 2, 0.42, SOFA, 0.06);
        soft(x + 0.2, rz + 0.1, 0.28, 2, 0.8, SOFA, 0.06);
        soft(x + 0.55, rz + 0.18, 0.7, 0.9, 0.18, LINEN, 0.44);
        soft(x + 0.55, rz + 1.12, 0.7, 0.9, 0.18, LINEN, 0.44);
        box(x + 1.9, rz + 0.55, 0.65, 1.1, 0.06, OAK, 0.32);
        box(x + 2, rz + 0.7, 0.08, 0.8, 0.32, OAK);
        const tx = x + w - 2.5;
        const tz = kitchenLow ? z + d - 2.4 : z + 1.2;
        table(tx, tz);
      } else {
        const kx = kitchenLow ? x + 0.1 : x + w - 0.7;
        box(kx, z + 0.15, 0.6, 2.8, 0.88, WHITE);
        box(kx - 0.01, z + 0.13, 0.62, 2.84, 0.04, STONE, 0.88);
        const rx = kitchenLow ? x + w - 3.2 : x + 0.9;
        box(rx, z + d - 3, 2.3, 2.5, 0.02, RUG);
        soft(rx + 0.1, z + d - 1.05, 2, 0.9, 0.42, SOFA, 0.06);
        soft(rx + 0.1, z + d - 0.42, 2, 0.28, 0.8, SOFA, 0.06);
        box(rx + 0.55, z + d - 2.3, 1.1, 0.65, 0.06, OAK, 0.32);
        box(rx + 0.7, z + d - 2.1, 0.8, 0.08, 0.32, OAK);
        table(kitchenLow ? x + w - 2.6 : x + 1, z + 1.2);
      }
      plant(x + w - 0.5, z + d - 0.5);
    },
    dining({ rect: [x, z, w, d] }) {
      table(x + w / 2 - 0.8, z + d / 2 - 0.45);
      box(x + 0.6, z + 0.1, w - 0.9, 0.6, 0.88, WHITE);
      box(x + 0.58, z + 0.09, w - 0.86, 0.62, 0.04, STONE, 0.88);
    },
    bed({ rect: [x, z, w, d], windows }) {
      const double = Math.min(w, d) > 2.7;
      const bw = double ? 1.6 : 1.2;
      const windowSouth = windows.some((v) => v.side === 's');
      // Head of the bed on a side wall if the room is wide enough, otherwise beside it.
      const bx = x + 0.15;
      const bz = windowSouth ? z + Math.max(0.9, d / 2 - bw / 2) : z + d / 2 - bw / 2;
      box(bx, bz - 0.05, 0.08, bw + 0.1, 0.95, OAK);
      box(bx + 0.05, bz, 2, bw, 0.24, OAK, 0.06);
      soft(bx + 0.08, bz + 0.03, 1.95, bw - 0.06, 0.24, WHITE, 0.28);
      soft(bx + 0.8, bz, 1.26, bw, 0.2, double ? CLAY : SOFA, 0.36);
      const pillows = double ? 2 : 1;
      for (let i = 0; i < pillows; i++) soft(bx + 0.14, bz + 0.12 + i * 0.75, 0.42, 0.6, 0.14, LINEN, 0.5);
      if (bz - z > 0.6) box(bx, bz - 0.5, 0.42, 0.4, 0.45, OAK);
      if (w > 3.4) box(x + w - 0.65, z + (windowSouth ? 1.1 : d - 1.6), 0.55, 1.4, 2.1, WHITE);
    },
    study({ rect: [x, z, , d] }) {
      box(x + 0.15, z + d / 2 - 0.7, 0.65, 1.4, 0.05, OAK, 0.7);
      box(x + 0.2, z + d / 2 - 0.65, 0.5, 0.05, 0.7, OAK);
      box(x + 0.2, z + d / 2 + 0.6, 0.5, 0.05, 0.7, OAK);
      soft(x + 0.95, z + d / 2 - 0.25, 0.5, 0.5, 0.46, SOFA);
    },
    bath({ rect: [x, z, w, d] }) {
      const long = w > d;
      soft(x + w - (long ? 0.8 : 0.85), z + 0.1, 0.72, Math.min(1.6, d - 0.3), 0.5, WHITE);
      soft(x + 0.15, z + d - 0.55, 0.6, 0.45, 0.8, WHITE);
    },
  };
  function table(x: number, z: number) {
    box(x, z, 1.6, 0.9, 0.05, OAK, 0.7);
    for (const [a, b] of [
      [0.05, 0.05],
      [1.49, 0.05],
      [0.05, 0.79],
      [1.49, 0.79],
    ] as const)
      box(x + a, z + b, 0.06, 0.06, 0.7, OAK);
    for (const [a, b] of [
      [0.25, -0.35],
      [0.95, -0.35],
      [0.25, 0.8],
      [0.95, 0.8],
    ] as const)
      soft(x + a, z + b, 0.42, 0.42, 0.46, LINEN);
  }
  for (const flat of flats) for (const room of flat.rooms) rooms[room.kind]?.(room);
  return m.build();
}
