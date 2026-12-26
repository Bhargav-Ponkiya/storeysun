import { useEffect, useMemo, useRef, useState } from 'react';
import { searchFor, type SearchReply } from '../api.ts';
import { applyFilters, cleanFilters, isEmpty, NO_FILTERS, SUNNY_HOURS, type Facts, type Filters } from '../search/filters.ts';
import { reducedMotion, useStore } from '../store.ts';
import { hours, money } from './parts.tsx';

export function useFacts(): Facts[] {
  const { building, offers, sun } = useStore();
  return useMemo(
    () =>
      building.flats.map((f) => ({
        id: f.id,
        floor: f.floor,
        bedrooms: f.bedrooms,
        area: f.area,
        facing: f.facing,
        price: offers[f.id]?.price ?? f.listPrice,
        status: offers[f.id]?.status ?? f.listStatus,
        sun: sun?.[f.id]?.average ?? { total: 0, morning: 0, midday: 0, evening: 0 },
      })),
    [building, offers, sun],
  );
}

const SUN = { morning: 'Morning (to 11:00)', midday: 'Midday (to 16:00)', evening: 'Evening (16:00 on)' };
const SORT = { sun: 'Most sun', price: 'Lowest price', size: 'Largest', height: 'Highest' };

/** A sentence becomes filters. The visitor sees the filters and can change every one. */
export function Search() {
  const building = useStore((s) => s.building);
  const pointed = useStore((s) => s.pointed);
  const facts = useFacts();
  const [sentence, setSentence] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [reply, setReply] = useState<SearchReply | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const { open: go, set } = useStore.getState();
  const answerAt = useRef<HTMLDivElement>(null);
  const active = !isEmpty(filters);
  const found = useMemo(() => (active ? applyFilters(facts, filters) : null), [active, facts, filters]);

  useEffect(() => {
    set({ matches: found && new Set(found.map((f) => f.id)) });
  }, [found, set]);
  useEffect(() => () => set({ matches: null }), [set]);

  const ask = async (text: string) => {
    if (!text.trim() || busy) return;
    setSentence(text);
    setBusy(true);
    const answer = await searchFor(text.trim());
    setBusy(false);
    setReply(answer);
    setFilters(answer.filters);
    setOpen(false);
    // On a phone the answer would otherwise land below the screen.
    if (innerWidth < 900)
      requestAnimationFrame(() =>
        answerAt.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' }),
      );
  };
  const change = (key: keyof Filters, value: unknown) =>
    setFilters((f) => cleanFilters({ ...f, [key]: value === '' ? null : value }));
  const field = (key: 'minBedrooms' | 'maxPrice' | 'minFloor' | 'minSunHours' | 'minArea', label: string, step: number) => (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        value={filters[key] ?? ''}
        placeholder="Any"
        onChange={(e) => change(key, e.target.value)}
      />
    </label>
  );
  const choice = (key: 'sunTime' | 'facing' | 'sort', label: string, options: Record<string, string>, none = 'Any') => (
    <label>
      {label}
      <select value={filters[key] ?? ''} onChange={(e) => change(key, e.target.value)}>
        <option value="">{none}</option>
        {Object.entries(options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  const example = building.data.currency === 'EUR' ? 'Two beds, evening sun, under 900k' : 'Morning sun, under 950k';

  return (
    <section className="search" aria-label="Find a flat">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(sentence || example);
        }}
      >
        <label htmlFor="ask">Say what you want</label>
        <div className="ask">
          <input
            id="ask"
            value={sentence}
            maxLength={200}
            placeholder={example}
            onChange={(e) => setSentence(e.target.value)}
            autoComplete="off"
          />
          <button type="submit" disabled={busy}>
            {busy ? 'Reading…' : 'Find'}
          </button>
        </div>
      </form>
      <div aria-live="polite" className="reply" ref={answerAt}>
        {reply && !active && (
          <p className="note">I couldn't find anything to filter by in that. Try a price, bedrooms, a floor or a time of day.</p>
        )}
        {found && (
          <div className="found">
            <p>
              <strong>
                {found.length === 0 ? 'No flat fits' : found.length === 1 ? '1 flat fits' : `${found.length} flats fit`}
              </strong>
              {found.length === 0 && '. Loosen a filter.'}
              {filters.sunTime &&
                found.length > 0 &&
                `, each with ${SUNNY_HOURS} hours or more of ${filters.sunTime} sun on an average day`}
              <button
                type="button"
                className="link"
                onClick={() => {
                  setFilters(NO_FILTERS);
                  setReply(null);
                  setSentence('');
                }}
              >
                Clear
              </button>
            </p>
            <ul>
              {found.slice(0, 6).map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    data-on={pointed === f.id || undefined}
                    onPointerEnter={() => set({ pointed: f.id })}
                    onPointerLeave={() => set({ pointed: null })}
                    onClick={() => go({ kind: 'flat', flat: f.id })}
                  >
                    <strong>{f.id}</strong>
                    <span>{f.bedrooms} bed</span>
                    <span>{hours(filters.sunTime ? f.sun[filters.sunTime] : f.sun.total)}</span>
                    <span>{money(f.price, building.data.currency)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {found.length > 6 && <p className="note">All {found.length} are marked in orange on the building.</p>}
          </div>
        )}
        {reply && (
          <p className="note">
            {reply.by === 'ai'
              ? 'AI turned your sentence into filters. It never sees or picks the flats.'
              : `${reply.note ?? 'AI search is off'}, so a simple word reader set the filters.`}
          </p>
        )}
      </div>
      <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide filters' : active ? 'Change the filters' : 'Or set the filters yourself'}
      </button>
      {open && (
        <div className="filters">
          {field('minBedrooms', 'Bedrooms, at least', 1)}
          {field('maxPrice', `Price up to (${building.data.currency})`, 10000)}
          {choice('sunTime', 'Sun in the', SUN)}
          {field('minSunHours', 'Hours of sun a day', 0.5)}
          {field('minFloor', 'Floor, at least', 1)}
          {choice('facing', 'Facing', { north: 'North', east: 'East', south: 'South', west: 'West' })}
          {field('minArea', 'Size, at least (m²)', 5)}
          {choice('sort', 'Show first', SORT, 'Best match')}
          {(filters.maxBedrooms !== null || filters.minPrice !== null || filters.maxFloor !== null || filters.includeSold) && (
            <p>
              Also:{' '}
              {[
                filters.maxBedrooms !== null && (['maxBedrooms', `at most ${filters.maxBedrooms} bedrooms`] as const),
                filters.minPrice !== null && (['minPrice', `from ${money(filters.minPrice, building.data.currency)}`] as const),
                filters.maxFloor !== null && (['maxFloor', `floor ${filters.maxFloor} or lower`] as const),
                filters.includeSold && (['includeSold', 'sold flats too'] as const),
              ]
                .filter((x) => x !== false)
                .map(([key, text]) => (
                  <button
                    key={key}
                    type="button"
                    className="chip"
                    onClick={() => change(key, key === 'includeSold' ? false : null)}
                    aria-label={`Remove: ${text}`}
                  >
                    {text} ×
                  </button>
                ))}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
