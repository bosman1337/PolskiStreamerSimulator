import type {
  BetweenStreamsStep,
  CareerStats,
  CareerView,
  OutcomeStep,
  PendingStep,
  SituationStep,
  SponsorOfferStep,
  StepKind,
  SummaryStep,
} from '@pss/shared';

const STATS: CareerStats = {
  money: 1850,
  subscriptions: 320,
  odklejka: 35,
  equipment: { microphone: 2, camera: 1, computer: 4, monitor: 1 },
};

/** The situation of the mockup: a duel offer, a locked choice, and a choice without a roll. */
export function situationStep(): SituationStep {
  return {
    kind: 'situation',
    extra: false,
    text: 'Streamer Wąsaty_Dzik77 wbija na twój czat i wyzywa cię na pojedynek.',
    choices: [
      {
        id: 'duel',
        kind: 'rolled',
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
          // The API lists the tiers from the worst to the best.
          criticalFailure: [
            { kind: 'subscriptionsPercent', percent: -15, minimum: null },
            { kind: 'odklejka', amount: 10 },
          ],
          failure: [
            { kind: 'subscriptionsPercent', percent: -5, minimum: null },
          ],
          success: [{ kind: 'subscriptionsPercent', percent: 14, minimum: 18 }],
          criticalSuccess: [
            { kind: 'subscriptionsPercent', percent: 30, minimum: 40 },
          ],
        },
      },
      {
        id: 'gala',
        kind: 'rolled',
        label: 'Proponuję walkę na gali',
        cost: 0,
        locks: [{ reason: 'odklejka', required: { from: 70, to: 100 } }],
        check: {
          situationType: 'appearance',
          item: 'camera',
          threshold: 14,
          modifier: 1,
          chancePercent: 50,
        },
        effects: {
          criticalFailure: [],
          failure: [],
          success: [],
          criticalSuccess: [],
        },
      },
      {
        id: 'ignore',
        kind: 'noRoll',
        label: 'Ignoruję i gram dalej',
        cost: 0,
        locks: [],
        effects: [{ kind: 'subscriptionsPercent', percent: -2, minimum: null }],
      },
    ],
    chat: [
      { author: 'Sebix_2009', text: 'bierz to' },
      { author: 'KrolowaLodu', text: 'nie daj się, wierzymy' },
    ],
  };
}

/** The outcome of the mockup: the duel won with a 15 and +3 for the computer. */
export function outcomeStep(): OutcomeStep {
  return {
    kind: 'outcome',
    choice: { id: 'duel', label: 'Przyjmuję pojedynek' },
    check: {
      situationType: 'gaming',
      item: 'computer',
      threshold: 16,
      modifier: 3,
      roll: 15,
      total: 18,
      tier: 'success',
    },
    text: 'Wygrywasz po dogrywce. Wąsaty_Dzik77 zamawia strój kurczaka.',
    cost: 0,
    effects: [{ kind: 'subscriptionsPercent', percent: 14, minimum: 18 }],
    before: STATS,
    after: { ...STATS, subscriptions: 364 },
    ending: null,
    chat: [{ author: 'Sebix_2009', text: 'GG' }],
  };
}

/**
 * A career at the given step. Only the step's kind is filled in: the screens
 * under test read nothing more yet, and the full steps are the business of the
 * tasks that draw them.
 */
export function careerAt(kind: StepKind, week = 14): CareerView {
  return {
    revision: 3,
    nickname: 'Szalony_Kabanos',
    gender: 'male',
    startingPoint: { id: 'normal', name: 'Odłożone z magazynu' },
    settingsVersion: 1,
    careerLengthWeeks: 52,
    week,
    maxEquipmentLevel: 5,
    stats: STATS,
    activeEffects: [],
    statuses: [],
    activeSponsor: null,
    step: stepOf(kind),
  };
}

/** The sponsor offer of the mockup: +300 zł a week for 4 weeks and +5 odklejka at once. */
export function sponsorOfferStep(): SponsorOfferStep {
  return {
    kind: 'sponsorOffer',
    sponsor: {
      id: 'byk',
      name: 'Energetyk Byk',
      description:
        'Energetyk Byk chce, żebyś pił ich napój na każdym streamie.',
    },
    effects: [
      { kind: 'weeklyPayment', amount: 300, weeks: 4 },
      { kind: 'odklejka', amount: 5 },
    ],
    durationWeeks: 4,
  };
}

/** The break of the mockup: the settlement of week 14 and a shop with one item too dear. */
export function betweenStreamsStep(): BetweenStreamsStep {
  return {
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
        item: 'camera',
        level: 1,
        rollModifier: 0,
        upgrade: { level: 2, rollModifier: 1, price: 500, affordable: true },
      },
      {
        item: 'computer',
        level: 4,
        rollModifier: 3,
        upgrade: { level: 5, rollModifier: 4, price: 10000, affordable: false },
      },
      { item: 'monitor', level: 5, rollModifier: 4, upgrade: null },
    ],
  };
}

/** The summary of the mockup: 52 weeks survived, 17 200 points ×1,4 = 24 080, not yet in the ranking. */
export function summaryStep(): SummaryStep {
  return {
    kind: 'summary',
    endReason: 'completed',
    endingText: null,
    lastSettlement: betweenStreamsStep().settlement,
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
}

function stepOf(kind: StepKind): PendingStep {
  if (kind === 'sponsorOffer') return sponsorOfferStep();
  if (kind === 'betweenStreams') return betweenStreamsStep();
  if (kind === 'situation') return situationStep();
  if (kind === 'outcome') return outcomeStep();
  return summaryStep();
}
