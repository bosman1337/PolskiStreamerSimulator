import {
  CRITICAL_FAILURE_ROLL,
  CRITICAL_SUCCESS_ROLL,
  DIE_SIDES,
  EQUIPMENT_FOR_SITUATION_TYPE,
  type CheckFacts,
  type CheckResult,
  type EquipmentLevels,
  type EquipmentSettings,
  type ResultTier,
  type RolledChoice,
} from '@pss/shared';
import type { Random } from './random.js';

// The check procedure of docs/03-stats-and-dice.md:
//   1. roll one d20;
//   2. a natural 1 is a critical failure and a natural 20 a critical success, whatever
//      the modifier;
//   3. otherwise roll + modifier at or above the threshold is a success, below it a failure.

/** The tier of a natural roll (rule 3). */
export function resultTier(
  roll: number,
  modifier: number,
  threshold: number,
): ResultTier {
  assertRoll(roll);
  if (roll === CRITICAL_FAILURE_ROLL) return 'criticalFailure';
  if (roll === CRITICAL_SUCCESS_ROLL) return 'criticalSuccess';
  return roll + modifier >= threshold ? 'success' : 'failure';
}

/**
 * The success chance in whole percent: the share of the 20 faces for which `resultTier` gives a
 * success or a critical success, counted through `resultTier` so the chance and the roll never
 * disagree. It moves in steps of 5, from 5 (the natural 20 always succeeds) to 95 (the natural 1
 * always fails). At threshold 12 it is 45% with +0 and 65% with +4 (docs/03-stats-and-dice.md).
 */
export function successChancePercent(
  threshold: number,
  modifier: number,
): number {
  let winning = 0;
  for (let roll = 1; roll <= DIE_SIDES; roll++) {
    const tier = resultTier(roll, modifier, threshold);
    if (tier === 'success' || tier === 'criticalSuccess') winning += 1;
  }
  return (winning * 100) / DIE_SIDES;
}

/** The roll modifier of an equipment item at a level: `rollModifiers[level - 1]`. */
export function rollModifier(
  level: number,
  equipment: Pick<EquipmentSettings, 'maxLevel' | 'rollModifiers'>,
): number {
  if (!Number.isInteger(level) || level < 1 || level > equipment.maxLevel) {
    throw new RangeError(
      `equipment level ${level} is outside 1..${equipment.maxLevel}`,
    );
  }
  const modifier = equipment.rollModifiers[level - 1];
  if (modifier === undefined) {
    throw new RangeError(
      `the settings have no roll modifier for level ${level}`,
    );
  }
  return modifier;
}

/** What the player sees about a rolled choice before taking it. */
export function checkFacts(
  choice: Pick<RolledChoice, 'situationType' | 'threshold'>,
  levels: EquipmentLevels,
  equipment: Pick<EquipmentSettings, 'maxLevel' | 'rollModifiers'>,
): CheckFacts {
  const item = EQUIPMENT_FOR_SITUATION_TYPE[choice.situationType];
  const modifier = rollModifier(levels[item], equipment);
  return {
    situationType: choice.situationType,
    item,
    threshold: choice.threshold,
    modifier,
    chancePercent: successChancePercent(choice.threshold, modifier),
  };
}

/**
 * Rolls the check of a choice with the facts the player saw: one draw, `random.int(1, 20)`.
 * The modifier is taken from `facts` as given: equipment changes only between streams, never
 * between seeing a choice and taking it.
 */
export function rollCheck(facts: CheckFacts, random: Random): CheckResult {
  const roll = random.int(1, DIE_SIDES);
  const tier = resultTier(roll, facts.modifier, facts.threshold);
  return {
    situationType: facts.situationType,
    item: facts.item,
    threshold: facts.threshold,
    modifier: facts.modifier,
    roll,
    total: roll + facts.modifier,
    tier,
  };
}

function assertRoll(roll: number): void {
  if (!Number.isInteger(roll) || roll < 1 || roll > DIE_SIDES) {
    throw new RangeError(`a d20 roll is 1..${DIE_SIDES}, not ${roll}`);
  }
}
