import {
  ADMIN_SETTINGS_LIMITS,
  DIE_SIDES,
  RESULT_TIERS,
  type ChoiceAveragesRequest,
  type ChoiceLevelAverages,
  type EquipmentSettings,
  type OutcomeEffect,
  type ResultTier,
  type SituationEditorLevelChances,
} from '@pss/shared';
import { resultTier, rollModifier, successChancePercent } from '../rules/index.js';
import { subscriptionChange } from '../simulation/player.js';

// The numbers of the situation editor (docs/21-admin-situations.md, "Chances and averages"),
// counted with the rules of the game as they are: `successChancePercent` and `resultTier` of the
// rules, `subscriptionChange` of the balance simulation. Nothing here is a copy of the dice.

/** The levels of the equipment: 1 to `maxLevel`. */
function levelsOf(equipment: Pick<EquipmentSettings, 'maxLevel'>): number[] {
  return Array.from({ length: equipment.maxLevel }, (_, index) => index + 1);
}

/** The success chance at every threshold from 1 to `maxThreshold`, for each level. */
export function chancesByLevel(
  equipment: Pick<EquipmentSettings, 'maxLevel' | 'rollModifiers'>,
): SituationEditorLevelChances[] {
  return levelsOf(equipment).map((level) => {
    const modifier = rollModifier(level, equipment);
    return {
      level,
      modifier,
      chancePercent: Array.from(
        { length: ADMIN_SETTINGS_LIMITS.maxThreshold },
        (_, index) => successChancePercent(index + 1, modifier),
      ),
    };
  });
}

/** The change of money an outcome makes: money effects and weekly payments over their weeks. */
export function moneyChange(effects: readonly OutcomeEffect[]): number {
  let total = 0;
  for (const effect of effects) {
    if (effect.kind === 'money') total += effect.amount;
    else if (effect.kind === 'weeklyPayment')
      total += effect.amount * effect.weeks;
  }
  return total;
}

/** A multiple of 0.05 without the error of the division (12.350000000000001 → 12.35). */
const tidy = (value: number): number => Math.round(value * 100) / 100;

/**
 * The averages of a rolled choice at each level, over the 20 faces of the die: `resultTier` sorts
 * the faces into the tiers, each average is the sum over the faces divided by 20. The cost is paid
 * whatever the result.
 */
export function averagesByLevel(
  draft: ChoiceAveragesRequest,
  equipment: Pick<EquipmentSettings, 'maxLevel' | 'rollModifiers'>,
): ChoiceLevelAverages[] {
  const subscriptionsOf = Object.fromEntries(
    RESULT_TIERS.map((tier) => [
      tier,
      subscriptionChange(draft.subscriptions, draft.outcomes[tier].effects),
    ]),
  ) as Record<ResultTier, number>;
  const moneyOf = Object.fromEntries(
    RESULT_TIERS.map((tier) => [
      tier,
      moneyChange(draft.outcomes[tier].effects) - draft.cost,
    ]),
  ) as Record<ResultTier, number>;

  return levelsOf(equipment).map((level) => {
    const modifier = rollModifier(level, equipment);
    let subscriptions = 0;
    let money = 0;
    for (let roll = 1; roll <= DIE_SIDES; roll++) {
      const tier = resultTier(roll, modifier, draft.threshold);
      subscriptions += subscriptionsOf[tier];
      money += moneyOf[tier];
    }
    return {
      level,
      subscriptions: tidy(subscriptions / DIE_SIDES),
      money: tidy(money / DIE_SIDES),
    };
  });
}
