import type { GameplaySettings } from '@pss/shared';

/** The migration that writes version 1 of the gameplay settings: the defaults. */
export const SEED_MIGRATION = new URL(
  '../../prisma/migrations/20261212020000_seed_settings/migration.sql',
  import.meta.url,
);

const DELIMITER = '$json$';

/**
 * Version 1 of the gameplay settings, read from the seed migration: the JSON between the first
 * two `$json$` after the insert into `settings_versions`. The migration is the one source of
 * the defaults, so the simulation checks exactly what every environment starts with.
 */
export function settingsFromSeed(sql: string): GameplaySettings {
  const insert = sql.indexOf('INSERT INTO "settings_versions"');
  const open = insert < 0 ? -1 : sql.indexOf(DELIMITER, insert);
  const close =
    open < 0 ? -1 : sql.indexOf(DELIMITER, open + DELIMITER.length);
  if (close < 0) {
    throw new Error('the seed migration holds no gameplay settings');
  }
  return JSON.parse(
    sql.slice(open + DELIMITER.length, close),
  ) as GameplaySettings;
}
