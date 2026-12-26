import { BackSide, Color, ShaderMaterial, Vector3 } from 'three';

// Sky and light by the sun's height in degrees: [height, top of the sky, horizon, sunlight, light strength, sky strength]
const KEYS: [number, string, string, string, number, number][] = [
  [-14, '#0a1a30', '#1b3048', '#000000', 0, 0.16],
  [-4, '#274a78', '#9d8ea6', '#ff8a4a', 0, 0.34],
  [1, '#5f88b0', '#f2b98c', '#ff9450', 0.9, 0.5],
  [8, '#5c95c2', '#f3d3ae', '#ffbf83', 2.6, 0.66],
  [22, '#4a8cc2', '#d4e5ec', '#ffdcb0', 3.7, 0.78],
  [60, '#3a7fb8', '#c8dfea', '#fff0da', 4.2, 0.86],
];

export interface SkyLook {
  top: Color;
  horizon: Color;
  sun: Color;
  sunStrength: number;
  skyStrength: number;
}

export function skyLook(altitude: number): SkyLook {
  let i = KEYS.findIndex((k) => k[0] > altitude);
  if (i === -1) i = KEYS.length - 1;
  if (i === 0) i = 1;
  const [a, b] = [KEYS[i - 1]!, KEYS[i]!];
  const t = Math.min(1, Math.max(0, (altitude - a[0]) / (b[0] - a[0])));
  const mix = (n: 1 | 2 | 3) => new Color(a[n]).lerp(new Color(b[n]), t);
  return {
    top: mix(1),
    horizon: mix(2),
    sun: mix(3),
    sunStrength: a[4] + (b[4] - a[4]) * t,
    skyStrength: a[5] + (b[5] - a[5]) * t,
  };
}

export const skyMaterial = () =>
  new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new Color() },
      horizon: { value: new Color() },
      ground: { value: new Color() },
      sunColour: { value: new Color() },
      sunDirection: { value: new Vector3(0, 1, 0) },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top, horizon, ground, sunColour, sunDirection;
      varying vec3 direction;
      void main() {
        vec3 d = normalize(direction);
        vec3 colour = mix(horizon, top, pow(clamp(d.y, 0.0, 1.0), 0.55));
        float near = max(dot(d, sunDirection), 0.0);
        float up = smoothstep(-0.12, 0.05, sunDirection.y);
        colour += sunColour * up * (0.22 * pow(near, 10.0) + 0.5 * pow(near, 180.0));
        colour = mix(colour, ground, smoothstep(0.0, -0.06, d.y));
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  });
