import type {
  CareerState,
  Choice,
  NumberRange,
  Outcome,
  OutcomeEffect,
  Situation,
  StatusId,
} from '@pss/shared';

/** The situations of docs/rules/rul-4-situation-draw.md: "The content". */

const outcome = (...effects: OutcomeEffect[]): Outcome => ({
  text: 'x',
  effects,
});

const base = { cost: 0, requirements: { odklejka: null, statusId: null } };

/** A rolled choice: only the tier the effects belong to has any. */
function rolled(
  id: string,
  effects: Partial<Record<'success' | 'criticalSuccess', OutcomeEffect[]>>,
): Choice {
  return {
    ...base,
    id,
    label: id,
    kind: 'rolled',
    situationType: 'talking',
    threshold: 12,
    outcomes: {
      criticalFailure: outcome(),
      failure: outcome(),
      success: outcome(...(effects.success ?? [])),
      criticalSuccess: outcome(...(effects.criticalSuccess ?? [])),
    },
  };
}

function skip(id = 'skip'): Choice {
  return {
    ...base,
    id,
    label: id,
    kind: 'noRoll',
    outcome: outcome({
      kind: 'subscriptionsPercent',
      percent: -2,
      minimum: null,
    }),
  };
}

export function situation(
  id: string,
  overrides: Partial<Situation> = {},
): Situation {
  return {
    id,
    title: id,
    text: id,
    enabled: true,
    odklejka: { from: 0, to: 100 },
    weeks: null,
    requiredStatusId: null,
    priority: false,
    sourceNote: null,
    choices: [
      rolled('go', { success: [{ kind: 'subscriptions', amount: 10 }] }),
      skip(),
    ],
    ...overrides,
  };
}

/** A situation whose rolled choices grant these statuses on a success. */
function offering(
  id: string,
  statusIds: StatusId[],
  overrides: Partial<Situation> = {},
): Situation {
  return situation(id, {
    priority: true,
    choices: [
      ...statusIds.map((statusId, index) =>
        rolled(index === 0 ? 'join' : `join-${statusId}`, {
          success: [{ kind: 'grantStatus', statusId }],
          ...(index === 0
            ? { criticalSuccess: [{ kind: 'grantStatus', statusId }] }
            : {}),
        }),
      ),
      skip('decline'),
    ],
    ...overrides,
  });
}

const range = (from: number, to: number): NumberRange => ({ from, to });

export const DUEL = situation('duel');
export const FIRST_STREAM = situation('first-stream', { weeks: range(1, 4) });
export const GALA = situation('gala', { odklejka: range(60, 100) });
export const OLD_DRAMA = situation('old-drama', { enabled: false });
export const PARTNER_INVITE = offering('partner-invite', ['partner-network']);
export const PARTNER_MEETUP = situation('partner-meetup', {
  requiredStatusId: 'partner-network',
});
/** A priority situation that offers two statuses. */
export const TWO_STATUSES = offering('two-statuses', [
  'partner-network',
  'fan-club',
]);

/** The six situations of the specification, sorted by id. */
export const SITUATIONS: Situation[] = [
  DUEL,
  FIRST_STREAM,
  GALA,
  OLD_DRAMA,
  PARTNER_INVITE,
  PARTNER_MEETUP,
];

/** A career at `week` with this odklejka and these statuses. */
export function careerAt(
  week: number,
  odklejka = 50,
  statusIds: StatusId[] = [],
): CareerState {
  return {
    week,
    stats: {
      money: 1000,
      subscriptions: 100,
      odklejka,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
    },
    activeEffects: [],
    statusIds,
    activeSponsor: null,
    endReason: null,
  };
}

/** A history written as (situation, week) pairs, oldest first. */
export function log(...entries: [string, number][]) {
  return entries.map(([situationId, week]) => ({ situationId, week }));
}
