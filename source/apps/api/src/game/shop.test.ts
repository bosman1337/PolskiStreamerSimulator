import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { duelState, withStats } from '../../test/rules-fixtures.js';
import { buyUpgrade, purchaseProblem, upgradeAt } from './shop.js';

// The shop between streams: the next level of one item at the price of the level, from the money
// the player has, never below 0 (docs/02-core-loop.md, docs/03-stats-and-dice.md).

const { equipment } = DEFAULT_SETTINGS;

describe('upgradeAt', () => {
  it('offers the next level with the roll modifier it gives and its price', () => {
    expect(upgradeAt(1, 1500, equipment)).toEqual({
      level: 2,
      rollModifier: 1,
      price: 500,
      affordable: true,
    });
    expect(upgradeAt(4, 20000, equipment)).toEqual({
      level: 5,
      rollModifier: 4,
      price: 10000,
      affordable: true,
    });
  });

  it('is affordable with exactly the price, and not with a zloty less', () => {
    expect(upgradeAt(1, 500, equipment)?.affordable).toBe(true);
    expect(upgradeAt(1, 499, equipment)?.affordable).toBe(false);
  });

  it('offers nothing at the maximum level', () => {
    expect(upgradeAt(5, 100000, equipment)).toBeNull();
  });

  it('offers nothing when the settings hold no price for the level', () => {
    expect(
      upgradeAt(2, 100000, { ...equipment, upgradePrices: [500] }),
    ).toBeNull();
  });
});

describe('purchaseProblem', () => {
  it('is null when the item can be bought', () => {
    expect(purchaseProblem(duelState, 'camera', DEFAULT_SETTINGS)).toBeNull();
  });

  it('names the maximum level, and the money that is short', () => {
    const maxed = {
      ...duelState,
      stats: {
        ...duelState.stats,
        equipment: { ...duelState.stats.equipment, computer: 5 },
      },
    };
    expect(purchaseProblem(maxed, 'computer', DEFAULT_SETTINGS)).toBe(
      'maxLevel',
    );
    expect(
      purchaseProblem(
        withStats(duelState, { money: 499 }),
        'camera',
        DEFAULT_SETTINGS,
      ),
    ).toBe('money');
  });

  it('puts the maximum level before the money', () => {
    const state = withStats(
      {
        ...duelState,
        stats: {
          ...duelState.stats,
          equipment: { ...duelState.stats.equipment, monitor: 5 },
        },
      },
      { money: 0 },
    );
    expect(purchaseProblem(state, 'monitor', DEFAULT_SETTINGS)).toBe(
      'maxLevel',
    );
  });
});

describe('buyUpgrade', () => {
  it('raises one item by one level and pays the price', () => {
    // duelState: 1850 zł, camera at level 1; level 2 costs 500.
    const bought = buyUpgrade(duelState, 'camera', DEFAULT_SETTINGS);

    expect(bought.stats.equipment).toEqual({
      microphone: 2,
      camera: 2,
      computer: 4,
      monitor: 1,
    });
    expect(bought.stats.money).toBe(1350);
    expect(bought.stats.subscriptions).toBe(duelState.stats.subscriptions);
  });

  it('takes the price of the level bought, the same for every item', () => {
    // The computer is at level 4; level 5 costs 10 000.
    const rich = withStats(duelState, { money: 10000 });
    expect(buyUpgrade(rich, 'computer', DEFAULT_SETTINGS).stats).toMatchObject({
      money: 0,
      equipment: { computer: 5 },
    });
  });

  it('leaves its argument alone', () => {
    const before = structuredClone(duelState);
    buyUpgrade(duelState, 'camera', DEFAULT_SETTINGS);
    expect(duelState).toEqual(before);
  });

  it('refuses what cannot be bought: a RangeError, not a state', () => {
    expect(() =>
      buyUpgrade(
        withStats(duelState, { money: 499 }),
        'camera',
        DEFAULT_SETTINGS,
      ),
    ).toThrow(RangeError);
    expect(() =>
      buyUpgrade(
        { ...duelState, stats: { ...duelState.stats, money: 99999 } },
        'computer',
        {
          ...DEFAULT_SETTINGS,
          equipment: { ...equipment, maxLevel: 4 },
        },
      ),
    ).toThrow(RangeError);
  });

  it('refuses an ended career', () => {
    expect(() =>
      buyUpgrade(
        { ...duelState, endReason: 'bankruptcy' },
        'camera',
        DEFAULT_SETTINGS,
      ),
    ).toThrow(RangeError);
  });
});
