import { describe, expect, it } from 'vitest';
import { numberProblem, parseWhole } from './numbers';

describe('parseWhole', () => {
  it('reads whole numbers, with spaces between thousands and a sign', () => {
    expect(parseWhole('52')).toBe(52);
    expect(parseWhole(' -1 000 ')).toBe(-1000);
    expect(parseWhole('1\u00a0000')).toBe(1000);
    expect(parseWhole('+7')).toBe(7);
  });

  it('refuses anything else', () => {
    for (const text of [
      '',
      ' ',
      '1,5',
      '1.5',
      'abc',
      '1e3',
      '--1',
      '9'.repeat(20),
    ]) {
      expect(parseWhole(text), text).toBeNull();
    }
  });
});

describe('numberProblem', () => {
  it('is null inside the bounds, edges included', () => {
    expect(numberProblem('1', 1, 520)).toBeNull();
    expect(numberProblem('520', 1, 520)).toBeNull();
  });

  it('names the bounds when the number is outside or not whole', () => {
    expect(numberProblem('0', 1, 520)).toMatch(/od 1 do 520/);
    expect(numberProblem('521', 1, 520)).toMatch(/od 1 do 520/);
    expect(numberProblem('x', -20, 20)).toMatch(/od −?20 do 20|od -20 do 20/);
  });
});
