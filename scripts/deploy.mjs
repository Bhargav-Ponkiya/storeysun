// Puts the site online on Cloudflare's free plan. Safe to run again.
// Needs CLOUDFLARE_API_TOKEN with: Workers Scripts edit, D1 edit, Workers AI read and edit, Account Settings read.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const SUBDOMAIN = 'bhargavp';
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!token) {
  console.error('CLOUDFLARE_API_TOKEN is not set.');
  process.exit(1);
}
async function api(path, method = 'GET', body) {
  const reply = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const data = await reply.json();
  return { ok: data.success, result: data.result, errors: JSON.stringify(data.errors) };
}
const must = async (...args) => {
  const reply = await api(...args);
  if (!reply.ok)
    throw new Error(`Cloudflare said no to ${args[1] ?? 'GET'} ${args[0].replace(/[0-9a-f]{32}/g, '…')}: ${reply.errors}`);
  return reply.result;
};

const accounts = await must('/accounts');
if (accounts.length !== 1) throw new Error(`Expected one account for this key, found ${accounts.length}.`);
const account = accounts[0].id;
process.env.CLOUDFLARE_ACCOUNT_ID = account;

const current = await api(`/accounts/${account}/workers/subdomain`);
let subdomain = current.ok ? current.result?.subdomain : undefined;
if (!subdomain) subdomain = (await must(`/accounts/${account}/workers/subdomain`, 'PUT', { subdomain: SUBDOMAIN })).subdomain;
const site = `https://storeysun.${subdomain}.workers.dev`;
if (subdomain !== SUBDOMAIN)
  throw new Error(`The site address would be ${site}. Change it in index.html and in SUBDOMAIN here, then run again.`);

const found = (await must(`/accounts/${account}/d1/database?name=storeysun`)).find((d) => d.name === 'storeysun');
const database = found ?? (await must(`/accounts/${account}/d1/database`, 'POST', { name: 'storeysun' }));
const config = readFileSync('wrangler.jsonc', 'utf8');
writeFileSync('wrangler.jsonc', config.replace(/("database_id": ")[^"]*/, `$1${database.uuid}`));

const run = (command) => {
  console.log(`> ${command}`);
  execSync(command, { stdio: 'inherit', env: { ...process.env, CI: '1' } });
};
run('npm run build');
run('npm run db:seed');
run('npx wrangler d1 migrations apply storeysun --remote');
run('npx wrangler d1 execute storeysun --remote --yes --file .generated/seed.sql');
run('npx wrangler deploy');

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
for (let i = 0; i < 20; i++) {
  const reply = await fetch(`${site}/api/buildings/varanda-house/flats`).catch(() => null);
  if (reply?.ok) {
    console.log(`Live: ${site} (${Object.keys((await reply.json()).offers).length} flats)`);
    process.exit(0);
  }
  await wait(5000);
}
throw new Error(`${site} did not answer within 100 seconds. A new workers.dev address can take a few minutes.`);
