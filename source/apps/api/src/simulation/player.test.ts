import type {
  CareerState,
  EquipmentLevels,
  NoRollChoice,
  RolledChoice,
  Situation,
  Sponsor,
} from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { BYK, duelState, withStats } from '../../test/rules-fixtures.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import {
  acceptsSponsor,
  availableChoices,
  averageSubscriptionChange,
  buyEquipment,
  pickChoice,
  subscriptionChange,
} from './player.js';
import { TYPICAL_DIFFICULTIES, typicalChoice } from './typical-content.js';

const easy = TYPICAL_DIFFICULTIES[0]!;
const medium = TYPICAL_DIFFICULTIES[1]!;
const LEVEL_1: EquipmentLevels = {
  microphone: 1,
  camera: 1,
  computer: 1,
  monitor: 1,
};

const rolled = (
  id: string,
  difficulty = medium,
  changes: Partial<RolledChoice> = {},
): RolledChoice => ({
  ...typicalChoice(id, 'talking', difficulty, { moneyPenalties: false }),
  ...changes,
});

const SAFE: NoRollChoice = {
  id: 'safe',
  label: 'safe',
  cost: 0,
  requirements: { odklejka: null, statusId: null },
  kind: 'noRoll',
  outcome: {
    text: '',
    effects: [{ kind: 'subscriptionsPercent', percent: -2, minimum: null }],
  },
};

const situationOf = (...choices: Situation['choices']): Situation => ({
  id: 'situation',
  title: 'situation',
  text: '',
  enabled: true,
  odklejka: { from: 0, to: 100 },
  weeks: null,
  requiredStatusId: null,
  priority: false,
  sourceNote: null,
  choices,
});

/** The career of the mockups with other subscriptions and equipment. */
const at = (subscriptions: number, equipment = LEVEL_1): CareerState =>
  withStats(duelState, { subscriptions, equipment });

describe('availableChoices', () => {
  const situation = situationOf(
    rolled('free'),
    rolled('costly', medium, { cost: 500 }),
    rolled('calm', medium, {
      requirements: { odklejka: { from: 60, to: 100 }, statusId: null },
    }),
    rolled('partner', medium, {
      requirements: { odklejka: null, statusId: 'partner-network' },
    }),
  );
  const ids = (state: CareerState) =>
    availableChoices(situation, state).map(({ id }) => id);

  it('leaves out the choices whose requirements the player misses', () => {
    expect(ids(duelState)).toEqual(['free', 'costly']);
  });

  it('opens a free choice at any money, below 0 too', () => {
    expect(ids(withStats(duelState, { money: -200 }))).toEqual(['free']);
  });

  it('opens every choice whose requirements are met', () => {
    const state: CareerState = {
      ...withStats(duelState, { odklejka: 70 }),
      statusIds: ['partner-network'],
    };
    expect(ids(state)).toEqual(['free', 'costly', 'calm', 'partner']);
  });
});

describe('subscriptionChange', () => {
  it.each([
    [320, [{ kind: 'subscriptionsPercent', percent: 14, minimum: 18 }], 44],
    [330, [{ kind: 'subscriptionsPercent', percent: -5, minimum: null }], -17],
    [10, [{ kind: 'subscriptionsPercent', percent: -15, minimum: null }], -2],
    [3, [{ kind: 'subscriptions', amount: -5 }], -3],
    [
      100,
      [
        { kind: 'subscriptions', amount: 10 },
        { kind: 'subscriptionsPercent', percent: 10, minimum: null },
      ],
      21,
    ],
    [100, [{ kind: 'money', amount: -100 }], 0],
  ] as const)('at %i subscriptions, %j change them by %i', (subs, effects, change) => {
    expect(subscriptionChange(subs, effects)).toBe(change);
  });
});

describe('averageSubscriptionChange', () => {
  it.each([
    ['a medium choice at +0', rolled('m'), at(1000), 9.5],
    ['the same with its minimums', rolled('m'), at(100), 2],
    ['an easy choice at +0', rolled('e', easy), at(1000), 6.5],
    [
      'a medium choice at +2',
      rolled('m'),
      at(1000, { ...LEVEL_1, microphone: 3 }),
      22.5,
    ],
    ['a choice without a roll', SAFE, at(1000), -20],
  ])('%s', (_, choice, state, average) => {
    expect(averageSubscriptionChange(choice, state, DEFAULT_SETTINGS)).toBe(
      average,
    );
  });
});

describe('pickChoice', () => {
  it('takes the best average without a draw', () => {
    const random = scriptedRandom();
    const situation = situationOf(rolled('easy', easy), rolled('medium'), SAFE);
    expect(
      pickChoice(situation, at(1000), DEFAULT_SETTINGS, 'bestAverage', random)
        .id,
    ).toBe('medium');
    random.assertDone();
  });

  it('takes the first of equal choices', () => {
    const situation = situationOf(rolled('first'), rolled('second'));
    expect(
      pickChoice(
        situation,
        at(1000),
        DEFAULT_SETTINGS,
        'bestAverage',
        scriptedRandom(),
      ).id,
    ).toBe('first');
  });

  it('draws among the choices it can take with the random rule', () => {
    const random = scriptedRandom(1);
    const situation = situationOf(
      rolled('first'),
      rolled('locked', medium, { cost: 5000 }),
      rolled('third'),
    );
    expect(
      pickChoice(situation, at(1000), DEFAULT_SETTINGS, 'random', random).id,
    ).toBe('third');
    expect(random.calls).toEqual([[0, 1]]);
    random.assertDone();
  });

  it('fails when no choice can be taken', () => {
    const situation = situationOf(rolled('costly', medium, { cost: 5000 }));
    expect(() =>
      pickChoice(
        situation,
        at(1000),
        DEFAULT_SETTINGS,
        'bestAverage',
        scriptedRandom(),
      ),
    ).toThrow('no choice of situation situation can be taken');
  });
});

describe('buyEquipment', () => {
  const owning = (money: number, equipment: EquipmentLevels) =>
    withStats(duelState, { money, equipment });

  it('buys the cheapest missing levels while the money covers them', () => {
    const bought = buyEquipment(owning(1350, LEVEL_1), DEFAULT_SETTINGS, 0);
    expect(bought.stats.equipment).toEqual({
      ...LEVEL_1,
      microphone: 2,
      camera: 2,
    });
    expect(bought.stats.money).toBe(350);
  });

  it('keeps the reserve', () => {
    const bought = buyEquipment(owning(1350, LEVEL_1), DEFAULT_SETTINGS, 500);
    expect(bought.stats.equipment).toEqual({ ...LEVEL_1, microphone: 2 });
    expect(bought.stats.money).toBe(850);
  });

  it('takes the first lowest item on a tie', () => {
    const bought = buyEquipment(
      owning(600, { microphone: 2, camera: 1, computer: 1, monitor: 2 }),
      DEFAULT_SETTINGS,
      0,
    );
    expect(bought.stats.equipment.camera).toBe(2);
    expect(bought.stats.money).toBe(100);
  });

  it('buys nothing when every item is at the top level', () => {
    const state = owning(50_000, {
      microphone: 5,
      camera: 5,
      computer: 5,
      monitor: 5,
    });
    expect(buyEquipment(state, DEFAULT_SETTINGS, 0)).toBe(state);
  });

  it('fails when the settings miss the price of a level', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      equipment: { ...DEFAULT_SETTINGS.equipment, upgradePrices: [500] },
    };
    expect(() =>
      buyEquipment(
        owning(50_000, { microphone: 2, camera: 2, computer: 2, monitor: 2 }),
        settings,
        0,
      ),
    ).toThrow(RangeError);
  });
});

describe('acceptsSponsor', () => {
  const offering = (effects: Sponsor['effects']): Sponsor => ({
    ...BYK,
    effects,
  });

  it('accepts an offer that keeps the career going', () => {
    expect(acceptsSponsor(BYK, duelState, DEFAULT_SETTINGS)).toBe(true);
  });

  it('declines an offer that ends the career', () => {
    expect(
      acceptsSponsor(
        offering([{ kind: 'endCareer' }]),
        duelState,
        DEFAULT_SETTINGS,
      ),
    ).toBe(false);
  });

  it.each([
    [-1100, true],
    [-1101, false],
  ])(
    'at money 100, an offer of %i zł is accepted: %s',
    (amount, accepted) => {
      expect(
        acceptsSponsor(
          offering([{ kind: 'money', amount }]),
          withStats(duelState, { money: 100 }),
          DEFAULT_SETTINGS,
        ),
      ).toBe(accepted);
    },
  );
});
