import { describe, expect, it } from 'vitest';
import { seededRandom } from './seeded-random.js';

function draws(seed: string, count: number, min = 1, max = 100): number[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => random.int(min, max));
}

describe('seededRandom', () => {
  it('gives the same draws for the same seed, every time', () => {
    expect(draws('career:status', 30)).toEqual(draws('career:status', 30));
  });

  it('gives other draws for another seed', () => {
    expect(draws('career:status-a', 30)).not.toEqual(
      draws('career:status-b', 30),
    );
  });

  it('stays within the range, both ends included, and reaches both', () => {
    const seen = new Set(draws('range', 400, 3, 6));
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
  });

  it('gives the only number of a range of one', () => {
    expect(new Set(draws('one', 20, 7, 7))).toEqual(new Set([7]));
  });
});
