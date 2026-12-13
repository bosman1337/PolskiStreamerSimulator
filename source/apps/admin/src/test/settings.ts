import type {
  AdminOtherSettings,
  GameplaySettings,
  GameplaySettingsVersion,
} from '@pss/shared';

/** The defaults the game ships with (docs/03-stats-and-dice.md, docs/05-career.md). */
export const SETTINGS: GameplaySettings = {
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
      id: 'easy',
      name: 'Odłożone z magazynu',
      money: 3000,
      equipment: { microphone: 2, camera: 2, computer: 2, monitor: 2 },
      subscriptions: 600,
      scoreMultiplierPercent: 100,
    },
    {
      id: 'hard',
      name: 'Laptop w pokoju u rodziców',
      money: 500,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
      subscriptions: 50,
      scoreMultiplierPercent: 200,
    },
  ],
  scoreWeights: { subscription: 10, money: 1, equipmentLevel: 500, week: 100 },
};

export function versionOf(
  version: number,
  settings: GameplaySettings = SETTINGS,
  createdBy = 'system',
): GameplaySettingsVersion {
  return {
    version,
    settings,
    createdAt: '2026-12-12T10:00:00Z',
    createdBy,
  };
}

/** The other settings as the game ships with them (docs/10-admin-panel.md). */
export const OTHER: AdminOtherSettings = {
  settings: {
    supportLink: null,
    thresholdPresets: [
      { id: 'easy', name: 'Łatwy', threshold: 8 },
      { id: 'medium', name: 'Średni', threshold: 12 },
    ],
    rankingSize: 100,
    nicknameMinLength: 3,
    nicknameMaxLength: 20,
    abandonedCareerDays: 30,
  },
  updatedAt: '2026-12-12T10:00:00Z',
  updatedBy: 'system',
};
