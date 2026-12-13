import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { assertTestDatabase } from './test-database.js';

/**
 * Brings a test database to the latest migration (`prisma migrate deploy`). Throws unless the
 * database is a test database; the error carries what Prisma wrote.
 */
export function migrateDatabase(url: string): void {
  assertTestDatabase(url);

  const require = createRequire(import.meta.url);
  const prismaCli = join(
    dirname(require.resolve('prisma/package.json')),
    'build',
    'index.js',
  );
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
  } catch (error) {
    const output =
      error instanceof Error && 'stderr' in error
        ? String((error as { stderr: unknown }).stderr)
        : '';
    throw new Error(
      'Could not migrate the test database. Is PostgreSQL running and is ' +
        'TEST_DATABASE_URL right? Start one with:\n' +
        '  docker run -d --name pss-test-db -e POSTGRES_USER=pss ' +
        '-e POSTGRES_PASSWORD=pss -e POSTGRES_DB=pss_test -p 5432:5432 postgres:17-alpine\n' +
        output,
      { cause: error },
    );
  }
}
