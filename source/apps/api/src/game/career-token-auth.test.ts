import { describe, expect, it } from 'vitest';
import { newCareerToken } from './career-token.js';
import { noCareer, readCareerToken } from './career-token-auth.js';

describe('readCareerToken', () => {
  it.each(['Bearer', 'bearer', 'BEARER'])(
    'reads the token after the scheme "%s", whatever its case',
    (scheme) => {
      const token = newCareerToken();
      expect(readCareerToken(`${scheme} ${token}`)).toBe(token);
    },
  );

  it('reads the token of a Bearer header', () => {
    const token = newCareerToken();
    expect(readCareerToken(`Bearer ${token}`)).toBe(token);
  });

  it.each([
    ['no header', undefined],
    ['an empty header', ''],
    ['another scheme', `Basic ${'a'.repeat(43)}`],
    ['no token', 'Bearer '],
    ['a token that is too short', `Bearer ${'a'.repeat(42)}`],
    ['a token that is too long', `Bearer ${'a'.repeat(44)}`],
    ['characters a token never has', `Bearer ${'a'.repeat(42)}+`],
    ['a token with a space', `Bearer ${'a'.repeat(21)} ${'a'.repeat(21)}`],
    ['text after the token', `Bearer ${'a'.repeat(43)} extra`],
  ])('refuses %s', (_name, header) => {
    expect(readCareerToken(header)).toBeNull();
  });
});

describe('noCareer', () => {
  it('is a 401 that does not say what was wrong', () => {
    const error = noCareer();
    expect(error.getStatus()).toBe(401);
    expect(error.code).toBe('unauthorized');
    expect(error.message).toBe('A career token is needed.');
    expect(error.headers).toEqual({ 'WWW-Authenticate': 'Bearer' });
  });
});
