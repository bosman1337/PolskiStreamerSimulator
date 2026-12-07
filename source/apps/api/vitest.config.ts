import swc from 'unplugin-swc';
import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // esbuild does not emit decorator metadata, which Nest dependency injection
  // needs, so SWC compiles the TypeScript instead.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  // Use the TypeScript source of @pss/shared, so nothing has to be built first.
  resolve: { conditions: ['@pss/source', ...defaultServerConditions] },
  ssr: {
    resolve: { conditions: ['@pss/source', ...defaultServerConditions] },
  },
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      // Always on, so a plain `pnpm test` also enforces the threshold.
      enabled: true,
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      // lcov is the format SonarQube reads; one report per app.
      reporter: ['text', 'lcov'],
      reportsDirectory: 'coverage',
      thresholds: { lines: 80 },
    },
  },
});
