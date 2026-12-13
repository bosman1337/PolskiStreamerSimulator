import type { ActiveEffect, CareerState } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { duelState, withStats } from '../../test/rules-fixtures.js';
import { settleWeek, subscriptionGrowth } from './settlement.js';

const growth = (percent: number): ActiveEffect => ({
  effect: { kind: 'growth', percent },
  weeksLeft: 3,
  source: { kind: 'outcome', week: 1 },
});

// The state of RUL-2's duel after the duel's success: 364 subscriptions.
const afterDuel = withStats(duelState, { subscriptions: 364 });

describe('subscriptionGrowth (rul-3 table)', () => {
  it.each([
    [10, [], 2, 2, 'docs/03'],
    [10, [50], 2, 3, 'docs/03'],
    [10, [-50], 2, 1, 'docs/03'],
    [125, [], 2.5, 3, 'half up'],
    [25, [], 2, 2, '0.5 is below the minimum'],
    [100, [50, -20], 2, 3, '2 x 130% = 2.6'],
    [100, [-150], 2, 0, 'never below 0'],
    [0, [], 2, 2, 'the minimum'],
    [0, [-50], 2, 1, 'half of the minimum'],
    [364, [50], 7.28, 11, '10.92'],
    [1000, [25], 20, 25, ''],
  ])(
    '%i subscriptions with %j: base %d, growth %i (%s)',
    (subscriptions, percents, baseGrowth, expected) => {
      const result = subscriptionGrowth(
        subscriptions,
        percents.map(growth),
        DEFAULT_SETTINGS,
      );

      expect(result).toEqual({
        before: subscriptions,
        basePercent: 2,
        baseGrowth,
        effectsPercent: percents.reduce((sum, percent) => sum + percent, 0),
        growth: expected,
        after: subscriptions + expected,
      });
    },
  );

  it('counts only growth effects, not payments', () => {
    const payment: ActiveEffect = {
      effect: { kind: 'weeklyPayment', amount: 500 },
      weeksLeft: 2,
      source: { kind: 'outcome', week: 1 },
    };

    expect(
      subscriptionGrowth(10, [payment], DEFAULT_SETTINGS).effectsPercent,
    ).toBe(0);
  });

  it('uses the settings, not constants', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      baseGrowthPercent: 5,
      baseGrowthMinimum: 100,
    };

    expect(subscriptionGrowth(1000, [], settings).growth).toBe(100);
  });

  it('is exact where floating point is not: 2.5 x 100% is 3, 1.15 x 100 is 115', () => {
    expect(subscriptionGrowth(125, [], DEFAULT_SETTINGS).growth).toBe(3);
    expect(subscriptionGrowth(575, [], DEFAULT_SETTINGS).growth).toBe(12);
  });
});

describe('subscriptionGrowth: the limit (rul-3, rule 3)', () => {
  it.each([
    [9_999_990, [], 199_999.8, 10, 'cut: 200 000 would pass the limit'],
    [9_999_999, [50], 199_999.98, 1, 'one left'],
    [10_000_000, [], 200_000, 0, 'at the limit'],
    [10_000_000, [500], 200_000, 0, 'at the limit, strong effects'],
    [10_001_000, [], 200_020, 0, 'above it (a bad state): never a loss'],
    [
      5_000_000,
      [10_000],
      100_000,
      5_000_000,
      'a huge effect stops at the limit',
    ],
  ])(
    '%i subscriptions with %j: base %d, growth %i (%s)',
    (subscriptions, percents, baseGrowth, expected) => {
      const result = subscriptionGrowth(
        subscriptions,
        percents.map(growth),
        DEFAULT_SETTINGS,
      );

      expect(result.baseGrowth).toBe(baseGrowth);
      expect(result.growth).toBe(expected);
      expect(result.after).toBe(subscriptions + expected);
      expect(result.after).toBeLessThanOrEqual(
        Math.max(subscriptions, 10_000_000),
      );
    },
  );
});

describe('settleWeek: the limits (rul-3, rule 7)', () => {
  const near: CareerState = withStats(duelState, {
    subscriptions: 9_999_990,
    money: 90_000_000,
  });

  it('a career near both limits: the money sum is cut and the career goes on', () => {
    const { state, settlement } = settleWeek(
      { ...near, week: 20, activeEffects: [], activeSponsor: null },
      DEFAULT_SETTINGS,
    );

    expect(settlement.subscriptions).toEqual({
      before: 9_999_990,
      basePercent: 2,
      baseGrowth: 199_999.8,
      effectsPercent: 0,
      growth: 10,
      after: 10_000_000,
    });
    expect(settlement.subscriptionIncome).toBe(20_000_000);
    expect(settlement.payments).toEqual([]);
    expect(settlement.money).toEqual({
      before: 90_000_000,
      after: 100_000_000,
    });
    expect(state.stats).toMatchObject({
      subscriptions: 10_000_000,
      money: 100_000_000,
    });
    expect(state.endReason).toBeNull();
  });

  it('the sum is cut once, not line by line', () => {
    const payment = (amount: number): ActiveEffect => ({
      effect: { kind: 'weeklyPayment', amount },
      weeksLeft: null,
      source: { kind: 'status', statusId: 'partner-network', name: 'Sieć' },
    });
    const state: CareerState = {
      ...withStats(duelState, { subscriptions: 0, money: 90_000_000 }),
      activeEffects: [payment(20_000_000), payment(-15_000_000)],
      activeSponsor: null,
    };

    const { settlement } = settleWeek(state, DEFAULT_SETTINGS);

    // 90 000 000 + 4 (2 subscriptions x 2 zl) + 5 000 000 - 200; clamping after the first line
    // would give 84 999 804.
    expect(settlement.money.after).toBe(94_999_804);
  });

  it('money below the lower limit stops at it, and the career ends with bankruptcy', () => {
    const state: CareerState = {
      ...withStats(duelState, { subscriptions: 0, money: -99_999_900 }),
      activeEffects: [
        {
          effect: { kind: 'weeklyPayment', amount: -3_000_000_000 },
          weeksLeft: null,
          source: { kind: 'status', statusId: 'partner-network', name: 'Sieć' },
        },
      ],
      activeSponsor: null,
    };

    const result = settleWeek(state, DEFAULT_SETTINGS);

    expect(result.settlement.money.after).toBe(-100_000_000);
    expect(result.state.stats.money).toBe(-100_000_000);
    expect(result.state.endReason).toBe('bankruptcy');
  });

  it('a long career with strong effects stays within int4 and is never ended by a limit', () => {
    const settings = { ...DEFAULT_SETTINGS, careerLengthWeeks: 1000 };
    let state: CareerState = {
      ...withStats(duelState, { subscriptions: 10, money: 0 }),
      activeEffects: [
        { ...growth(100_000_000), weeksLeft: null },
        {
          effect: { kind: 'weeklyPayment', amount: 50_000_000 },
          weeksLeft: null,
          source: { kind: 'status', statusId: 'partner-network', name: 'Sieć' },
        },
      ],
      activeSponsor: null,
      week: 1,
    };
    const INT4 = 2_147_483_647;

    for (let week = 1; week <= 200; week += 1) {
      const settled = settleWeek({ ...state, week }, settings);
      state = settled.state;
      expect(Math.abs(state.stats.subscriptions)).toBeLessThanOrEqual(INT4);
      expect(Math.abs(state.stats.money)).toBeLessThanOrEqual(INT4);
      expect(state.endReason).toBeNull();
    }

    expect(state.stats.subscriptions).toBe(10_000_000);
    expect(state.stats.money).toBe(100_000_000);
  });
});

describe('settleWeek: the end of week 14 (mockups)', () => {
  const { state, settlement } = settleWeek(afterDuel, DEFAULT_SETTINGS);

  it('returns the settlement of the mockup screen', () => {
    expect(settlement).toEqual({
      week: 14,
      subscriptions: {
        before: 364,
        basePercent: 2,
        baseGrowth: 7.28,
        effectsPercent: 0,
        growth: 7,
        after: 371,
      },
      incomePerSubscription: 2,
      subscriptionIncome: 742,
      payments: [
        {
          source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
          amount: 300,
        },
      ],
      livingCosts: 200,
      money: { before: 1850, after: 2692 },
      expiredEffects: [],
    });
  });

  it('returns the new state: same week, the sponsor with 1 week left', () => {
    expect(state).toEqual({
      ...afterDuel,
      stats: { ...afterDuel.stats, subscriptions: 371, money: 2692 },
      activeEffects: [{ ...afterDuel.activeEffects[0], weeksLeft: 1 }],
      activeSponsor: { sponsorId: 'byk', name: 'Energetyk Byk', weeksLeft: 1 },
      endReason: null,
    });
  });

  it('does not change the state it was given', () => {
    const copy = structuredClone(afterDuel);

    settleWeek(afterDuel, DEFAULT_SETTINGS);

    expect(afterDuel).toEqual(copy);
  });
});

describe('effects running out', () => {
  const state: CareerState = {
    ...afterDuel,
    activeEffects: [
      {
        effect: { kind: 'growth', percent: 50 },
        weeksLeft: 1,
        source: { kind: 'outcome', week: 11 },
      },
      {
        effect: { kind: 'weeklyPayment', amount: 150 },
        weeksLeft: null,
        source: {
          kind: 'status',
          statusId: 'partner-network',
          name: 'Sieć Partnerów Streamu',
        },
      },
      {
        effect: { kind: 'weeklyPayment', amount: -100 },
        weeksLeft: 3,
        source: { kind: 'outcome', week: 13 },
      },
      {
        effect: { kind: 'weeklyPayment', amount: 300 },
        weeksLeft: 1,
        source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
      },
    ],
    activeSponsor: { sponsorId: 'byk', name: 'Energetyk Byk', weeksLeft: 1 },
  };
  const result = settleWeek(state, DEFAULT_SETTINGS);

  it('the effect of the last week still counts: +50% growth gives 11, 375 subscriptions', () => {
    expect(result.settlement.subscriptions).toMatchObject({
      growth: 11,
      after: 375,
    });
  });

  it('every payment counts, whatever its source, in order', () => {
    expect(result.settlement.payments.map((payment) => payment.amount)).toEqual(
      [150, -100, 300],
    );
    expect(result.state.stats.money).toBe(1850 + 750 + 350 - 200);
  });

  it('keeps the status and the outcome payment, and lists the other two as expired', () => {
    expect(result.state.activeEffects).toEqual([
      state.activeEffects[1],
      { ...state.activeEffects[2], weeksLeft: 2 },
    ]);
    expect(result.settlement.expiredEffects).toEqual([
      state.activeEffects[0],
      state.activeEffects[3],
    ]);
    expect(result.state.activeSponsor).toBeNull();
  });

  it('the effects of a held status work in every settlement and never expire', () => {
    let current: CareerState = {
      ...state,
      activeEffects: [state.activeEffects[1]!],
      activeSponsor: null,
    };

    for (let week = 14; week < 24; week++) {
      const settled = settleWeek({ ...current, week }, DEFAULT_SETTINGS);
      expect(settled.settlement.payments).toHaveLength(1);
      current = settled.state;
    }

    expect(current.activeEffects).toEqual([state.activeEffects[1]]);
  });

  it('a sponsor accepted in week 12 for 4 weeks counts in weeks 12 to 15', () => {
    let current: CareerState = {
      ...afterDuel,
      week: 12,
      activeEffects: [
        {
          effect: { kind: 'weeklyPayment', amount: 300 },
          weeksLeft: 4,
          source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
        },
      ],
      activeSponsor: { sponsorId: 'byk', name: 'Energetyk Byk', weeksLeft: 4 },
    };
    const left: (number | undefined)[] = [];

    for (let week = 12; week <= 15; week++) {
      const settled = settleWeek({ ...current, week }, DEFAULT_SETTINGS);
      expect(settled.settlement.payments).toHaveLength(1);
      current = settled.state;
      left.push(current.activeSponsor?.weeksLeft);
    }

    expect(left).toEqual([3, 2, 1, undefined]);
  });
});

describe('bankruptcy and the end of the career', () => {
  const hardStart: CareerState = {
    week: 1,
    stats: {
      money: 0,
      subscriptions: 10,
      odklejka: 50,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
    },
    activeEffects: [],
    statusIds: [],
    activeSponsor: null,
    endReason: null,
  };

  it('the hard start with living costs alone goes bankrupt in week 7', () => {
    let state = hardStart;
    const rows: [number, number][] = [];

    for (;;) {
      const settled = settleWeek(state, DEFAULT_SETTINGS);
      rows.push([settled.state.stats.subscriptions, settled.state.stats.money]);
      state = settled.state;
      if (state.endReason !== null) break;
      state = { ...state, week: state.week + 1 };
    }

    expect(rows).toEqual([
      [12, -176],
      [14, -348],
      [16, -516],
      [18, -680],
      [20, -840],
      [22, -996],
      [24, -1148],
    ]);
    expect(state.week).toBe(7);
    expect(state.endReason).toBe('bankruptcy');
  });

  it('money that ends exactly at the limit goes on', () => {
    const { state } = settleWeek(
      { ...hardStart, week: 3, stats: { ...hardStart.stats, money: -824 } },
      DEFAULT_SETTINGS,
    );

    expect(state.stats.money).toBe(-1000);
    expect(state.endReason).toBeNull();
  });

  it.each([
    [51, 1850, null],
    [52, 1850, 'completed'],
    [52, -2000, 'bankruptcy'],
  ] as const)('week %i with %i zl before ends as %s', (week, money, reason) => {
    const state = {
      ...withStats(afterDuel, { money }),
      week,
      activeEffects: [],
      activeSponsor: null,
    };

    expect(settleWeek(state, DEFAULT_SETTINGS).state.endReason).toBe(reason);
  });

  it('the length of the career is a setting', () => {
    const short = { ...DEFAULT_SETTINGS, careerLengthWeeks: 10 };

    expect(settleWeek({ ...afterDuel, week: 10 }, short).state.endReason).toBe(
      'completed',
    );
    expect(
      settleWeek({ ...afterDuel, week: 9 }, short).state.endReason,
    ).toBeNull();
  });

  it.each([
    ['an ended career', { ...afterDuel, endReason: 'endedByOutcome' }],
    ['week 0', { ...afterDuel, week: 0 }],
    ['week 53', { ...afterDuel, week: 53 }],
    ['a week that is not whole', { ...afterDuel, week: 2.5 }],
  ] as const)('refuses %s', (_name, state) => {
    expect(() => settleWeek(state, DEFAULT_SETTINGS)).toThrow(RangeError);
  });
});
