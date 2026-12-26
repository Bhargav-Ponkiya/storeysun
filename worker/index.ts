import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { DAILY_LIMIT, search } from './search.ts';

type Bindings = Omit<Env, 'AI'> & { AI?: Ai };
type App = { Bindings: Bindings };

const COOKIE = 'storeysun_copy';
const DAY = 24 * 60 * 60;
const STATUSES = ['available', 'reserved', 'sold'];
const now = () => Math.floor(Date.now() / 1000);

const app = new Hono<App>().basePath('/api');

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: 'Something went wrong on our side. Try again in a minute.' }, 500);
});
app.notFound((c) => c.json({ error: 'There is nothing at this address.' }, 404));
app.use(async (c, next) => {
  await next();
  c.header('cache-control', 'no-store');
});

const tooFast = async (c: Context<App>) => {
  const { success } = await c.env.LIMIT.limit({ key: c.req.header('cf-connecting-ip') ?? 'local' });
  return !success;
};
const SLOW_DOWN = { error: 'That is a lot of requests. Wait a minute and try again.' };

/** The visitor's own copy of the prices, if they have one that has not expired. */
async function ownCopy(c: Context<App>): Promise<{ id: string; expires: number } | null> {
  const id = getCookie(c, COOKIE);
  if (!id) return null;
  return c.env.DB.prepare('SELECT id, expires FROM demos WHERE id = ? AND expires > ?').bind(id, now()).first();
}

async function offers(c: Context<App>, building: string, copy: { id: string; expires: number } | null) {
  const { results } = await c.env.DB.prepare(
    `SELECT f.id, COALESCE(c.price, f.price) AS price, COALESCE(c.status, f.status) AS status
     FROM flats f LEFT JOIN changes c ON c.building = f.building AND c.flat = f.id AND c.demo = ?
     WHERE f.building = ?`,
  )
    .bind(copy?.id ?? '', building)
    .all<{ id: string; price: number; status: string }>();
  if (!results.length) return c.json({ error: 'There is no building with that name.' }, 404);
  return c.json({
    offers: Object.fromEntries(results.map(({ id, price, status }) => [id, { price, status }])),
    expires: copy ? new Date(copy.expires * 1000).toISOString() : null,
  });
}

app.get('/buildings/:building/flats', async (c) => offers(c, c.req.param('building'), await ownCopy(c)));

app.patch('/buildings/:building/flats/:flat', async (c) => {
  if (await tooFast(c)) return c.json(SLOW_DOWN, 429);
  const { building, flat } = c.req.param();
  const body = await c.req.json<{ price?: unknown; status?: unknown }>().catch(() => null);
  const { price, status } = body ?? {};
  if (price === undefined && status === undefined) return c.json({ error: 'Send a price or a status.' }, 400);
  if (price !== undefined && !(Number.isInteger(price) && (price as number) >= 1000 && (price as number) <= 100_000_000)) {
    return c.json({ error: 'The price must be a whole number from 1,000 to 100,000,000.' }, 400);
  }
  if (status !== undefined && !STATUSES.includes(status as string)) {
    return c.json({ error: 'The status must be available, reserved or sold.' }, 400);
  }
  const known = await c.env.DB.prepare('SELECT 1 FROM flats WHERE building = ? AND id = ?').bind(building, flat).first();
  if (!known) return c.json({ error: 'There is no such flat.' }, 404);

  let copy = await ownCopy(c);
  const statements = [];
  if (!copy) {
    copy = { id: crypto.randomUUID(), expires: now() + DAY };
    statements.push(c.env.DB.prepare('INSERT INTO demos (id, expires) VALUES (?, ?)').bind(copy.id, copy.expires));
    const secure = new URL(c.req.url).protocol === 'https:';
    setCookie(c, COOKIE, copy.id, { httpOnly: true, sameSite: 'Lax', secure, path: '/', maxAge: DAY });
  }
  statements.push(
    c.env.DB.prepare(
      `INSERT INTO changes (demo, building, flat, price, status)
       SELECT ?1, building, id, COALESCE(?4, price), COALESCE(?5, status) FROM flats WHERE building = ?2 AND id = ?3
       ON CONFLICT (demo, building, flat) DO UPDATE SET price = COALESCE(?4, changes.price), status = COALESCE(?5, changes.status)`,
    ).bind(copy.id, building, flat, price ?? null, status ?? null),
  );
  await c.env.DB.batch(statements);
  return offers(c, building, copy);
});

app.delete('/buildings/:building/flats', async (c) => {
  const id = getCookie(c, COOKIE);
  if (id) await c.env.DB.prepare('DELETE FROM demos WHERE id = ?').bind(id).run();
  deleteCookie(c, COOKIE, { path: '/' });
  return offers(c, c.req.param('building'), null);
});

app.post('/search', async (c) => {
  if (await tooFast(c)) return c.json(SLOW_DOWN, 429);
  const body = await c.req.json<{ sentence?: unknown; building?: unknown }>().catch(() => null);
  const sentence = typeof body?.sentence === 'string' ? body.sentence.trim() : '';
  if (!sentence || sentence.length > 200) return c.json({ error: 'Write a sentence of up to 200 letters.' }, 400);
  const { floors } = (await c.env.DB.prepare('SELECT MAX(floor) AS floors FROM flats WHERE building = ?')
    .bind(String(body?.building ?? ''))
    .first<{ floors: number | null }>())!;
  if (!floors) return c.json({ error: 'There is no building with that name.' }, 404);

  const takeOne = async () => {
    const day = new Date().toISOString().slice(0, 10);
    const row = await c.env.DB.prepare(
      'INSERT INTO ai_use (day, calls) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET calls = calls + 1 RETURNING calls',
    )
      .bind(day)
      .first<{ calls: number }>();
    return row!.calls <= DAILY_LIMIT;
  };
  return c.json(await search(sentence, floors, c.env.AI, takeOne));
});

export default {
  fetch: app.fetch,
  /** Once a day, delete visitors' copies that have expired. Their changes go with them. */
  async scheduled(_event, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM demos WHERE expires <= ?').bind(now()),
      env.DB.prepare("DELETE FROM ai_use WHERE day < date('now', '-30 days')"),
    ]);
  },
} satisfies ExportedHandler<Bindings>;
