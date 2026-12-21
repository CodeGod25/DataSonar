import { defineConfig } from '@playwright/test';

// Browser end-to-end tests run against the local stack (http://localhost:3000).
// Start the stack first, then run: npm run test:e2e
// Set PW_CHANNEL=msedge or PW_CHANNEL=chrome to use an installed browser
// without downloading Playwright browsers.
const channel = process.env.PW_CHANNEL;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    trace: 'retain-on-failure',
    ...(channel ? { channel } : {}),
  },
});
