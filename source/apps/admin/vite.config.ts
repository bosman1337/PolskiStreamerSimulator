import react from '@vitejs/plugin-react';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Use the TypeScript source of @pss/shared, so nothing has to be built first.
  resolve: { conditions: ['@pss/source', ...defaultClientConditions] },
  server: {
    port: 5174,
    // The API runs on its own port in development; the browser sees one origin.
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' },
  },
  test: {
    environment: 'jsdom',
    // CI runs every app's tests at once on a few cores; rendering MUI in jsdom is
    // slow there, so give a test more than the default 5 s.
    testTimeout: 15_000,
    // One worker per core and all the apps at once is more threads than cores, and
    // coverage makes every one of them slower: the form tests, 1.2 s alone, took 6 s
    // here and over 15 s on CI. Two workers keep each test close to its own time, and
    // the whole suite is only about ten seconds longer.
    maxWorkers: 2,
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      // Always on, so a plain `pnpm test` also enforces the threshold.
      enabled: true,
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}'],
      // lcov is the format SonarQube reads; one report per app.
      reporter: ['text', 'lcov'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 80 },
    },
  },
});
