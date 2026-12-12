import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { SEED_MIGRATION, settingsFromSeed } from './settings-source.js';

describe('settingsFromSeed', () => {
  it('reads version 1 of the seed migration: the defaults', async () => {
    expect(settingsFromSeed(await readFile(SEED_MIGRATION, 'utf8'))).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it('reads the JSON between the first two $json$ after the insert', () => {
    const sql =
      'SELECT $json${}$json$;\nINSERT INTO "settings_versions" ("settings") VALUES ($json${"careerLengthWeeks":52}$json$::jsonb);';
    expect(settingsFromSeed(sql)).toEqual({ careerLengthWeeks: 52 });
  });

  it.each([
    ['SELECT 1;'],
    ['INSERT INTO "settings_versions" VALUES (1);'],
    ['INSERT INTO "settings_versions" VALUES ($json${}'],
  ])('fails on %j', (sql) => {
    expect(() => settingsFromSeed(sql)).toThrow(
      'the seed migration holds no gameplay settings',
    );
  });
});
