import type { CareerState } from '@pss/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { careerStateColumns } from './career-state.js';
import { CareerMovedOn } from './step-protocol.js';
import type { StepCall, StepEnvelope, StoredStep } from './step-record.js';

/** What a call that moved a career on leaves behind. */
export interface Move {
  careerId: string;
  /** The revision the career had when the call was judged. */
  revision: number;
  /** The state after the call, and the step the player takes next. */
  state: CareerState;
  step: StoredStep;
  /** The call itself, kept with the step so that a repeat of it is recognised. */
  call: StepCall;
  now: Date;
  /**
   * The end time the career row held when the call was judged (null while it goes on). The call
   * that ends the career writes `now`; every later call keeps this value (`careerStateColumns`).
   */
  endedAt: Date | null;
}

/**
 * Stores the result of a call: the new state, the new step with the call that made it, and the
 * next revision, in ONE update that applies only while the career is still at `move.revision`.
 * When another call got there first (a second tab, a double click that raced), nothing is
 * stored and `CareerMovedOn` (a 409 `conflict`) is thrown; `runCareerCall` decides what the loser
 * is answered. Run it inside the transaction that also writes what the call logs, as its FIRST
 * write: a racing call then waits on this update and loses here, before it can reach the unique
 * key of the log. The log and the state never disagree.
 */
export async function moveCareer(
  tx: Prisma.TransactionClient,
  move: Move,
): Promise<void> {
  const envelope: StepEnvelope = { step: move.step, madeBy: move.call };
  const { count } = await tx.career.updateMany({
    where: { id: move.careerId, revision: move.revision },
    data: {
      ...careerStateColumns(move.state, move.now, move.endedAt),
      pendingStep: envelope as unknown as Prisma.InputJsonValue,
      revision: move.revision + 1,
    },
  });
  if (count !== 1) throw new CareerMovedOn();
}
