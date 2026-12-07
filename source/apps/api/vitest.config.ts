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
  test: { include: ['src/**/*.test.ts'] },
});
