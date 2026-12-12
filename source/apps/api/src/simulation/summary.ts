import type { CareerResult } from './career.js';

/** What a run of simulated careers on one starting point comes to. */
export interface RunSummary {
  careers: number;
  /** Careers that ended in bankruptcy, in percent. */
  bankruptcyPercent: number;
  /** The median week of those bankruptcies; null when there was none. */
  bankruptcyWeek: number | null;
  subscriptionsMedian: number;
  /** The best 10% of careers end with at least this many subscriptions. */
  subscriptionsTop10: number;
  moneyMedian: number;
  /** Careers that end with all four items at the maximum level, in percent. */
  maxedEquipmentPercent: number;
  /** The score before the starting point's multiplier (`ScoreBreakdown.sum`). */
  scoreSumMedian: number;
  /** The score with the multiplier (`ScoreBreakdown.total`). */
  scoreMedian: number;
  /** The best 10% of careers score at least this, with the multiplier: the ranking's end. */
  scoreTop10: number;
}

/**
 * The value below which `percent` of the values lie, by the nearest rank: the median is
 * `percentile(values, 50)`, and with an even count it is the lower of the two middle values.
 */
export function percentile(values: readonly number[], percent: number): number {
  if (values.length === 0) {
    throw new RangeError('a percentile needs at least one value');
  }
  if (percent <= 0 || percent > 100) {
    throw new RangeError(`a percentile is above 0 and at most 100, not ${percent}`);
  }
  const sorted = [...values].sort((x, y) => x - y);
  return sorted[Math.ceil((percent / 100) * sorted.length) - 1]!;
}

export function summarize(results: readonly CareerResult[]): RunSummary {
  if (results.length === 0) {
    throw new RangeError('a summary needs at least one career');
  }
  const share = (count: number): number => (count * 100) / results.length;
  const median = (pick: (result: CareerResult) => number): number =>
    percentile(results.map(pick), 50);
  const bankruptcies = results.filter(
    (result) => result.endReason === 'bankruptcy',
  );
  return {
    careers: results.length,
    bankruptcyPercent: share(bankruptcies.length),
    bankruptcyWeek:
      bankruptcies.length === 0
        ? null
        : percentile(
            bankruptcies.map((result) => result.endWeek),
            50,
          ),
    subscriptionsMedian: median((result) => result.stats.subscriptions),
    subscriptionsTop10: percentile(
      results.map((result) => result.stats.subscriptions),
      90,
    ),
    moneyMedian: median((result) => result.stats.money),
    maxedEquipmentPercent: share(
      results.filter((result) => result.maxedEquipment).length,
    ),
    scoreSumMedian: median((result) => result.score.sum),
    scoreMedian: median((result) => result.score.total),
    scoreTop10: percentile(
      results.map((result) => result.score.total),
      90,
    ),
  };
}
