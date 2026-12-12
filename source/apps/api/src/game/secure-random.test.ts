import { describe, expect, it } from 'vitest';
import { SecureRandom } from './secure-random.js';

describe('SecureRandom', () => {
  const random = new SecureRandom();

  it('includes both ends, as the rules expect (randomInt leaves the upper one out)', () => {
    const seen = new Set<number>();
    for (let draw = 0; draw < 2000; draw++) seen.add(random.int(1, 6));
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('draws the only number of a range of one', () => {
    for (let draw = 0; draw < 50; draw++) expect(random.int(7, 7)).toBe(7);
    expect(random.int(0, 0)).toBe(0);
  });

  it('keeps every draw inside the range, also with negative numbers', () => {
    for (let draw = 0; draw < 500; draw++) {
      const value = random.int(-3, 2);
      expect(value).toBeGreaterThanOrEqual(-3);
      expect(value).toBeLessThanOrEqual(2);
    }
  });

  it('draws a d20 evenly enough to rule out a shifted range', () => {
    const counts = new Map<number, number>();
    const draws = 20_000;
    for (let draw = 0; draw < draws; draw++) {
      const value = random.int(1, 20);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    expect(counts.size).toBe(20);
    for (const count of counts.values()) {
      // 1000 expected; a bias of one face would be far outside this.
      expect(count).toBeGreaterThan(800);
      expect(count).toBeLessThan(1200);
    }
  });
});
