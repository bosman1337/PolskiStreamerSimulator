import swc from 'unplugin-swc';
import { defaultServerConditions } from 'vite';
import type { ViteUserConfig } from 'vitest/config';
import { testDatabaseUrl } from './test/test-database.js';

/** Settings of every API test run, with or without a database. */
export const sharedConfig = {
  // esbuild does not emit decorator metadata, which Nest dependency injection
  // needs, so SWC compiles the TypeScript instead.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  // Use the TypeScript source of @pss/shared, so nothing has to be built first.
  resolve: { conditions: ['@pss/source', ...defaultServerConditions] },
  ssr: {
    resolve: { conditions: ['@pss/source', ...defaultServerConditions] },
  },
  test: {
    // Never connected to by unit tests; DB tests use it for real.
    env: { DATABASE_URL: testDatabaseUrl() },
  },
} satisfies ViteUserConfig;
