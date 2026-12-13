import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  CRITICAL_FAILURE_ROLL,
  CRITICAL_SUCCESS_ROLL,
  DIE_SIDES,
  EQUIPMENT_FOR_SITUATION_TYPE,
  EQUIPMENT_ITEMS,
  GENDERS,
  ODKLEJKA_MAX,
  ODKLEJKA_MIN,
  MONEY_MAX,
  MONEY_MIN,
  SUBSCRIPTIONS_MAX,
  RESULT_TIERS,
  SITUATION_TYPES,
} from './index.js';
import type { EquipmentItem, ResultTier, SituationType } from './index.js';

describe('rules that are not settings', () => {
  it('rolls one d20, with criticals on a natural 1 and a natural 20', () => {
    expect(DIE_SIDES).toBe(20);
    expect(CRITICAL_FAILURE_ROLL).toBe(1);
    expect(CRITICAL_SUCCESS_ROLL).toBe(DIE_SIDES);
  });

  it('keeps odklejka on a scale of 0 to 100', () => {
    expect([ODKLEJKA_MIN, ODKLEJKA_MAX]).toEqual([0, 100]);
  });

  it('keeps subscriptions and money within the database int4', () => {
    expect(SUBSCRIPTIONS_MAX).toBe(10_000_000);
    expect([MONEY_MIN, MONEY_MAX]).toEqual([-100_000_000, 100_000_000]);
    for (const limit of [SUBSCRIPTIONS_MAX, MONEY_MIN, MONEY_MAX]) {
      expect(Math.abs(limit)).toBeLessThan(2 ** 31);
    }
  });

  it('has four result tiers, from the worst to the best', () => {
    expect(RESULT_TIERS).toEqual([
      'criticalFailure',
      'failure',
      'success',
      'criticalSuccess',
    ]);
    expectTypeOf<ResultTier>().toEqualTypeOf<
      'criticalFailure' | 'failure' | 'success' | 'criticalSuccess'
    >();
  });

  it('modifies each situation type with an equipment item of its own', () => {
    expect(Object.keys(EQUIPMENT_FOR_SITUATION_TYPE)).toEqual([
      ...SITUATION_TYPES,
    ]);
    expect(new Set(Object.values(EQUIPMENT_FOR_SITUATION_TYPE))).toEqual(
      new Set(EQUIPMENT_ITEMS),
    );
    expectTypeOf<SituationType>().toEqualTypeOf<
      'talking' | 'appearance' | 'gaming' | 'chatHandling'
    >();
    expectTypeOf<EquipmentItem>().toEqualTypeOf<
      'microphone' | 'camera' | 'computer' | 'monitor'
    >();
  });

  it('writes texts for two genders', () => {
    expect(GENDERS).toEqual(['male', 'female']);
  });
});
