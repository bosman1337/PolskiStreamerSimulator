import { describe, expect, it } from 'vitest';
import { nicknameProblem } from './nickname-rules.js';

const LIMITS = { nicknameMinLength: 3, nicknameMaxLength: 20 };

describe('nicknameProblem', () => {
  it('accepts nicknames with letters, digits, punctuation and single spaces', () => {
    for (const nickname of [
      'Wąsaty_Dzik77',
      'Żółć',
      'abc',
      'a'.repeat(20),
      'Mały Kabanos',
      'xX-Pro.Gracz-Xx',
    ]) {
      expect(nicknameProblem(nickname, LIMITS), nickname).toBeNull();
    }
  });

  it('counts the length in code points, as the generator does', () => {
    // 20 emoji are 40 UTF-16 units but 20 code points.
    expect(nicknameProblem('😀'.repeat(20), LIMITS)).toBeNull();
    expect(nicknameProblem('😀'.repeat(21), LIMITS)).toMatch(/at most 20/);
    // Three code points, six UTF-16 units: long enough.
    expect(nicknameProblem('😀😀😀', LIMITS)).toBeNull();
    expect(nicknameProblem('😀😀', LIMITS)).toMatch(/at least 3/);
  });

  it('uses the limits it is given', () => {
    const limits = { nicknameMinLength: 5, nicknameMaxLength: 6 };
    expect(nicknameProblem('abcd', limits)).toMatch(/at least 5/);
    expect(nicknameProblem('abcde', limits)).toBeNull();
    expect(nicknameProblem('abcdef', limits)).toBeNull();
    expect(nicknameProblem('abcdefg', limits)).toMatch(/at most 6/);
  });

  it('refuses a leading or trailing space and two spaces in a row', () => {
    for (const nickname of [' abc', 'abc ', 'ab  cd']) {
      expect(
        nicknameProblem(nickname, LIMITS),
        JSON.stringify(nickname),
      ).toMatch(/space/);
    }
  });

  it('refuses control, invisible and separator characters', () => {
    for (const nickname of [
      'ab\ncd',
      'ab\tcd',
      'ab\u0000cd',
      'ab\u200Bcd', // zero width space
      'ab\u00A0cd', // no-break space
      'ab\u2028cd', // line separator
      'ab\u202Ecd', // right-to-left override
      'ab\uFEFFcd', // byte order mark
    ]) {
      expect(
        nicknameProblem(nickname, LIMITS),
        JSON.stringify(nickname),
      ).toMatch(/not allowed/);
    }
  });

  it('never repeats the nickname in what it says', () => {
    const secret = 'wrażliwy\u200Bnick';
    expect(nicknameProblem(secret, LIMITS)).not.toContain('wrażliwy');
    expect(nicknameProblem('x'.repeat(40), LIMITS)).not.toContain('xxx');
  });
});
