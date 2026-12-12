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
  type SituationType,
} from '@pss/shared';
import type { RandomInt } from './random.js';

// The check procedure of docs/03-stats-and-dice.md:
//   1. roll one d20;
//   2. a natural 1 is a critical failure and a natural 20 a critical success, whatever
//      the modifier;
//   3. otherwise roll + modifier at or above the threshold is a success, below it a failure.

/** One d20 from the injected source. */
export function rollD20(random: RandomInt): number {
  const roll = random(1, DIE_SIDES);
  assertRoll(roll);
  return roll;
}

/** The result tier of a roll. */
export function checkTier(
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
 * Chance of a success or a critical success in whole percent: the natural 20 always counts,
 * the natural 1 never does, and each of the rolls 2 to 19 counts when roll + modifier reaches
 * the threshold. Every roll is 5%, so it goes from 5 to 95. At threshold 12 it is 45% with
 * +0 and 65% with +4 (the table of docs/03-stats-and-dice.md).
 */
export function successChancePercent(
  threshold: number,
  modifier: number,
): number {
  let winning = 1; // the natural 20
  for (
    let roll = CRITICAL_FAILURE_ROLL + 1;
    roll < CRITICAL_SUCCESS_ROLL;
    roll++
  ) {
    if (roll + modifier >= threshold) winning += 1;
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
  situationType: SituationType,
  threshold: number,
  levels: EquipmentLevels,
  equipment: Pick<EquipmentSettings, 'maxLevel' | 'rollModifiers'>,
): CheckFacts {
  const item = EQUIPMENT_FOR_SITUATION_TYPE[situationType];
  const modifier = rollModifier(levels[item], equipment);
  return {
    situationType,
    item,
    threshold,
    modifier,
    chancePercent: successChancePercent(threshold, modifier),
  };
}

/** Rolls the d20 and decides the tier for a rolled choice. */
export function performCheck(
  situationType: SituationType,
  threshold: number,
  levels: EquipmentLevels,
  equipment: Pick<EquipmentSettings, 'maxLevel' | 'rollModifiers'>,
  random: RandomInt,
): CheckResult {
  const { item, modifier } = checkFacts(
    situationType,
    threshold,
    levels,
    equipment,
  );
  const roll = rollD20(random);
  return {
    situationType,
    item,
    threshold,
    modifier,
    roll,
    total: roll + modifier,
    tier: checkTier(roll, modifier, threshold),
  };
}

function assertRoll(roll: number): void {
  if (!Number.isInteger(roll) || roll < 1 || roll > DIE_SIDES) {
    throw new RangeError(`a d20 roll is 1..${DIE_SIDES}, not ${roll}`);
  }
}
