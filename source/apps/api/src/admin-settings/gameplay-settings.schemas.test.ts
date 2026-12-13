import {
  type GameplaySettings,
  MONEY_MAX,
  MONEY_MIN,
  type StartingPoint,
  SUBSCRIPTIONS_MAX,
} from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { ValidationException } from '../errors/api-error.js';
import {
  gameplaySettingsInput,
  saveGameplaySettingsPipe,
} from './gameplay-settings.schemas.js';

/** The paths of the problems, as the 400 lists them; none when the settings pass. */
function problemsOf(settings: unknown): string[] {
  const result = gameplaySettingsInput.safeParse(settings);
  if (result.success) return [];
  return result.error.issues.map((issue) => issue.path.join('.'));
}

/** The defaults with a change of each starting point (hard, normal, easy). */
function withPoints(
  change: (index: number) => Partial<StartingPoint>,
): GameplaySettings {
  return {
    ...DEFAULT_SETTINGS,
    startingPoints: DEFAULT_SETTINGS.startingPoints.map((point, index) => ({
      ...point,
      ...change(index),
    })),
  };
}

/** The defaults with a change of the first starting point (hard, 0 zł). */
const withFirstPoint = (change: Partial<StartingPoint>) =>
  withPoints((index) => (index === 0 ? change : {}));

const withWeights = (weights: Partial<GameplaySettings['scoreWeights']>) => ({
  ...DEFAULT_SETTINGS,
  scoreWeights: { ...DEFAULT_SETTINGS.scoreWeights, ...weights },
});

const withEquipment = (equipment: Partial<GameplaySettings['equipment']>) => ({
  ...DEFAULT_SETTINGS,
  equipment: { ...DEFAULT_SETTINGS.equipment, ...equipment },
});

describe('a version of the gameplay settings', () => {
  it('lets the settings of versions 1 and 2 pass', () => {
    expect(problemsOf(DEFAULT_SETTINGS)).toEqual([]);
    expect(problemsOf({ ...DEFAULT_SETTINGS, livingCosts: 130 })).toEqual([]);
  });

  it('trims a name and puts it into NFC', () => {
    const settings = withFirstPoint({ name: '  Laptop u rodziców ' });

    const parsed = gameplaySettingsInput.parse(settings);

    expect(parsed.startingPoints[0]?.name).toBe('Laptop u rodziców');
  });

  it.each([
    ['careerLengthWeeks', 0],
    ['careerLengthWeeks', 521],
    ['careerLengthWeeks', 52.5],
    ['extraSituationChancePercent', 101],
    ['incomePerSubscription', -1],
    ['livingCosts', MONEY_MAX + 1],
    ['baseGrowthPercent', 101],
    ['baseGrowthMinimum', SUBSCRIPTIONS_MAX + 1],
    ['startingOdklejka', 101],
    ['sponsorChancePercent', -1],
    ['sponsorIntervalWeeks', 0],
    ['sponsorDurationWeeks', 521],
    ['statusOfferRetryWeeks', 0],
  ])('refuses %s at %s', (field, value) => {
    expect(problemsOf({ ...DEFAULT_SETTINGS, [field]: value })).toEqual([
      field,
    ]);
  });

  it('refuses a field that is missing, of another type or unknown, at any level', () => {
    const missing: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    delete missing.livingCosts;
    const [first, ...others] = DEFAULT_SETTINGS.startingPoints;
    const { equipment, scoreWeights } = DEFAULT_SETTINGS;
    for (const settings of [
      missing,
      { ...DEFAULT_SETTINGS, livingCosts: '200' },
      { ...DEFAULT_SETTINGS, bonus: 1 },
      { ...DEFAULT_SETTINGS, scoreWeights: { ...scoreWeights, bonus: 1 } },
      { ...DEFAULT_SETTINGS, equipment: { ...equipment, bonus: 1 } },
      {
        ...DEFAULT_SETTINGS,
        startingPoints: [{ ...first, bonus: 1 }, ...others],
      },
    ]) {
      expect(problemsOf(settings)).not.toEqual([]);
    }
  });
});

describe('the bankruptcy limit (RUL-2 rule 3)', () => {
  it.each([-1000, 0, MONEY_MIN + 1])('takes %d', (bankruptcyLimit) => {
    expect(problemsOf({ ...DEFAULT_SETTINGS, bankruptcyLimit })).toEqual([]);
  });

  // At or below MONEY_MIN; above the 0 zł of the hard start; above MONEY_MAX.
  it.each([MONEY_MIN, MONEY_MIN - 1, 1, 100, 1500, MONEY_MAX + 1])(
    'refuses %d',
    (limit) => {
      const problems = problemsOf({
        ...DEFAULT_SETTINGS,
        bankruptcyLimit: limit,
      });

      expect([...new Set(problems)]).toEqual(['bankruptcyLimit']);
    },
  );

  it('follows the starting point with the least money', () => {
    const poorer = withFirstPoint({ money: -5000 });

    expect(problemsOf(poorer)).toEqual(['bankruptcyLimit']);
    expect(problemsOf({ ...poorer, bankruptcyLimit: -5000 })).toEqual([]);
  });

  it('needs the money of every starting point above MONEY_MIN, or no limit fits', () => {
    const lowest = withFirstPoint({ money: MONEY_MIN + 1 });
    const atMin = withFirstPoint({ money: MONEY_MIN });

    expect(problemsOf({ ...lowest, bankruptcyLimit: MONEY_MIN + 1 })).toEqual(
      [],
    );
    expect(problemsOf(atMin)).toContain('startingPoints.0.money');
  });
});

describe('the highest possible score (RUL-6)', () => {
  it('takes weights while the total at ×2 fits int4', () => {
    // 97 × 10 000 000 + 100 013 200 = 1 070 013 200, ×2 = 2 140 026 400.
    expect(problemsOf(withWeights({ subscription: 97 }))).toEqual([]);
    expect(problemsOf(withWeights({ subscription: 98 }))).toEqual([
      'scoreWeights',
    ]);
  });

  it('takes the largest multiplier of all the starting points', () => {
    const settings = withPoints((index) =>
      index === 2 ? { scoreMultiplierPercent: 1000 } : {},
    );
    const at = (subscription: number) => ({
      ...settings,
      scoreWeights: { ...settings.scoreWeights, subscription },
    });

    // 11 × 10 000 000 + 100 013 200 = 210 013 200, ×10 = 2 100 132 000.
    expect(problemsOf(at(11))).toEqual([]);
    expect(problemsOf(at(12))).toEqual(['scoreWeights']);
  });

  it('refuses a sum that does not fit, whatever the multiplier', () => {
    const halved = withPoints(() => ({ scoreMultiplierPercent: 50 }));
    const settings = {
      ...halved,
      scoreWeights: { ...halved.scoreWeights, subscription: 220 },
    };

    expect(problemsOf(settings)).toEqual(['scoreWeights']);
  });

  it('refuses a negative weight', () => {
    expect(problemsOf(withWeights({ money: -1 }))).toEqual([
      'scoreWeights.money',
    ]);
  });
});

describe('the equipment', () => {
  it('needs one price per level above the first and one modifier per level', () => {
    expect(problemsOf(withEquipment({ maxLevel: 4 }))).toEqual([
      'equipment.upgradePrices',
      'equipment.rollModifiers',
    ]);
    expect(
      problemsOf(
        withEquipment({
          maxLevel: 4,
          upgradePrices: [1, 2, 3],
          rollModifiers: [0, 1, 2, 3],
        }),
      ),
    ).toEqual([]);
  });

  it('refuses a level of a starting point above the highest level', () => {
    const settings = withEquipment({
      maxLevel: 1,
      upgradePrices: [],
      rollModifiers: [0],
    });

    // The easy start begins at level 2.
    expect(problemsOf(settings)).toEqual([
      'startingPoints.2.equipment.microphone',
      'startingPoints.2.equipment.camera',
      'startingPoints.2.equipment.computer',
      'startingPoints.2.equipment.monitor',
    ]);
  });

  it('keeps every number inside its bounds', () => {
    expect(problemsOf(withEquipment({ maxLevel: 6 }))).toContain(
      'equipment.maxLevel',
    );
    expect(
      problemsOf(withEquipment({ rollModifiers: [0, 1, 2, 3, 21] })),
    ).toEqual(['equipment.rollModifiers.4']);
    expect(
      problemsOf(withEquipment({ upgradePrices: [500, 1500, 4000, -1] })),
    ).toEqual(['equipment.upgradePrices.3']);
  });
});

describe('the highest equipment level', () => {
  it('is 5: a sixth level is refused for the highest level, the prices, the modifiers and a start', () => {
    const six = withEquipment({
      maxLevel: 6,
      upgradePrices: [500, 1500, 4000, 10000, 20000],
      rollModifiers: [0, 1, 2, 3, 4, 5],
    });

    expect(problemsOf(six)).toEqual([
      'equipment.maxLevel',
      'equipment.rollModifiers',
    ]);
    // The level is out of its bounds, and above the highest level as well: one path, twice.
    expect(
      new Set(
        problemsOf(
          withPoints((index) =>
            index === 2
              ? {
                  equipment: {
                    microphone: 6,
                    camera: 1,
                    computer: 1,
                    monitor: 1,
                  },
                }
              : {},
          ),
        ),
      ),
    ).toEqual(new Set(['startingPoints.2.equipment.microphone']));
  });

  it('lets the highest level 5 pass, with a start at level 5 on every item', () => {
    const five = withPoints(() => ({
      equipment: { microphone: 5, camera: 5, computer: 5, monitor: 5 },
    }));

    expect(problemsOf(five)).toEqual([]);
  });
});

describe('the starting points', () => {
  it('refuses an id or a name another starting point has', () => {
    expect(
      problemsOf(withPoints((index) => (index === 1 ? { id: 'hard' } : {}))),
    ).toEqual(['startingPoints.1.id']);
    // The same name in other letter case.
    const name = 'LAPTOP W POKOJU U RODZICÓW';
    expect(
      problemsOf(withPoints((index) => (index === 2 ? { name } : {}))),
    ).toEqual(['startingPoints.2.name']);
  });

  it.each(['Hard', '1st', 'very-hard', '', 'a'.repeat(31)])(
    'refuses the id "%s"',
    (id) => {
      expect(problemsOf(withFirstPoint({ id }))).toEqual([
        'startingPoints.0.id',
      ]);
    },
  );

  it.each([
    ['only spaces', '   '],
    ['61 characters', 'a'.repeat(61)],
    ['a placeholder', 'Start {{gracz}}'],
    ['a control character', 'Laptop\u0007'],
  ])('refuses a name of %s', (_case, name) => {
    expect(problemsOf(withFirstPoint({ name }))).toContain(
      'startingPoints.0.name',
    );
  });

  it('keeps every number inside its bounds', () => {
    for (const [change, path] of [
      [{ money: MONEY_MAX + 1 }, 'money'],
      [{ subscriptions: SUBSCRIPTIONS_MAX + 1 }, 'subscriptions'],
      [{ subscriptions: -1 }, 'subscriptions'],
      [{ scoreMultiplierPercent: 0 }, 'scoreMultiplierPercent'],
      [{ scoreMultiplierPercent: 1001 }, 'scoreMultiplierPercent'],
    ] as const) {
      expect(problemsOf(withFirstPoint(change))).toEqual([
        `startingPoints.0.${path}`,
      ]);
    }
  });

  it('needs 1 to 10 of them', () => {
    const point = DEFAULT_SETTINGS.startingPoints[0] as StartingPoint;
    const many = Array.from({ length: 11 }, (_, index) => ({
      ...point,
      id: `point_${index}`,
      name: `Punkt ${index}`,
    }));

    expect(
      problemsOf({ ...DEFAULT_SETTINGS, startingPoints: many.slice(0, 10) }),
    ).toEqual([]);
    expect(problemsOf({ ...DEFAULT_SETTINGS, startingPoints: many })).toEqual([
      'startingPoints',
    ]);
    expect(problemsOf({ ...DEFAULT_SETTINGS, startingPoints: [] })).toEqual([
      'startingPoints',
    ]);
  });
});

describe('the body of a save', () => {
  it('takes the version it is based on and the whole settings', () => {
    const body = { basedOnVersion: 2, settings: DEFAULT_SETTINGS };

    expect(saveGameplaySettingsPipe.transform(body)).toEqual(body);
  });

  it('refuses anything else', () => {
    for (const body of [
      { settings: DEFAULT_SETTINGS },
      { basedOnVersion: 0, settings: DEFAULT_SETTINGS },
      { basedOnVersion: 2, settings: DEFAULT_SETTINGS, note: 'x' },
      { basedOnVersion: 2 },
    ]) {
      expect(() => saveGameplaySettingsPipe.transform(body)).toThrow(
        ValidationException,
      );
    }
  });

  it('gives the path of a problem inside the body', () => {
    const settings = { ...DEFAULT_SETTINGS, bankruptcyLimit: 1 };

    const error = thrownBy(() =>
      saveGameplaySettingsPipe.transform({ basedOnVersion: 2, settings }),
    );

    expect(error).toBeInstanceOf(ValidationException);
    const { details } = error as ValidationException;
    expect(details.map((detail) => detail.path)).toEqual([
      'settings.bankruptcyLimit',
    ]);
  });
});

function thrownBy(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  return undefined;
}
