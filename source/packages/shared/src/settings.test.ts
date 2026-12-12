import { assertType, describe, it } from 'vitest';
import type { GameplaySettings, OtherSettings } from './index.js';

describe('settings', () => {
  it('hold the gameplay defaults of docs/03-stats-and-dice.md', () => {
    assertType<GameplaySettings>({
      careerWeeks: 52,
      bankruptcyLimit: -1000,
      extraSituationChancePercent: 25,
      incomePerSubscription: 2,
      livingCosts: 200,
      growth: { basePercent: 2, minimum: 2 },
      startingOdklejka: 50,
      sponsor: { chancePercent: 75, intervalWeeks: 4, durationWeeks: 4 },
      statusOfferRetryWeeks: 8,
      equipmentLevels: [
        { level: 1, rollModifier: 0, price: 0 },
        { level: 2, rollModifier: 1, price: 500 },
        { level: 3, rollModifier: 2, price: 1500 },
        { level: 4, rollModifier: 3, price: 4000 },
        { level: 5, rollModifier: 4, price: 10000 },
      ],
      startingPoints: [
        {
          id: 'laptop',
          name: 'Laptop w pokoju u rodziców',
          money: 0,
          equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
          subscriptions: 10,
          scoreMultiplierPercent: 200,
        },
        {
          id: 'warehouse',
          name: 'Odłożone z magazynu',
          money: 1500,
          equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
          subscriptions: 25,
          scoreMultiplierPercent: 140,
        },
        {
          id: 'rich-parents',
          name: 'Bogaci starzy',
          money: 6000,
          equipment: { microphone: 2, camera: 2, computer: 2, monitor: 2 },
          subscriptions: 50,
          scoreMultiplierPercent: 100,
        },
      ],
      score: {
        perSubscription: 10,
        perZloty: 1,
        perEquipmentLevel: 500,
        perWeek: 100,
      },
    });
  });

  it('hold the other defaults of docs/10-admin-panel.md', () => {
    assertType<OtherSettings>({
      supportUrl: null,
      thresholdPresets: [
        { label: 'łatwy', threshold: 8 },
        { label: 'średni', threshold: 12 },
        { label: 'trudny', threshold: 16 },
        { label: 'bardzo trudny', threshold: 19 },
      ],
      rankingSize: 100,
      nicknameLength: { min: 3, max: 20 },
      abandonedCareerDays: 30,
    });
  });
});
