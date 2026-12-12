import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The package.json next to `src/` (and `dist/`): the same in dev, tests and image. */
const API_PACKAGE_JSON = new URL('../package.json', import.meta.url);

/** Version of the API, read from its package.json. */
export function readVersion(file: URL = API_PACKAGE_JSON): string {
  const { version } = JSON.parse(readFileSync(file, 'utf8')) as {
    version?: unknown;
  };
  if (typeof version !== 'string' || version.length === 0) {
    throw new Error(`${fileURLToPath(file)} has no version`);
  }
  return version;
}
