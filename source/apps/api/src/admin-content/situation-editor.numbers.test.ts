import type { ChoiceAveragesRequest } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import {
  averagesByLevel,
  chancesByLevel,
  moneyChange,
} from './situation-editor.numbers.js';

const { equipment } = DEFAULT_SETTINGS;

describe('chancesByLevel', () => {
  const levels = chancesByLevel(equipment);

  it('has one row per level, with the modifier of the level and 30 thresholds', () => {
    expect(levels.map((row) => [row.level, row.modifier])).toEqual([
      [1, 0],
      [2, 1],
      [3, 2],
      [4, 3],
      [5, 4],
    ]);
    for (const row of levels) expect(row.chancePercent).toHaveLength(30);
  });

  it('gives 45% at threshold 12 with +0 and 65% with +4 (docs/03-stats-and-dice.md)', () => {
    expect(levels[0]!.chancePercent[11]).toBe(45);
    expect(levels[4]!.chancePercent[11]).toBe(65);
  });

  it('keeps the steps of 5 from 5 to 95, and a threshold nobody can miss or reach at the ends', () => {
    for (const row of levels) {
      for (const chance of row.chancePercent) {
        expect(chance).toBeGreaterThanOrEqual(5);
        expect(chance).toBeLessThanOrEqual(95);
        expect(chance % 5).toBe(0);
      }
    }
    expect(levels[0]!.chancePercent[0]).toBe(95);
    expect(levels[0]!.chancePercent[29]).toBe(5);
  });

  it('follows the roll modifiers it is given and the number of levels', () => {
    const two = chancesByLevel({ maxLevel: 2, rollModifiers: [0, 9] });

    expect(two.map((row) => row.level)).toEqual([1, 2]);
    expect(two[1]!.modifier).toBe(9);
    // Only the natural 1 and a 2 miss: 18 faces of 20.
    expect(two[1]!.chancePercent[11]).toBe(90);
  });
});

describe('moneyChange', () => {
  it('adds money effects and weekly payments over their weeks, and nothing else', () => {
    expect(
      moneyChange([
        { kind: 'money', amount: -300 },
        { kind: 'weeklyPayment', amount: 50, weeks: 4 },
        { kind: 'subscriptions', amount: 40 },
        { kind: 'growth', percent: 10, weeks: 3 },
        { kind: 'odklejka', amount: 5 },
      ]),
    ).toBe(-100);
  });

  it('is 0 without effects', () => {
    expect(moneyChange([])).toBe(0);
  });
});

describe('averagesByLevel', () => {
  // 100 subscriptions, threshold 12, cost 100 zł. Faces by tier at +0: 1 critical failure, 10
  // failures, 8 successes, 1 critical success; at +1: 1, 9, 9, 1; at +4: 1, 6, 12, 1.
  const draft: ChoiceAveragesRequest = {
    cost: 100,
    threshold: 12,
    subscriptions: 100,
    outcomes: {
      // -10% of 100 is -10, but at least 15 down: -15; money -300.
      criticalFailure: {
        effects: [
          { kind: 'subscriptionsPercent', percent: -10, minimum: 15 },
          { kind: 'money', amount: -300 },
        ],
      },
      failure: { effects: [{ kind: 'subscriptions', amount: -20 }] },
      // +14% of 100 is +14, but at least 20 up: +20; +50 zł for 4 weeks is +200.
      success: {
        effects: [
          { kind: 'subscriptionsPercent', percent: 14, minimum: 20 },
          { kind: 'weeklyPayment', amount: 50, weeks: 4 },
        ],
      },
      criticalSuccess: {
        effects: [
          { kind: 'subscriptions', amount: 60 },
          { kind: 'money', amount: 500 },
        ],
      },
    },
  };

  it('counts the sum over the 20 faces divided by 20, the cost paid whatever the result', () => {
    // Subscriptions by tier: -15, -20, +20, +60. Money by tier, after the cost: -400, -100,
    // +100, +400.
    expect(averagesByLevel(draft, equipment)).toEqual([
      { level: 1, subscriptions: 0.25, money: -10 }, // (-15 -200 +160 +60) / 20, (-400 -1000 +800 +400) / 20
      { level: 2, subscriptions: 2.25, money: 0 }, // (-15 -180 +180 +60) / 20, (-400 -900 +900 +400) / 20
      { level: 3, subscriptions: 4.25, money: 10 }, // +2: 8 failures, 10 successes
      { level: 4, subscriptions: 6.25, money: 20 }, // +3: 7 failures, 11 successes
      { level: 5, subscriptions: 8.25, money: 30 }, // (-15 -120 +240 +60) / 20, (-400 -600 +1200 +400) / 20
    ]);
  });

  it('gives multiples of 0.05 without the error of a division', () => {
    for (const row of averagesByLevel(draft, equipment)) {
      expect(Math.round(row.subscriptions * 100) % 5).toBe(0);
      expect(row.money).toBe(Math.round(row.money * 100) / 100);
    }
  });

  it('floors subscriptions at 0 as the rules do: a loss cannot take more than the player has', () => {
    const rows = averagesByLevel(
      {
        cost: 0,
        threshold: 12,
        subscriptions: 10,
        outcomes: {
          criticalFailure: { effects: [{ kind: 'subscriptions', amount: -500 }] },
          failure: { effects: [] },
          success: { effects: [] },
          criticalSuccess: { effects: [] },
        },
      },
      equipment,
    );

    // Only the natural 1 loses, and only the 10 the player has: -10 / 20.
    expect(rows.map((row) => row.subscriptions)).toEqual([-0.5, -0.5, -0.5, -0.5, -0.5]);
  });

  it('is the same at every level when the effects do not depend on the result', () => {
    const flat = { effects: [{ kind: 'money' as const, amount: 40 }] };
    const rows = averagesByLevel(
      {
        cost: 15,
        threshold: 1,
        subscriptions: 0,
        outcomes: {
          criticalFailure: flat,
          failure: flat,
          success: flat,
          criticalSuccess: flat,
        },
      },
      equipment,
    );

    expect(rows.every((row) => row.money === 25 && row.subscriptions === 0)).toBe(true);
  });
});
