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
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
});
