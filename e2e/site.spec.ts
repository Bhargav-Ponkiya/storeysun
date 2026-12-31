import { expect, test, type Page } from '@playwright/test';

const ready = (page: Page) => page.waitForSelector('html[data-stage=ready]');
/** Share of the picture's pixels that differ clearly between two screenshots. */
const difference = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(
    async ([x, y]) => {
      const read = async (data: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
        const c = canvas.getContext('2d')!;
        c.drawImage(image, 0, 0);
        return c.getImageData(0, 0, image.width, image.height).data;
      };
      const [p, q] = [await read(x!), await read(y!)];
      let changed = 0;
      for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i]! - q[i]!) + Math.abs(p[i + 1]! - q[i + 1]!) > 40) changed++;
      return changed / (p.length / 4);
    },
    [a.toString('base64'), b.toString('base64')],
  );
const picture = async (page: Page) => {
  await page.waitForTimeout(1500);
  return page.locator('.picture canvas').screenshot();
};

test('open a flat and change the hour with the keyboard only', async ({ page }) => {
  await page.goto('/?day=355&minute=600');
  await ready(page);
  await page.getByRole('button', { name: /^Flat 9A/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Flat 9A' })).toBeFocused();
  await expect(page.getByText('9.2 h of direct sun on 21 December')).toBeVisible();
  const before = await picture(page);
  const time = page.getByLabel('Time of day');
  await time.focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  await expect(time).toHaveValue('660');
  await expect(page.locator('.now strong')).toHaveText('11:00');
  expect(await difference(page, before, await picture(page))).toBeGreaterThan(0.015);
  const bars = await page
    .locator('.months li')
    .evaluateAll((items) =>
      items.map(
        (li) => li.querySelector('.bar')!.getBoundingClientRect().height / Number(li.querySelector('.value')!.textContent),
      ),
    );
  expect(Math.max(...bars) / Math.min(...bars)).toBeLessThan(1.03);
  await page.getByRole('button', { name: 'Living room window' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Living room window' })).toHaveAttribute('aria-pressed', 'true');
});

test('marking a flat as sold shows in the 3D building, and only for this visitor', async ({ page, browser }) => {
  await page.goto('/sales?day=80&minute=960');
  await ready(page);
  await page.mouse.move(0, 0);
  const before = await picture(page);
  await page.getByLabel('Status of 12A').selectOption('sold');
  await expect(page.getByRole('status')).toContainText('Saved: 12A');
  const change = await difference(page, before, await picture(page));
  expect(change).toBeGreaterThan(0.002);
  expect(change).toBeLessThan(0.1);
  await page.getByLabel('Price of 11A').fill('1,300,000');
  await page.getByLabel('Price of 11A').press('Enter');
  await expect(page.getByRole('status')).toContainText('Saved: 11A, €1,300,000');
  await page.reload();
  await expect(page.getByLabel('Status of 12A')).toHaveValue('sold');
  await expect(page.getByLabel('Price of 11A')).toHaveValue('1,300,000');

  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto('/sales');
  await expect(stranger.getByLabel('Status of 12A')).toHaveValue('available');

  await page.getByRole('button', { name: 'Undo all my changes' }).click();
  await expect(page.getByLabel('Status of 12A')).toHaveValue('available');
});

test('the server refuses bad changes', async ({ request }) => {
  const change = (flat: string, data: object) => request.patch(`/api/buildings/varanda-house/flats/${flat}`, { data });
  expect((await change('99Z', { status: 'sold' })).status()).toBe(404);
  expect((await change('9A', { status: 'free' })).status()).toBe(400);
  expect((await change('9A', { price: -1 })).status()).toBe(400);
  expect((await change('9A', {})).status()).toBe(400);
  expect((await request.post('/api/search', { data: { sentence: 'x'.repeat(201), building: 'varanda-house' } })).status()).toBe(
    400,
  );
});

test('a sentence becomes filters that can be changed, without AI', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Say what you want').fill('two bedrooms, evening sun, under 700k');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByText('flats fit')).toBeInViewport();
  await page.getByRole('button', { name: 'Change the filters' }).click();
  await expect(page.getByLabel('Bedrooms, at least')).toHaveValue('2');
  await expect(page.getByLabel(/Price up to/)).toHaveValue('700000');
  await expect(page.getByText('flats fit')).toBeVisible();
  await page.getByLabel(/Price up to/).fill('1000');
  await expect(page.getByText('No flat fits')).toBeVisible();
});

test('without 3D there are pictures, plans and sun hours', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/?minute=1000');
  await expect(page.getByText('This browser can’t draw 3D')).toBeVisible();
  const image = page.getByRole('img', { name: /Varanda House at 17:00/ });
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(500);
  await page.getByRole('button', { name: /^Flat 9A/ }).click();
  await expect(page.getByRole('img', { name: /Floor plan/ })).toBeVisible();
});

test('Back closes the flat instead of leaving the site', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Flat 9A/ }).click();
  await expect(page.getByRole('heading', { name: 'Flat 9A' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'See the sun in a flat' })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('heading', { name: 'Flat 9A' })).toBeVisible();
});

test('it opens on today, also at the end of a month', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-31T12:00:00'));
  await page.goto('/?pictures');
  await expect(page.locator('.now')).toContainText('31 January');
});

test('the second building works', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Wattle Yard/ }).click();
  await expect(page.getByRole('button', { name: /^Flat 5A.*hours of sun/ })).toBeVisible();
  await page.getByRole('button', { name: /^Flat 5A/ }).click();
  await expect(page.getByText('Living room faces north and west')).toBeVisible();
});

test('your own window: a higher building opposite means less sun', async ({ page }) => {
  await page.goto('/your-window');
  await page.getByLabel('City').selectOption('Lisbon');
  await page.getByRole('radio', { name: 'South', exact: true }).check();
  const big = page.locator('.big strong');
  const first = Number(await big.textContent());
  await page.getByLabel(/Building opposite/).fill('30');
  await expect.poll(async () => Number(await big.textContent())).toBeLessThan(first);
});

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  for (const path of ['/', '/?flat=9A', '/your-window', '/sales', '/studios']) {
    test(`${path} does not scroll sideways or log errors`, async ({ page }) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      await page.goto(path);
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      expect(problems).toEqual([]);
    });
  }
});
