import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { migrateDatabase } from './migrate-database.js';
import { testDatabaseUrl } from './test-database.js';

export interface IsolatedDatabase {
  url: string;
  /** Drops the database; close every connection to it first (the app, the clients). */
  drop(): Promise<void>;
}

/**
 * A database of its own for one test file, migrated like the shared one and dropped after.
 * For tests that commit rows the other DB tests must never see (they insert a superadmin in a
 * transaction that is rolled back, and the one-superadmin index would let the two collide).
 * The name ends with `_test`, as every test database must.
 */
export async function createIsolatedDatabase(): Promise<IsolatedDatabase> {
  const base = new URL(testDatabaseUrl());
  const name = `pss_${randomBytes(6).toString('hex')}_test`;

  const admin = new pg.Client({ connectionString: base.toString() });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.end();
  }

  const own = new URL(base);
  own.pathname = `/${name}`;
  const url = own.toString();
  migrateDatabase(url);

  return {
    url,
    async drop(): Promise<void> {
      const dropper = new pg.Client({ connectionString: base.toString() });
      await dropper.connect();
      try {
        await dropper.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      } finally {
        await dropper.end();
      }
    },
  };
}
