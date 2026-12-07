import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEST_DATABASE_URL,
  assertTestDatabase,
  testDatabaseUrl,
} from './test-database.js';

describe('testDatabaseUrl', () => {
  it('uses TEST_DATABASE_URL when it is set', () => {
    expect(
      testDatabaseUrl({ TEST_DATABASE_URL: 'postgresql://h/ci_test' }),
    ).toBe('postgresql://h/ci_test');
  });

  it('falls back to the local default', () => {
    expect(testDatabaseUrl({})).toBe(DEFAULT_TEST_DATABASE_URL);
    expect(testDatabaseUrl({ TEST_DATABASE_URL: ' ' })).toBe(
      DEFAULT_TEST_DATABASE_URL,
    );
  });

  it('ignores DATABASE_URL, which may be a real database', () => {
    expect(testDatabaseUrl({ DATABASE_URL: 'postgresql://h/pss' })).toBe(
      DEFAULT_TEST_DATABASE_URL,
    );
  });

  it('refuses a TEST_DATABASE_URL that is not a test database', () => {
    expect(() =>
      testDatabaseUrl({ TEST_DATABASE_URL: 'postgresql://h/pss_latest' }),
    ).toThrow('must end with "_test"');
  });

  it('gives the tests that database as DATABASE_URL, not the one of the shell', () => {
    // vitest.shared.ts sets it for every test worker.
    expect(process.env.DATABASE_URL).toBe(testDatabaseUrl());
  });
});

describe('assertTestDatabase', () => {
  it.each(['pss_test', 'ci_test', 'a_test'])('accepts %s', (name) => {
    expect(() =>
      assertTestDatabase(`postgresql://pss:pss@localhost:5432/${name}`),
    ).not.toThrow();
  });

  it.each([
    'pss',
    'pss_latest',
    'latest',
    'testing',
    'test',
    '_test',
    'pss_test_prod',
    'pss_Test',
    'pss-test',
    'protest',
  ])('refuses %s', (name) => {
    expect(() =>
      assertTestDatabase(`postgresql://pss:pss@localhost:5432/${name}`),
    ).toThrow('Refusing to run API tests');
  });

  it('refuses a URL without a database name', () => {
    expect(() => assertTestDatabase('postgresql://localhost:5432')).toThrow(
      'Refusing to run API tests',
    );
  });

  it('refuses a malformed URL without echoing it', () => {
    expect(() => assertTestDatabase('not a url with secret')).toThrow(
      'not a valid connection URL',
    );
    expect(() => assertTestDatabase('not a url with secret')).not.toThrow(
      /secret/,
    );
  });
});
