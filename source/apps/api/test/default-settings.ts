import type { GameplaySettings } from '@pss/shared';

/**
 * The gameplay settings of version 1, the same values as the API-1 seed. Version 2 lowered the
 * living costs to 130 zł; the fixtures stay on version 1 (docs/13-rules.md, "Test fixtures").
 */
export const DEFAULT_SETTINGS: GameplaySettings = {
  careerLengthWeeks: 52,
  bankruptcyLimit: -1000,
  extraSituationChancePercent: 25,
  incomePerSubscription: 2,
  livingCosts: 200,
  baseGrowthPercent: 2,
  baseGrowthMinimum: 2,
  startingOdklejka: 50,
  sponsorChancePercent: 75,
  sponsorIntervalWeeks: 4,
  sponsorDurationWeeks: 4,
  statusOfferRetryWeeks: 8,
  equipment: {
    maxLevel: 5,
    upgradePrices: [500, 1500, 4000, 10000],
    rollModifiers: [0, 1, 2, 3, 4],
  },
  startingPoints: [
    {
      id: 'hard',
      name: 'Laptop w pokoju u rodziców',
      money: 0,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
      subscriptions: 10,
      scoreMultiplierPercent: 200,
    },
    {
      id: 'normal',
      name: 'Odłożone z magazynu',
      money: 1500,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
      subscriptions: 25,
      scoreMultiplierPercent: 140,
    },
    {
      id: 'easy',
      name: 'Bogaci starzy',
      money: 6000,
      equipment: { microphone: 2, camera: 2, computer: 2, monitor: 2 },
      subscriptions: 50,
      scoreMultiplierPercent: 100,
    },
  ],
  scoreWeights: { subscription: 10, money: 1, equipmentLevel: 500, week: 100 },
};
