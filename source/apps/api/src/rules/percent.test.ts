import { describe, expect, it } from 'vitest';
import { percentOfRoundedDown } from './percent.js';

describe('percentOfRoundedDown', () => {
  it.each([
    ['+14% of 320 is 44.8, so +44 (docs/03)', 320, 14, 44],
    ['-5% of 330 is -16.5, so -17 (owner decision)', 330, -5, -17],
    ['a whole result stays', 100, 50, 50],
    ['17 200 at x140%', 17200, 140, 24080],
    ['x200%', 21, 200, 42],
    ['x100%', 1234, 100, 1234],
    ['0% is 0', 500, 0, 0],
    ['zero of anything is 0', 0, 14, 0],
    ['a loss never rounds towards zero: -1% of 10 is -0.1, so -1', 10, -1, -1],
    ['a gain below one is 0: +1% of 10', 10, 1, 0],
  ])('%s', (_name, amount, percent, expected) => {
    expect(percentOfRoundedDown(amount, percent)).toBe(expected);
  });

  it('never returns -0', () => {
    expect(Object.is(percentOfRoundedDown(0, -5), 0)).toBe(true);
  });

  it('refuses numbers that are not exact', () => {
    expect(() => percentOfRoundedDown(Number.MAX_SAFE_INTEGER, 2)).toThrow(
      RangeError,
    );
    expect(() => percentOfRoundedDown(1.5, 10)).toThrow(RangeError);
  });
});
