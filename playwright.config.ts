import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:8791', viewport: { width: 1280, height: 800 }, contextOptions: { reducedMotion: 'reduce' } },
  webServer: {
    env: { WRANGLER_HIDE_BANNER: 'true' },
    command: 'npm run build && npm run db:local && npx wrangler dev --local --port 8791',
    url: 'http://127.0.0.1:8791/api/buildings/varanda-house/flats',
    timeout: 120_000,
  },
});
