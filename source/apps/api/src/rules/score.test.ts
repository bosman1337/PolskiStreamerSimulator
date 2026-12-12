import type { CareerStats, ScoreWeights } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { calculateScore } from './score.js';

const WEIGHTS: ScoreWeights = {
  subscription: 10,
  money: 1,
  equipmentLevel: 500,
  week: 100,
};

const stats = (overrides: Partial<CareerStats> = {}): CareerStats => ({
  money: 0,
  subscriptions: 0,
  odklejka: 50,
  equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
  ...overrides,
});

describe('calculateScore', () => {
  it('is the documented example: 24 080 points (docs/05-career.md)', () => {
    // 600 subscriptions, 3 000 zł, equipment 3/3/2/2, the full 52 weeks, medium starting point.
    const score = calculateScore(
      stats({
        subscriptions: 600,
        money: 3000,
        equipment: { microphone: 3, camera: 3, computer: 2, monitor: 2 },
      }),
      52,
      WEIGHTS,
      140,
    );

    expect(score).toEqual({
      subscriptions: { value: 600, weight: 10, points: 6000 },
      money: { value: 3000, weight: 1, points: 3000 },
      // 2 + 2 + 1 + 1 = 6 levels above level 1
      equipment: { value: 6, weight: 500, points: 3000 },
      weeks: { value: 52, weight: 100, points: 5200 },
      sum: 17200,
      multiplierPercent: 140,
      total: 24080,
    });
  });

  it('the starting point decides the multiplier: the same career on all three', () => {
    const career = stats({ subscriptions: 600, money: 3000 });

    expect(calculateScore(career, 52, WEIGHTS, 200).total).toBe(
      2 * (6000 + 3000 + 5200),
    );
    expect(calculateScore(career, 52, WEIGHTS, 140).total).toBe(19880);
    expect(calculateScore(career, 52, WEIGHTS, 100).total).toBe(14200);
  });

  it('counts money only when it is positive: debt takes nothing away', () => {
    const score = calculateScore(
      stats({ subscriptions: 10, money: -800 }),
      5,
      WEIGHTS,
      100,
    );

    expect(score.money).toEqual({ value: -800, weight: 1, points: 0 });
    expect(score.sum).toBe(100 + 500);
    expect(score.total).toBe(600);
  });

  it('counts only the levels above level 1, so a new career has no equipment points', () => {
    const score = calculateScore(stats(), 0, WEIGHTS, 100);

    expect(score.equipment).toEqual({ value: 0, weight: 500, points: 0 });
    expect(score.total).toBe(0);
  });

  it('counts a maxed career: 16 levels above 1', () => {
    const maxed = { microphone: 5, camera: 5, computer: 5, monitor: 5 };

    expect(
      calculateScore(stats({ equipment: maxed }), 0, WEIGHTS, 100).equipment,
    ).toEqual({
      value: 16,
      weight: 500,
      points: 8000,
    });
  });

  it('rounds the total down, never to the nearest', () => {
    // 1 001 x 140% = 1 401.4 and 1 004 x 140% = 1 405.6: both go down.
    expect(
      calculateScore(stats({ subscriptions: 100, money: 1 }), 0, WEIGHTS, 140)
        .total,
    ).toBe(1401);
    expect(
      calculateScore(stats({ subscriptions: 100, money: 4 }), 0, WEIGHTS, 140)
        .total,
    ).toBe(1405);
  });

  it('is exact for a multiplier with a fraction of a percent step, like x1.15', () => {
    // The reason multipliers are whole percents: 100 x 1.15 is 114.999... in floating point.
    expect(
      calculateScore(stats({ subscriptions: 10 }), 0, WEIGHTS, 115).total,
    ).toBe(115);
  });

  it('uses the weights of the settings, not constants', () => {
    const weights: ScoreWeights = {
      subscription: 1,
      money: 2,
      equipmentLevel: 3,
      week: 4,
    };
    const score = calculateScore(
      stats({
        subscriptions: 5,
        money: 7,
        equipment: { microphone: 2, camera: 1, computer: 1, monitor: 1 },
      }),
      3,
      weights,
      100,
    );

    expect(score.sum).toBe(5 + 14 + 3 + 12);
  });
});
