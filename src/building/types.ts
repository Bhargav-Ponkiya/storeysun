// The shape of a building file. docs/add-a-building.md explains it in plain words.
// Everything is in metres. x runs along the plan's top edge, z runs down the page. The page's top is "north",
// turned clockwise from true north by `bearing` degrees.

/** [x, z, width along x, depth along z] */
export type Rect = [number, number, number, number];
export type Side = 'n' | 'e' | 's' | 'w';
export type RoomKind = 'living' | 'dining' | 'bed' | 'study' | 'bath' | 'hall' | 'shop' | 'lobby' | 'core';
export type Status = 'available' | 'reserved' | 'sold';

export interface RoomData {
  name: string;
  kind: RoomKind;
  rect: Rect;
  /** [side, distance from the side's west or north end, width, sill height = 0, top = 2.45] */
  windows?: [Side, number, number, number?, number?][];
  /** [side, distance from the side's west or north end, width] */
  doors?: [Side, number, number][];
  /** Sides with no wall to the next room. */
  open?: Side[];
}

export interface Layout {
  plate: Rect[];
  core: Rect;
  units: { key: string; rooms: RoomData[] }[];
  balconies: Rect[];
}

export interface BuildingData {
  id: string;
  name: string;
  city: string;
  country: string;
  about: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  bearing: number;
  currency: string;
  storeyHeight: number;
  groundHeight: number;
  colours: { wall: string; slab: string; frame: string };
  layouts: Record<string, Layout>;
  /** One layout name per floor, from the ground up. */
  floors: string[];
  prices: { perFloor: number } & Record<string, Record<string, number> | number>;
  sold: string[];
  reserved: string[];
  surroundings: {
    /** [x, z, width, depth, height] */
    blocks: [number, number, number, number, number][];
    /** [x, z, height] */
    trees: [number, number, number][];
    water?: Rect;
    far: { seed: number; count: number; from: number; to: number; low: number; high: number };
  };
}
