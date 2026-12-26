// Sends the 30 test searches to a running copy with AI and compares the filters with the expected ones.
// node scripts/eval-search.mjs https://storeysun.bhargavp.workers.dev [test/searches-new.json]
import { readFileSync } from 'node:fs';
import { buildBuilding } from '../src/building/plan.ts';
import { applyFilters, NO_FILTERS } from '../src/search/filters.ts';
import { sunTable } from '../src/sun/flats.ts';

const base = process.argv[2] ?? 'http://127.0.0.1:8790';
const building = buildBuilding(JSON.parse(readFileSync('data/varanda-house.json', 'utf8')));
const sun = sunTable(building);
const facts = building.flats.map((f) => ({ ...f, price: f.listPrice, status: f.listStatus, sun: sun[f.id].average }));
const real = new Set(facts.map((f) => f.id));
const searches = JSON.parse(readFileSync(process.argv[3] ?? 'test/searches.json', 'utf8'));
let same = 0;
let byAi = 0;
let invented = 0;
for (const [sentence, expected] of searches) {
  const reply = await fetch(`${base}/api/search`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sentence, building: 'varanda-house' }),
  });
  const { filters, by } = await reply.json();
  const wrong = Object.entries({ ...NO_FILTERS, ...expected }).filter(([key, value]) => filters[key] !== value);
  if (by === 'ai') byAi++;
  if (!wrong.length) same++;
  else console.log(`${sentence}\n   ${wrong.map(([key, value]) => `${key}: expected ${value}, got ${filters[key]}`).join('; ')}`);
  invented += applyFilters(facts, filters).filter((f) => !real.has(f.id)).length;
}
console.log(
  `${searches.length} searches, ${byAi} answered by AI, ${same} with exactly the expected filters, ${invented} invented flats`,
);
