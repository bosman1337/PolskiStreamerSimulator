import type {
  CareerStats,
  CareerView,
  OutcomeStep,
  PendingStep,
  SituationStep,
  StepKind,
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

function stepOf(kind: StepKind): PendingStep {
  if (kind === 'situation') return situationStep();
  if (kind === 'outcome') return outcomeStep();
  return { kind } as PendingStep;
}
