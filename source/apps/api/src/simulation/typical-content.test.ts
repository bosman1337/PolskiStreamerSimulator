import { describe, expect, it } from 'vitest';
import {
  TYPICAL_DIFFICULTIES,
  typicalChoice,
  typicalSituations,
} from './typical-content.js';

const percent = (percent: number, minimum: number | null) => ({
  kind: 'subscriptionsPercent',
  percent,
  minimum,
});

describe('TYPICAL_DIFFICULTIES', () => {
  it('has the four thresholds of docs/03', () => {
    expect(TYPICAL_DIFFICULTIES.map(({ threshold }) => threshold)).toEqual([
      8, 12, 16, 19,
    ]);
  });
});

describe('typicalChoice', () => {
  const medium = TYPICAL_DIFFICULTIES[1]!;

  it('gives each result tier the typical effects of its difficulty', () => {
    const choice = typicalChoice('c', 'talking', medium, {
      moneyPenalties: false,
    });
    expect(choice).toMatchObject({
      kind: 'rolled',
      situationType: 'talking',
      threshold: 12,
      cost: 0,
      requirements: { odklejka: null, statusId: null },
    });
    expect(choice.outcomes.criticalSuccess.effects).toEqual([
      percent(20, 25),
    ]);
    expect(choice.outcomes.success.effects).toEqual([percent(8, 10)]);
    expect(choice.outcomes.failure.effects).toEqual([percent(-5, null)]);
    expect(choice.outcomes.criticalFailure.effects).toEqual([
      percent(-15, null),
    ]);
  });

  it.each([
    ['hard', 2],
    ['very hard', 3],
  ])(
    'adds the money penalties to the failures of a %s choice when asked',
    (_name, index) => {
      const difficulty = TYPICAL_DIFFICULTIES[index]!;
      const choice = typicalChoice('c', 'gaming', difficulty, {
        moneyPenalties: true,
      });
      expect(choice.outcomes.failure.effects).toEqual([
        percent(-5, null),
        { kind: 'money', amount: -100 },
      ]);
      expect(choice.outcomes.criticalFailure.effects).toEqual([
        percent(-15, null),
        { kind: 'money', amount: -300 },
      ]);
      expect(choice.outcomes.success.effects).toEqual([
        percent(difficulty.success.percent, difficulty.success.minimum),
      ]);
    },
  );

  it.each([
    ['easy', 0],
    ['medium', 1],
  ])('keeps money penalties out of a %s choice', (_name, index) => {
    const choice = typicalChoice('c', 'gaming', TYPICAL_DIFFICULTIES[index]!, {
      moneyPenalties: true,
    });
    expect(choice.outcomes.failure.effects).toEqual([percent(-5, null)]);
    expect(choice.outcomes.criticalFailure.effects).toEqual([
      percent(-15, null),
    ]);
  });
});

describe('typicalSituations', () => {
  const situations = typicalSituations({ moneyPenalties: false });

  it('holds one situation for every pair of choice types and difficulties', () => {
    expect(situations).toHaveLength(256);
    expect(new Set(situations.map(({ id }) => id)).size).toBe(256);
    expect(
      new Set(situations.flatMap(({ choices }) => choices.map(({ id }) => id)))
        .size,
    ).toBe(512);
  });

  it('can draw every situation in any week and at any odklejka', () => {
    for (const situation of situations) {
      expect(situation).toMatchObject({
        enabled: true,
        odklejka: { from: 0, to: 100 },
        weeks: null,
        requiredStatusId: null,
        priority: false,
      });
      expect(situation.choices).toHaveLength(2);
    }
  });
});
