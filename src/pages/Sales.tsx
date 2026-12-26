import { useEffect, useState } from 'react';
import { changeOffer, loadOffers, resetOffers } from '../api.ts';
import type { Status } from '../building/types.ts';
import { useStore, type Offer } from '../store.ts';
import { Maker, money, STATUS, useTitle } from '../ui/parts.tsx';
import { StageArea } from '../ui/StageArea.tsx';

export function Sales() {
  useTitle('Sales desk | Storeysun');
  const building = useStore((s) => s.building);
  const offers = useStore((s) => s.offers);
  const pointed = useStore((s) => s.pointed);
  const [expires, setExpires] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const { set } = useStore.getState();

  useEffect(() => {
    loadOffers().then(
      (r) => setExpires(r.expires),
      (e: Error) => setMessage(e.message),
    );
  }, [building]);

  const save = async (flat: string, change: Partial<Offer>) => {
    const before = offers[flat]!;
    set({ offers: { ...offers, [flat]: { ...before, ...change } } });
    try {
      setExpires((await changeOffer(flat, change)).expires);
      const after = useStore.getState().offers[flat]!;
      setMessage(`Saved: ${flat}, ${money(after.price, building.data.currency)}, ${STATUS[after.status].toLowerCase()}.`);
    } catch (e) {
      set({ offers: { ...useStore.getState().offers, [flat]: before } });
      setMessage(`Not saved: ${(e as Error).message}`);
    }
  };
  const list = [...building.flats].reverse();
  const count = (status: Status) => list.filter((f) => offers[f.id]?.status === status).length;
  const left = list.filter((f) => offers[f.id]?.status === 'available').reduce((sum, f) => sum + offers[f.id]!.price, 0);

  return (
    <main className="explorer">
      <StageArea />
      <aside className="panel">
        <h1>Play the developer.</h1>
        <p className="lead">
          Mark a flat as sold and its blinds come down in the building. After sunset, only flats still for sale are lit.
        </p>
        <dl className="totals">
          <div>
            <dt>For sale</dt>
            <dd>{count('available')}</dd>
          </div>
          <div>
            <dt>Reserved</dt>
            <dd>{count('reserved')}</dd>
          </div>
          <div>
            <dt>Sold</dt>
            <dd>{count('sold')}</dd>
          </div>
          <div>
            <dt>Value for sale</dt>
            <dd>{money(left, building.data.currency)}</dd>
          </div>
        </dl>
        <p className="note" role="status">
          {message || 'You are changing your own copy. Nobody else sees it.'}
          {expires &&
            ` Your copy is deleted on ${new Date(expires).toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}.`}
          {expires && (
            <button
              type="button"
              className="link"
              onClick={() =>
                resetOffers().then(
                  (r) => (setExpires(r.expires), setMessage('Your copy is deleted. These are the list prices.')),
                  (e: Error) => setMessage(e.message),
                )
              }
            >
              Undo all my changes
            </button>
          )}
        </p>
        <table className="desk">
          <thead>
            <tr>
              <th scope="col">Flat</th>
              <th scope="col">Price ({building.data.currency})</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((flat) => {
              const offer = offers[flat.id]!;
              return (
                <tr
                  key={flat.id}
                  data-on={pointed === flat.id || undefined}
                  onPointerEnter={() => set({ pointed: flat.id })}
                  onPointerLeave={() => set({ pointed: null })}
                >
                  <th scope="row">
                    {flat.id}
                    <span>
                      {flat.bedrooms} bed, {flat.area} m²
                    </span>
                  </th>
                  <td>
                    <Price
                      key={offer.price}
                      value={offer.price}
                      label={`Price of ${flat.id}`}
                      save={(price) => save(flat.id, { price })}
                    />
                  </td>
                  <td>
                    <select
                      aria-label={`Status of ${flat.id}`}
                      data-status={offer.status}
                      value={offer.status}
                      onChange={(e) => save(flat.id, { status: e.target.value as Status })}
                    >
                      {Object.entries(STATUS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Maker />
      </aside>
    </main>
  );
}

function Price({ value, label, save }: { value: number; label: string; save: (price: number) => void }) {
  const [text, setText] = useState(value.toLocaleString('en-GB'));
  const commit = () => {
    const price = Number(text.replace(/[.,]\d{1,2}$/, '').replace(/[^\d]/g, ''));
    if (price > 0 && price !== value) save(price);
    else setText(value.toLocaleString('en-GB'));
  };
  return (
    <input
      inputMode="numeric"
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}
