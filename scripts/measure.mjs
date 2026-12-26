// Measures the speed targets on a phone-sized screen. Needs a running copy: npm start, then npm run measure
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:8790';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true };
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];

const NETWORKS = {
  'Slow 4G (1.6 Mbit/s, 150 ms)': { latency: 150, downloadThroughput: 200_000 },
  '4G (9 Mbit/s, 170 ms)': { latency: 170, downloadThroughput: 1_125_000 },
};

async function visit(network) {
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', { offline: false, uploadThroughput: 93_750, ...network });
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0;
  session.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
  const start = Date.now();
  await page.goto(base, { waitUntil: 'commit' });
  await page.waitForSelector('.cell[aria-label*="hours of sun"]');
  const usable = Date.now() - start;
  await page.waitForSelector('html[data-stage=ready]');
  const model = Date.now() - start;
  await page.waitForTimeout(3000);
  return { context, page, session, bytes, usable, model };
}
let last;
for (const [name, network] of Object.entries(NETWORKS)) {
  const runs = [];
  for (let i = 0; i < 3; i++) {
    await last?.context.close();
    runs.push((last = await visit(network)));
  }
  const seconds = (key) => (middle(runs.map((r) => r[key])) / 1000).toFixed(1);
  console.log(
    `${name}, processor slowed 4x: ${(middle(runs.map((r) => r.bytes)) / 1e6).toFixed(2)} MB, usable in ${seconds('usable')} s, 3D in ${seconds('model')} s`,
  );
}
const { page, session } = last;
const graphics = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
});
await page.waitForTimeout(8000);
await page.getByText('View options').click();
await page.getByRole('button', { name: 'Show frame rate' }).click();
async function rate(name) {
  for (const slow of [1, 2, 4]) {
    await session.send('Emulation.setCPUThrottlingRate', { rate: slow });
    await page.getByRole('button', { name: /Play the day/ }).click();
    await page.waitForTimeout(6000);
    console.log(`${name}, processor slowed ${slow}x: ${await page.locator('.rate').textContent()}`);
    await page.getByRole('button', { name: 'Pause' }).click();
  }
}
await rate('Playing the day, whole building');
await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
await page.locator('.cell').nth(3).click();
await page.waitForTimeout(2500);
await rate('Playing the day, inside a flat');
console.log(`Graphics: ${graphics}`);
await browser.close();
