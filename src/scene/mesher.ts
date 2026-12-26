import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three';

// The six faces of a box: normal, then four corners as picks of low (0) or high (1) for x, y, z.
const FACES: [number[], number[][]][] = [
  [
    [1, 0, 0],
    [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  ],
  [
    [-1, 0, 0],
    [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  ],
  [
    [0, 1, 0],
    [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  ],
  [
    [0, -1, 0],
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  ],
  [
    [0, 0, 1],
    [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  ],
  [
    [0, 0, -1],
    [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  ],
];

const colour = new Color();
const point = new Vector3();

/** Collects many coloured shapes into one geometry, so a whole floor is drawn in one call. */
export class Mesher {
  private positions: number[] = [];
  private normals: number[] = [];
  private colours: number[] = [];
  private uvs: number[] = [];
  private index: number[] = [];

  /** A box between two corners. Texture coordinates are in metres. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: string) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return this;
    colour.set(hex);
    const low = [x0, y0, z0];
    const high = [x1, y1, z1];
    for (const [normal, corners] of FACES) {
      const first = this.positions.length / 3;
      for (const corner of corners) {
        const p = corner.map((pick, axis) => (pick ? high[axis]! : low[axis]!));
        this.positions.push(p[0]!, p[1]!, p[2]!);
        this.normals.push(normal[0]!, normal[1]!, normal[2]!);
        this.colours.push(colour.r, colour.g, colour.b);
        if (normal[1]) this.uvs.push(p[0]!, p[2]!);
        else this.uvs.push(normal[0] ? p[2]! : p[0]!, p[1]!);
      }
      this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    return this;
  }

  add(geometry: BufferGeometry, matrix: Matrix4, hex: string) {
    colour.set(hex);
    const first = this.positions.length / 3;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.positions.push(point.x, point.y, point.z);
      point.fromBufferAttribute(normal, i).transformDirection(matrix);
      this.normals.push(point.x, point.y, point.z);
      this.colours.push(colour.r, colour.g, colour.b);
      this.uvs.push(0, 0);
    }
    const index = geometry.getIndex();
    for (let i = 0; i < (index?.count ?? position.count); i++) this.index.push(first + (index ? index.getX(i) : i));
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    const attribute = (values: number[], size: number) => new BufferAttribute(new Float32Array(values), size);
    geometry.setAttribute('position', attribute(this.positions, 3));
    geometry.setAttribute('normal', attribute(this.normals, 3));
    geometry.setAttribute('color', attribute(this.colours, 3));
    geometry.setAttribute('uv', attribute(this.uvs, 2));
    geometry.setIndex(this.index);
    return geometry;
  }
}
