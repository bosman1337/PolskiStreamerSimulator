/** Where the API tests find PostgreSQL; CI and local setups override it. */
export const DEFAULT_TEST_DATABASE_URL =
  'postgresql://pss:pss@localhost:5432/pss_test';

/**
 * Tests apply migrations to their database and later tests will empty tables,
 * so the database must be one that exists only for tests: its name ends with
 * `_test`. "Contains test" is not enough ("pss_latest" does).
 */
const TEST_DATABASE_NAME = /^.+_test$/;

/** Throws unless `url` points at a database named `<something>_test`. */
export function assertTestDatabase(url: string): void {
  let name: string;
  try {
    name = decodeURIComponent(new URL(url).pathname.slice(1));
  } catch {
    // Not echoed: a malformed URL can still hold a password.
    throw new Error('TEST_DATABASE_URL is not a valid connection URL.');
  }
  if (!TEST_DATABASE_NAME.test(name)) {
    throw new Error(
      `Refusing to run API tests on database "${name}": the name of a test ` +
        'database must end with "_test" (for example "pss_test"). ' +
        'Point TEST_DATABASE_URL at one.',
    );
  }
}

/**
 * The database of the tests: `TEST_DATABASE_URL`, never the ordinary
 * `DATABASE_URL`, so a developer's own database cannot be hit by accident.
 * Throws if it is not a test database.
 */
export function testDatabaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const url = env.TEST_DATABASE_URL?.trim() || DEFAULT_TEST_DATABASE_URL;
  assertTestDatabase(url);
  return url;
}
