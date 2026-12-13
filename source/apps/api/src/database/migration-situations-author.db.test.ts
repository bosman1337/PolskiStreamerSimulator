import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../test/test-database.js';

// The migration that keeps who changed a situation (docs/21-admin-situations.md), on a database
// that has the schema of before it and situations in it, as the dev one has. The other DB tests
// run on the latest schema; only this one can show that the rows stay as they were.

const THIS = '20261213140000_situations_updated_by_login';
const MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);

const base = new URL(testDatabaseUrl());
const created: string[] = [];
let admin: pg.Client;

beforeAll(async () => {
  admin = new pg.Client({ connectionString: base.toString() });
  await admin.connect();
});

afterAll(async () => {
  for (const name of created) {
    await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  }
  await admin.end();
});

function sqlOf(name: string): string {
  return readFileSync(new URL(`${name}/migration.sql`, MIGRATIONS), 'utf8');
}

/** A new database with every migration that comes before this one applied. */
async function databaseBefore(): Promise<pg.Client> {
  const name = `pss_${randomBytes(6).toString('hex')}_test`;
  await admin.query(`CREATE DATABASE "${name}"`);
  created.push(name);
  const url = new URL(base);
  url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();

  const names = readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const migration of names.filter((entry) => entry < THIS)) {
    await client.query(sqlOf(migration));
  }
  return client;
}

describe('the migration of the author of a situation', () => {
  it('keeps every situation, choice and log row of a database with the old schema, and leaves the author empty', async () => {
    const client = await databaseBefore();
    try {
      await client.query(`
        INSERT INTO situations (id, internal_title, text, enabled, priority, source_note)
          VALUES ('11111111-1111-4111-8111-111111111111', 'Stara', 'Tekst.', true, true, 'Notatka.');
        INSERT INTO situations (internal_title, text, deleted_at) VALUES ('Ukryta', 'Tekst.', now());
        INSERT INTO choices (situation_id, position, label, no_roll)
          VALUES ('11111111-1111-4111-8111-111111111111', 1, 'Odpuść', true);`);
      const before = await client.query(
        `SELECT id, internal_title, text, enabled, priority, source_note, deleted_at, updated_at
           FROM situations ORDER BY internal_title`,
      );

      await client.query(sqlOf(THIS));

      const after = await client.query(
        `SELECT id, internal_title, text, enabled, priority, source_note, deleted_at, updated_at
           FROM situations ORDER BY internal_title`,
      );
      expect(after.rows).toEqual(before.rows);
      const authors = await client.query(
        `SELECT count(*)::int AS situations, count(updated_by_login)::int AS authors,
                (SELECT count(*)::int FROM choices) AS choices
           FROM situations`,
      );
      expect(authors.rows[0]).toEqual({
        situations: 2,
        authors: 0,
        choices: 1,
      });
    } finally {
      await client.end();
    }
  });

  it('adds one nullable text column without a default, and changes nothing else', async () => {
    const client = await databaseBefore();
    try {
      const columns = () =>
        client.query(
          `SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'situations'
            ORDER BY column_name`,
        );
      const tables = () =>
        client.query(
          `SELECT table_name FROM information_schema.tables
            WHERE table_schema = 'public' ORDER BY table_name`,
        );
      const columnsBefore = (await columns()).rows.map((r) => r.column_name);
      const tablesBefore = (await tables()).rows;

      await client.query(sqlOf(THIS));

      const added = await client.query(
        `SELECT data_type, is_nullable, column_default FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'situations'
            AND column_name = 'updated_by_login'`,
      );
      expect(added.rows).toEqual([
        { data_type: 'text', is_nullable: 'YES', column_default: null },
      ]);
      expect((await columns()).rows.map((r) => r.column_name)).toEqual(
        [...columnsBefore, 'updated_by_login'].sort(),
      );
      expect((await tables()).rows).toEqual(tablesBefore);
    } finally {
      await client.end();
    }
  });

  it('is undone by the statement of its header', async () => {
    const client = await databaseBefore();
    try {
      await client.query(sqlOf(THIS));
      await client.query(
        `ALTER TABLE "situations" DROP COLUMN "updated_by_login"`,
      );

      const left = await client.query(
        `SELECT 1 FROM information_schema.columns
          WHERE table_name = 'situations' AND column_name = 'updated_by_login'`,
      );
      expect(left.rowCount).toBe(0);
    } finally {
      await client.end();
    }
  });
});
