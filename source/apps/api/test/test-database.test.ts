import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEST_DATABASE_URL,
  assertTestDatabase,
  testDatabaseUrl,
} from './test-database.js';

describe('testDatabaseUrl', () => {
  it('uses DATABASE_URL when it is set', () => {
    expect(testDatabaseUrl({ DATABASE_URL: 'postgresql://h/x_test' })).toBe(
      'postgresql://h/x_test',
    );
  });

  it('falls back to the local default', () => {
    expect(testDatabaseUrl({})).toBe(DEFAULT_TEST_DATABASE_URL);
    expect(testDatabaseUrl({ DATABASE_URL: ' ' })).toBe(
      DEFAULT_TEST_DATABASE_URL,
    );
  });
});

describe('assertTestDatabase', () => {
  it('accepts a database named like a test database', () => {
    expect(() => assertTestDatabase(DEFAULT_TEST_DATABASE_URL)).not.toThrow();
  });

  it('refuses any other database', () => {
    expect(() => assertTestDatabase('postgresql://u:p@h:5432/pss')).toThrow(
      'must contain "test"',
    );
  });
});
