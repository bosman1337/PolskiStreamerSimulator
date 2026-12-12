import { describe, expect, it } from 'vitest';
import { newPasswordProblem, passwordLength } from './password-policy.js';

const CURRENT = 'the first password';

describe('passwordLength', () => {
  it('counts characters, not UTF-16 units', () => {
    expect(passwordLength('abc')).toBe(3);
    expect(passwordLength('zażółć')).toBe(6);
    expect(passwordLength('😀😀')).toBe(2);
  });
});

describe('newPasswordProblem', () => {
  it('accepts a password of 12 characters that is not the old one', () => {
    expect(newPasswordProblem('x'.repeat(12), CURRENT)).toBeNull();
    expect(newPasswordProblem('😀'.repeat(12), CURRENT)).toBeNull();
  });

  it('refuses fewer than 12 characters', () => {
    expect(newPasswordProblem('x'.repeat(11), CURRENT)).toBe(
      'password_too_short',
    );
    expect(newPasswordProblem('😀'.repeat(11), CURRENT)).toBe(
      'password_too_short',
    );
    expect(newPasswordProblem('', CURRENT)).toBe('password_too_short');
  });

  it('refuses the old password', () => {
    expect(newPasswordProblem(CURRENT, CURRENT)).toBe('password_not_new');
  });

  it('treats a different case as a different password', () => {
    expect(newPasswordProblem(CURRENT.toUpperCase(), CURRENT)).toBeNull();
  });

  it('tells a short password first, even when it is also the old one', () => {
    expect(newPasswordProblem('short', 'short')).toBe('password_too_short');
  });
});
