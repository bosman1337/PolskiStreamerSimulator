import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../errors/api-error.js';
import type { StepCall, StepEnvelope, StoredStep } from './step-record.js';

// The protocol of every call that moves a career on (docs/08-tech.md, "API"; `StepRequest` in
// @pss/shared): the call carries the revision of the view it was made from, and the API runs it
// only when that revision is current and the call fits the pending step. A repeat of the last
// accepted call is not run again. Anything else is a 409.

/** The career as a call to it sees it. */
export interface CareerPosition {
  revision: number;
  envelope: StepEnvelope;
}

/** What to do with a call: run it, or answer with the current state because it was already run. */
export type Judgement = 'run' | 'repeat';

const MOVED_ON = 'The career has moved on. Load it again.';

export function conflict(): ApiException {
  return new ApiException(HttpStatus.CONFLICT, 'conflict', MOVED_ON);
}

/**
 * `moveCareer` lost to another call: the career is no longer at the revision this call was
 * judged at. A 409 like any other, but one that `runCareerCall` tells apart, to look again at
 * who won.
 */
export class CareerMovedOn extends ApiException {
  /** `reason` is what a caller that is not a repeat is told; it defaults to the general message. */
  constructor(reason: string = MOVED_ON) {
    super(HttpStatus.CONFLICT, 'conflict', reason);
  }
}

function sameArgs(a: StepCall['args'], b: StepCall['args']): boolean {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && a[key] === b[key])
  );
}

/** The same endpoint, made from the same revision, with the same values. */
export function isSameCall(a: StepCall, b: StepCall): boolean {
  return (
    a.name === b.name && a.revision === b.revision && sameArgs(a.args, b.args)
  );
}

/**
 * Judges a call against the career. `fits` are the kinds of step the endpoint acts on
 * (`/choice` acts on a `situation`, `/purchase` and `/next-week` on `betweenStreams`).
 *
 * - The revision is current and the step fits: `run`.
 * - The call repeats the one that made the current step (the same endpoint, the same revision
 *   it was made from and the same values): `repeat`. A second purchase of one item is another
 *   call: it is made from the next revision.
 * - Anything else, the right revision with the wrong step included: 409 `conflict`.
 */
export function judgeCall(
  career: CareerPosition,
  call: StepCall,
  fits: readonly StoredStep['kind'][],
): Judgement {
  if (call.revision === career.revision) {
    if (fits.includes(career.envelope.step.kind)) return 'run';
    throw conflict();
  }
  const { madeBy } = career.envelope;
  if (madeBy !== null && isSameCall(madeBy, call)) return 'repeat';
  throw conflict();
}
