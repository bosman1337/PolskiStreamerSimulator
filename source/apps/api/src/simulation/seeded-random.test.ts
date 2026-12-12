import { describe, expect, it } from 'vitest';
import { seededRandom } from './seeded-random.js';

const draws = (seed: number, count: number, min: number, max: number) => {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => random.int(min, max));
};

describe('seededRandom', () => {
  it('plays the same numbers for the same seed', () => {
    expect(draws(1, 8, 1, 100)).toEqual([63, 1, 53, 99, 97, 29, 62, 73]);
    expect(draws(7, 20, 1, 20)).toEqual(draws(7, 20, 1, 20));
    expect(draws(7, 20, 1, 20)).not.toEqual(draws(8, 20, 1, 20));
  });

  it('draws every whole number of a range, both ends included', () => {
    const seen = new Set(draws(1, 2000, 1, 20));
    expect([...seen].sort((x, y) => x - y)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 1),
    );
  });

  it('draws the one number of a range of one', () => {
    expect(seededRandom(3).int(5, 5)).toBe(5);
  });

  it.each([[1.5], [Number.NaN]])('rejects the seed %s', (seed) => {
    expect(() => seededRandom(seed)).toThrow(RangeError);
  });

  it.each([
    [2, 1],
    [0, 1.5],
  ])('rejects the range %s..%s', (min, max) => {
    expect(() => seededRandom(1).int(min, max)).toThrow(RangeError);
  });
});
