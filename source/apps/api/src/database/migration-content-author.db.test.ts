import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../test/test-database.js';

// The migration of ticket #31 (docs/20-career-journal.md) on a database that has the schema of
// before it and rows in the tables it touches, and on one that has the duplicates its unique
// indexes cannot take. The other DB tests run on the latest schema; only this one can show that
// the rows stay and that a duplicate stops the migration without changing anything.

const THIS = '20261213120000_content_author_career_events_names';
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

/** A new database with every migration that comes before this one applied, as the dev one is. */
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

describe('the migration of the author, the journal and the unique names', () => {
  it('keeps every row of a database with the old schema, leaves the authors empty and the journal empty', async () => {
    const client = await databaseBefore();
    try {
      await client.query(`
        INSERT INTO statuses (name) VALUES ('Znany'), ('Zbanowany');
        INSERT INTO statuses (name, deleted_at) VALUES ('Znany', now());
        INSERT INTO sponsors (name) VALUES ('Orlen');
        INSERT INTO nickname_phrases (text, kind)
          VALUES ('Szalony', 'beginning'), ('Szalony', 'ending'), ('Kabanos', 'ending');
        INSERT INTO chat_messages (text) VALUES ('hej');
        INSERT INTO masked_words (word) VALUES ('kurde');`);

      await client.query(sqlOf(THIS));

      const counts = await client.query(`
        SELECT (SELECT count(*) FROM statuses)::int AS statuses,
               (SELECT count(*) FROM sponsors)::int AS sponsors,
               (SELECT count(*) FROM nickname_phrases)::int AS phrases,
               (SELECT count(*) FROM chat_messages)::int AS chat,
               (SELECT count(*) FROM masked_words)::int AS words,
               (SELECT count(*) FROM career_events)::int AS events,
               (SELECT count(updated_by_login) FROM statuses)::int
                 + (SELECT count(updated_by_login) FROM sponsors)::int
                 + (SELECT count(updated_by_login) FROM nickname_phrases)::int
                 + (SELECT count(updated_by_login) FROM chat_messages)::int
                 + (SELECT count(updated_by_login) FROM masked_words)::int AS authors`);
      expect(counts.rows[0]).toEqual({
        statuses: 3,
        sponsors: 1,
        phrases: 3,
        chat: 1,
        words: 1,
        events: 0,
        authors: 0,
      });
    } finally {
      await client.end();
    }
  });

  it('stops at duplicates with one message that names all of them, and changes nothing', async () => {
    const client = await databaseBefore();
    try {
      await client.query(`
        INSERT INTO statuses (name) VALUES ('Znany'), ('znany');
        INSERT INTO sponsors (name) VALUES ('Żabka'), ('ŻABKA');
        INSERT INTO nickname_phrases (text, kind)
          VALUES ('Żubr', 'ending'), ('żubr', 'ending'), ('Żubr', 'beginning');`);

      const message = await client.query(sqlOf(THIS)).then(
        () => '',
        (error: Error) => error.message,
      );

      // The failed file leaves its transaction open on this connection; ending it is what the
      // closing of the connection does after a real deploy.
      await client.query('ROLLBACK');

      expect(message).toContain('statuses that are shown share a name');
      expect(message).toContain("'znany'");
      expect(message).toContain('sponsors that are shown share a name');
      expect(message).toContain("'żabka'");
      expect(message).toContain('nickname phrases share a kind and a text');
      expect(message).toContain("ending 'żubr'");
      expect(message).not.toContain("beginning 'żubr'");
      const left = await client.query(`
        SELECT (SELECT count(*) FROM information_schema.columns
                 WHERE table_name = 'statuses' AND column_name = 'updated_by_login')::int AS columns,
               (SELECT count(*) FROM information_schema.tables
                 WHERE table_name = 'career_events')::int AS tables,
               (SELECT count(*) FROM pg_indexes
                 WHERE indexname = 'statuses_shown_name_key')::int AS indexes,
               (SELECT count(*) FROM statuses)::int AS rows`);
      expect(left.rows[0]).toEqual({
        columns: 0,
        tables: 0,
        indexes: 0,
        rows: 2,
      });
    } finally {
      await client.end();
    }
  });
});
