import { describe, expect, it } from 'vitest';
import { fixedRandom } from './random.js';

describe('fixedRandom', () => {
  it('returns the numbers in order', () => {
    const random = fixedRandom(3, 20, 1);

    expect([random(1, 20), random(1, 20), random(1, 20)]).toEqual([3, 20, 1]);
  });

  it('fails when it runs out, so a test cannot rely on a roll nobody planned', () => {
    const random = fixedRandom(5);
    random(1, 20);

    expect(() => random(1, 20)).toThrow(/ran out of values at call 2/);
  });

  it('fails when a number is outside the range that was asked for', () => {
    expect(() => fixedRandom(21)(1, 20)).toThrow(RangeError);
    expect(() => fixedRandom(0)(1, 20)).toThrow(RangeError);
    expect(() => fixedRandom(2.5)(1, 20)).toThrow(RangeError);
  });
});
