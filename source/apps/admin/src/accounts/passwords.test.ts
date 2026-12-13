import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_PASSWORD_MIN_LENGTH } from '@pss/shared';
import { GENERATED_PASSWORD_LENGTH, generatePassword } from './passwords';
import { passwordProblem } from './checks';

afterEach(() => vi.restoreAllMocks());

describe('generatePassword', () => {
  it('makes a password the API takes, from characters that do not look alike', () => {
    for (let round = 0; round < 50; round += 1) {
      const password = generatePassword();
      expect(password).toHaveLength(GENERATED_PASSWORD_LENGTH);
      expect(password).toMatch(/^[a-km-zA-HJ-NP-Z2-9]+$/);
      expect(passwordProblem(password)).toBeNull();
    }
    expect(GENERATED_PASSWORD_LENGTH).toBeGreaterThanOrEqual(
      ADMIN_PASSWORD_MIN_LENGTH,
    );
  });

  it('draws from the random source of the browser, and differs every time', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues');

    const first = generatePassword();

    expect(spy).toHaveBeenCalled();
    expect(generatePassword()).not.toBe(first);
  });

  it('throws away the bytes that would favour a letter, and asks again when it needs more', () => {
    let round = 0;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(((
      array: Uint8Array,
    ) => {
      // The first round is all above the limit (nothing is taken), the second is fine.
      array.fill(round === 0 ? 255 : 0);
      round += 1;
      return array;
    }) as typeof crypto.getRandomValues);

    expect(generatePassword()).toBe('a'.repeat(GENERATED_PASSWORD_LENGTH));
    expect(round).toBe(2);
  });
});
