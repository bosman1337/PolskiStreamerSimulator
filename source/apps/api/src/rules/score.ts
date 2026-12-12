import {
  EQUIPMENT_ITEMS,
  type CareerStats,
  type ScoreBreakdown,
  type ScoreWeights,
} from '@pss/shared';
import { percentOfRoundedDown } from './percent.js';

// The score of docs/rules/rul-6-score.md: four weighted components, the starting point's
// multiplier in percent, rounded down. Makes no draw.

/**
 * The weeks whose settlement ran: `week` when the weekly settlement ended the career, otherwise
 * `week - 1` (an outcome or a sponsor's terms ended it before the settlement). `endedInSettlement`
 * is the same fact as `SummaryStep.lastSettlement` not being null.
 */
export function weeksSurvived(
  week: number,
  endedInSettlement: boolean,
): number {
  if (!Number.isInteger(week) || week < 1) {
    throw new RangeError(`week ${week} is below 1`);
  }
  return endedInSettlement ? week : week - 1;
}

/**
 * The score of an ended career, line by line. Money earns points only when it is positive, and
 * the equipment value counts the levels above level 1 of all four items together.
 * `weights` and `multiplierPercent` come from the career's settings version and starting point;
 * 140 is x1.4.
 */
export function calculateScore(
  stats: Pick<CareerStats, 'subscriptions' | 'money' | 'equipment'>,
  weeksSurvived: number,
  weights: ScoreWeights,
  multiplierPercent: number,
): ScoreBreakdown {
  if (stats.subscriptions < 0) {
    throw new RangeError(`subscriptions ${stats.subscriptions} are below 0`);
  }
  if (!Number.isInteger(weeksSurvived) || weeksSurvived < 0) {
    throw new RangeError(
      `weeks survived ${weeksSurvived} are not a whole number from 0`,
    );
  }
  const equipmentValue = EQUIPMENT_ITEMS.reduce((sum, item) => {
    const level = stats.equipment[item];
    if (level < 1) {
      throw new RangeError(`the ${item} is at level ${level}, below 1`);
    }
    return sum + level - 1;
  }, 0);

  const subscriptions = line(stats.subscriptions, weights.subscription);
  const money = line(stats.money, weights.money, Math.max(stats.money, 0));
  const equipment = line(equipmentValue, weights.equipmentLevel);
  const weeks = line(weeksSurvived, weights.week);
  const sum =
    subscriptions.points + money.points + equipment.points + weeks.points;
  return {
    subscriptions,
    money,
    equipment,
    weeks,
    sum,
    multiplierPercent,
    total: percentOfRoundedDown(sum, multiplierPercent),
  };
}

function line(value: number, weight: number, counted: number = value) {
  return { value, weight, points: counted * weight };
}
