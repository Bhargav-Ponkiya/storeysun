// Writes the list prices of every building file as SQL. Safe to run again: it updates what is there.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildBuilding } from '../src/building/plan.ts';

const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;
const rows = readdirSync('data')
  .filter((file) => file.endsWith('.json'))
  .map((file) => buildBuilding(JSON.parse(readFileSync(`data/${file}`, 'utf8'))))
  .flatMap(({ data, flats }) =>
    flats.map((f) => `(${quote(data.id)}, ${quote(f.id)}, ${f.floor}, ${f.listPrice}, ${quote(f.listStatus)})`),
  );
mkdirSync('.generated', { recursive: true });
writeFileSync(
  '.generated/seed.sql',
  `INSERT INTO flats (building, id, floor, price, status) VALUES\n${rows.join(',\n')}
ON CONFLICT (building, id) DO UPDATE SET floor = excluded.floor, price = excluded.price, status = excluded.status;\n`,
);
console.log(`${rows.length} flats written to .generated/seed.sql`);
