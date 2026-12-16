import { defineConfig, devices } from '@playwright/test';

// Live checks against a deployed preview (PREVIEW_URL). CI only; never part of `npx playwright test`.
export default defineConfig({
  testDir: 'e2e-live',
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.PREVIEW_URL,
    trace: 'off',
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
});
