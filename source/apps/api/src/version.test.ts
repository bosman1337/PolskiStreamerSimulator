import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import apiPackage from '../package.json' with { type: 'json' };
import { readVersion } from './version.js';

const directory = mkdtempSync(join(tmpdir(), 'pss-version-'));

afterAll(() => {
  rmSync(directory, { recursive: true, force: true });
});

function packageJson(contents: string): URL {
  const file = join(directory, `package-${Math.random()}.json`);
  writeFileSync(file, contents);
  return pathToFileURL(file);
}

describe('readVersion', () => {
  it('returns the version in the package.json of the API', () => {
    // The package.json is imported here by the test runner, not read by
    // readVersion, so a hard-coded version would not pass.
    expect(readVersion()).toBe(apiPackage.version);
  });

  it('follows the file it is given', () => {
    expect(readVersion(packageJson('{ "version": "4.5.6" }'))).toBe('4.5.6');
  });

  it.each([
    ['is missing', '{}'],
    ['is empty', '{ "version": "" }'],
    ['is not a string', '{ "version": 1 }'],
  ])('throws when the version %s', (_case, contents) => {
    expect(() => readVersion(packageJson(contents))).toThrow('has no version');
  });
});
