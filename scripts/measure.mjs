// Measures the speed targets on a phone-sized screen. Needs a running copy: npm start, then npm run measure
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:8790';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true };
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Lighthouse's "slow 4G": 1.6 Mbit/s down, 150 ms round trip, and a processor slowed 4 times. */
async function visit() {
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 200_000,
    uploadThroughput: 93_750,
  });
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0;
  session.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
  const start = Date.now();
  await page.goto(base, { waitUntil: 'commit' });
  await page.waitForSelector('.cell:not([aria-label$="for sale"])');
  const usable = Date.now() - start;
  await page.waitForSelector('html[data-stage=ready]');
  const model = Date.now() - start;
  await page.waitForLoadState('networkidle');
  return { context, page, session, bytes, usable, model };
}
const runs = [];
for (let i = 0; i < 3; i++) {
  const run = await visit();
  runs.push(run);
  if (i < 2) await run.context.close();
}
const { page, session } = runs[2];
console.log(`Downloaded on first view: ${(middle(runs.map((r) => r.bytes)) / 1e6).toFixed(2)} MB`);
console.log(`Page usable (floors, sun hours, search): ${(middle(runs.map((r) => r.usable)) / 1000).toFixed(1)} s`);
console.log(`3D building on screen: ${(middle(runs.map((r) => r.model)) / 1000).toFixed(1)} s`);

const graphics = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
});
await page.waitForTimeout(8000);
await page.getByText('View options').click();
await page.getByRole('button', { name: 'Show frame rate' }).click();
await page.getByRole('button', { name: /Play the day/ }).click();
await page.waitForTimeout(6000);
console.log(`Playing the day, whole building, processor slowed 4x: ${await page.locator('.rate').textContent()}`);
await page.locator('.cell').first().click();
await page.waitForTimeout(2500);
await page.getByRole('button', { name: /^(Play|Pause)/ }).click();
await page.waitForTimeout(500);
const play = page.getByRole('button', { name: /Play the day/ });
if (await play.isVisible()) await play.click();
await page.waitForTimeout(6000);
console.log(`Playing the day, inside a flat, processor slowed 4x: ${await page.locator('.rate').textContent()}`);
await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
console.log(`Graphics: ${graphics}`);
await browser.close();
