// Takes screenshots of a running copy: node scripts/shot.mjs <base url> <out folder> name=path@WxH[@wait ms] …
import { chromium } from '@playwright/test';
const [base, out, ...shots] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
for (const shot of shots) {
  const [, name, path, w, h, wait] = shot.match(/^(\w[\w-]*)=(.*?)@(\d+)x(\d+)(?:@(\d+))?$/);
  const page = await browser.newPage({
    viewport: { width: +w, height: +h },
    reducedMotion: 'reduce',
    deviceScaleFactor: +w < 600 ? 2 : 1,
    hasTouch: +w < 600,
    isMobile: +w < 600,
  });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(name, m.text().slice(0, 300)));
  page.on('pageerror', (e) => console.log(name, 'PAGE ERROR', e.message));
  await page.goto(base + path);
  await page.waitForTimeout(+(wait ?? 3500));
  await page.screenshot({ path: `${out}/${name}.png` });
  await page.close();
}
await browser.close();
