import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildBuilding, planWalls } from '../src/building/plan.ts';
import type { BuildingData, Rect } from '../src/building/types.ts';
import { sunTable } from '../src/sun/flats.ts';

const files = readdirSync('data').filter((f) => f.endsWith('.json'));
const load = (file: string) => JSON.parse(readFileSync(`data/${file}`, 'utf8')) as BuildingData;
const area = (r: Rect) => r[2] * r[3];
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) *
  Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));

describe.each(files)('%s', (file) => {
  const data = load(file);
  const building = buildBuilding(data);

  it('has rooms that fill each floor exactly, with no overlaps', () => {
    for (const [name, layout] of Object.entries(data.layouts)) {
      const rooms = [layout.core, ...layout.units.flatMap((u) => u.rooms.map((r) => r.rect))];
      const plate = layout.plate.reduce((sum, r) => sum + area(r), 0);
      expect(
        rooms.reduce((sum, r) => sum + area(r), 0),
        name,
      ).toBeCloseTo(plate, 3);
      rooms.forEach((a, i) => rooms.slice(i + 1).forEach((b) => expect(overlap(a, b), name).toBeLessThan(1e-6)));
    }
  });

  it('puts windows in outside walls and doors in inside walls', () => {
    for (const [name, layout] of Object.entries(data.layouts)) {
      const { walls, windows, doors } = planWalls(layout, 2.85);
      const above = (o: (typeof windows)[number] | (typeof doors)[number]) =>
        walls.find((w) => w.axis === o.axis && w.line === o.line && w.from === o.from && w.to === o.to && w.sill === o.top);
      for (const w of windows) if (w.top < 2.85) expect(above(w)?.outside, `${name} window ${JSON.stringify(w)}`).toBe(w.side);
      for (const d of doors) expect(above(d)?.outside, `${name} door ${JSON.stringify(d)}`).toBeNull();
    }
  });

  it('lets you walk from the lift to every room', () => {
    for (const layout of Object.values(data.layouts)) {
      const { doors } = planWalls(layout, 2.85);
      for (const unit of layout.units.filter((u) => u.key)) {
        const rects = [layout.core, ...unit.rooms.map((r) => r.rect)];
        const at = (x: number, z: number) => rects.findIndex((r) => x > r[0] && x < r[0] + r[2] && z > r[1] && z < r[1] + r[3]);
        const reached = new Set([0]);
        for (let round = 0; round < rects.length; round++) {
          for (const d of doors) {
            const mid = (d.from + d.to) / 2;
            const [a, b] =
              d.axis === 'x' ? [at(mid, d.line - 0.1), at(mid, d.line + 0.1)] : [at(d.line - 0.1, mid), at(d.line + 0.1, mid)];
            if (reached.has(a!)) reached.add(b!);
            else if (reached.has(b!)) reached.add(a!);
          }
          unit.rooms.forEach((room, i) =>
            room.open?.forEach((side) => {
              const [x, z, w, d] = room.rect;
              const next =
                side === 's'
                  ? at(x + w / 2, z + d + 0.1)
                  : side === 'n'
                    ? at(x + w / 2, z - 0.1)
                    : side === 'e'
                      ? at(x + w + 0.1, z + d / 2)
                      : at(x - 0.1, z + d / 2);
              if (reached.has(i + 1)) reached.add(next);
              else if (reached.has(next)) reached.add(i + 1);
            }),
          );
        }
        reached.delete(-1);
        expect(reached.size, `flat type ${unit.key}`).toBe(rects.length);
      }
    }
  });

  it('gives every flat an id, a price and sun numbers that add up', () => {
    const table = sunTable(building);
    expect(new Set(building.flats.map((f) => f.id)).size).toBe(building.flats.length);
    for (const id of [...data.sold, ...data.reserved]) expect(table[id], id).toBeDefined();
    for (const { months } of Object.values(table)) {
      for (const m of months) expect(m.morning + m.midday + m.evening).toBeCloseTo(m.total, 6);
    }
  });
});

describe('the two buildings', () => {
  it('have the promised size', () => {
    const [a, b] = [load('varanda-house.json'), load('wattle-yard.json')].map(buildBuilding);
    expect([a!.floors.length, a!.flats.length]).toEqual([12, 39]);
    expect([b!.floors.length, b!.flats.length]).toEqual([5, 8]);
  });
  it('get more sun higher up, where the neighbours no longer block it', () => {
    const table = sunTable(buildBuilding(load('varanda-house.json')));
    expect(table['10A']!.average.total).toBeGreaterThan(table['2A']!.average.total);
  });
});
