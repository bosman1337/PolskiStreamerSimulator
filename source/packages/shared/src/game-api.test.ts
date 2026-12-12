import { assertType, describe, expect, expectTypeOf, it } from 'vitest';
import {
  API_ERROR_CODES,
  GAME_API_PATHS,
  STREAMER_MODE_HEADER,
} from './index.js';
import type {
  BetweenStreamsStep,
  CareerStats,
  CareerView,
  ChoiceRequest,
  OutcomeStep,
  PendingStep,
  SponsorOfferStep,
  StepKind,
  SummaryStep,
} from './index.js';

/** The title of the game screen that shows a pending step. */
function screenTitle(step: PendingStep): string {
  switch (step.kind) {
    case 'sponsorOffer':
      return `Oferta: ${step.sponsor.name}`;
    case 'situation':
      return step.extra ? 'Dodatkowa sytuacja' : 'Sytuacja';
    case 'outcome':
      return step.check === null
        ? 'Pewny skutek'
        : `Wypadło ${step.check.roll}`;
    case 'betweenStreams':
      return `Koniec tygodnia ${step.settlement.week}`;
    case 'summary':
      return `Wynik ${step.score.total}`;
    default: {
      const unhandled: never = step;
      return unhandled;
    }
  }
}

// The screens of docs/mockups/index.html, as the API would describe them.

const stats: CareerStats = {
  money: 1850,
  subscriptions: 320,
  odklejka: 35,
  equipment: { microphone: 2, camera: 1, computer: 4, monitor: 1 },
};

const sponsorOffer: SponsorOfferStep = {
  kind: 'sponsorOffer',
  sponsor: {
    id: 'byk',
    name: 'Energetyk Byk',
    description: 'Byk chce, żebyś pił jego napój na każdym streamie.',
  },
  effects: [
    { kind: 'weeklyPayment', amount: 300, weeks: 4 },
    { kind: 'odklejka', amount: 5 },
  ],
  durationWeeks: 4,
};

const situationCareer: CareerView = {
  revision: 31,
  nickname: 'Szalony_Kabanos',
  gender: 'male',
  startingPoint: { id: 'warehouse', name: 'Odłożone z magazynu' },
  settingsVersion: 1,
  careerWeeks: 52,
  week: 14,
  maxEquipmentLevel: 5,
  stats,
  activeEffects: [
    {
      effect: { kind: 'weeklyPayment', amount: 300 },
      weeksLeft: 2,
      source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
    },
  ],
  statuses: [],
  activeSponsor: { sponsorId: 'byk', name: 'Energetyk Byk', weeksLeft: 2 },
  step: {
    kind: 'situation',
    extra: false,
    text: 'Streamer Wąsaty_Dzik77 wyzywa cię na pojedynek.',
    choices: [
      {
        kind: 'rolled',
        id: 'accept',
        label: 'Przyjmuję pojedynek',
        cost: 0,
        locks: [],
        check: {
          situationType: 'gaming',
          item: 'computer',
          threshold: 16,
          modifier: 3,
          chancePercent: 40,
        },
        effects: {
          criticalSuccess: [
            { kind: 'subscriptionsPercent', percent: 30, minimum: 40 },
          ],
          success: [
            { kind: 'subscriptionsPercent', percent: 14, minimum: 18 },
          ],
          failure: [
            { kind: 'subscriptionsPercent', percent: -5, minimum: null },
          ],
          criticalFailure: [
            { kind: 'subscriptionsPercent', percent: -15, minimum: null },
            { kind: 'odklejka', amount: 10 },
          ],
        },
      },
      {
        kind: 'rolled',
        id: 'gala',
        label: 'Proponuję walkę na gali',
        cost: 0,
        locks: [{ reason: 'odklejka', required: { from: 70, to: 100 } }],
        check: {
          situationType: 'appearance',
          item: 'camera',
          threshold: 12,
          modifier: 0,
          chancePercent: 45,
        },
        effects: {
          criticalSuccess: [{ kind: 'subscriptions', amount: 100 }],
          success: [{ kind: 'subscriptions', amount: 40 }],
          failure: [{ kind: 'money', amount: -300 }],
          criticalFailure: [{ kind: 'endCareer' }],
        },
      },
      {
        kind: 'noRoll',
        id: 'ignore',
        label: 'Ignoruję i gram dalej',
        cost: 0,
        locks: [],
        effects: [
          { kind: 'subscriptionsPercent', percent: -2, minimum: null },
        ],
      },
    ],
    chat: [
      { author: 'Sebix_2009', text: 'bierz to' },
      { author: 'KrolowaLodu', text: 'nie daj się, wierzymy' },
    ],
  },
};

const outcome: OutcomeStep = {
  kind: 'outcome',
  choice: { id: 'accept', label: 'Przyjmuję pojedynek' },
  check: {
    situationType: 'gaming',
    item: 'computer',
    threshold: 16,
    modifier: 3,
    roll: 15,
    total: 18,
    tier: 'success',
  },
  text: 'Wygrywasz po dogrywce.',
  cost: 0,
  effects: [{ kind: 'subscriptionsPercent', percent: 14, minimum: 18 }],
  before: stats,
  after: { ...stats, subscriptions: 364 },
  ending: null,
  chat: [{ author: 'Sebix_2009', text: 'GG' }],
};

const betweenStreams: BetweenStreamsStep = {
  kind: 'betweenStreams',
  settlement: {
    week: 14,
    subscriptions: {
      before: 364,
      basePercent: 2,
      baseGrowth: 7.28,
      effectsPercent: 0,
      growth: 7,
      after: 371,
    },
    incomePerSubscription: 2,
    subscriptionIncome: 742,
    payments: [
      {
        source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
        amount: 300,
      },
    ],
    livingCosts: 200,
    money: { before: 1850, after: 2692 },
    expiredEffects: [],
  },
  shop: [
    {
      item: 'microphone',
      level: 2,
      rollModifier: 1,
      upgrade: { level: 3, rollModifier: 2, price: 1500, affordable: true },
    },
    {
      item: 'computer',
      level: 4,
      rollModifier: 3,
      upgrade: { level: 5, rollModifier: 4, price: 10000, affordable: false },
    },
  ],
};

const summary: SummaryStep = {
  kind: 'summary',
  endReason: 'completed',
  endingText: null,
  lastSettlement: { ...betweenStreams.settlement, week: 52 },
  weeksSurvived: 52,
  score: {
    subscriptions: { value: 600, weight: 10, points: 6000 },
    money: { value: 3000, weight: 1, points: 3000 },
    equipment: { value: 6, weight: 500, points: 3000 },
    weeks: { value: 52, weight: 100, points: 5200 },
    sum: 17200,
    multiplierPercent: 140,
    total: 24080,
  },
  ranking: { submitted: false, suggestedNick: 'Szalony_Kabanos' },
};

describe('the game API', () => {
  it('serves every path under /api', () => {
    for (const path of Object.values(GAME_API_PATHS)) {
      expect(path.startsWith('/api/')).toBe(true);
    }
    expect(GAME_API_PATHS.currentCareer).toBe('/api/careers/current');
  });

  it('asks for streamer-friendly mode in a header', () => {
    expect(STREAMER_MODE_HEADER).toBe('x-streamer-mode');
  });

  it('describes every screen of the mockups as a pending step', () => {
    expectTypeOf<StepKind>().toEqualTypeOf<
      'sponsorOffer' | 'situation' | 'outcome' | 'betweenStreams' | 'summary'
    >();
    const steps: PendingStep[] = [
      sponsorOffer,
      situationCareer.step,
      outcome,
      betweenStreams,
      summary,
    ];
    expect(steps.map(screenTitle)).toEqual([
      'Oferta: Energetyk Byk',
      'Sytuacja',
      'Wypadło 15',
      'Koniec tygodnia 14',
      'Wynik 24080',
    ]);
  });

  it('names the revision in every call that moves a career on', () => {
    assertType<ChoiceRequest>({ revision: 31, choiceId: 'accept' });
    // @ts-expect-error -- without the revision a repeated call could run twice
    assertType<ChoiceRequest>({ choiceId: 'accept' });
  });

  it('ends a career at an outcome only by bankruptcy or by the outcome', () => {
    assertType<OutcomeStep['ending']>('bankruptcy');
    // @ts-expect-error -- a career is completed only by a weekly settlement
    assertType<OutcomeStep['ending']>('completed');
  });

  it('lists every error code once', () => {
    expect(new Set(API_ERROR_CODES).size).toBe(API_ERROR_CODES.length);
  });
});
