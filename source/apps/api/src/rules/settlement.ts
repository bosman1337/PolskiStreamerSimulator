import {
  MONEY_MAX,
  MONEY_MIN,
  SUBSCRIPTIONS_MAX,
  type ActiveEffect,
  type CareerState,
  type GameplaySettings,
  type PaymentLine,
  type SubscriptionGrowth,
  type WeeklySettlement,
} from '@pss/shared';
import { checkBankruptcy } from './effects.js';

// The weekly settlement of docs/rules/rul-3-settlement.md, in the order of docs/02-core-loop.md:
//   1. subscriptions grow,
//   2. income is added: the subscriptions after the growth x the income per subscription, plus
//      every weekly payment,
//   3. living costs are subtracted,
//   4. weekly effects lose a week and the expired ones are removed;
// then the end checks: bankruptcy first, then the end of the last week.

/**
 * Rounds the growth, held as a number of ten-thousandths, to a whole number: half up (2.5
 * becomes 3). It is the one place of the decision, so changing the rounding changes one line.
 */
function roundGrowth(tenThousandths: number): number {
  return tenThousandths <= 0 ? 0 : Math.floor((tenThousandths + 5000) / 10000);
}

/**
 * The subscription growth of one settlement:
 *   base growth = subscriptions x the base percentage, at least the minimum;
 *   growth = base growth x (100% + the sum of the growth effects), rounded half up, never
 *   below 0, and cut so that the subscriptions stop at SUBSCRIPTIONS_MAX (rul-2, rule 3): the
 *   growth is what was added.
 * It is computed with whole numbers: N = max(subscriptions x percentage, minimum x 100) x
 * (100 + sum), and the growth is N / 10 000 rounded. `baseGrowth` is only shown on screen and
 * may be a fraction (7.28 at 364 subscriptions).
 */
export function subscriptionGrowth(
  subscriptions: number,
  activeEffects: readonly ActiveEffect[],
  settings: GameplaySettings,
): SubscriptionGrowth {
  const effectsPercent = activeEffects.reduce(
    (sum, active) =>
      active.effect.kind === 'growth' ? sum + active.effect.percent : sum,
    0,
  );
  const base = Math.max(
    subscriptions * settings.baseGrowthPercent,
    settings.baseGrowthMinimum * 100,
  );
  const growth = Math.min(
    roundGrowth(base * (100 + effectsPercent)),
    Math.max(SUBSCRIPTIONS_MAX - subscriptions, 0),
  );
  return {
    before: subscriptions,
    basePercent: settings.baseGrowthPercent,
    baseGrowth: base / 100,
    effectsPercent,
    growth,
    after: subscriptions + growth,
  };
}

/**
 * Settles the current week of the career. The week number is not changed: the next week starts
 * when the player starts it, between streams (CAR-4). Makes no draw.
 */
export function settleWeek(
  state: CareerState,
  settings: GameplaySettings,
): { state: CareerState; settlement: WeeklySettlement } {
  if (state.endReason !== null) {
    throw new RangeError(`the career has ended (${state.endReason})`);
  }
  if (
    !Number.isInteger(state.week) ||
    state.week < 1 ||
    state.week > settings.careerLengthWeeks
  ) {
    throw new RangeError(
      `week ${state.week} is outside 1..${settings.careerLengthWeeks}`,
    );
  }

  const subscriptions = subscriptionGrowth(
    state.stats.subscriptions,
    state.activeEffects,
    settings,
  );
  const subscriptionIncome =
    subscriptions.after * settings.incomePerSubscription;
  const payments: PaymentLine[] = state.activeEffects.flatMap((active) =>
    active.effect.kind === 'weeklyPayment'
      ? [{ source: active.source, amount: active.effect.amount }]
      : [],
  );
  const moneyBefore = state.stats.money;
  // The sum is cut once, to the limits of money, not line by line (rul-3, rule 7).
  const moneyAfter = Math.min(
    Math.max(
      moneyBefore +
        subscriptionIncome +
        payments.reduce((sum, payment) => sum + payment.amount, 0) -
        settings.livingCosts,
      MONEY_MIN,
    ),
    MONEY_MAX,
  );

  const expiredEffects: ActiveEffect[] = [];
  const activeEffects: ActiveEffect[] = [];
  for (const active of state.activeEffects) {
    if (active.weeksLeft === null) {
      activeEffects.push(active);
    } else if (active.weeksLeft === 1) {
      expiredEffects.push(active);
    } else {
      activeEffects.push({ ...active, weeksLeft: active.weeksLeft - 1 });
    }
  }
  const sponsor = state.activeSponsor;
  const activeSponsor =
    sponsor === null || sponsor.weeksLeft === 1
      ? null
      : { ...sponsor, weeksLeft: sponsor.weeksLeft - 1 };

  const checked = checkBankruptcy(
    {
      ...state,
      stats: {
        ...state.stats,
        subscriptions: subscriptions.after,
        money: moneyAfter,
      },
      activeEffects,
      activeSponsor,
    },
    settings,
  );
  return {
    state:
      checked.endReason === null && state.week === settings.careerLengthWeeks
        ? { ...checked, endReason: 'completed' }
        : checked,
    settlement: {
      week: state.week,
      subscriptions,
      incomePerSubscription: settings.incomePerSubscription,
      subscriptionIncome,
      payments,
      livingCosts: settings.livingCosts,
      money: { before: moneyBefore, after: moneyAfter },
      expiredEffects,
    },
  };
}
