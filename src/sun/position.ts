// Where the sun is in the sky, from the low-precision formulas in Meeus, "Astronomical Algorithms".
// Checked against NASA JPL Horizons in test/sun.test.ts.

export interface SunPosition {
  /** Degrees clockwise from true north. */
  azimuth: number;
  /** Degrees above the horizon. Air bends light slightly near the horizon; that is ignored. */
  altitude: number;
}

const RAD = Math.PI / 180;
const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;

export function sunPosition(utcMs: number, latitude: number, longitude: number): SunPosition {
  const days = utcMs / 86_400_000 + 2440587.5 - 2451545;
  const centuries = days / 36525;

  const meanLongitude = wrap(280.46646 + 36000.76983 * centuries);
  const anomaly = wrap(357.52911 + 35999.05029 * centuries) * RAD;
  const centre =
    (1.914602 - 0.004817 * centuries) * Math.sin(anomaly) +
    0.019993 * Math.sin(2 * anomaly) +
    0.000289 * Math.sin(3 * anomaly);
  const eclipticLongitude = (meanLongitude + centre - 0.00569) * RAD;
  const tilt = (23.439291 - 0.0130042 * centuries) * RAD;

  const declination = Math.asin(Math.sin(tilt) * Math.sin(eclipticLongitude));
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude));

  const siderealTime = wrap(280.46061837 + 360.98564736629 * days + longitude) * RAD;
  const hourAngle = siderealTime - rightAscension;
  const lat = latitude * RAD;

  const altitude = Math.asin(
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle),
  );
  const azimuth = Math.atan2(
    -Math.cos(declination) * Math.sin(hourAngle),
    Math.sin(declination) * Math.cos(lat) - Math.cos(declination) * Math.cos(hourAngle) * Math.sin(lat),
  );
  return { azimuth: wrap(azimuth / RAD), altitude: altitude / RAD };
}

/** Unit vector towards the sun. x is east, y is up, z is south, after turning the map by `bearing` degrees. */
export function sunDirection(sun: SunPosition, bearing = 0): [number, number, number] {
  const azimuth = (sun.azimuth - bearing) * RAD;
  const altitude = sun.altitude * RAD;
  return [Math.sin(azimuth) * Math.cos(altitude), Math.sin(altitude), -Math.cos(azimuth) * Math.cos(altitude)];
}
