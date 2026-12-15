import { describe, expect, it } from 'vitest';
import { ADMIN_PASSWORD_MAX_LENGTH } from '@pss/shared';
import {
  newPasswordProblem,
  passwordLength,
  passwordText,
} from './password-policy.js';

const CURRENT = 'the first password';

describe('passwordLength', () => {
  it('counts characters, not UTF-16 units', () => {
    expect(passwordLength('abc')).toBe(3);
    expect(passwordLength('zażółć')).toBe(6);
    expect(passwordLength('😀😀')).toBe(2);
  });
});

describe('passwordText', () => {
  const astral = '😀'; // two UTF-16 code units, one character

  it('takes up to 128 UTF-16 code units, in either plane', () => {
    expect(passwordText().safeParse('x'.repeat(128)).success).toBe(true);
    expect(passwordText().safeParse(astral.repeat(64)).success).toBe(true);
    expect(passwordText().safeParse(`${astral.repeat(63)}ab`).success).toBe(
      true,
    );
  });

  it('refuses 129 code units, in either plane, though Zod `.max()` counts 65 characters in the second', () => {
    const mixed = `${astral.repeat(64)}a`;
    expect(mixed.length).toBe(ADMIN_PASSWORD_MAX_LENGTH + 1);
    expect([...mixed]).toHaveLength(65);

    expect(passwordText().safeParse('x'.repeat(129)).success).toBe(false);
    expect(passwordText().safeParse(mixed).success).toBe(false);
    expect(passwordText().safeParse(astral.repeat(65)).success).toBe(false);
  });

  it('names the unit the limit counts: UTF-16 code units, not characters', () => {
    const result = passwordText().safeParse('x'.repeat(129));

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      `must have at most ${ADMIN_PASSWORD_MAX_LENGTH} UTF-16 code units`,
    );
    expect(result.error?.issues[0]?.message).not.toMatch(/characters/);
  });

  it('does not repeat the value in the message', () => {
    const result = passwordText().safeParse(`secret${'x'.repeat(130)}`);

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).not.toContain('secret');
  });

  it('keeps the minimum when one is asked for, and a non-string is refused', () => {
    expect(passwordText(1).safeParse('').success).toBe(false);
    expect(passwordText(1).safeParse('a').success).toBe(true);
    expect(passwordText().safeParse('').success).toBe(true);
    expect(passwordText().safeParse(42).success).toBe(false);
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
