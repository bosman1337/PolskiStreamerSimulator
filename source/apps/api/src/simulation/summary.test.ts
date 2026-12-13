import type { EndReason, ScoreBreakdown } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import type { CareerResult } from './career.js';
import { percentile, summarize } from './summary.js';

const line = { value: 0, weight: 0, points: 0 };

const career = (
  endReason: EndReason,
  endWeek: number,
  subscriptions: number,
  money: number,
  sum: number,
  maxedEquipment = false,
): CareerResult => {
  const score: ScoreBreakdown = {
    subscriptions: line,
    money: line,
    equipment: line,
    weeks: line,
    sum,
    multiplierPercent: 200,
    total: sum * 2,
  };
  return {
    endReason,
    endWeek,
    stats: {
      money,
      subscriptions,
      odklejka: 50,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
    },
    score,
    maxedEquipment,
  };
};

describe('percentile', () => {
  it.each([
    [[3, 1, 2], 50, 2],
    [[4, 1, 3, 2], 50, 2],
    [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90, 9],
    [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 100, 10],
    [[7], 1, 7],
  ])('of %j at %i%% is %i', (values, percent, value) => {
    expect(percentile(values, percent)).toBe(value);
  });

  it('leaves the values in their order', () => {
    const values = [3, 1, 2];
    percentile(values, 50);
    expect(values).toEqual([3, 1, 2]);
  });

  it.each([
    [[], 50],
    [[1], 0],
    [[1], 101],
  ])('rejects %j at %i%%', (values, percent) => {
    expect(() => percentile(values, percent)).toThrow(RangeError);
  });
});

describe('summarize', () => {
  it('sums the careers of a run up', () => {
    expect(
      summarize([
        career('bankruptcy', 9, 10, -1100, 100),
        career('completed', 52, 40, 3000, 5000, true),
        career('bankruptcy', 5, 20, -1050, 200),
        career('endedByOutcome', 30, 30, 500, 3000),
      ]),
    ).toEqual({
      careers: 4,
      bankruptcyPercent: 50,
      bankruptcyWeek: 5,
      subscriptionsMedian: 20,
      subscriptionsTop10: 40,
      moneyMedian: -1050,
      maxedEquipmentPercent: 25,
      scoreSumMedian: 200,
      scoreMedian: 400,
      scoreTop10: 10_000,
    });
  });

  it('has no bankruptcy week without a bankruptcy', () => {
    expect(
      summarize([career('completed', 52, 100, 0, 1000)]).bankruptcyWeek,
    ).toBeNull();
  });

  it('needs a career', () => {
    expect(() => summarize([])).toThrow(RangeError);
  });
});
