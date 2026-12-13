import { describe, expect, it } from 'vitest';
import { loginProblem, normalizeLogin } from './admin-login.js';

describe('normalizeLogin', () => {
  it('lowers the case and drops the spaces around the login', () => {
    expect(normalizeLogin('  Owner.One ')).toBe('owner.one');
  });
});

describe('loginProblem', () => {
  it.each(['abc', 'owner', 'a.b_c-d', 'x'.repeat(32), 'admin01'])(
    'accepts %j',
    (login) => {
      expect(loginProblem(login)).toBeNull();
    },
  );

  it.each([
    ['ab', 'must have 3 to 32 characters'],
    ['', 'must have 3 to 32 characters'],
    ['x'.repeat(33), 'must have 3 to 32 characters'],
    ['two words', 'may only hold'],
    ['UPPER', 'may only hold'],
    ['zażółć', 'may only hold'],
    ['a@b.pl', 'may only hold'],
    ['system', 'is reserved'],
  ])('refuses %j', (login, problem) => {
    expect(loginProblem(login)).toContain(problem);
  });
});
