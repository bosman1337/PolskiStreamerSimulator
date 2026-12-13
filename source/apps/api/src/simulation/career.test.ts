import type {
  GameplaySettings,
  OutcomeEffect,
  Situation,
  Sponsor,
  StartingPoint,
} from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { BYK, STATUSES } from '../../test/rules-fixtures.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import { simulateCareer, type SimulationContent } from './career.js';
import type { SimulatedPlayer } from './player.js';
import { seededRandom } from './seeded-random.js';
import { typicalSituations } from './typical-content.js';

const PLAYER: SimulatedPlayer = { choice: 'bestAverage', reserve: 0 };
const LEVEL_1 = { microphone: 1, camera: 1, computer: 1, monitor: 1 };

const start = (money: number, subscriptions: number): StartingPoint => ({
  id: 'test',
  name: 'Test',
  money,
  subscriptions,
  equipment: LEVEL_1,
  scoreMultiplierPercent: 150,
});

/** One situation with one free choice without a roll, so a week draws little. */
const contentOf = (
  effects: OutcomeEffect[],
  sponsors: Sponsor[] = [],
): SimulationContent => {
  const situation: Situation = {
    id: 'only',
    title: 'only',
    text: '',
    enabled: true,
    odklejka: { from: 0, to: 100 },
    weeks: null,
    requiredStatusId: null,
    priority: false,
    sourceNote: null,
    choices: [
      {
        id: 'take',
        label: 'take',
        cost: 0,
        requirements: { odklejka: null, statusId: null },
        kind: 'noRoll',
        outcome: { text: '', effects },
      },
    ],
  };
  return { situations: [situation], sponsors, statuses: STATUSES };
};

const settingsWith = (changes: Partial<GameplaySettings>) => ({
  ...DEFAULT_SETTINGS,
  ...changes,
});

describe('simulateCareer', () => {
  it('plays every week to the end, buying equipment between streams', () => {
    // Week 1: the situation (one draw), the extra situation (no). Week 2: the same situation
    // again, as nothing else is left (no draw), the extra situation (no).
    const random = scriptedRandom(0, 50, 50);
    const result = simulateCareer(
      settingsWith({ careerLengthWeeks: 2, extraSituationChancePercent: 0 }),
      start(1000, 100),
      contentOf([{ kind: 'subscriptions', amount: 10 }]),
      PLAYER,
      random,
    );
    random.assertDone();
    // 100 + 10 + 2 growth = 112, money 1000 + 224 - 200 = 1024, minus two levels for 500 each;
    // then 112 + 10 + 2 = 124, money 24 + 248 - 200 = 72.
    expect(result).toMatchObject({
      endReason: 'completed',
      endWeek: 2,
      stats: {
        money: 72,
        subscriptions: 124,
        odklejka: 50,
        equipment: { ...LEVEL_1, microphone: 2, camera: 2 },
      },
      maxedEquipment: false,
    });
    expect(result.score).toMatchObject({
      weeks: { value: 2 },
      sum: 2512,
      total: 3768,
    });
  });

  it('ends at an outcome that bankrupts the player, without that week', () => {
    const random = scriptedRandom(0);
    const result = simulateCareer(
      DEFAULT_SETTINGS,
      start(0, 10),
      contentOf([{ kind: 'money', amount: -2000 }]),
      PLAYER,
      random,
    );
    random.assertDone();
    expect(result).toMatchObject({
      endReason: 'bankruptcy',
      endWeek: 1,
      stats: { money: -2000 },
    });
    expect(result.score).toMatchObject({ weeks: { value: 0 }, total: 150 });
  });

  it('counts the week whose settlement bankrupts the player', () => {
    const random = scriptedRandom(0, 50);
    const result = simulateCareer(
      settingsWith({ livingCosts: 2000 }),
      start(0, 10),
      contentOf([{ kind: 'odklejka', amount: 1 }]),
      PLAYER,
      random,
    );
    random.assertDone();
    expect(result).toMatchObject({
      endReason: 'bankruptcy',
      endWeek: 1,
      stats: { money: -1976, subscriptions: 12, odklejka: 51 },
    });
    expect(result.score.weeks.value).toBe(1);
  });

  it('accepts a sponsor in a sponsor week', () => {
    // The sponsor chance (yes), the sponsor among one, the situation, the extra situation (no).
    const random = scriptedRandom(1, 0, 0, 50);
    const result = simulateCareer(
      settingsWith({
        careerLengthWeeks: 1,
        sponsorIntervalWeeks: 1,
        sponsorChancePercent: 100,
      }),
      start(0, 100),
      contentOf([{ kind: 'subscriptions', amount: 10 }], [BYK]),
      PLAYER,
      random,
    );
    random.assertDone();
    // Byk pays 300 a week and adds 5 odklejka: 0 + 224 + 300 - 200 = 324.
    expect(result).toMatchObject({
      endReason: 'completed',
      stats: { money: 324, subscriptions: 112, odklejka: 55 },
    });
  });

  it('plays the same career for the same seed', () => {
    const content: SimulationContent = {
      situations: typicalSituations({ moneyPenalties: true }),
      sponsors: [],
      statuses: new Map(),
    };
    const play = () =>
      simulateCareer(
        DEFAULT_SETTINGS,
        DEFAULT_SETTINGS.startingPoints[2]!,
        content,
        { choice: 'random', reserve: 1000 },
        seededRandom(5),
      );
    const result = play();
    expect(play()).toEqual(result);
    expect(['completed', 'bankruptcy']).toContain(result.endReason);
    expect(result.score.total).toBe(result.score.sum);
  });
});
