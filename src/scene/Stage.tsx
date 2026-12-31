import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  HemisphereLight,
  DoubleSide,
  FogExp2,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  Spherical,
  SRGBColorSpace,
  Vector3,
  type WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FACING, floorOf, type Building, type Flat, type Floor } from '../building/plan.ts';
import type { Status } from '../building/types.ts';
import { flatOf, floorNumber, reducedMotion, stopPlaying, useStore, type View } from '../store.ts';
import { furnitureGeometry } from './furniture.ts';
import {
  CUT,
  cutGeometry,
  farGeometry,
  finishGeometry,
  flatVolume,
  floorsGeometry,
  glassGeometry,
  neighbourGeometry,
  treeGeometry,
  veilGeometry,
} from './geometry.ts';
import { beams, sunNow } from './light.ts';
import { skyLook, skyMaterial } from './sky.ts';

const SUN_ORANGE = '#f0692a';
const phone = () => Math.min(innerWidth, innerHeight) < 600;

function texture(size: number, draw: (c: CanvasRenderingContext2D) => void, metresX: number, metresY: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(1 / metresX, 1 / metresY);
  t.anisotropy = 8;
  return t;
}

/** Oak boards, drawn once in code: 8 boards of 15 cm over 1.2 m, each with its own tone and joints. */
const boards = () =>
  texture(
    512,
    (c) => {
      const tones = ['#c79f78', '#bf956d', '#cca681', '#b98f68', '#c49b74', '#cfaa86', '#bd936c', '#c6a07b'];
      for (let i = 0; i < 8; i++) {
        c.fillStyle = tones[i]!;
        c.fillRect(0, i * 64, 512, 64);
        for (let g = 0; g < 14; g++) {
          c.strokeStyle = `rgba(90,58,32,${0.03 + ((g * 7 + i * 3) % 5) * 0.012})`;
          c.beginPath();
          const y = i * 64 + ((g * 29 + i * 17) % 62) + 1;
          c.moveTo(0, y);
          c.bezierCurveTo(170, y + 3, 340, y - 3, 512, y);
          c.stroke();
        }
        c.fillStyle = 'rgba(70,44,24,.4)';
        c.fillRect(0, i * 64, 512, 1.5);
        c.fillRect((i * 197) % 512, i * 64, 1.5, 64);
      }
    },
    2.4,
    1.2,
  );
const tiles = () =>
  texture(
    128,
    (c) => {
      c.fillStyle = '#d9dcd8';
      c.fillRect(0, 0, 128, 128);
      c.strokeStyle = '#bfc5c1';
      c.lineWidth = 2;
      c.strokeRect(0, 0, 128, 128);
    },
    0.3,
    0.3,
  );
/** Faint windows for the buildings around, so they give scale without asking for attention. */
const facade = () =>
  texture(
    128,
    (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#c9d2d3';
      c.fillRect(38, 34, 52, 62);
      c.fillStyle = '#dfe4e3';
      c.fillRect(38, 34, 52, 8);
    },
    3.2,
    3.1,
  );

function useDispose<T extends { dispose(): void }>(make: () => T, on: unknown[]): T {
  const value = useMemo(make, on);
  useEffect(() => () => value.dispose(), [value]);
  return value;
}

/** Sky, sunlight and reflections, all from the real position of the sun. */
function Daylight({ savesWork }: { savesWork: { current: boolean } }) {
  const { gl, scene, invalidate } = useThree();
  const light = useRef<DirectionalLight>(null);
  const ambient = useRef<HemisphereLight>(null);
  const sky = useMemo(skyMaterial, []);
  const reflections = useRef<{ make: PMREMGenerator; room: Scene; target?: WebGLRenderTarget; at: number }>(null);
  const drawn = useRef('');
  const skipped = useRef(0);
  useEffect(() => useStore.subscribe(() => invalidate()), [invalidate]);

  useEffect(() => {
    const room = new Scene();
    room.add(new Mesh(new SphereGeometry(10, 24, 16), sky));
    const make = new PMREMGenerator(gl);
    reflections.current = { make, room, at: Infinity };
    return () => {
      reflections.current?.target?.dispose();
      make.dispose();
      reflections.current = null;
    };
  }, [gl, sky]);

  // Runs outside React: the clock moves on every frame while the day plays.
  useFrame(() => {
    const { building, day, minute, view, playing } = useStore.getState();
    const now = `${building.data.id} ${day} ${minute} ${playing} ${JSON.stringify(view)}`;
    if (drawn.current === now || !reflections.current) return;
    drawn.current = now;
    const sun = sunNow(building, day, minute);
    const look = skyLook(sun.altitude);
    const inside = view.kind === 'flat' || view.kind === 'floor';
    const u = sky.uniforms;
    u.top!.value.copy(look.top);
    u.horizon!.value.copy(look.horizon);
    u.ground!.value.copy(look.horizon).multiplyScalar(0.92);
    u.sunColour!.value.copy(look.sun);
    u.sunDirection!.value.set(...sun.direction);
    (scene.fog as FogExp2 | null)?.color.copy(look.horizon);
    scene.environmentIntensity = look.skyStrength * (inside ? 0.42 : 0.5);

    const turn = phone() ? 6 : 3;
    // Reflections are redrawn only when the sun has moved enough to notice.
    const r = reflections.current;
    const step = Math.round(sun.altitude / turn) * 1000 + Math.round(sun.azimuth / (turn * 4));
    if (r && r.at !== step) {
      const next = r.make.fromScene(r.room, 0, 0.1, 100, { size: 64 });
      scene.environment = next.texture;
      r.target?.dispose();
      r.target = next;
      r.at = step;
    }

    const fill = ambient.current!;
    const high = sun.altitude > 4;
    fill.color.set(high ? '#f3efe9' : '#a9b9d6');
    fill.groundColor.set(high ? '#d8b591' : '#6d7690');
    fill.intensity = look.skyStrength * (inside ? 0.8 : 0.45);

    const lamp = light.current!;
    const flat = flatOf(building, view);
    const target = lamp.target.position;
    let reach: number;
    if (flat && view.kind === 'flat') {
      const [x, z, w, d] = bounds(flat);
      target.set(x + w / 2, floorOf(building, flat).base + 1, z + d / 2);
      reach = Math.hypot(w, d) / 2 + 2.5;
    } else if (view.kind === 'floor') {
      target.set(building.centre[0], building.floors[view.floor - 1]!.base, building.centre[1]);
      reach = 20;
    } else if (flat) {
      target.set(building.centre[0], building.height / 3, building.centre[1]);
      reach = 60;
    } else {
      target.set(building.centre[0], 8, building.centre[1]);
      reach = 78;
    }
    lamp.position
      .set(...sun.direction)
      .multiplyScalar(220)
      .add(target);
    lamp.color.copy(look.sun);
    lamp.intensity = look.sunStrength * (inside ? 1.5 : 1.15);
    lamp.shadow.normalBias = reach > 40 ? 0.12 : 0.02;
    const c = lamp.shadow.camera;
    [c.left, c.right, c.top, c.bottom] = [-reach, reach, reach, -reach];
    c.updateProjectionMatrix();
    lamp.target.updateMatrixWorld();
    // Shadows cost about as much as the picture, so a slow device redraws them on every third frame while the day plays.
    skipped.current = savesWork.current && playing && skipped.current < 2 ? skipped.current + 1 : 0;
    gl.shadowMap.needsUpdate = skipped.current === 0;
  });

  const size = phone() ? 1024 : 3072;
  return (
    <>
      <mesh material={sky} scale={900} renderOrder={-1} raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[1, 32, 20]} />
      </mesh>
      <directionalLight
        ref={light}
        castShadow
        shadow-mapSize={[size, size]}
        shadow-camera-near={1}
        shadow-camera-far={460}
        shadow-bias={-0.0003}
        shadow-radius={2.5}
      />
      <hemisphereLight ref={ambient} />
    </>
  );
}

function bounds(flat: Flat): [number, number, number, number] {
  const x0 = Math.min(...flat.rooms.map((r) => r.rect[0]));
  const z0 = Math.min(...flat.rooms.map((r) => r.rect[1]));
  const x1 = Math.max(...flat.rooms.map((r) => r.rect[0] + r.rect[2]));
  const z1 = Math.max(...flat.rooms.map((r) => r.rect[1] + r.rect[3]));
  return [x0, z0, x1 - x0, z1 - z0];
}

const solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
// Floors above an open one are not drawn, but they still throw their shadow.
const shadowOnly = new MeshStandardMaterial({ colorWrite: false, depthWrite: false });
const glass = new MeshStandardMaterial({
  color: '#9db9c0',
  roughness: 0.04,
  metalness: 0.55,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  envMapIntensity: 1.7,
});
const clearGlass = new MeshStandardMaterial({
  color: '#cfe0e4',
  roughness: 0.05,
  transparent: true,
  opacity: 0.12,
  depthWrite: false,
});

/** Closed floors are joined into one shape. Only the open floor is drawn by itself. */
function Floors({ building }: { building: Building }) {
  const view = useStore((s) => s.view);
  const opened = floorNumber(building, view) ?? Infinity;
  const lookOut = view.kind === 'window';
  const below = useMemo(() => building.floors.filter((f) => lookOut || f.number < opened), [building, opened, lookOut]);
  const above = useMemo(() => building.floors.filter((f) => !lookOut && f.number >= opened), [building, opened, lookOut]);
  const drawn = useDispose(() => floorsGeometry(building, below), [building, below]);
  const shadow = useDispose(() => floorsGeometry(building, above), [building, above]);
  const panes = useDispose(() => glassGeometry(below), [below]);
  const floor = building.floors[opened - 1];
  return (
    <>
      <mesh geometry={drawn} material={solid} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={panes} material={lookOut ? clearGlass : glass} raycast={() => null} />
      <mesh geometry={shadow} material={shadowOnly} castShadow raycast={() => null} />
      {floor && !lookOut && <OpenFloor building={building} floor={floor} />}
      {floor && <Finish floor={floor} />}
      {floor && <Furniture building={building} floor={floor} />}
    </>
  );
}

function OpenFloor({ building, floor }: { building: Building; floor: Floor }) {
  const cut = useDispose(() => cutGeometry(building, floor), [building, floor]);
  const panes = useDispose(() => glassGeometry([floor], CUT), [floor]);
  return (
    <>
      <mesh geometry={cut} material={solid} receiveShadow raycast={() => null} />
      <mesh geometry={panes} material={clearGlass} raycast={() => null} />
    </>
  );
}

function Finish({ floor }: { floor: Floor }) {
  const dry = useDispose(() => finishGeometry(floor, false), [floor]);
  const wet = useDispose(() => finishGeometry(floor, true), [floor]);
  const wood = useDispose(boards, []);
  const tile = useDispose(tiles, []);
  return (
    <>
      <mesh geometry={dry} receiveShadow raycast={() => null}>
        <meshStandardMaterial map={wood} roughness={0.55} />
      </mesh>
      <mesh geometry={wet} receiveShadow raycast={() => null}>
        <meshStandardMaterial map={tile} roughness={0.4} />
      </mesh>
    </>
  );
}

function Furniture({ building, floor }: { building: Building; floor: Floor }) {
  const geometry = useDispose(
    () =>
      furnitureGeometry(
        building.flats.filter((f) => f.floor === floor.number),
        floor,
      ),
    [building, floor],
  );
  return <mesh geometry={geometry} material={solid} castShadow receiveShadow raycast={() => null} />;
}

const CLOSED: Record<Status, number> = { available: 0, reserved: 0.5, sold: 1 };

/** Sold flats have their blinds down, reserved ones half down. After sunset, flats still for sale are lit. */
function Blinds({ building }: { building: Building }) {
  const offers = useStore((s) => s.offers);
  const view = useStore((s) => s.view);
  const night = useStore(
    (s) => Math.round(10 * (1 - Math.min(1, Math.max(0, (sunNow(s.building, s.day, s.minute).altitude + 5) / 7)))) / 10,
  );
  const invalidate = useThree((s) => s.invalidate);
  const blinds = useRef<InstancedMesh>(null);
  const lamps = useRef<InstancedMesh>(null);
  const windows = useMemo(
    () =>
      building.flats.flatMap((flat) =>
        flat.rooms.flatMap((r) => r.windows.map((w) => ({ flat, w, base: floorOf(building, flat).base }))),
      ),
    [building],
  );
  const shown = useRef<number[]>([]);
  const opened = view.kind === 'building' ? Infinity : (floorNumber(building, view) ?? Infinity);
  const lookOut = view.kind === 'window';

  useEffect(() => {
    shown.current = windows.map(({ flat }) => CLOSED[flat.listStatus]);
  }, [windows]);
  const stale = useRef(true);
  useEffect(() => {
    stale.current = true;
    invalidate();
  });

  useFrame((_, delta) => {
    if (!stale.current || !blinds.current || !lamps.current) return;
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const none = new Vector3(0, 0, 0);
    let moving = false;
    windows.forEach(({ flat, w, base }, i) => {
      const status = offers[flat.id]?.status ?? 'available';
      const goal = CLOSED[status];
      const now = shown.current[i] ?? goal;
      const next = Math.abs(goal - now) < 0.01 || reducedMotion() ? goal : now + (goal - now) * Math.min(1, delta * 4);
      shown.current[i] = next;
      if (next !== goal) moving = true;
      const hidden = lookOut ? flat.floor === opened : flat.floor >= opened;
      const height = w.top - w.sill;
      const facing = FACING[w.side];
      turn.setFromAxisAngle(up, w.axis === 'x' ? 0 : Math.PI / 2);
      const along = (w.from + w.to) / 2;
      const place = (depth: number, centre: number, scale: number) => {
        const x = w.axis === 'x' ? along : w.line + facing[0] * depth;
        const z = w.axis === 'x' ? w.line + facing[1] * depth : along;
        return matrix.compose(
          new Vector3(x, base + centre, z),
          turn,
          hidden || scale === 0 ? none : new Vector3(w.to - w.from, scale, 1),
        );
      };
      blinds.current!.setMatrixAt(i, place(0.075, w.top - (height * next) / 2, height * next));
      lamps.current!.setMatrixAt(i, place(-0.03, (w.sill + w.top) / 2, status === 'sold' || night === 0 ? 0 : height));
    });
    blinds.current.instanceMatrix.needsUpdate = true;
    lamps.current.instanceMatrix.needsUpdate = true;
    stale.current = moving;
    if (moving) invalidate();
  });

  return (
    <>
      <instancedMesh
        key={`b${windows.length}`}
        ref={blinds}
        args={[undefined, undefined, windows.length]}
        frustumCulled={false}
        raycast={() => null}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 0.02]} />
        <meshStandardMaterial color="#e2dccf" roughness={0.95} />
      </instancedMesh>
      <instancedMesh
        key={`l${windows.length}`}
        ref={lamps}
        args={[undefined, undefined, windows.length]}
        frustumCulled={false}
        raycast={() => null}
        visible={night > 0}
      >
        <boxGeometry args={[1, 1, 0.01]} />
        <meshBasicMaterial color="#ffc56e" toneMapped={false} transparent opacity={night * 0.95} />
      </instancedMesh>
    </>
  );
}

/** Lets you point at flats, and marks the chosen, pointed-at and matching ones. */
function Flats({ building }: { building: Building }) {
  const view = useStore((s) => s.view);
  const matches = useStore((s) => s.matches);
  const pointed = useStore((s) => s.pointed);
  const { set, open } = useStore.getState();
  const gl = useThree((s) => s.gl);
  const opened = floorNumber(building, view) ?? Infinity;
  const down = useRef([0, 0]);
  useEffect(() => {
    gl.domElement.style.cursor = pointed ? 'pointer' : '';
  }, [gl, pointed]);
  if (view.kind === 'window') return null;
  return building.flats
    .filter((flat) => flat.floor <= opened)
    .map((flat) => {
      const isCut = flat.floor === opened;
      const strength = isCut ? 0 : pointed === flat.id ? 0.5 : matches ? (matches.has(flat.id) ? 0.3 : 0.62) : 0;
      return (
        <FlatVolume
          key={flat.id}
          building={building}
          flat={flat}
          strength={strength}
          faded={!isCut && !!matches && !matches.has(flat.id) && pointed !== flat.id}
          events={{
            onPointerOver: (e: { stopPropagation(): void }) => (e.stopPropagation(), set({ pointed: flat.id })),
            onPointerOut: () => set({ pointed: null }),
            onPointerDown: (e: { clientX: number; clientY: number }) => (down.current = [e.clientX, e.clientY]),
            onClick: (e: { stopPropagation(): void; clientX: number; clientY: number }) => {
              e.stopPropagation();
              // A drag that ends on a flat turns the building; it does not open the flat.
              if (Math.hypot(e.clientX - down.current[0]!, e.clientY - down.current[1]!) < 6)
                open({ kind: 'flat', flat: flat.id });
            },
          }}
        />
      );
    });
}

function FlatVolume({
  building,
  flat,
  strength,
  faded,
  events,
}: {
  building: Building;
  flat: Flat;
  strength: number;
  faded: boolean;
  events: object;
}) {
  const geometry = useDispose(() => flatVolume(flat, floorOf(building, flat)), [building, flat]);
  return (
    <mesh geometry={geometry} {...events}>
      <meshBasicMaterial
        color={faded ? '#dfe6e4' : SUN_ORANGE}
        transparent
        opacity={strength}
        visible={strength > 0}
        depthWrite={false}
      />
    </mesh>
  );
}

/** The light through each sunny window of the open flat. */
function Beams({ building }: { building: Building }) {
  const view = useStore((s) => s.view);
  const day = useStore((s) => s.day);
  const minute = useStore((s) => s.minute);
  const flat = view.kind === 'flat' ? flatOf(building, view) : undefined;
  const sun = sunNow(building, day, minute);
  const geometry = useDispose(() => {
    const g = new BufferGeometry();
    if (!flat) return g;
    const positions: number[] = [];
    const strengths: number[] = [];
    const index: number[] = [];
    for (const { from, to } of beams(building, flat, sun.direction)) {
      const first = positions.length / 3;
      for (const p of from) positions.push(...p);
      for (const p of to) positions.push(...p);
      strengths.push(1, 1, 1, 1, 0.25, 0.25, 0.25, 0.25);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        index.push(first + i, first + j, first + 4 + j, first + i, first + 4 + j, first + 4 + i);
      }
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(strengths.flatMap((s) => [s, s, s])), 3));
    g.setIndex(index);
    return g;
  }, [building, flat, day, minute]);
  if (!flat) return null;
  return (
    <mesh geometry={geometry} raycast={() => null} frustumCulled={false}>
      <meshBasicMaterial
        color={skyLook(sun.altitude).sun}
        vertexColors
        transparent
        opacity={0.13}
        blending={AdditiveBlending}
        side={DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

/** Fades the other flats on the open floor, so the chosen one stands out. */
function Veil({ building }: { building: Building }) {
  const view = useStore((s) => s.view);
  const flat = view.kind === 'flat' ? flatOf(building, view) : undefined;
  const geometry = useDispose(() => veilGeometry(building, flat), [building, flat]);
  return (
    <mesh geometry={geometry} raycast={() => null}>
      <meshBasicMaterial color="#e6edec" transparent opacity={0.72} depthWrite={false} />
    </mesh>
  );
}

function Surroundings({ building }: { building: Building }) {
  const near = useDispose(() => neighbourGeometry(building), [building]);
  const far = useDispose(() => farGeometry(building), [building]);
  const trees = useDispose(() => treeGeometry(building), [building]);
  const map = useDispose(facade, []);
  const { water } = building.data.surroundings;
  const [cx, cz] = building.centre;
  return (
    <group>
      <mesh geometry={near} castShadow receiveShadow raycast={() => null}>
        <meshStandardMaterial vertexColors map={map} roughness={0.95} />
      </mesh>
      <mesh geometry={far} raycast={() => null}>
        <meshStandardMaterial vertexColors map={map} roughness={1} />
      </mesh>
      <mesh geometry={trees} castShadow receiveShadow raycast={() => null}>
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.04, 0]} receiveShadow raycast={() => null}>
        <circleGeometry args={[880, 48]} />
        <meshStandardMaterial color="#d3d8d4" roughness={1} />
      </mesh>
      <mesh position={[cx, 0, cz]} receiveShadow raycast={() => null}>
        <boxGeometry args={[building.centre[0] * 2 + 9, 0.16, building.centre[1] * 2 + 9]} />
        <meshStandardMaterial color="#eceae3" roughness={0.95} />
      </mesh>
      {water && (
        <mesh rotation-x={-Math.PI / 2} position={[water[0] + water[2] / 2, 0.02, water[1] + water[3] / 2]} raycast={() => null}>
          <planeGeometry args={[water[2], water[3]]} />
          <meshStandardMaterial color="#6f9aa8" roughness={0.18} metalness={0.5} />
        </mesh>
      )}
    </group>
  );
}

interface Shot {
  position: Vector3;
  target: Vector3;
  fov: number;
}

function shotFor(building: Building, view: View, aspect: number): Shot {
  const [cx, cz] = building.centre;
  const tight = Math.max(1, 1.15 / aspect);
  const from = (target: Vector3, distance: number, polar: number, turn: number, fov = 32): Shot => ({
    target,
    position: new Vector3().setFromSpherical(new Spherical(distance, polar, turn)).add(target),
    fov,
  });
  const south = building.data.latitude >= 0 ? 0 : Math.PI;
  const flat = flatOf(building, view);
  if (view.kind === 'window' && flat) {
    const room = flat.rooms[view.room]!;
    const w = room.windows.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    const [fx, fz] = FACING[w.side];
    const along = (w.from + w.to) / 2;
    const eye = floorOf(building, flat).base + 1.6;
    const at = (depth: number, y: number) =>
      w.axis === 'x' ? new Vector3(along, y, w.line + fz * depth) : new Vector3(w.line + fx * depth, y, along);
    return { position: at(-2.6, eye), target: at(-2.1, eye - 0.01), fov: aspect < 1 ? 78 : 62 };
  }
  if (view.kind === 'flat' && flat) {
    const [x, z, w, d] = bounds(flat);
    const target = new Vector3(x + w / 2, floorOf(building, flat).base + 0.4, z + d / 2);
    return from(target, (Math.max(w, d * 1.3) * 1.75 + 8) * tight, 0.5, south - 0.22);
  }
  if (view.kind === 'floor') {
    const target = new Vector3(cx, building.floors[view.floor - 1]!.base, cz);
    return from(target, (cx * 2 * 1.6 + 8) * tight, 0.72, south - 0.4);
  }
  // Stand on the sunny side, at the first angle where no neighbour is in the way.
  const middle = new Vector3(cx, building.height * 0.52, cz);
  const shots = [-0.7, 0.7, -0.35, 0.35, -1.05, 1.05].flatMap((turn) =>
    [1.38, 1.31, 1.2, 1].map((polar) =>
      from(middle, (building.height * 1.75 + 44) * Math.max(1, 0.95 / aspect), polar, south + turn),
    ),
  );
  const clear = shots.find(({ position }) => {
    const point = new Vector3();
    for (let step = 0; step <= 40; step++) {
      point.lerpVectors(position, middle, step / 40);
      const { x, y, z } = point;
      if (
        building.data.surroundings.blocks.some(
          ([bx, bz, w, d, h]) => x > bx - 3 && x < bx + w + 3 && z > bz - 3 && z < bz + d + 3 && y < h + 3,
        )
      ) {
        return false;
      }
    }
    return true;
  });
  return clear ?? shots[2]!;
}

/** Moves the camera between views in 1.4 seconds, or at once for people who prefer less motion. */
function CameraRig({ building }: { building: Building }) {
  const { gl, size, invalidate } = useThree();
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const view = useStore((s) => s.view);
  const controls = useRef<OrbitControls>(null);
  const flight = useRef<{ from: Shot; to: Shot; t: number } | null>(null);
  const placed = useRef(false);
  const aspect = size.width / size.height;

  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.enableDamping = true;
    c.dampingFactor = 0.09;
    c.enablePan = false;
    c.addEventListener('change', () => invalidate());
    c.addEventListener('start', () => (flight.current = null));
    controls.current = c;
    return () => c.dispose();
  }, [camera, gl, invalidate]);

  useEffect(() => {
    const c = controls.current!;
    const to = shotFor(building, view, aspect);
    const lookOut = view.kind === 'window';
    const distance = to.position.distanceTo(to.target);
    c.enableZoom = !lookOut;
    c.rotateSpeed = lookOut ? -0.35 : 0.6;
    c.minDistance = lookOut ? 0 : distance * 0.4;
    c.maxDistance = lookOut ? Infinity : distance * 1.7;
    c.minPolarAngle = lookOut ? 0.9 : 0.05;
    c.maxPolarAngle = lookOut ? 2 : view.kind === 'building' ? 1.52 : 1.25;
    if (!placed.current || reducedMotion()) {
      camera.position.copy(to.position);
      c.target.copy(to.target);
      camera.fov = to.fov;
      camera.updateProjectionMatrix();
      c.update();
      placed.current = true;
    } else {
      flight.current = { from: { position: camera.position.clone(), target: c.target.clone(), fov: camera.fov }, to, t: 0 };
    }
    invalidate();
  }, [building, view, aspect, camera, invalidate]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c) return;
    const f = flight.current;
    if (!f) {
      c.update();
      return;
    }
    f.t = Math.min(1, f.t + Math.min(delta, 0.05) / 1.4);
    const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
    c.target.lerpVectors(f.from.target, f.to.target, e);
    // Go round the building, not through it.
    const a = new Spherical().setFromVector3(f.from.position.clone().sub(f.from.target));
    const b = new Spherical().setFromVector3(f.to.position.clone().sub(f.to.target));
    const turn = ((b.theta - a.theta + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const s = new Spherical(a.radius * (b.radius / a.radius) ** e, a.phi + (b.phi - a.phi) * e, a.theta + turn * e);
    camera.position.setFromSpherical(s).add(c.target);
    camera.fov = f.from.fov + (f.to.fov - f.from.fov) * e;
    camera.updateProjectionMatrix();
    camera.lookAt(c.target);
    if (f.t === 1) flight.current = null;
    invalidate();
  });
  return null;
}

/**
 * Watches how fast frames follow each other while something moves. Below 24 a second the picture gets fewer pixels and
 * fewer shadow updates. If that doesn't bring it to 10, the day stops playing and the page offers pictures.
 */
function Pace({ savesWork, setDpr }: { savesWork: { current: boolean }; setDpr: (dpr: number) => void }) {
  const gaps = useRef<number[]>([]);
  const last = useRef(0);
  useFrame(() => {
    const now = performance.now();
    const gap = now - last.current;
    last.current = now;
    // A long gap means nothing was moving, not that drawing was slow.
    if (gap > 1000) gaps.current = [];
    else gaps.current.push(gap);
    // The first frames also build shapes and shaders, so they are not counted.
    const counted = gaps.current.slice(5).sort((a, b) => a - b);
    if (counted.length < 5 || (counted.length < 20 && counted.reduce((a, b) => a + b, 0) < 1200)) return;
    const middle = counted[Math.floor(counted.length / 2)]!;
    gaps.current = [];
    if (middle < 1000 / 24) return;
    if (!savesWork.current) {
      savesWork.current = true;
      setDpr(phone() ? 0.8 : 1);
    } else if (middle > 100 && !useStore.getState().slow) {
      stopPlaying();
      useStore.setState({ slow: true });
    }
  });
  return null;
}

function World({ setDpr }: { setDpr: (dpr: number) => void }) {
  const building = useStore((s) => s.building);
  const savesWork = useRef(false);
  return (
    <>
      <Pace savesWork={savesWork} setDpr={setDpr} />
      <Daylight savesWork={savesWork} />
      <group key={building.data.id}>
        <Surroundings building={building} />
        <Floors building={building} />
        <Blinds building={building} />
        <Flats building={building} />
        <Beams building={building} />
        <Veil building={building} />
      </group>
      <CameraRig building={building} />
    </>
  );
}

/** Draws without stopping while it is on, and reports how many frames a second that gives. */
function FrameRate({ report }: { report: (text: string) => void }) {
  const times = useRef<number[]>([]);
  useFrame(({ invalidate }) => {
    const now = performance.now();
    const list = times.current;
    list.push(now);
    while (now - list[0]! > 3000) list.shift();
    if (list.length % 15 === 0 && list.length > 1) {
      const gaps = list
        .slice(1)
        .map((t, i) => t - list[i]!)
        .sort((a, b) => a - b);
      const average = 1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length);
      const slow = 1000 / gaps[Math.floor(gaps.length * 0.95)]!;
      report(`${average.toFixed(0)} frames a second (slowest 5%: ${slow.toFixed(0)})`);
    }
    invalidate();
  });
  return null;
}

export function Stage({ showRate }: { showRate: boolean }) {
  const [rate, setRate] = useState('Measuring…');
  const [dpr, setDpr] = useState<number | [number, number]>([1, phone() ? 1.25 : 1.75]);
  return (
    <>
      <Canvas
        frameloop="demand"
        shadows={{ type: PCFShadowMap }}
        dpr={dpr}
        camera={{ fov: 32, near: 0.1, far: 1500 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl, scene }) => {
          gl.shadowMap.autoUpdate = false;
          gl.shadowMap.needsUpdate = true;
          scene.fog = new FogExp2(new Color('#dde8ea'), 0.0016);
          document.documentElement.dataset.stage = 'ready';
        }}
        onPointerDown={stopPlaying}
        onPointerMissed={() => useStore.setState({ pointed: null })}
        tabIndex={-1}
        aria-hidden="true"
      >
        <World setDpr={setDpr} />
        {showRate && <FrameRate report={setRate} />}
      </Canvas>
      {showRate && <output className="rate">{rate}</output>}
    </>
  );
}
