/**
 * `amount` x `percent` / 100, rounded down to a whole number, the one formula of the game for
 * a percentage of a whole number: +14% of 320 is +44 (44.8 down), -5% of 330 is -17 (-16.5
 * down), a score of 17 200 at x140% is 24 080. Rounding down means towards minus infinity, so a
 * loss rounds away from zero.
 *
 * Whole percents keep it exact: the product of two whole numbers is exact, and so is its
 * division by 100 up to the last whole number below the true quotient.
 */
export function percentOfRoundedDown(amount: number, percent: number): number {
  const product = amount * percent;
  if (
    !Number.isInteger(amount) ||
    !Number.isInteger(percent) ||
    !Number.isSafeInteger(product)
  ) {
    throw new RangeError(`${amount} x ${percent}% is not a safe whole number`);
  }
  // `+ 0` turns -0 into 0.
  return Math.floor(product / 100) + 0;
}
