import {
  DIE_SIDES,
  EQUIPMENT_ITEMS,
  RESULT_TIERS,
  type CareerState,
  type Choice,
  type EquipmentItem,
  type GameplaySettings,
  type OutcomeEffect,
  type ResultTier,
  type Situation,
  type Sponsor,
} from '@pss/shared';
import {
  checkFacts,
  resultTier,
  subscriptionsPercentChange,
  type Random,
} from '../rules/index.js';

// The decisions of the simulated player: which choice to take, what to buy between streams and
// whether to accept a sponsor. The rules module decides everything else.

/**
 * How the simulated player picks a choice: the best average change of subscriptions (a player
 * who reads the chances), or any choice it can take, at random (a player who does not).
 */
export const CHOICE_RULES = ['bestAverage', 'random'] as const;
export type ChoiceRule = (typeof CHOICE_RULES)[number];

/** How the simulated player decides. */
export interface SimulatedPlayer {
  choice: ChoiceRule;
  /** Money it keeps when buying equipment, in zł: 0 buys whatever it can pay for. */
  reserve: number;
}

/**
 * The choices the player can take: free ones at any money, the others with the money for their
 * cost, all with their requirements met.
 */
export function availableChoices(
  situation: Situation,
  state: CareerState,
): Choice[] {
  const { money, odklejka } = state.stats;
  return situation.choices.filter(
    ({ cost, requirements }) =>
      (cost === 0 || cost <= money) &&
      (requirements.odklejka === null ||
        (requirements.odklejka.from <= odklejka &&
          odklejka <= requirements.odklejka.to)) &&
      (requirements.statusId === null ||
        state.statusIds.includes(requirements.statusId)),
  );
}

/** The change of subscriptions that effects make, applied in order as the rules apply them. */
export function subscriptionChange(
  subscriptions: number,
  effects: readonly OutcomeEffect[],
): number {
  let value = subscriptions;
  for (const effect of effects) {
    if (effect.kind === 'subscriptions') {
      value = Math.max(value + effect.amount, 0);
    } else if (effect.kind === 'subscriptionsPercent') {
      value = Math.max(
        value +
          subscriptionsPercentChange(value, effect.percent, effect.minimum),
        0,
      );
    }
  }
  return value - subscriptions;
}

/** The average change of subscriptions of a choice, over the faces of the die when it rolls. */
export function averageSubscriptionChange(
  choice: Choice,
  state: CareerState,
  settings: GameplaySettings,
): number {
  const { subscriptions } = state.stats;
  if (choice.kind === 'noRoll') {
    return subscriptionChange(subscriptions, choice.outcome.effects);
  }
  const { modifier, threshold } = checkFacts(
    choice,
    state.stats.equipment,
    settings.equipment,
  );
  const faces: Record<ResultTier, number> = {
    criticalFailure: 0,
    failure: 0,
    success: 0,
    criticalSuccess: 0,
  };
  for (let roll = 1; roll <= DIE_SIDES; roll++) {
    faces[resultTier(roll, modifier, threshold)] += 1;
  }
  const total = RESULT_TIERS.reduce(
    (sum, tier) =>
      sum +
      faces[tier] *
        subscriptionChange(subscriptions, choice.outcomes[tier].effects),
    0,
  );
  return total / DIE_SIDES;
}

/**
 * The choice the simulated player takes. With `bestAverage`, the first of the best ones, so no
 * draw; with `random`, one draw among the choices it can take.
 */
export function pickChoice(
  situation: Situation,
  state: CareerState,
  settings: GameplaySettings,
  rule: ChoiceRule,
  random: Random,
): Choice {
  const choices = availableChoices(situation, state);
  const [first, ...others] = choices;
  if (first === undefined) {
    // The situation editor makes every situation hold a free choice without requirements.
    throw new Error(`no choice of situation ${situation.id} can be taken`);
  }
  if (rule === 'random') {
    return choices[random.int(0, choices.length - 1)]!;
  }
  let best = first;
  let bestAverage = averageSubscriptionChange(first, state, settings);
  for (const choice of others) {
    const average = averageSubscriptionChange(choice, state, settings);
    if (average > bestAverage) {
      best = choice;
      bestAverage = average;
    }
  }
  return best;
}

/**
 * Buys equipment between streams: the cheapest missing level, again and again while the money
 * covers it and leaves at least `reserve`. Every item costs the same for the same level, so the
 * cheapest is the lowest item, the first of EQUIPMENT_ITEMS on a tie. The money never drops
 * below 0 here.
 */
export function buyEquipment(
  state: CareerState,
  settings: GameplaySettings,
  reserve: number,
): CareerState {
  let current = state;
  for (;;) {
    const { equipment, money } = current.stats;
    const item = lowestItem(equipment, settings.equipment.maxLevel);
    if (item === null) return current;
    const level = equipment[item];
    const price = settings.equipment.upgradePrices[level - 1];
    if (price === undefined) {
      throw new RangeError(`the settings have no price for level ${level + 1}`);
    }
    if (money - price < Math.max(reserve, 0)) return current;
    current = {
      ...current,
      stats: {
        ...current.stats,
        money: money - price,
        equipment: { ...equipment, [item]: level + 1 },
      },
    };
  }
}

/**
 * Whether the simulated player accepts a sponsor's offer: always, unless its terms end the
 * career or their money takes it below the bankruptcy limit at once.
 */
export function acceptsSponsor(
  sponsor: Sponsor,
  state: CareerState,
  settings: Pick<GameplaySettings, 'bankruptcyLimit'>,
): boolean {
  let money = state.stats.money;
  for (const effect of sponsor.effects) {
    if (effect.kind === 'endCareer') return false;
    if (effect.kind === 'money') money += effect.amount;
  }
  return money >= settings.bankruptcyLimit;
}

function lowestItem(
  equipment: CareerState['stats']['equipment'],
  maxLevel: number,
): EquipmentItem | null {
  let lowest: EquipmentItem | null = null;
  for (const item of EQUIPMENT_ITEMS) {
    if (
      equipment[item] < maxLevel &&
      (lowest === null || equipment[item] < equipment[lowest])
    ) {
      lowest = item;
    }
  }
  return lowest;
}
