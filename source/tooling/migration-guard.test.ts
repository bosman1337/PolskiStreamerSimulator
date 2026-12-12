import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Guards the rule in docs/08-tech.md ("Database migrations"): Prisma does not wrap a
// migration file in a transaction, so every file is one explicit transaction
// (BEGIN; ... COMMIT;), otherwise a failure in the middle leaves the database half
// migrated. The exceptions are named here, nowhere else:
//   - the baseline: already applied everywhere and never to be edited (it is `SELECT 1;`);
//   - a file for CREATE INDEX CONCURRENTLY, which cannot run in a transaction. Such a
//     file must say so with the line `-- pss:no-transaction` and must really contain
//     CONCURRENTLY, so the marker cannot be used to skip the rule.
const migrationsDir = new URL(
  '../apps/api/prisma/migrations/',
  import.meta.url,
);
const APPLIED_BEFORE_THE_RULE = new Set(['20261207000000_baseline']);
const MARKER = /^--\s*pss:no-transaction\s*$/m;

/** The problems of one migration file; an empty list means it follows the rule. */
export function migrationProblems(name: string, sql: string): string[] {
  if (APPLIED_BEFORE_THE_RULE.has(name)) return [];

  const statements = sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--[^\n]*/g, '')
    .trim();

  if (MARKER.test(sql)) {
    const problems: string[] = [];
    if (!/\bCONCURRENTLY\b/i.test(statements)) {
      problems.push(
        'is marked pss:no-transaction but has no CONCURRENTLY statement',
      );
    }
    if (/^\s*BEGIN\b/i.test(statements)) {
      problems.push('is marked pss:no-transaction but starts a transaction');
    }
    return problems;
  }

  const problems: string[] = [];
  if (!/^BEGIN\s*;/i.test(statements))
    problems.push('does not start with BEGIN;');
  if (!/\bCOMMIT\s*;$/i.test(statements))
    problems.push('does not end with COMMIT;');
  if (/\bCONCURRENTLY\b/i.test(statements)) {
    problems.push(
      'uses CONCURRENTLY inside a transaction; move it to a file of its own marked -- pss:no-transaction',
    );
  }
  return problems;
}

describe('the migration files of the API', () => {
  const names = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  it('finds the migrations', () => {
    expect(names).toContain('20261207000000_baseline');
  });

  it.each(names)('%s is one transaction (or a named exception)', (name) => {
    const sql = readFileSync(
      new URL(`${name}/migration.sql`, migrationsDir),
      'utf8',
    );

    expect(migrationProblems(name, sql)).toEqual([]);
  });
});

describe('migrationProblems', () => {
  it('accepts a file that is one transaction, with comments around', () => {
    const sql =
      '-- add a table\nBEGIN;\nCREATE TABLE a (id int);\n/* done */\nCOMMIT;\n-- end\n';

    expect(migrationProblems('20270101000000_a', sql)).toEqual([]);
  });

  it('accepts lowercase statements', () => {
    expect(
      migrationProblems(
        '20270101000000_a',
        'begin;\ncreate table a (id int);\ncommit;',
      ),
    ).toEqual([]);
  });

  it('rejects a file without BEGIN', () => {
    expect(
      migrationProblems(
        '20270101000000_a',
        'CREATE TABLE a (id int);\nCOMMIT;',
      ),
    ).toEqual(['does not start with BEGIN;']);
  });

  it('rejects a file without COMMIT', () => {
    expect(
      migrationProblems('20270101000000_a', 'BEGIN;\nCREATE TABLE a (id int);'),
    ).toEqual(['does not end with COMMIT;']);
  });

  it('does not let a commented-out BEGIN or COMMIT count', () => {
    const sql = '-- BEGIN;\nCREATE TABLE a (id int);\n-- COMMIT;\n';

    expect(migrationProblems('20270101000000_a', sql)).toHaveLength(2);
  });

  it('exempts the baseline by name, and only that one', () => {
    expect(migrationProblems('20261207000000_baseline', 'SELECT 1;')).toEqual(
      [],
    );
    expect(migrationProblems('20261208000000_other', 'SELECT 1;')).toHaveLength(
      2,
    );
  });

  it('accepts a marked file for CREATE INDEX CONCURRENTLY, without a transaction', () => {
    const sql =
      '-- pss:no-transaction\nCREATE INDEX CONCURRENTLY idx ON a (b);\n';

    expect(migrationProblems('20270101000000_idx', sql)).toEqual([]);
  });

  it('rejects the marker on a file that does not need it', () => {
    const sql = '-- pss:no-transaction\nCREATE TABLE a (id int);\n';

    expect(migrationProblems('20270101000000_a', sql)).toEqual([
      'is marked pss:no-transaction but has no CONCURRENTLY statement',
    ]);
  });

  it('rejects a marked file that starts a transaction', () => {
    const sql =
      '-- pss:no-transaction\nBEGIN;\nCREATE INDEX CONCURRENTLY i ON a (b);\nCOMMIT;';

    expect(migrationProblems('20270101000000_a', sql)).toEqual([
      'is marked pss:no-transaction but starts a transaction',
    ]);
  });

  it('rejects CONCURRENTLY inside a transaction and without the marker', () => {
    const sql = 'BEGIN;\nCREATE INDEX CONCURRENTLY i ON a (b);\nCOMMIT;';

    expect(migrationProblems('20270101000000_a', sql)[0]).toContain(
      'uses CONCURRENTLY inside a transaction',
    );
  });
});
