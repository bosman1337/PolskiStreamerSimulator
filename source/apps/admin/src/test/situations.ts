import type { AdminSituation } from '@pss/shared';

const STAMP = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

/** A situation as the API gives it whole: a rolled choice and one without a roll. */
export const FULL_SITUATION: AdminSituation = {
  id: 'a1',
  title: 'Hejter w czacie',
  text: '{{nazwa}} pisze {{gracz}} hejt.',
  enabled: true,
  odklejka: { from: 10, to: 60 },
  weeks: { from: 3, to: 10 },
  requiredStatusId: 's2',
  priority: false,
  sourceNote: 'Prawdziwa afera',
  hidden: false,
  updatedByLogin: 'anna',
  ...STAMP,
  choices: [
    {
      id: 'c1',
      kind: 'rolled',
      label: 'Odpowiadam',
      cost: 0,
      requirements: { odklejka: null, statusId: null },
      situationType: 'talking',
      threshold: 12,
      outcomes: {
        criticalFailure: {
          text: 'Totalna wtopa.',
          effects: [{ kind: 'weeklyPayment', amount: -50, weeks: 4 }],
        },
        failure: { text: 'Słabo.', effects: [] },
        success: { text: 'Dobrze.', effects: [{ kind: 'money', amount: 100 }] },
        criticalSuccess: {
          text: 'Świetnie.',
          effects: [{ kind: 'grantStatus', statusId: 's2' }],
        },
      },
    },
    {
      id: 'c2',
      kind: 'noRoll',
      label: 'Ignoruję',
      cost: 20,
      requirements: { odklejka: { from: 5, to: 50 }, statusId: 's1' },
      outcome: {
        text: 'Cisza.',
        effects: [{ kind: 'money', amount: -100 }],
      },
    },
  ],
};
