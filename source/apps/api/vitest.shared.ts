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
    // Every test worker gets the test database as DATABASE_URL, whatever the
    // shell has. Unit tests never connect to it; DB tests do.
    env: { DATABASE_URL: testDatabaseUrl() },
  },
} satisfies ViteUserConfig;
