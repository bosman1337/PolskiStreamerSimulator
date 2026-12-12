import type {
  CareerState,
  EquipmentItem,
  GameplaySettings,
  ShopUpgrade,
} from '@pss/shared';
import { rollModifier } from '../rules/index.js';

// The equipment shop between streams, docs/02-core-loop.md ("Money rules") and
// docs/03-stats-and-dice.md: one level of one item at a time, at a price that depends on the
// level bought and is the same for all four items. Buying needs the money and never takes money
// below 0. Pure: the state comes in, the new state comes out.

type EquipmentSettings = GameplaySettings['equipment'];

/** The upgrade of an item at `level` as the shop offers it; null at the maximum level. */
export function upgradeAt(
  level: number,
  money: number,
  equipment: EquipmentSettings,
): ShopUpgrade | null {
  const price = equipment.upgradePrices[level - 1];
  if (level >= equipment.maxLevel || price === undefined) return null;
  return {
    level: level + 1,
    rollModifier: rollModifier(level + 1, equipment),
    price,
    affordable: money >= price,
  };
}

/** Why an item cannot be bought now: it is at the maximum level, or the money is short. */
export type PurchaseProblem = 'maxLevel' | 'money';

export function purchaseProblem(
  state: CareerState,
  item: EquipmentItem,
  settings: GameplaySettings,
): PurchaseProblem | null {
  const upgrade = upgradeAt(
    state.stats.equipment[item],
    state.stats.money,
    settings.equipment,
  );
  if (upgrade === null) return 'maxLevel';
  return upgrade.affordable ? null : 'money';
}

/**
 * Buys the next level of an item. The caller has checked `purchaseProblem`; buying what cannot be
 * bought is a `RangeError`, a broken precondition and not a mistake of the player.
 */
export function buyUpgrade(
  state: CareerState,
  item: EquipmentItem,
  settings: GameplaySettings,
): CareerState {
  if (state.endReason !== null) {
    throw new RangeError(`the career has ended (${state.endReason})`);
  }
  const upgrade = upgradeAt(
    state.stats.equipment[item],
    state.stats.money,
    settings.equipment,
  );
  if (upgrade === null || !upgrade.affordable) {
    throw new RangeError(`the ${item} cannot be bought now`);
  }
  return {
    ...state,
    stats: {
      ...state.stats,
      money: state.stats.money - upgrade.price,
      equipment: { ...state.stats.equipment, [item]: upgrade.level },
    },
  };
}
