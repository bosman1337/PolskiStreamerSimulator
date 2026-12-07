import { describe, expect, it } from 'vitest';
import { readVersion } from './version.js';

describe('readVersion', () => {
  it('reads the version from the package.json of the API', () => {
    expect(readVersion()).toMatch(/^\d+\.\d+\.\d+/);
  });
});
