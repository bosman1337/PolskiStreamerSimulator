/** Where the API tests find PostgreSQL; CI and local setups override it. */
export const DEFAULT_TEST_DATABASE_URL =
  'postgresql://pss:pss@localhost:5432/pss_test';

export function testDatabaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  return env.DATABASE_URL?.trim() || DEFAULT_TEST_DATABASE_URL;
}

/**
 * Tests apply migrations to their database and later tests will empty tables,
 * so they refuse to run against anything that is not named like a test database.
 */
export function assertTestDatabase(url: string): void {
  const name = decodeURIComponent(new URL(url).pathname.slice(1));
  if (!/test/i.test(name)) {
    throw new Error(
      `Refusing to run API tests on database "${name}": its name must contain "test". ` +
        'Point DATABASE_URL at a test database.',
    );
  }
}
