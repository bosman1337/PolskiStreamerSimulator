import type {
  ActiveEffect,
  ActiveSponsor,
  CareerState,
  StatusId,
} from '@pss/shared';
import { Prisma, type Career } from '../generated/prisma/client.js';

// The rules work on a `CareerState`; the database holds it in columns. These two functions are
// the only translation between them, so CAR-2, CAR-3 and CAR-4 read and write a career alike.

/** The columns of a career that make up its state. */
export type CareerStateRow = Pick<
  Career,
  | 'week'
  | 'money'
  | 'subscriptions'
  | 'microphoneLevel'
  | 'cameraLevel'
  | 'computerLevel'
  | 'monitorLevel'
  | 'odklejka'
  | 'activeEffects'
  | 'activeSponsor'
  | 'endReason'
>;

/**
 * The state of a career for the rules. `statusIds` are the held statuses in the order they were
 * granted (the `career_statuses` rows).
 */
export function careerStateOf(
  row: CareerStateRow,
  statusIds: readonly StatusId[],
): CareerState {
  if (!Array.isArray(row.activeEffects)) {
    throw new CareerRowError('the active effects of the career cannot be read');
  }
  return {
    week: row.week,
    stats: {
      money: row.money,
      subscriptions: row.subscriptions,
      odklejka: row.odklejka,
      equipment: {
        microphone: row.microphoneLevel,
        camera: row.cameraLevel,
        computer: row.computerLevel,
        monitor: row.monitorLevel,
      },
    },
    activeEffects: row.activeEffects as unknown as ActiveEffect[],
    statusIds: [...statusIds],
    activeSponsor: row.activeSponsor as unknown as ActiveSponsor | null,
    endReason: row.endReason,
  };
}

/**
 * The columns that change when the state does. `endedAt` is set together with the end reason
 * (the table requires both or neither), and only by the call that ends the career: a later write
 * of an ended career (leaving the outcome, the ranking) keeps the time the row already holds,
 * passed in as `endedAt` (null for a career that has not ended). `now` is passed in so a test can
 * fix it.
 */
export function careerStateColumns(
  state: CareerState,
  now: Date,
  endedAt: Date | null,
) {
  return {
    week: state.week,
    money: state.stats.money,
    subscriptions: state.stats.subscriptions,
    microphoneLevel: state.stats.equipment.microphone,
    cameraLevel: state.stats.equipment.camera,
    computerLevel: state.stats.equipment.computer,
    monitorLevel: state.stats.equipment.monitor,
    odklejka: state.stats.odklejka,
    activeEffects: state.activeEffects as unknown as Prisma.InputJsonValue,
    activeSponsor:
      state.activeSponsor === null
        ? Prisma.DbNull
        : (state.activeSponsor as unknown as Prisma.InputJsonValue),
    endReason: state.endReason,
    endedAt: state.endReason === null ? null : (endedAt ?? now),
  };
}

/** A career row whose stored JSON is not what the rules expect: a bug, never a state to repair. */
export class CareerRowError extends Error {
  override readonly name = 'CareerRowError';
}
