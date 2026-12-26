import type { Offer } from './store.ts';
import { useStore } from './store.ts';
import type { Filters } from './search/filters.ts';
import { cleanFilters } from './search/filters.ts';
import { readWords } from './search/words.ts';

export interface OffersReply {
  offers: Record<string, Offer>;
  /** When the visitor's own copy is deleted, or null if they have not changed anything. */
  expires: string | null;
}

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const reply = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await reply.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!reply.ok || !data) throw new Error(data?.error ?? 'The server did not answer. Try again in a minute.');
  return data;
}

const keep = (reply: OffersReply) => {
  useStore.setState((s) => ({ offers: { ...s.offers, ...reply.offers } }));
  return reply;
};
const id = () => useStore.getState().building.data.id;

/** Prices and statuses from the database. If it can't be reached, the list prices from the file stay. */
export const loadOffers = async () => keep(await call<OffersReply>(`/buildings/${id()}/flats`));
/** Changes are sent one after another, because the first one creates the visitor's copy. */
let queue: Promise<unknown> = Promise.resolve();
export function changeOffer(flat: string, change: Partial<Offer>) {
  const sent = queue.then(() => sendChange(flat, change));
  queue = sent.catch(() => {});
  return sent;
}
const sendChange = async (flat: string, change: Partial<Offer>) =>
  keep(await call<OffersReply>(`/buildings/${id()}/flats/${flat}`, 'PATCH', change));
export const resetOffers = async () => keep(await call<OffersReply>(`/buildings/${id()}/flats`, 'DELETE'));

export interface SearchReply {
  filters: Filters;
  by: 'ai' | 'words';
  note?: string;
}
export async function searchFor(sentence: string): Promise<SearchReply> {
  const { building } = useStore.getState();
  try {
    const reply = await call<SearchReply>('/search', 'POST', { sentence, building: building.data.id });
    return { ...reply, filters: cleanFilters(reply.filters) };
  } catch {
    return { filters: readWords(sentence, building.floors.length), by: 'words', note: 'The server did not answer' };
  }
}
