import { expect } from 'vitest';
import type { Random } from '../src/rules/random.js';

/** A scripted `Random` for the tests of the rules (docs/13-rules.md, "Randomness"). */
export interface ScriptedRandom extends Random {
  /** The `(min, max)` of every draw so far, in order. */
  readonly calls: readonly (readonly [number, number])[];
  /** Fails the test when numbers of the script were not drawn. */
  assertDone(): void;
}

/**
 * Returns the given numbers in order. Fails when a number is outside the `min`-`max` that was
 * asked for, when the script runs out, and (through `assertDone`) when numbers are left over,
 * so a test cannot pass on draws the code never meant to make.
 */
export function scriptedRandom(...script: number[]): ScriptedRandom {
  const calls: [number, number][] = [];
  return {
    calls,
    int(min, max) {
      const value = script[calls.length];
      if (value === undefined) {
        throw new Error(
          `the script ran out of numbers at draw ${calls.length + 1}`,
        );
      }
      if (!Number.isInteger(value) || value < min || value > max) {
        throw new RangeError(
          `scripted ${value} is outside ${min}..${max} at draw ${calls.length + 1}`,
        );
      }
      calls.push([min, max]);
      return value;
    },
    assertDone() {
      expect(
        script.slice(calls.length),
        'numbers of the script were not drawn',
      ).toEqual([]);
    },
  };
}
