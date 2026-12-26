import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildBuilding } from '../src/building/plan.ts';
import { applyFilters, cleanFilters, NO_FILTERS, type Facts, type Filters } from '../src/search/filters.ts';
import { readWords } from '../src/search/words.ts';
import { sunTable } from '../src/sun/flats.ts';
import { search } from '../worker/search.ts';
import searches from './searches.json' with { type: 'json' };

const building = buildBuilding(JSON.parse(readFileSync('data/varanda-house.json', 'utf8')));
const sun = sunTable(building);
const facts: Facts[] = building.flats.map((f) => ({
  id: f.id,
  floor: f.floor,
  bedrooms: f.bedrooms,
  area: f.area,
  facing: f.facing,
  price: f.listPrice,
  status: f.listStatus,
  sun: sun[f.id]!.average,
}));
const real = new Set(facts.map((f) => f.id));
const cases = searches as unknown as [string, Partial<Filters>][];
const always = async () => true;

describe('the plain word reader', () => {
  it.each(cases)('%s', (sentence, expected) => {
    expect(readWords(sentence, 12)).toEqual({ ...NO_FILTERS, ...expected });
  });
});

describe('phrases that are easy to read backwards', () => {
  it.each([
    ['no more than 900k', { maxPrice: 900000 }],
    ['no more than 2 bedrooms', { maxBedrooms: 2 }],
    ['not less than 100 m2', { minArea: 100 }],
    ['flat over 80 m²', { minArea: 80 }],
    ['flat under 80 m² below 600k', { maxPrice: 600000 }],
    ['not above floor 5', { maxFloor: 5 }],
    ['at least 80 m2, at most 700k', { minArea: 80, maxPrice: 700000 }],
    ['not over 650,000 with evening sun', { maxPrice: 650000, sunTime: 'evening' }],
  ])('%s', (sentence, expected) => {
    expect(readWords(sentence, 12)).toEqual({ ...NO_FILTERS, ...expected });
  });
});

describe('picking flats', () => {
  it('returns only real flats that fit, for all 30 searches', () => {
    expect(cases).toHaveLength(30);
    for (const [sentence] of cases) {
      const f = readWords(sentence, 12);
      for (const flat of applyFilters(facts, f)) {
        expect(real.has(flat.id)).toBe(true);
        if (f.maxPrice) expect(flat.price).toBeLessThanOrEqual(f.maxPrice);
        if (f.minBedrooms) expect(flat.bedrooms).toBeGreaterThanOrEqual(f.minBedrooms);
        if (!f.includeSold) expect(flat.status).toBe('available');
      }
    }
  });
  it('finds something for the example on the page', () => {
    expect(applyFilters(facts, readWords(cases[0]![0], 12)).length).toBeGreaterThan(0);
  });
});

describe('a model that misbehaves', () => {
  const replies: unknown[] = [
    { response: { flats: ['99Z'], id: '99Z', maxPrice: 900000 } },
    { response: { minBedrooms: 'two', maxPrice: -5, sunTime: 'midnight', facing: '99Z', sort: 'DROP TABLE' } },
    { response: '{"minBedrooms":2,"maxBedrooms":1,"minPrice":9e99}' },
    { response: 'Sure! I recommend flat 99Z.' },
    { response: null },
    {},
  ];
  it.each(replies)('cannot add a flat: %j', async (reply) => {
    for (const [sentence] of cases) {
      const { filters } = await search(sentence, 12, { run: async () => reply } as never, always);
      expect(Object.keys(filters).sort()).toEqual(Object.keys(NO_FILTERS).sort());
      for (const flat of applyFilters(facts, filters)) expect(real.has(flat.id)).toBe(true);
    }
  });
});

describe('when AI is not available', () => {
  const model = { run: async () => ({ response: { maxPrice: 1 } }) } as never;
  it('uses the word reader once the daily limit is reached', async () => {
    const answer = await search('one bed below 500k', 12, model, async () => false);
    expect(answer.by).toBe('words');
    expect(answer.note).toContain('used up');
    expect(answer.filters.maxPrice).toBe(500000);
  });
  it('uses the word reader if the model fails', async () => {
    const broken = { run: async () => Promise.reject(new Error('down')) } as never;
    expect((await search('one bed below 500k', 12, broken, always)).by).toBe('words');
  });
});

describe('cleaning filters', () => {
  it('drops a range that is the wrong way round', () => {
    expect(cleanFilters({ minPrice: 9000000, maxPrice: 500000 })).toMatchObject({ minPrice: null, maxPrice: 500000 });
  });
});
