import type { GameplaySettings } from '@pss/shared';

const MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);

/**
 * The migrations that write a version of the gameplay settings, oldest first. The first holds
 * version 1 in full; each later one holds only the values it changes. A test checks that every
 * migration that inserts into `settings_versions` is listed.
 */
export const SETTINGS_MIGRATIONS: readonly URL[] = [
  new URL('20261212020000_seed_settings/migration.sql', MIGRATIONS),
  new URL('20261212180000_settings_v2_living_costs/migration.sql', MIGRATIONS),
];

const DELIMITER = '$json$';

/**
 * The settings JSON of one migration: what stands between the first two `$json$` after the
 * insert into `settings_versions`.
 */
export function settingsJson(sql: string): Partial<GameplaySettings> {
  const insert = sql.indexOf('INSERT INTO "settings_versions"');
  const open = insert < 0 ? -1 : sql.indexOf(DELIMITER, insert);
  const close = open < 0 ? -1 : sql.indexOf(DELIMITER, open + DELIMITER.length);
  if (close < 0) {
    throw new Error('the migration holds no gameplay settings');
  }
  return JSON.parse(
    sql.slice(open + DELIMITER.length, close),
  ) as Partial<GameplaySettings>;
}

/**
 * The newest version of the gameplay settings on a new database, from the SQL of the settings
 * migrations, oldest first: the first one's version with the values of each later one merged
 * in. The merge replaces whole top-level values, as `||` does for two jsonb objects. The
 * migrations are the one source of the defaults, so the simulation checks exactly what a new
 * environment starts with.
 */
export function newestSettings(
  migrations: readonly string[],
): GameplaySettings {
  const [first, ...changes] = migrations.map(settingsJson);
  if (first === undefined) {
    throw new Error('there is no settings migration');
  }
  return changes.reduce(
    (settings, change) => ({ ...settings, ...change }),
    first,
  ) as GameplaySettings;
}
