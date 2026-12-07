import { readFileSync } from 'node:fs';

/**
 * Version of the API, read from the package.json next to `src/` (and `dist/`),
 * so it is the same in development, in tests and in the built image.
 */
export function readVersion(): string {
  const file = new URL('../package.json', import.meta.url);
  const { version } = JSON.parse(readFileSync(file, 'utf8')) as {
    version?: unknown;
  };
  if (typeof version !== 'string' || version.length === 0) {
    throw new Error('apps/api/package.json has no version');
  }
  return version;
}
