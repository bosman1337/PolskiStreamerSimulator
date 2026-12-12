import type { CareerView, PendingStep, StepKind } from '@pss/shared';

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
    stats: {
      money: 1850,
      subscriptions: 320,
      odklejka: 35,
      equipment: { microphone: 2, camera: 1, computer: 4, monitor: 1 },
    },
    activeEffects: [],
    statuses: [],
    activeSponsor: null,
    step: { kind } as PendingStep,
  };
}
