// Makes the pictures shown when 3D can't be drawn. Needs a running copy: npm start, then npm run stills
import { readdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:8790';
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1640, height: 1040 }, reducedMotion: 'reduce' });
for (const id of readdirSync('data').map((f) => f.replace('.json', ''))) {
  for (const hour of [8, 12, 17, 21]) {
    await page.goto(`${base}/?building=${id}&day=80&minute=${hour * 60}`);
    await page.addStyleTag({ content: '.extras { display: none }' });
    await page.waitForSelector('html[data-stage=ready]');
    await page.waitForTimeout(1500);
    const png = (await page.locator('.picture').screenshot()).toString('base64');
    const webp = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', 0.8).split(',')[1];
    }, png);
    writeFileSync(`public/stills/${id}-${hour}.webp`, Buffer.from(webp, 'base64'));
  }
}
await browser.close();
