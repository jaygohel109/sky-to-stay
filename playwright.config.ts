import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against:
 *  - the Firebase Auth and Functions emulators (`demo-sky-to-stay`, started by `npm run e2e`),
 *  - a local mock of the Monster Reservations Group API (so the real endpoint is never called),
 *  - the Angular dev server, which proxies /api/flight-info to the Functions emulator.
 */
const APP_PORT = 4300;
const isCI = Boolean(process.env['CI']);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  globalSetup: './e2e/support/global-setup.ts',
  use: {
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      grepInvert: /@mobile/,
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } },
      grep: /@mobile/,
    },
  ],
  webServer: [
    {
      command: 'node e2e/mock-upstream/server.mjs',
      url: 'http://127.0.0.1:4010/__health',
      reuseExistingServer: !isCI,
    },
    {
      command: `npx ng serve --port ${APP_PORT} --host 127.0.0.1`,
      url: `http://127.0.0.1:${APP_PORT}`,
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
  ],
});
