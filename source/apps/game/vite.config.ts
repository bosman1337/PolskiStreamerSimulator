import react from '@vitejs/plugin-react';
import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Use the TypeScript source of @pss/shared, so nothing has to be built first.
  resolve: { conditions: ['@pss/source', ...defaultClientConditions] },
  server: {
    port: 5173,
    // The API runs on its own port in development; the browser sees one origin.
    proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' },
  },
  test: {
    environment: 'jsdom',
    // CI runs every app's tests at once on a few cores; a dialog or an axe check in
    // jsdom is slow there, so give a test more than the default 5 s.
    testTimeout: 15_000,
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      // Always on, so a plain `pnpm test` also enforces the threshold.
      enabled: true,
      provider: 'v8',
      // public/theme-init.js is a script of its own (see index.html), so it is listed.
      include: ['src/**/*.{ts,tsx}', 'public/**/*.js'],
      exclude: ['src/**/*.test.{ts,tsx}'],
      // lcov is the format SonarQube reads; one report per app.
      reporter: ['text', 'lcov'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 80 },
    },
  },
});
