import { defineConfig } from 'vitest/config';
import { sharedConfig } from './vitest.shared.js';

/** All tests, including the ones that need PostgreSQL. This is what CI runs. */
export default defineConfig({
  ...sharedConfig,
  test: {
    ...sharedConfig.test,
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    coverage: {
      // Always on, so a plain `pnpm test` also enforces the threshold.
      enabled: true,
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/generated/**'],
      // lcov is the format SonarQube reads; one report per app.
      reporter: ['text', 'lcov'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 80 },
    },
  },
});
