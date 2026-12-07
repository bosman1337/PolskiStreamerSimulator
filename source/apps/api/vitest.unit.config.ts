import { defineConfig } from 'vitest/config';
import { sharedConfig } from './vitest.shared.js';

/** Fast tests without a database, for the pre-commit hook. */
export default defineConfig({
  ...sharedConfig,
  test: {
    ...sharedConfig.test,
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    exclude: ['src/**/*.db.test.ts', 'node_modules/**'],
  },
});
