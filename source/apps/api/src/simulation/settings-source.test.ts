import { readdir, readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import {
  newestSettings,
  SETTINGS_MIGRATIONS,
  settingsJson,
} from './settings-source.js';

const MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);

const read = (url: URL): Promise<string> => readFile(url, 'utf8');

/** A migration that inserts a settings version with this JSON. */
const migration = (json: string): string =>
  `INSERT INTO "settings_versions" ("settings") VALUES ($json$${json}$json$::jsonb);`;

describe('SETTINGS_MIGRATIONS', () => {
  it('lists every migration that inserts into settings_versions, oldest first', async () => {
    const folders = (await readdir(MIGRATIONS, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const writing: string[] = [];
    for (const folder of folders) {
      const file = new URL(`${folder}/migration.sql`, MIGRATIONS);
      if ((await read(file)).includes('INSERT INTO "settings_versions"')) {
        writing.push(file.href);
      }
    }

    expect(SETTINGS_MIGRATIONS.map((file) => file.href)).toEqual(writing);
  });
});

describe('settingsJson', () => {
  it('reads version 1 in full from the seed migration', async () => {
    expect(settingsJson(await read(SETTINGS_MIGRATIONS[0]!))).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it('reads only the living costs from the migration of version 2', async () => {
    expect(settingsJson(await read(SETTINGS_MIGRATIONS[1]!))).toEqual({
      livingCosts: 130,
    });
  });

  it('reads the JSON between the first two $json$ after the insert', () => {
    const sql = [
      'SELECT $json${}$json$;',
      migration('{"careerLengthWeeks":52}'),
    ].join('\n');
    expect(settingsJson(sql)).toEqual({ careerLengthWeeks: 52 });
  });

  it.each([
    ['SELECT 1;'],
    ['INSERT INTO "settings_versions" VALUES (1);'],
    ['INSERT INTO "settings_versions" VALUES ($json${}'],
  ])('fails on %j', (sql) => {
    expect(() => settingsJson(sql)).toThrow(
      'the migration holds no gameplay settings',
    );
  });
});

describe('newestSettings', () => {
  it('gives what a new database gets: version 1 with living costs of 130 zł', async () => {
    const settings = newestSettings(
      await Promise.all(SETTINGS_MIGRATIONS.map(read)),
    );

    expect(settings).toEqual({ ...DEFAULT_SETTINGS, livingCosts: 130 });
    expect(
      settings.startingPoints.map((point) => point.scoreMultiplierPercent),
    ).toEqual([200, 140, 100]);
  });

  it('replaces whole top-level values, as || does in PostgreSQL', () => {
    expect(
      newestSettings([
        migration('{"livingCosts":200,"equipment":{"maxLevel":5,"x":1}}'),
        migration('{"equipment":{"maxLevel":6}}'),
        migration('{"livingCosts":130}'),
      ]),
    ).toEqual({ livingCosts: 130, equipment: { maxLevel: 6 } });
  });

  it('fails without a migration', () => {
    expect(() => newestSettings([])).toThrow('there is no settings migration');
  });
});
