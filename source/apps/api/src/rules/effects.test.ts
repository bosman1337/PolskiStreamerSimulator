import type { CareerState, OutcomeEffect, Sponsor } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import {
  BYK,
  duelState,
  PARTNER_NETWORK,
  STATUSES,
  withStats,
} from '../../test/rules-fixtures.js';
import {
  acceptSponsor,
  applyOutcome,
  checkBankruptcy,
  payChoiceCost,
  subscriptionsPercentChange,
} from './effects.js';

const apply = (state: CareerState, ...effects: OutcomeEffect[]) =>
  applyOutcome(state, effects, STATUSES, DEFAULT_SETTINGS);

const percent = (percent: number, minimum: number | null = null) =>
  ({ kind: 'subscriptionsPercent', percent, minimum }) as const;

describe('subscriptionsPercentChange (rul-2 test cases)', () => {
  it.each([
    [320, 14, 18, 44, 364],
    [330, -5, null, -17, 313],
    [100, 14, 18, 18, 118],
    [0, 8, 10, 10, 10],
    [40, -2, null, -1, 39],
    [1, -15, null, -1, 0],
    [0, -5, null, 0, 0],
    [50, -5, 10, -10, 40],
    [320, 0, 18, 0, 320],
  ])(
    '%i at %i%% (minimum %s) changes by %i, giving %i',
    (subscriptions, pct, minimum, change, after) => {
      const result = subscriptionsPercentChange(subscriptions, pct, minimum);

      expect(result).toBe(change);
      expect(Object.is(result, -0)).toBe(false);
      expect(Math.max(subscriptions + result, 0)).toBe(after);
    },
  );

  it('refuses a negative minimum', () => {
    expect(() => subscriptionsPercentChange(100, 10, -1)).toThrow(RangeError);
  });
});

describe('applyOutcome: the outcomes of the duel (week 14)', () => {
  it.each([
    ['duel, critical success: +30%, at least +40', [percent(30, 40)], 416],
    [
      'duel, success: +14%, at least +18 (mockup 320 -> 364)',
      [percent(14, 18)],
      364,
    ],
    ['duel, failure: -5%', [percent(-5)], 304],
    ['ignore, no roll: -2% (-6.4 rounds down to -7)', [percent(-2)], 313],
  ])('%s', (_name, effects, subscriptions) => {
    expect(apply(duelState, ...effects).stats.subscriptions).toBe(
      subscriptions,
    );
  });

  it('duel, critical failure: -15% and odklejka +10', () => {
    const { stats } = apply(duelState, percent(-15), {
      kind: 'odklejka',
      amount: 10,
    });

    expect(stats).toMatchObject({ subscriptions: 272, odklejka: 45 });
  });

  it('gala, failure: -300 zl', () => {
    expect(apply(duelState, { kind: 'money', amount: -300 }).stats.money).toBe(
      1550,
    );
  });

  it('gala, critical failure: the career ends and the stats stay', () => {
    const after = apply(duelState, { kind: 'endCareer' });

    expect(after.endReason).toBe('endedByOutcome');
    expect(after.stats).toEqual(duelState.stats);
  });

  it('changes nothing it was not told to, and leaves the given state alone', () => {
    const copy = structuredClone(duelState);

    const after = apply(duelState, percent(14, 18));

    expect(duelState).toEqual(copy);
    expect(after.stats).toEqual({ ...duelState.stats, subscriptions: 364 });
    expect(after.activeEffects).toEqual(duelState.activeEffects);
    expect(after.week).toBe(14);
  });
});

describe('limits', () => {
  it.each([
    [
      'subscriptions 10, -20',
      { subscriptions: 10 },
      { kind: 'subscriptions', amount: -20 },
      'subscriptions',
      0,
    ],
    [
      'odklejka 97, +7',
      { odklejka: 97 },
      { kind: 'odklejka', amount: 7 },
      'odklejka',
      100,
    ],
    [
      'odklejka 3, -5',
      { odklejka: 3 },
      { kind: 'odklejka', amount: -5 },
      'odklejka',
      0,
    ],
    [
      'money 100, -300 goes on',
      { money: 100 },
      { kind: 'money', amount: -300 },
      'money',
      -200,
    ],
  ] as const)('%s', (_name, stats, effect, stat, expected) => {
    const after = apply(withStats(duelState, stats), effect);

    expect(after.stats[stat]).toBe(expected);
    expect(after.endReason).toBeNull();
  });

  it.each([
    ['microphone 5, +1', 'microphone', 5, 1, 5],
    ['computer 1, -1', 'computer', 1, -1, 1],
    ['camera 1, +2', 'camera', 1, 2, 3],
    ['monitor 2, +10 stops at the maximum level', 'monitor', 2, 10, 5],
  ] as const)('equipment: %s', (_name, item, before, levels, after) => {
    const state = withStats(duelState, {
      equipment: { ...duelState.stats.equipment, [item]: before },
    });

    expect(
      apply(state, { kind: 'equipment', item, levels }).stats.equipment[item],
    ).toBe(after);
  });

  it('the maximum equipment level is a setting', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      equipment: { ...DEFAULT_SETTINGS.equipment, maxLevel: 4 },
    };

    const after = applyOutcome(
      duelState,
      [{ kind: 'equipment', item: 'computer', levels: 3 }],
      STATUSES,
      settings,
    );

    expect(after.stats.equipment.computer).toBe(4);
  });

  it('a percentage loss at 0 subscriptions changes nothing and is not -0', () => {
    const after = apply(
      withStats(duelState, { subscriptions: 0 }),
      percent(-5),
    );

    expect(Object.is(after.stats.subscriptions, 0)).toBe(true);
  });
});

describe('the limits of subscriptions and money (rul-2, rule 3)', () => {
  it.each([
    [
      'subscriptions 9 999 990, +50',
      { subscriptions: 9_999_990 },
      { kind: 'subscriptions', amount: 50 },
      'subscriptions',
      10_000_000,
    ],
    [
      'subscriptions 9 000 000, +20%',
      { subscriptions: 9_000_000 },
      percent(20),
      'subscriptions',
      10_000_000,
    ],
    [
      'subscriptions at the limit, +1',
      { subscriptions: 10_000_000 },
      { kind: 'subscriptions', amount: 1 },
      'subscriptions',
      10_000_000,
    ],
    [
      'subscriptions at the limit, +10% with a minimum',
      { subscriptions: 10_000_000 },
      percent(10, 5),
      'subscriptions',
      10_000_000,
    ],
    [
      'subscriptions 10 000 000, -5 comes down from the limit',
      { subscriptions: 10_000_000 },
      { kind: 'subscriptions', amount: -5 },
      'subscriptions',
      9_999_995,
    ],
    [
      'subscriptions 100, +3 000 000 000 (past int4)',
      { subscriptions: 100 },
      { kind: 'subscriptions', amount: 3_000_000_000 },
      'subscriptions',
      10_000_000,
    ],
    [
      'money 99 999 900, +300',
      { money: 99_999_900 },
      { kind: 'money', amount: 300 },
      'money',
      100_000_000,
    ],
    [
      'money at the limit, +1',
      { money: 100_000_000 },
      { kind: 'money', amount: 1 },
      'money',
      100_000_000,
    ],
    [
      'money 100 000 000, -300 comes down from the limit',
      { money: 100_000_000 },
      { kind: 'money', amount: -300 },
      'money',
      99_999_700,
    ],
    [
      'money 100, +3 000 000 000 (past int4)',
      { money: 100 },
      { kind: 'money', amount: 3_000_000_000 },
      'money',
      100_000_000,
    ],
  ] as const)('%s', (_name, stats, effect, stat, expected) => {
    const after = apply(withStats(duelState, stats), effect);

    expect(after.stats[stat]).toBe(expected);
    expect(after.endReason).toBeNull();
  });

  it('money below the lower limit stops at it, and the career ends with bankruptcy', () => {
    const after = apply(withStats(duelState, { money: -99_999_900 }), {
      kind: 'money',
      amount: -300,
    });

    expect(after.stats.money).toBe(-100_000_000);
    expect(after.endReason).toBe('bankruptcy');
  });

  it('a loss past int4 stops at the lower limit', () => {
    const after = apply(duelState, { kind: 'money', amount: -3_000_000_000 });

    expect(after.stats.money).toBe(-100_000_000);
    expect(after.endReason).toBe('bankruptcy');
  });

  it('bankruptcy is not a limit: money at the bankruptcy limit goes on, below it ends', () => {
    expect(
      apply(withStats(duelState, { money: 0 }), {
        kind: 'money',
        amount: -1000,
      }).endReason,
    ).toBeNull();
    expect(
      apply(withStats(duelState, { money: 0 }), {
        kind: 'money',
        amount: -1001,
      }).endReason,
    ).toBe('bankruptcy');
  });

  it('a sponsor stops at the limits like an outcome', () => {
    const rich: Sponsor = {
      ...BYK,
      effects: [
        { kind: 'money', amount: 2_000_000_000 },
        { kind: 'subscriptions', amount: 2_000_000_000 },
      ],
    };

    const after = acceptSponsor(
      { ...withStats(duelState, { money: 5 }), activeSponsor: null },
      rich,
      STATUSES,
      DEFAULT_SETTINGS,
    );

    expect(after.stats.money).toBe(100_000_000);
    expect(after.stats.subscriptions).toBe(10_000_000);
  });
});

describe('bankruptcy and the endings', () => {
  it.each([
    [-900, -300, 'bankruptcy'],
    [-700, -300, null],
  ] as const)(
    'money %i with %i zl ends as %s (-1000 is the limit, not below it)',
    (money, amount, reason) => {
      const after = apply(withStats(duelState, { money }), {
        kind: 'money',
        amount,
      });

      expect(after.stats.money).toBe(money + amount);
      expect(after.endReason).toBe(reason);
    },
  );

  it('an outcome that ends the career and goes bankrupt ends as the outcome says', () => {
    const after = apply(
      withStats(duelState, { money: -900 }),
      { kind: 'money', amount: -300 },
      { kind: 'endCareer' },
    );

    expect(after.stats.money).toBe(-1200);
    expect(after.endReason).toBe('endedByOutcome');
  });

  it('refuses a career that has ended', () => {
    const ended = { ...duelState, endReason: 'bankruptcy' } as const;

    expect(() => apply(ended, { kind: 'money', amount: 1 })).toThrow(
      RangeError,
    );
    expect(() =>
      acceptSponsor(
        { ...ended, activeSponsor: null },
        BYK,
        STATUSES,
        DEFAULT_SETTINGS,
      ),
    ).toThrow(RangeError);
  });

  it('checkBankruptcy keeps an earlier reason', () => {
    const ended = withStats(
      { ...duelState, endReason: 'completed' },
      { money: -5000 },
    );

    expect(checkBankruptcy(ended, DEFAULT_SETTINGS).endReason).toBe(
      'completed',
    );
  });
});

describe('the order of effects', () => {
  it.each([
    [[{ kind: 'subscriptions', amount: 50 }, percent(10)], 165],
    [[percent(10), { kind: 'subscriptions', amount: 50 }], 160],
  ] as const)('subscriptions 100 gives %#: %i', (effects, expected) => {
    expect(
      apply(withStats(duelState, { subscriptions: 100 }), ...effects).stats
        .subscriptions,
    ).toBe(expected);
  });

  it('odklejka 95, +10 then -10 gives 90', () => {
    const after = apply(
      withStats(duelState, { odklejka: 95 }),
      { kind: 'odklejka', amount: 10 },
      { kind: 'odklejka', amount: -10 },
    );

    expect(after.stats.odklejka).toBe(90);
  });
});

describe('weekly effects of an outcome', () => {
  it('start with the full duration, the week and no `weeks`', () => {
    const after = apply(
      { ...duelState, week: 5 },
      { kind: 'growth', percent: 50, weeks: 4 },
    );

    expect(after.activeEffects.at(-1)).toEqual({
      effect: { kind: 'growth', percent: 50 },
      weeksLeft: 4,
      source: { kind: 'outcome', week: 5 },
    });
  });

  it('a payment of week 14 for 2 weeks', () => {
    const after = apply(duelState, {
      kind: 'weeklyPayment',
      amount: -100,
      weeks: 2,
    });

    expect(after.activeEffects.at(-1)).toEqual({
      effect: { kind: 'weeklyPayment', amount: -100 },
      weeksLeft: 2,
      source: { kind: 'outcome', week: 14 },
    });
    expect(after.activeEffects).toHaveLength(2);
  });

  it.each([0, -1, 1.5])('weeks %s is a RangeError', (weeks) => {
    expect(() =>
      apply(duelState, { kind: 'growth', percent: 10, weeks }),
    ).toThrow(RangeError);
  });
});

describe('statuses', () => {
  const grant = { kind: 'grantStatus', statusId: 'partner-network' } as const;

  it('are held, and their effects are copied with the name and no end', () => {
    const after = apply(duelState, grant);

    expect(after.statusIds).toEqual(['partner-network']);
    expect(after.activeEffects).toEqual([
      ...duelState.activeEffects,
      {
        effect: { kind: 'weeklyPayment', amount: 150 },
        weeksLeft: null,
        source: {
          kind: 'status',
          statusId: 'partner-network',
          name: 'Sieć Partnerów Streamu',
        },
      },
    ]);
  });

  it('a later edit of the status changes nothing in the career', () => {
    const after = apply(duelState, grant);

    expect(after.activeEffects.at(-1)?.effect).not.toBe(
      PARTNER_NETWORK.effects[0],
    );
  });

  it('granting a held status changes nothing', () => {
    const once = apply(duelState, grant);

    expect(apply(once, grant)).toEqual(once);
  });

  it('keeps the order they were granted in', () => {
    const second = { ...PARTNER_NETWORK, id: 'second', effects: [] };
    const statuses = new Map([...STATUSES, ['second', second]]);

    const after = applyOutcome(
      duelState,
      [{ kind: 'grantStatus', statusId: 'second' }, grant],
      statuses,
      DEFAULT_SETTINGS,
    );

    expect(after.statusIds).toEqual(['second', 'partner-network']);
  });

  it('a status the map does not hold is an Error', () => {
    expect(() =>
      apply(duelState, { kind: 'grantStatus', statusId: 'nope' }),
    ).toThrow(/unknown status/);
  });
});

describe('acceptSponsor', () => {
  const week12: CareerState = {
    week: 12,
    stats: {
      money: 1000,
      subscriptions: 300,
      odklejka: 45,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
    },
    activeEffects: [],
    statusIds: [],
    activeSponsor: null,
    endReason: null,
  };

  it('applies the instant effects, starts the weekly ones and makes the sponsor active', () => {
    const after = acceptSponsor(week12, BYK, STATUSES, DEFAULT_SETTINGS);

    expect(after.stats.odklejka).toBe(50);
    expect(after.stats.money).toBe(1000);
    expect(after.activeEffects).toEqual([
      {
        effect: { kind: 'weeklyPayment', amount: 300 },
        weeksLeft: 4,
        source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
      },
    ]);
    expect(after.activeSponsor).toEqual({
      sponsorId: 'byk',
      name: 'Energetyk Byk',
      weeksLeft: 4,
    });
  });

  it('lasts sponsorDurationWeeks of the settings', () => {
    const after = acceptSponsor(week12, BYK, STATUSES, {
      ...DEFAULT_SETTINGS,
      sponsorDurationWeeks: 6,
    });

    expect(after.activeSponsor?.weeksLeft).toBe(6);
    expect(after.activeEffects[0]?.weeksLeft).toBe(6);
  });

  it('is refused while a sponsor is active', () => {
    expect(() =>
      acceptSponsor(duelState, BYK, STATUSES, DEFAULT_SETTINGS),
    ).toThrow(RangeError);
  });

  it('a sponsor may end the career or grant a status, like an outcome', () => {
    const odd: Sponsor = {
      ...BYK,
      effects: [
        { kind: 'grantStatus', statusId: 'partner-network' },
        { kind: 'endCareer' },
      ],
    };

    const after = acceptSponsor(week12, odd, STATUSES, DEFAULT_SETTINGS);

    expect(after.statusIds).toEqual(['partner-network']);
    expect(after.endReason).toBe('endedByOutcome');
  });

  it('a sponsor money effect can end the career in bankruptcy', () => {
    const bad: Sponsor = {
      ...BYK,
      effects: [{ kind: 'money', amount: -1200 }],
    };

    const after = acceptSponsor(
      withStats(week12, { money: 100 }),
      bad,
      STATUSES,
      DEFAULT_SETTINGS,
    );

    expect(after.stats.money).toBe(-1100);
    expect(after.endReason).toBe('bankruptcy');
  });
});

describe('payChoiceCost', () => {
  it.each([
    [500, 200, 300],
    [500, 0, 500],
    [-200, 0, -200],
  ])('money %i, cost %i leaves %i', (money, cost, left) => {
    expect(
      payChoiceCost(withStats(duelState, { money }), cost).stats.money,
    ).toBe(left);
  });

  it.each([
    [100, 200],
    [500, -1],
    [-200, 50],
  ])('money %i, cost %i is a RangeError', (money, cost) => {
    expect(() => payChoiceCost(withStats(duelState, { money }), cost)).toThrow(
      RangeError,
    );
  });
});
