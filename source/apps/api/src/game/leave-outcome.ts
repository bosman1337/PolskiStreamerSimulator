import type { CareerState } from '@pss/shared';
import { rollExtraSituation } from '../rules/index.js';
import type { StoredOutcome, StoredStep } from './step-record.js';
import { openSituation, settle, type WeekInput } from './week-steps.js';

// Leaving an outcome, docs/02-core-loop.md ("Week sequence", steps 4 to 6): when the outcome ended
// the career the next step is the summary; otherwise, after the week's first situation, the
// chance of the extra situation gives one more, and after the extra one (or when the chance
// fails) the week is settled. Pure: the state, the content and the random source come in.
//
// The draws, in this order: the d100 of the extra situation (none after an extra situation or an
// outcome that ended the career), then the situation and its names (`openSituation`).

export interface Left {
  state: CareerState;
  step: StoredStep;
}

/** The step after `outcome`. `week.state` is the state the outcome left. */
export function leaveOutcome(week: WeekInput, outcome: StoredOutcome): Left {
  const { state } = week;
  if (state.endReason !== null) {
    if (outcome.ending !== state.endReason) {
      throw new RangeError(
        `the career ended as ${state.endReason}, the outcome says ${outcome.ending}`,
      );
    }
    // The text the outcome ended the career with is the ending text of the summary.
    return {
      state,
      step: {
        kind: 'summary',
        endingText: outcome.text,
        cast: outcome.cast,
        lastSettlement: null,
      },
    };
  }
  if (!outcome.extra && rollExtraSituation(week.settings, week.random)) {
    return openSituation(week, true);
  }
  return settle(week);
}
