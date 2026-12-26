// Reads a search sentence without AI. It knows a fixed set of phrases, so the search still works when the
// daily AI limit is used up.
import { cleanFilters, type Filters } from './filters.ts';

const NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const N = String.raw`(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)`;
const MONEY = String.raw`[€$£a]*\s*(\d[\d,. ]*\d|\d)\s*(k|thousand|m|mn|million)?\b`;

const toNumber = (text: string) => NUMBERS[text] ?? Number(text);
function money(amount: string, unit: string | undefined): number | null {
  const plain = Number(amount.replace(/[, ](?=\d{3})/g, '').replace(/\.(?=\d{3}(\D|$))/g, ''));
  const value = plain * (unit?.startsWith('m') ? 1e6 : unit ? 1e3 : 1);
  return value >= 10_000 ? value : null;
}

export function readWords(sentence: string, floors: number): Filters {
  const plain = ` ${sentence.toLowerCase().replace(/[–—-]/g, ' ').replace(/\s+/g, ' ')} `
    // Turn "no more than" and its cousins round first, or the rules below would read them backwards.
    .replace(/\b(?:no|not) (?:more than|over|above|higher than|exceeding)\b/g, 'at most')
    .replace(/\b(?:no|not) (?:less than|fewer than|under|below|lower than)\b/g, 'at least');
  // A size is taken out of the sentence, so its number can't be read as a price.
  const size = plain.match(
    /(at most|under|below|up to|less than)? ?(?:\S+ than |over |above |at least |minimum )?(\d+) ?(?:m2|m²|sqm|sq m\b|square met\w+)/,
  );
  const text = size ? plain.replace(size[0], ' ') : plain;
  const found: Partial<Filters> = {};
  const has = (pattern: string) => new RegExp(pattern).test(text);
  const match = (pattern: string) => text.match(new RegExp(pattern));

  const bed = '(?:bed(?:room)?s?|br|bhk)\\b';
  const range = match(`${N} (?:to|or) ${N} ${bed}`);
  const atLeast =
    match(`(?:at least|minimum|min|more than) ${N} ${bed}`) ??
    match(`${N}\\+? (?:or more|plus) ${bed}`) ??
    match(`${N}\\+ ?${bed}`) ??
    match(`${N} ${bed} or more`);
  const atMost = match(`(?:at most|up to|maximum|max) ${N} ${bed}`);
  const exact = match(`${N} ?${bed}`);
  if (range) [found.minBedrooms, found.maxBedrooms] = [toNumber(range[1]!), toNumber(range[2]!)];
  else if (atLeast) found.minBedrooms = toNumber(atLeast[1]!) + (atLeast[0].includes('more than') ? 1 : 0);
  else if (atMost) found.maxBedrooms = toNumber(atMost[1]!);
  else if (exact) found.minBedrooms = found.maxBedrooms = toNumber(exact[1]!);
  else if (has('\\b(family|kids|children)\\b')) found.minBedrooms = 2;

  const between = match(`(?:between|from) ${MONEY} (?:and|to) ${MONEY}`);
  const under = match(
    `(?:under|below|less than|up to|max(?:imum)?(?: of)?|at most|no more than|within|budget(?: of| is)?|cheaper than) ${MONEY}`,
  );
  const over = match(`(?:over|above|more than|at least|from) ${MONEY}`);
  if (between) {
    found.maxPrice = money(between[3]!, between[4]);
    found.minPrice = money(between[1]!, between[2] ?? between[4]);
  } else {
    if (under) found.maxPrice = money(under[1]!, under[2]);
    if (over) found.minPrice = money(over[1]!, over[2]);
  }

  // There is no filter for a largest size, so "under 80 m²" is left out rather than guessed.
  if (size && !size[1]) found.minArea = Number(size[2]);

  if (has('\\b(morning|sunrise|breakfast|early sun)\\b')) found.sunTime = 'morning';
  else if (has('\\b(evening|sunset|afternoon|after work|late sun)\\b')) found.sunTime = 'evening';
  else if (has('\\b(midday|noon|lunch)\\b')) found.sunTime = 'midday';
  const hours = match(`${N}\\+? (?:or more )?(?:hours|hrs|h)\\b`);
  if (hours) found.minSunHours = toNumber(hours[1]!);

  const floorUp = match(`(?:above|over|higher than) (?:the )?(?:floor )?(\\d+)(?:st|nd|rd|th)?(?: floor)?\\b(?! ?(?:k|m|,|\\d))`);
  const floorFrom =
    match(`(?:floor|storey) (\\d+) (?:or|and) (?:higher|above|up)`) ??
    match(`(\\d+)(?:st|nd|rd|th) floor (?:or|and) (?:higher|above|up)`);
  const floorBelow = match(`(?:below|under|lower than) (?:the )?(?:floor (\\d+)|(\\d+)(?:st|nd|rd|th) floor)`);
  const floorExact = match(`(?:on|the) (?:floor (\\d+)|(\\d+)(?:st|nd|rd|th) floor)`);
  const floorMost = match(`(?:at most|up to) (?:the )?(?:floor (\\d+)|(\\d+)(?:st|nd|rd|th) floor)`);
  if (floorMost) found.maxFloor = Number(floorMost[1] ?? floorMost[2]);
  else if (floorFrom) found.minFloor = Number(floorFrom[1]);
  else if (floorUp && Number(floorUp[1]) < floors && /floor/.test(floorUp[0])) found.minFloor = Number(floorUp[1]) + 1;
  else if (floorBelow) found.maxFloor = Number(floorBelow[1] ?? floorBelow[2]) - 1;
  else if (floorExact) found.minFloor = found.maxFloor = Number(floorExact[1] ?? floorExact[2]);
  else if (has('\\btop floor\\b|\\bpenthouse\\b')) found.minFloor = floors;
  else if (has('\\b(high floor|high up|higher floors?|upper floors?|good view|great view)\\b'))
    found.minFloor = Math.ceil(floors * 0.6);
  else if (has('\\b(low floor|lower floors?|few stairs|not too high)\\b')) found.maxFloor = Math.max(2, Math.floor(floors * 0.4));

  const facing =
    match('\\b(north|east|south|west)(?:ern)?[ -]?(?:facing|side|light)') ??
    match('\\b(?:facing|faces|face) (north|east|south|west)');
  if (facing) found.facing = facing[1] as Filters['facing'];

  if (has('\\b(cheapest|lowest price|affordable|cheap)\\b')) found.sort = 'price';
  else if (has('\\b(sunniest|most sun|brightest|sunny|bright|lots of (?:sun|light))\\b')) found.sort = 'sun';
  else if (has('\\b(biggest|largest|most space|spacious)\\b')) found.sort = 'size';
  else if (has('\\b(highest)\\b')) found.sort = 'height';
  if (has('\\b(include|including|even|also) (?:the )?sold\\b|\\bsold (?:ones |flats )?(?:too|as well)\\b'))
    found.includeSold = true;
  return cleanFilters(found);
}
