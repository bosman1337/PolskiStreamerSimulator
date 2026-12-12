import type { CareerStats, ScoreWeights } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { calculateScore, weeksSurvived } from './score.js';

const WEIGHTS = DEFAULT_SETTINGS.scoreWeights;

/** The example of docs/05-career.md: 600 subscriptions, 3000 zl, equipment 3/3/2/2. */
const EXAMPLE: Pick<CareerStats, 'subscriptions' | 'money' | 'equipment'> = {
  subscriptions: 600,
  money: 3000,
  equipment: { microphone: 3, camera: 3, computer: 2, monitor: 2 },
};

const LEVEL_ONE = { microphone: 1, camera: 1, computer: 1, monitor: 1 };

describe('calculateScore: the example of docs/05-career.md', () => {
  it('is 24 080, line by line', () => {
    expect(calculateScore(EXAMPLE, 52, WEIGHTS, 140)).toEqual({
      subscriptions: { value: 600, weight: 10, points: 6000 },
      money: { value: 3000, weight: 1, points: 3000 },
      equipment: { value: 6, weight: 500, points: 3000 },
      weeks: { value: 52, weight: 100, points: 5200 },
      sum: 17200,
      multiplierPercent: 140,
      total: 24080,
    });
  });

  it.each([
    [200, 34400],
    [100, 17200],
  ])('at multiplier %i the total is %i', (multiplier, total) => {
    expect(calculateScore(EXAMPLE, 52, WEIGHTS, multiplier).total).toBe(total);
  });

  it('3001 zl: 17 201 at 140% is 24 081.4, rounded down', () => {
    const score = calculateScore({ ...EXAMPLE, money: 3001 }, 52, WEIGHTS, 140);

    expect(score.sum).toBe(17201);
    expect(score.total).toBe(24081);
  });
});

describe('careers of the other specifications', () => {
  it('the hard start, bankrupt in the settlement of week 7', () => {
    const score = calculateScore(
      { subscriptions: 24, money: -1148, equipment: LEVEL_ONE },
      weeksSurvived(7, true),
      WEIGHTS,
      200,
    );

    expect(score.money).toEqual({ value: -1148, weight: 1, points: 0 });
    expect([
      score.subscriptions.points,
      score.equipment.points,
      score.weeks.points,
    ]).toEqual([240, 0, 700]);
    expect(score).toMatchObject({
      sum: 940,
      multiplierPercent: 200,
      total: 1880,
    });
  });

  it('the critical failure at the gala in week 14', () => {
    const score = calculateScore(
      {
        subscriptions: 320,
        money: 1850,
        equipment: { microphone: 2, camera: 1, computer: 4, monitor: 1 },
      },
      weeksSurvived(14, false),
      WEIGHTS,
      140,
    );

    expect(score.weeks.value).toBe(13);
    expect([
      score.subscriptions.points,
      score.money.points,
      score.equipment,
      score.weeks.points,
    ]).toEqual([3200, 1850, { value: 4, weight: 500, points: 2000 }, 1300]);
    expect(score).toMatchObject({ sum: 8350, total: 11690 });
  });
});

describe('weights from the settings and small numbers', () => {
  it('uses the weights it is given', () => {
    const weights: ScoreWeights = {
      subscription: 5,
      money: 2,
      equipmentLevel: 250,
      week: 50,
    };

    const score = calculateScore(EXAMPLE, 52, weights, 100);

    expect(score.sum).toBe(3000 + 6000 + 1500 + 2600);
    expect(score.total).toBe(13100);
  });

  it.each([
    [1, 1],
    [0, 0],
  ])(
    '%i zl, no subscriptions, level 1, 0 weeks, at 140%% gives %i',
    (money, total) => {
      expect(
        calculateScore(
          { subscriptions: 0, money, equipment: LEVEL_ONE },
          0,
          WEIGHTS,
          140,
        ).total,
      ).toBe(total);
    },
  );

  it('every item at level 1 has an equipment value of 0', () => {
    expect(
      calculateScore({ ...EXAMPLE, equipment: LEVEL_ONE }, 52, WEIGHTS, 100)
        .equipment.value,
    ).toBe(0);
  });
});

describe('weeksSurvived', () => {
  it.each([
    [52, true, 52],
    [12, false, 11],
    [12, true, 12],
    [1, false, 0],
  ])(
    'week %i, ended in the settlement: %s gives %i',
    (week, inSettlement, expected) => {
      expect(weeksSurvived(week, inSettlement)).toBe(expected);
    },
  );

  it.each([0, -1, 1.5])('refuses week %s', (week) => {
    expect(() => weeksSurvived(week, true)).toThrow(RangeError);
  });
});

describe('calculateScore refuses what cannot be', () => {
  it.each([
    ['-1 subscriptions', { ...EXAMPLE, subscriptions: -1 }, 52, 140],
    [
      'the camera at level 0',
      { ...EXAMPLE, equipment: { ...EXAMPLE.equipment, camera: 0 } },
      52,
      140,
    ],
    ['-1 weeks survived', EXAMPLE, -1, 140],
    ['1.5 weeks survived', EXAMPLE, 1.5, 140],
    ['the multiplier 1.4', EXAMPLE, 52, 1.4],
  ])('%s', (_name, stats, weeks, multiplier) => {
    expect(() => calculateScore(stats, weeks, WEIGHTS, multiplier)).toThrow(
      RangeError,
    );
  });
});
