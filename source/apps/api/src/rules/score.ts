import {
  EQUIPMENT_ITEMS,
  type CareerStats,
  type ScoreBreakdown,
  type ScoreLine,
  type ScoreWeights,
} from '@pss/shared';
import { percentOfRoundedDown } from './percent.js';

// The score of docs/05-career.md: subscriptions x 10, plus money when positive (1 per zł),
// plus 500 per equipment level above 1, plus 100 per week survived; the sum is multiplied by
// the starting point's multiplier and rounded down. The weights are settings.

/**
 * @param stats the final numbers of the career
 * @param weeksSurvived weeks counted for the score; the caller decides how a career that
 *   ended in the middle of a week counts
 * @param multiplierPercent the starting point's multiplier in percent (140 is x1.4); whole
 *   percents keep the rounding down exact
 */
export function calculateScore(
  stats: Pick<CareerStats, 'subscriptions' | 'money' | 'equipment'>,
  weeksSurvived: number,
  weights: ScoreWeights,
  multiplierPercent: number,
): ScoreBreakdown {
  const equipmentLevelsAboveOne = EQUIPMENT_ITEMS.reduce(
    (total, item) => total + (stats.equipment[item] - 1),
    0,
  );
  const subscriptions = line(stats.subscriptions, weights.subscription);
  // Debt scores nothing; it never takes points away.
  const money: ScoreLine = {
    value: stats.money,
    weight: weights.money,
    points: Math.max(stats.money, 0) * weights.money,
  };
  const equipment = line(equipmentLevelsAboveOne, weights.equipmentLevel);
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

function line(value: number, weight: number): ScoreLine {
  return { value, weight, points: value * weight };
}
