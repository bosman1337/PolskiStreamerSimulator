import { migrateDatabase } from './migrate-database.js';
import { testDatabaseUrl } from './test-database.js';

/** Brings the test database to the latest migration before the DB tests run. */
export default function setup(): void {
  // Validates the name first: nothing below runs on a database that is not a
  // test database.
  migrateDatabase(testDatabaseUrl());
}
