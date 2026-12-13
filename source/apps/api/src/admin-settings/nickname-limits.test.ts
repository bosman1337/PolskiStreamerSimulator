import { describe, expect, it } from 'vitest';
import {
  type NicknamePhraseRow,
  nicknameLimitsProblem,
} from './nickname-limits.js';

const beginning = (text: string): NicknamePhraseRow => ({
  text,
  kind: 'beginning',
});
const ending = (text: string): NicknamePhraseRow => ({ text, kind: 'ending' });

// The longest phrase has 8 characters; the shortest nickname is `Zły_Kot`, 7 characters.
const PHRASES = [
  beginning('Wąsaty'),
  beginning('Zły'),
  ending('Kot'),
  ending('Dzik1234'),
];

function problemOf(
  min: number,
  max: number,
  phrases: readonly NicknamePhraseRow[] = PHRASES,
): string | null {
  const limits = { nicknameMinLength: min, nicknameMaxLength: max };
  return nicknameLimitsProblem(limits, phrases);
}

describe('nickname limits against the nickname phrases', () => {
  it('passes limits every phrase fits', () => {
    expect(problemOf(3, 20)).toBeNull();
  });

  it('refuses a longest nickname that leaves a phrase no room for `_` and a letter', () => {
    expect(problemOf(3, 10)).toBeNull();
    expect(problemOf(3, 9)).toMatch(/too long/);
  });

  it('refuses a shortest nickname above the shortest one the generator builds', () => {
    expect(problemOf(7, 20)).toBeNull();
    expect(problemOf(8, 20)).toMatch(/shorter/);
  });

  it('counts characters, not UTF-16 units', () => {
    // Each of these letters takes two UTF-16 units: 4 and 1 characters.
    const phrases = [beginning('𝐀𝐁𝐂𝐃'), ending('𝐄')];

    expect(problemOf(6, 6, phrases)).toBeNull();
    expect(problemOf(7, 6, phrases)).toMatch(/shorter/);
    expect(problemOf(3, 5, phrases)).toMatch(/too long/);
  });

  it('has nothing to compare without a beginning or an ending', () => {
    for (const phrases of [[], [beginning('Zły')], [ending('Kot')]]) {
      expect(problemOf(40, 40, phrases)).toBeNull();
    }
  });

  it('never repeats a phrase in its message', () => {
    for (const problem of [problemOf(3, 3), problemOf(20, 20)]) {
      expect(problem).not.toBeNull();
      for (const phrase of PHRASES) expect(problem).not.toContain(phrase.text);
    }
  });
});
