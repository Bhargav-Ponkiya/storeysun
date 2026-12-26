// Saves the sun's position from NASA JPL Horizons (https://ssd.jpl.nasa.gov/horizons/) as test data.
// Run once: node scripts/fetch-horizons.mjs
import { writeFileSync } from 'node:fs';

const cities = [
  ['Lisbon', 38.72, -9.14],
  ['Melbourne', -37.81, 144.96],
  ['Ahmedabad', 23.03, 72.58],
  ['Dubai', 25.2, 55.27],
  ['Singapore', 1.29, 103.85],
  ['Reykjavik', 64.15, -21.94],
  ['Cape Town', -33.92, 18.42],
  ['New York', 40.71, -74.01],
];
const times = ['03-20 09:00', '06-21 03:00', '06-21 12:00', '09-23 16:00', '11-05 06:00', '12-21 13:00', '12-21 21:00'];
const rows = [];
for (const [city, lat, lon] of cities) {
  const q = new URLSearchParams({
    format: 'text',
    COMMAND: "'10'",
    EPHEM_TYPE: "'OBSERVER'",
    CENTER: "'coord@399'",
    COORD_TYPE: "'GEODETIC'",
    SITE_COORD: `'${lon},${lat},0'`,
    TLIST: times.map((t) => `'2026-${t}'`).join(' '),
    TLIST_TYPE: "'CAL'",
    QUANTITIES: "'4'",
    APPARENT: "'AIRLESS'",
    CSV_FORMAT: "'YES'",
  });
  const text = await (await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`)).text();
  const lines = text.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
  lines.forEach((line, i) => {
    const cells = line.split(',').map((c) => c.trim());
    rows.push({
      city,
      lat,
      lon,
      utc: `2026-${times[i].replace(' ', 'T')}:00Z`,
      printed: cells[0],
      azimuth: +cells[3],
      altitude: +cells[4],
    });
  });
}
const out = {
  source:
    'NASA JPL Horizons, https://ssd.jpl.nasa.gov/api/horizons.api, target Sun, quantity 4 (apparent azimuth and elevation), airless',
  fetched: new Date().toISOString().slice(0, 10),
  rows,
};
writeFileSync('test/fixtures/horizons.json', JSON.stringify(out, null, 1) + '\n');
console.log(rows.length, 'rows');
