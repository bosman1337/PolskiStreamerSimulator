import { assertType, describe, expect, it } from 'vitest';
import { END_REASONS } from './index.js';
import type { CareerState, RankingEntry } from './index.js';

describe('career', () => {
  it('ends in one of three ways', () => {
    expect(END_REASONS).toEqual(['completed', 'bankruptcy', 'endedByOutcome']);
  });

  it('keeps the effects of a status until the career ends', () => {
    assertType<CareerState>({
      week: 20,
      stats: {
        money: 2400,
        subscriptions: 410,
        odklejka: 22,
        equipment: { microphone: 3, camera: 1, computer: 2, monitor: 1 },
      },
      activeEffects: [
        {
          effect: { kind: 'weeklyPayment', amount: 150 },
          weeksLeft: null,
          source: {
            kind: 'status',
            statusId: 'partner-network',
            name: 'Sieć Partnerów Streamu',
          },
        },
        {
          effect: { kind: 'growth', percent: 50 },
          weeksLeft: 3,
          source: { kind: 'outcome', week: 19 },
        },
      ],
      statusIds: ['partner-network'],
      activeSponsor: null,
      endReason: null,
    });
  });

  it('records the score of the example in docs/05-career.md', () => {
    assertType<RankingEntry>({
      id: 'entry-1',
      careerId: 'career-1',
      nick: 'Szalony_Kabanos',
      settingsVersion: 1,
      startingPointId: 'warehouse',
      score: {
        subscriptions: { value: 600, weight: 10, points: 6000 },
        money: { value: 3000, weight: 1, points: 3000 },
        equipment: { value: 6, weight: 500, points: 3000 },
        weeks: { value: 52, weight: 100, points: 5200 },
        sum: 17200,
        multiplierPercent: 140,
        total: 24080,
      },
      finalStats: {
        money: 3000,
        subscriptions: 600,
        odklejka: 48,
        equipment: { microphone: 3, camera: 3, computer: 2, monitor: 2 },
      },
      endReason: 'completed',
      weeksSurvived: 52,
      createdAt: '2026-12-12T20:15:00.000Z',
      removal: null,
    });
  });
});
