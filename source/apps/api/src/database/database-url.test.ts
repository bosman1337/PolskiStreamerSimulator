import { describe, expect, it } from 'vitest';
import { readDatabaseUrl } from './database-url.js';

describe('readDatabaseUrl', () => {
  it('returns the connection string', () => {
    expect(readDatabaseUrl({ DATABASE_URL: 'postgresql://h/db' })).toBe(
      'postgresql://h/db',
    );
  });

  it.each([
    ['missing', {}],
    ['empty', { DATABASE_URL: '' }],
    ['blank', { DATABASE_URL: '   ' }],
  ])('throws when DATABASE_URL is %s', (_case, env) => {
    expect(() => readDatabaseUrl(env)).toThrow('DATABASE_URL is not set');
  });
});
