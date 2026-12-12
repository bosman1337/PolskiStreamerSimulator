import type { StartingPoint } from '@pss/shared';

/** 1500 → "1 500" with a no-break space, so a sum never breaks across two lines. */
function formatNumber(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** 140 → "1,4"; the score multiplier is kept in percent, so it stays exact. */
function formatMultiplier(percent: number): string {
  return String(percent / 100).replace('.', ',');
}

function describeEquipment(point: StartingPoint): string {
  const levels = Object.values(point.equipment);
  const lowest = Math.min(...levels);
  const highest = Math.max(...levels);
  return lowest === highest
    ? `sprzęt na poziomie ${lowest}`
    : `sprzęt od poziomu ${lowest} do ${highest}`;
}

/**
 * What a starting point gives, written for the option card: money, equipment,
 * subscribers and the score multiplier. The hardest and the easiest are named, so
 * the choice is not left to the numbers alone.
 */
export function describeStartingPoint(
  point: StartingPoint,
  all: readonly StartingPoint[],
): string {
  const multipliers = all.map((other) => other.scoreMultiplierPercent);
  const highest = Math.max(...multipliers);
  const lowest = Math.min(...multipliers);
  const rank =
    highest === lowest
      ? ''
      : point.scoreMultiplierPercent === highest
        ? 'Najtrudniej, '
        : point.scoreMultiplierPercent === lowest
          ? 'Najłatwiej, '
          : '';

  return (
    `${formatNumber(point.money)} zł, ${describeEquipment(point)}, ` +
    `${formatNumber(point.subscriptions)} subów. ` +
    `${rank}${rank === '' ? 'W' : 'w'}ynik × ${formatMultiplier(point.scoreMultiplierPercent)}.`
  );
}

/** The point chosen at the start: the middle one of the list, as the mockup has it. */
export function defaultStartingPointId(
  points: readonly StartingPoint[],
): string {
  return points[Math.floor((points.length - 1) / 2)]?.id ?? '';
}
