import type { CheckFacts, EquipmentLevels } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import {
  checkFacts,
  resultTier,
  rollCheck,
  rollModifier,
  successChancePercent,
} from './check.js';

const EQUIPMENT = DEFAULT_SETTINGS.equipment;

describe('successChancePercent (docs/rules/rul-1-check.md)', () => {
  it.each([
    // threshold, modifier, chance, source
    [8, 0, 65, '03 difficulty table, Easy'],
    [8, 4, 85, '03'],
    [12, 0, 45, '03, Medium'],
    [12, 4, 65, '03'],
    [16, 0, 25, '03, Hard'],
    [16, 4, 45, '03'],
    [19, 0, 10, '03, Very hard'],
    [19, 4, 30, '03'],
    [16, 3, 40, 'mockup: "Próg 16, Szansa 40%"'],
    [2, 0, 95, 'upper limit'],
    [1, 0, 95, 'upper limit'],
    [-10, 4, 95, 'upper limit, a threshold below 1'],
    [20, 0, 5, 'lower limit'],
    [25, 4, 5, 'lower limit'],
    [10, -1, 50, 'negative modifier'],
  ])('threshold %i at %i is %i%% (%s)', (threshold, modifier, chance) => {
    expect(successChancePercent(threshold, modifier)).toBe(chance);
  });

  it('threshold 12 at levels 1 to 5 gives 45, 50, 55, 60, 65: the editor (SIT-2)', () => {
    const chances = [1, 2, 3, 4, 5].map((level) =>
      successChancePercent(12, rollModifier(level, EQUIPMENT)),
    );

    expect(chances).toEqual([45, 50, 55, 60, 65]);
  });

  it('agrees with resultTier on every face', () => {
    for (const threshold of [-3, 1, 8, 12, 16, 19, 20, 25]) {
      for (const modifier of [-2, 0, 1, 2, 3, 4]) {
        const winning = Array.from({ length: 20 }, (_, face) =>
          resultTier(face + 1, modifier, threshold),
        ).filter((tier) => tier === 'success' || tier === 'criticalSuccess');

        expect(successChancePercent(threshold, modifier)).toBe(
          winning.length * 5,
        );
      }
    }
  });
});

describe('resultTier', () => {
  it.each([
    [1, 4, 5, 'criticalFailure'],
    [1, 0, 1, 'criticalFailure'],
    [20, 0, 25, 'criticalSuccess'],
    [20, 4, 8, 'criticalSuccess'],
    [12, 0, 12, 'success'],
    [11, 0, 12, 'failure'],
    [2, 0, 2, 'success'],
    [19, 0, 20, 'failure'],
    [15, 3, 16, 'success'],
    [12, 3, 16, 'failure'],
  ] as const)(
    'roll %i, modifier %i, threshold %i: %s',
    (roll, modifier, threshold, tier) => {
      expect(resultTier(roll, modifier, threshold)).toBe(tier);
    },
  );

  it.each([0, 21, -3, 7.5, Number.NaN])('rejects the roll %s', (roll) => {
    expect(() => resultTier(roll, 0, 10)).toThrow(RangeError);
  });
});

describe('rollModifier with the default equipment', () => {
  it('is 0 to +4 for levels 1 to 5 (docs/03 equipment table)', () => {
    expect(
      [1, 2, 3, 4, 5].map((level) => rollModifier(level, EQUIPMENT)),
    ).toEqual([0, 1, 2, 3, 4]);
  });

  it('reads the settings, not a formula', () => {
    expect(rollModifier(3, { maxLevel: 3, rollModifiers: [0, 2, 5] })).toBe(5);
    expect(rollModifier(1, { maxLevel: 2, rollModifiers: [-1, 0] })).toBe(-1);
  });

  it.each([0, 6, 2.5, -1])('rejects the level %s', (level) => {
    expect(() => rollModifier(level, EQUIPMENT)).toThrow(RangeError);
  });

  it('rejects settings with a shorter list than the maximum level', () => {
    expect(() =>
      rollModifier(3, { maxLevel: 5, rollModifiers: [0, 1] }),
    ).toThrow(/no roll modifier/);
  });
});

describe('checkFacts and rollCheck: the duel of the mockups', () => {
  // A gaming choice with threshold 16, the computer at level 4.
  const levels: EquipmentLevels = {
    microphone: 2,
    camera: 1,
    computer: 4,
    monitor: 1,
  };
  const facts = checkFacts(
    { situationType: 'gaming', threshold: 16 },
    levels,
    EQUIPMENT,
  );

  it('shows the item, the modifier and the chance before the choice', () => {
    expect(facts).toEqual({
      situationType: 'gaming',
      item: 'computer',
      threshold: 16,
      modifier: 3,
      chancePercent: 40,
    });
  });

  it('takes the item from the situation type', () => {
    const itemOf = (situationType: CheckFacts['situationType']) =>
      checkFacts({ situationType, threshold: 12 }, levels, EQUIPMENT);

    expect(itemOf('talking')).toMatchObject({
      item: 'microphone',
      modifier: 1,
      chancePercent: 50,
    });
    expect(itemOf('appearance')).toMatchObject({
      item: 'camera',
      modifier: 0,
      chancePercent: 45,
    });
    expect(itemOf('chatHandling')).toMatchObject({
      item: 'monitor',
      modifier: 0,
      chancePercent: 45,
    });
  });

  it('rolls "15 na kości + 3 za komputer = 18, próg 16"', () => {
    const random = scriptedRandom(15);

    expect(rollCheck(facts, random)).toEqual({
      situationType: 'gaming',
      item: 'computer',
      threshold: 16,
      modifier: 3,
      roll: 15,
      total: 18,
      tier: 'success',
    });
    random.assertDone();
  });

  it.each([
    [1, 4, 'criticalFailure'],
    [12, 15, 'failure'],
    [13, 16, 'success'],
    [20, 23, 'criticalSuccess'],
  ] as const)('script [%i] gives total %i: %s', (roll, total, tier) => {
    expect(rollCheck(facts, scriptedRandom(roll))).toMatchObject({
      roll,
      total,
      tier,
    });
  });

  it('draws exactly once, from 1 to 20', () => {
    const random = scriptedRandom(10);

    rollCheck(facts, random);

    expect(random.calls).toEqual([[1, 20]]);
  });

  it('uses the modifier of the facts as given', () => {
    const shown = { ...facts, modifier: 0 };

    expect(rollCheck(shown, scriptedRandom(15))).toMatchObject({
      modifier: 0,
      total: 15,
      tier: 'failure',
    });
  });

  it('rejects a source that returns a face outside 1 to 20', () => {
    expect(() => rollCheck(facts, { int: () => 21 })).toThrow(RangeError);
    expect(() => rollCheck(facts, { int: () => 0 })).toThrow(RangeError);
  });
});
