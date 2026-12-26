import { useEffect, useRef } from 'react';
import { buildings } from '../building/index.ts';
import type { Building, Flat } from '../building/plan.ts';
import { sunNow } from '../scene/light.ts';
import { dateOf, flatOf, floorNumber, playDay, reducedMotion, useStore } from '../store.ts';
import { MONTHS } from '../sun/clock.ts';
import { hours, Maker, money, MonthBars, Plan, STATUS, useTitle } from '../ui/parts.tsx';
import { Search } from '../ui/Search.tsx';
import { StageArea } from '../ui/StageArea.tsx';

export function Explorer() {
  const building = useStore((s) => s.building);
  const view = useStore((s) => s.view);
  const flat = flatOf(building, view);
  const panel = useRef<HTMLElement>(null);
  const title = flat ? `Flat ${flat.id}, ${building.data.name}` : 'Storeysun: see the sun in a flat before you choose it';
  useTitle(title);

  // The first thing a visitor sees is the light moving across the building.
  useEffect(() => {
    if (!reducedMotion() && useStore.getState().view.kind === 'building') playDay(7.5 * 60, 16.4 * 60, 7);
  }, []);
  const was = useRef(view);
  useEffect(() => {
    if (was.current === view) return;
    was.current = view;
    panel.current?.querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true });
    panel.current?.scrollTo({ top: 0 });
    if (innerWidth < 900) scrollTo({ top: 0 });
  }, [view]);

  return (
    <main className="explorer">
      <StageArea />
      <aside className="panel" ref={panel}>
        {flat ? <FlatPanel building={building} flat={flat} /> : <BuildingPanel building={building} />}
      </aside>
    </main>
  );
}

function BuildingPanel({ building }: { building: Building }) {
  const { openBuilding } = useStore.getState();
  return (
    <>
      <h1 tabIndex={-1}>See the sun in a flat before you choose it.</h1>
      <p className="lead">
        Drag the sun below the building to change the hour. Then open a flat and watch the light cross its rooms.
      </p>
      <Search />
      <Stack building={building} />
      <section className="places" aria-label="Buildings">
        {buildings.map(({ data }) => (
          <button key={data.id} type="button" aria-pressed={data.id === building.data.id} onClick={() => openBuilding(data.id)}>
            <strong>{data.name}</strong>
            <span>
              {data.city}, {data.country}
            </span>
          </button>
        ))}
        <p className="note">{building.data.about} Hours are for a clear sky.</p>
        <Maker />
      </section>
    </>
  );
}

/** The building as a stack of floors. Each flat is as wide as its share of the floor, and shaded by its sun. */
function Stack({ building }: { building: Building }) {
  const sun = useStore((s) => s.sun);
  const offers = useStore((s) => s.offers);
  const matches = useStore((s) => s.matches);
  const pointed = useStore((s) => s.pointed);
  const day = useStore((s) => s.day);
  const view = useStore((s) => s.view);
  const { open, set } = useStore.getState();
  const month = dateOf(day).month - 1;
  const most = 13;
  const openFloor = floorNumber(building, view);
  return (
    <section className="stack" aria-label="Floors and flats">
      <h2>
        Hours of direct sun on 21 {MONTHS[month]}
        <span>Pick a floor or a flat</span>
      </h2>
      <ol reversed>
        {building.floors
          .filter((f) => building.flats.some((flat) => flat.floor === f.number))
          .reverse()
          .map((floor) => (
            <li key={floor.number}>
              <button
                type="button"
                className="floor"
                aria-label={`Floor ${floor.number}`}
                aria-pressed={openFloor === floor.number}
                onClick={() => open(openFloor === floor.number ? { kind: 'building' } : { kind: 'floor', floor: floor.number })}
              >
                {floor.number}
              </button>
              {building.flats
                .filter((f) => f.floor === floor.number)
                .map((flat) => {
                  const value = sun?.[flat.id]?.months[month]!.total;
                  const status = offers[flat.id]?.status ?? flat.listStatus;
                  const share = Math.min(1, (value ?? 0) / most);
                  return (
                    <button
                      key={flat.id}
                      type="button"
                      className="cell"
                      data-status={status}
                      data-faded={(matches && !matches.has(flat.id)) || undefined}
                      data-on={pointed === flat.id || undefined}
                      style={{ flexGrow: flat.area, '--share': `${Math.round(share * 100)}%` } as React.CSSProperties}
                      aria-label={`Flat ${flat.id}, ${flat.bedrooms} bedrooms, ${STATUS[status].toLowerCase()}${value === undefined ? '' : `, ${value.toFixed(1)} hours of sun`}`}
                      onPointerEnter={() => set({ pointed: flat.id })}
                      onPointerLeave={() => set({ pointed: null })}
                      onClick={() => open({ kind: 'flat', flat: flat.id })}
                    >
                      <span>{flat.key}</span>
                      {value === undefined ? '' : value.toFixed(1)}
                    </button>
                  );
                })}
            </li>
          ))}
      </ol>
      <p className="legend">
        <span data-status="available">For sale</span>
        <span data-status="reserved">Reserved</span>
        <span data-status="sold">Sold</span>
        {openFloor !== undefined && (
          <button type="button" className="link" onClick={() => open({ kind: 'building' })}>
            Whole building
          </button>
        )}
      </p>
    </section>
  );
}

/** The only part of the panel that changes with the clock. */
function PlanNow({ building, flat }: { building: Building; flat: Flat }) {
  const day = useStore((s) => s.day);
  const minute = useStore((s) => s.minute);
  return <Plan building={building} flat={flat} sun={sunNow(building, day, minute)} />;
}

function FlatPanel({ building, flat }: { building: Building; flat: Flat }) {
  const view = useStore((s) => s.view);
  const day = useStore((s) => s.day);
  const table = useStore((s) => s.sun?.[flat.id]);
  const offer = useStore((s) => s.offers[flat.id]) ?? { price: flat.listPrice, status: flat.listStatus };
  const { open } = useStore.getState();
  const month = dateOf(day).month - 1;
  const lookOut = view.kind === 'window' ? view.room : null;
  const above = building.flats.find((f) => f.key === flat.key && f.floor === flat.floor + 1);
  const below = building.flats.find((f) => f.key === flat.key && f.floor === flat.floor - 1);
  const sunny = table?.months[month];
  return (
    <>
      <nav className="crumbs" aria-label="Back">
        <button type="button" className="link" onClick={() => open({ kind: 'building' })}>
          ← Whole building
        </button>
        <span>
          {below && (
            <button type="button" className="link" onClick={() => open({ kind: 'flat', flat: below.id })}>
              Down to {below.id}
            </button>
          )}
          {above && (
            <button type="button" className="link" onClick={() => open({ kind: 'flat', flat: above.id })}>
              Up to {above.id}
            </button>
          )}
        </span>
      </nav>
      <div className="title">
        <h1 tabIndex={-1}>Flat {flat.id}</h1>
        <p data-status={offer.status}>
          <strong>{money(offer.price, building.data.currency)}</strong> {STATUS[offer.status]}
        </p>
      </div>
      <p className="lead">
        {flat.bedrooms} {flat.bedrooms === 1 ? 'bedroom' : 'bedrooms'}, {flat.area} m², floor {flat.floor}. Living room faces{' '}
        {flat.facing.join(' and ')}.
      </p>
      <div className="views">
        <button type="button" aria-pressed={view.kind === 'flat'} onClick={() => open({ kind: 'flat', flat: flat.id })}>
          From above
        </button>
        {flat.rooms.map(
          (room, i) =>
            room.windows.length > 0 &&
            room.kind !== 'bath' && (
              <button
                key={room.name}
                type="button"
                aria-pressed={lookOut === i}
                onClick={() => open({ kind: 'window', flat: flat.id, room: i })}
              >
                {room.name.replace(' and kitchen', '')} window
              </button>
            ),
        )}
      </div>
      <PlanNow building={building} flat={flat} />
      {table && sunny && (
        <>
          <p className="fact">
            <strong>{hours(sunny.total)}</strong> of direct sun on 21 {MONTHS[month]}: {hours(sunny.morning)} before 11:00,{' '}
            {hours(sunny.midday)} until 16:00, {hours(sunny.evening)} after.
          </p>
          <MonthBars
            values={table.months.map((m) => m.total)}
            current={month}
            label="Hours of direct sun a day, on the 21st of each month"
          />
        </>
      )}
      <p className="note">
        An hour counts when the sun reaches the middle of at least one living room, bedroom or study window. Clear sky, with this
        building, its balconies and the buildings nearby in the way.
      </p>
    </>
  );
}
