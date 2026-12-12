import {
  CareerMovedOn,
  judgeCall,
  type CareerPosition,
} from './step-protocol.js';
import type { StepCall, StoredStep } from './step-record.js';

/** What `runCareerCall` did: the work ran, or the call had already been run and nothing ran. */
export type CallResult<C, R> =
  { ran: true; result: R } | { ran: false; career: C };

export interface CareerCall<C extends CareerPosition, R> {
  /** The call as the game made it: the endpoint, the revision it was made from, its values. */
  call: StepCall;
  /** The kinds of step the endpoint acts on, for `judgeCall`. */
  fits: readonly StoredStep['kind'][];
  /** Reads the career as it is now. It is called again after a lost race, so it must not cache. */
  read: () => Promise<C>;
  /**
   * The work of the call: the rules (in memory), then one transaction that makes `moveCareer` its
   * FIRST write and then writes what the call logs. The update is where a racing call waits and
   * loses; had the log come first, the loser would run into the unique key of the log and fail
   * with a database error, not `CareerMovedOn`. `moveCareer` throws `CareerMovedOn` when another
   * call got to the career first.
   */
  run: (career: C) => Promise<R>;
}

/**
 * The one way every endpoint that moves a career on takes a call (CAR-3, CAR-4): read, judge,
 * run, and when the run loses a race to another call, read again and judge once more.
 *
 * A double click is two requests at once. Both read the same revision and both are judged `run`;
 * one wins, the other's transaction is rolled back. The loser must not answer 409: its call is
 * the one that made the current step, so it gets the current state (`ran: false`), exactly as a
 * repeat that comes later does (docs/08-tech.md). A different call that lost is 409.
 */
export async function runCareerCall<C extends CareerPosition, R>(
  options: CareerCall<C, R>,
): Promise<CallResult<C, R>> {
  const { call, fits, read, run } = options;
  const career = await read();
  if (judgeCall(career, call, fits) === 'repeat') return { ran: false, career };
  try {
    return { ran: true, result: await run(career) };
  } catch (error) {
    if (!(error instanceof CareerMovedOn)) throw error;
    const current = await read();
    // Still at the revision of the call: it did not lose to another call, so it is no repeat.
    if (judgeCall(current, call, fits) === 'run') throw error;
    return { ran: false, career: current };
  }
}
