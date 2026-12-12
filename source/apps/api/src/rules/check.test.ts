import type { EquipmentLevels, EquipmentSettings } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import {
  checkFacts,
  checkTier,
  performCheck,
  rollD20,
  rollModifier,
  successChancePercent,
} from './check.js';
import { fixedRandom } from './random.js';

const EQUIPMENT: EquipmentSettings = {
  maxLevel: 5,
  upgradePrices: [500, 1500, 4000, 10000],
  rollModifiers: [0, 1, 2, 3, 4],
};

const LEVELS: EquipmentLevels = {
  microphone: 3,
  camera: 1,
  computer: 5,
  monitor: 2,
};

describe('checkTier', () => {
  it('a natural 1 is a critical failure whatever the modifier', () => {
    expect(checkTier(1, 4, 1)).toBe('criticalFailure');
    expect(checkTier(1, 100, 1)).toBe('criticalFailure');
  });

  it('a natural 20 is a critical success whatever the threshold', () => {
    expect(checkTier(20, 0, 25)).toBe('criticalSuccess');
    expect(checkTier(20, -5, 40)).toBe('criticalSuccess');
  });

  it('otherwise roll + modifier at the threshold is a success', () => {
    expect(checkTier(12, 0, 12)).toBe('success');
    expect(checkTier(8, 4, 12)).toBe('success');
    expect(checkTier(19, 0, 19)).toBe('success');
  });

  it('otherwise roll + modifier below the threshold is a failure', () => {
    expect(checkTier(11, 0, 12)).toBe('failure');
    expect(checkTier(7, 4, 12)).toBe('failure');
    expect(checkTier(2, 0, 3)).toBe('failure');
  });

  it('a modifier can lift a roll of 2 to a success but never a 1', () => {
    expect(checkTier(2, 4, 6)).toBe('success');
    expect(checkTier(1, 4, 5)).toBe('criticalFailure');
  });

  it.each([0, 21, -3, 7.5, Number.NaN])('refuses the roll %s', (roll) => {
    expect(() => checkTier(roll, 0, 10)).toThrow(RangeError);
  });
});

describe('successChancePercent: the table of docs/03-stats-and-dice.md', () => {
  it.each([
    // difficulty, threshold, chance at +0, chance at +4
    ['easy', 8, 65, 85],
    ['medium', 12, 45, 65],
    ['hard', 16, 25, 45],
    ['very hard', 19, 10, 30],
  ])('%s (%i)', (_name, threshold, at0, at4) => {
    expect(successChancePercent(threshold, 0)).toBe(at0);
    expect(successChancePercent(threshold, 4)).toBe(at4);
  });

  it('the natural 20 always succeeds, so an impossible threshold still has 5%', () => {
    expect(successChancePercent(40, 0)).toBe(5);
    expect(successChancePercent(25, 4)).toBe(5);
  });

  it('the natural 1 always fails, so a trivial threshold has 95% at most', () => {
    expect(successChancePercent(1, 0)).toBe(95);
    expect(successChancePercent(-10, 4)).toBe(95);
  });

  it('agrees with checkTier on every roll', () => {
    for (const threshold of [-3, 1, 8, 12, 16, 19, 20, 25]) {
      for (const modifier of [0, 1, 2, 3, 4]) {
        let winning = 0;
        for (let roll = 1; roll <= 20; roll++) {
          const tier = checkTier(roll, modifier, threshold);
          if (tier === 'success' || tier === 'criticalSuccess') winning += 1;
        }
        expect(successChancePercent(threshold, modifier)).toBe(winning * 5);
      }
    }
  });

  it('grows with the modifier and falls with the threshold', () => {
    expect(successChancePercent(12, 3)).toBeGreaterThan(
      successChancePercent(12, 2),
    );
    expect(successChancePercent(13, 2)).toBeLessThan(
      successChancePercent(12, 2),
    );
  });
});

describe('rollModifier', () => {
  it('is level - 1 with the default settings', () => {
    expect(
      [1, 2, 3, 4, 5].map((level) => rollModifier(level, EQUIPMENT)),
    ).toEqual([0, 1, 2, 3, 4]);
  });

  it('reads the settings, not a formula', () => {
    const custom = { maxLevel: 3, rollModifiers: [0, 2, 5] };

    expect(rollModifier(3, custom)).toBe(5);
  });

  it.each([0, 6, 2.5, -1])('refuses the level %s', (level) => {
    expect(() => rollModifier(level, EQUIPMENT)).toThrow(RangeError);
  });

  it('refuses settings without a modifier for the level', () => {
    expect(() =>
      rollModifier(3, { maxLevel: 5, rollModifiers: [0, 1] }),
    ).toThrow(/no roll modifier/);
  });
});

describe('checkFacts', () => {
  it('uses the equipment item of the situation type', () => {
    expect(checkFacts('talking', 12, LEVELS, EQUIPMENT)).toEqual({
      situationType: 'talking',
      item: 'microphone',
      threshold: 12,
      modifier: 2,
      chancePercent: 55,
    });
    expect(checkFacts('appearance', 12, LEVELS, EQUIPMENT)).toMatchObject({
      item: 'camera',
      modifier: 0,
      chancePercent: 45,
    });
    expect(checkFacts('gaming', 16, LEVELS, EQUIPMENT)).toMatchObject({
      item: 'computer',
      modifier: 4,
      chancePercent: 45,
    });
    expect(checkFacts('chatHandling', 8, LEVELS, EQUIPMENT)).toMatchObject({
      item: 'monitor',
      modifier: 1,
      chancePercent: 70,
    });
  });
});

describe('performCheck with fixed rolls', () => {
  const check = (roll: number, threshold = 12) =>
    performCheck('talking', threshold, LEVELS, EQUIPMENT, fixedRandom(roll));

  it('rolls once and reports everything the player is shown', () => {
    expect(check(10)).toEqual({
      situationType: 'talking',
      item: 'microphone',
      threshold: 12,
      modifier: 2,
      roll: 10,
      total: 12,
      tier: 'success',
    });
  });

  it('is a failure one below the threshold, a success at it', () => {
    expect(check(9).tier).toBe('failure');
    expect(check(10).tier).toBe('success');
  });

  it('is critical on a natural 1 and a natural 20', () => {
    expect(check(1)).toMatchObject({
      roll: 1,
      total: 3,
      tier: 'criticalFailure',
    });
    expect(check(20)).toMatchObject({
      roll: 20,
      total: 22,
      tier: 'criticalSuccess',
    });
  });

  it('asks the source for a d20', () => {
    const asked: [number, number][] = [];

    performCheck('gaming', 12, LEVELS, EQUIPMENT, (min, max) => {
      asked.push([min, max]);
      return 15;
    });

    expect(asked).toEqual([[1, 20]]);
  });

  it('rejects a source that breaks its contract', () => {
    expect(() => rollD20(() => 21)).toThrow(RangeError);
    expect(() => rollD20(() => 0)).toThrow(RangeError);
  });
});
