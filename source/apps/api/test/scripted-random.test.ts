import { describe, expect, it } from 'vitest';
import { scriptedRandom } from './scripted-random.js';

describe('scriptedRandom', () => {
  it('returns the numbers in order and records what was asked', () => {
    const random = scriptedRandom(3, 20, 1);

    expect([random.int(1, 20), random.int(1, 20), random.int(0, 5)]).toEqual([
      3, 20, 1,
    ]);
    expect(random.calls).toEqual([
      [1, 20],
      [1, 20],
      [0, 5],
    ]);
    random.assertDone();
  });

  it('fails when it runs out', () => {
    const random = scriptedRandom(5);
    random.int(1, 20);

    expect(() => random.int(1, 20)).toThrow(/ran out of numbers at draw 2/);
  });

  it('fails when a number is outside the range that was asked for', () => {
    expect(() => scriptedRandom(21).int(1, 20)).toThrow(RangeError);
    expect(() => scriptedRandom(0).int(1, 20)).toThrow(RangeError);
    expect(() => scriptedRandom(2.5).int(1, 20)).toThrow(RangeError);
  });

  it('fails the test when numbers are left over', () => {
    const random = scriptedRandom(4, 9);
    random.int(1, 20);

    expect(() => random.assertDone()).toThrow(/not drawn/);
  });
});
