import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { highestScore, INT4_MAX } from './highest-score.js';

describe('the highest possible score (RUL-6)', () => {
  it('is 200 013 200 points and 400 026 400 in total with the defaults', () => {
    expect(highestScore(DEFAULT_SETTINGS)).toEqual({
      sum: 200_013_200,
      total: 400_026_400,
    });
  });

  it('counts every item at the highest level and every week survived', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      careerLengthWeeks: 10,
      equipment: { ...DEFAULT_SETTINGS.equipment, maxLevel: 3 },
      scoreWeights: { subscription: 0, money: 0, equipmentLevel: 7, week: 5 },
    };

    // 4 items × 2 levels above the first × 7 points, and 10 weeks × 5 points.
    expect(highestScore(settings).sum).toBe(4 * 2 * 7 + 10 * 5);
  });

  it('takes the largest multiplier of the starting points and rounds down', () => {
    const multipliers = [150, 50, 1];
    const settings = {
      ...DEFAULT_SETTINGS,
      careerLengthWeeks: 1,
      scoreWeights: { subscription: 0, money: 0, equipmentLevel: 0, week: 3 },
      startingPoints: DEFAULT_SETTINGS.startingPoints.map((point, index) => ({
        ...point,
        scoreMultiplierPercent: multipliers[index] ?? 1,
      })),
    };

    // 3 points at ×1.5 are 4.5, rounded down.
    expect(highestScore(settings)).toEqual({ sum: 3, total: 4 });
  });

  it('does not throw for settings that break another rule', () => {
    expect(highestScore({ ...DEFAULT_SETTINGS, startingPoints: [] })).toEqual({
      sum: 200_013_200,
      total: 0,
    });
  });

  it('compares with the largest int4', () => {
    expect(INT4_MAX).toBe(2 ** 31 - 1);
  });
});
