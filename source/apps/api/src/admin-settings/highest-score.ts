import {
  EQUIPMENT_ITEMS,
  type GameplaySettings,
  MONEY_MAX,
  SUBSCRIPTIONS_MAX,
} from '@pss/shared';

/** The largest number an `int4` column holds: the score and its parts in `ranking_entries`. */
export const INT4_MAX = 2_147_483_647;

/** The largest score a career can reach with some settings (RUL-6, "The highest possible score"). */
export interface HighestScore {
  /** The four largest points added together, before the multiplier. */
  sum: number;
  /** That sum at the largest multiplier of the starting points, rounded down. */
  total: number;
}

type ScoreSettings = Pick<
  GameplaySettings,
  'careerLengthWeeks' | 'equipment' | 'startingPoints' | 'scoreWeights'
>;

/**
 * Every line at its largest: the subscriptions and the money at their limits (RUL-2 rule 3),
 * every item at the highest level, every week survived. Plain arithmetic that never throws: the
 * schema calls it also for settings that break other rules.
 */
export function highestScore(settings: ScoreSettings): HighestScore {
  const weights = settings.scoreWeights;
  const levelsAboveFirst =
    EQUIPMENT_ITEMS.length * (settings.equipment.maxLevel - 1);
  const sum =
    SUBSCRIPTIONS_MAX * weights.subscription +
    MONEY_MAX * weights.money +
    levelsAboveFirst * weights.equipmentLevel +
    settings.careerLengthWeeks * weights.week;
  const multiplierPercent = Math.max(
    0,
    ...settings.startingPoints.map((point) => point.scoreMultiplierPercent),
  );
  return { sum, total: Math.floor((sum * multiplierPercent) / 100) };
}
