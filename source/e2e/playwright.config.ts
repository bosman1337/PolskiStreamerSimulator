import { defineConfig, devices } from '@playwright/test';

/**
 * Browser accessibility checks (docs/08-tech.md, Testing): the built game and the built
 * panel are served by `vite preview` and opened in a real Chromium, with axe running on
 * every screen, colour contrast included. The API is never started; every `/api` call is
 * answered by support/mock-api.ts. Build both apps first (`pnpm build`), then
 * `pnpm --filter @pss/e2e test:browser`.
 */
const GAME_PORT = 4173;
const PANEL_PORT = 4174;

export const GAME_URL = `http://127.0.0.1:${GAME_PORT}`;
export const PANEL_URL = `http://127.0.0.1:${PANEL_PORT}`;

const inCi = process.env.CI === 'true';

export default defineConfig({
  testDir: 'tests',
  // The screens are independent, so they run side by side; two workers fit a CI runner.
  fullyParallel: true,
  workers: inCi ? 2 : undefined,
  // A retry would hide a flaky check; a violation or a crash must fail the run.
  retries: 0,
  forbidOnly: inCi,
  reporter: inCi ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    ...devices['Desktop Chrome'],
    // The whole page is checked, so give it a desktop-sized window; no animations.
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
    locale: 'pl-PL',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${GAME_PORT} --strictPort`,
      cwd: '../apps/game',
      url: GAME_URL,
      reuseExistingServer: !inCi,
      timeout: 60_000,
    },
    {
      command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${PANEL_PORT} --strictPort`,
      cwd: '../apps/admin',
      url: PANEL_URL,
      reuseExistingServer: !inCi,
      timeout: 60_000,
    },
  ],
});
