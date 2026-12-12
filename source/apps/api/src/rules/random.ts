/**
 * The only source of chance in the rules module. It is always passed in, so a test can fix
 * every roll and the server can use a cryptographically secure source (docs/08-tech.md).
 *
 * Returns a whole number from `min` to `max`, both included.
 */
export type RandomInt = (min: number, max: number) => number;

/**
 * A source that returns the given numbers one after another, for tests. It fails when it runs
 * out and when a number is outside the range that was asked for, so a test cannot pass by
 * accident on rolls the code never meant to use.
 */
export function fixedRandom(...values: number[]): RandomInt {
  let next = 0;
  return (min, max) => {
    const value = values[next];
    if (value === undefined) {
      throw new Error(`fixedRandom ran out of values at call ${next + 1}`);
    }
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new RangeError(
        `fixedRandom value ${value} is outside ${min}..${max} at call ${next + 1}`,
      );
    }
    next += 1;
    return value;
  };
}
