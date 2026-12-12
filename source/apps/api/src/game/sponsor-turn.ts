import type { CareerState, Status, StatusId } from '@pss/shared';
import { acceptSponsor } from '../rules/index.js';
import { grantedStatuses, type GrantedStatus } from './named-cast.js';
import type { StoredStep, StoredSponsorOffer } from './step-record.js';
import { openSituation, type WeekInput } from './week-steps.js';

// Answering a sponsor offer, docs/05-career.md ("Sponsors") and docs/rules/rul-5-sponsor-offer.md:
// the player accepts or declines, with no roll. Declining leaves nothing behind. Accepting applies
// the sponsor's terms (RUL-2 `acceptSponsor`): money effects may take money below 0 and
// bankruptcy is checked right away, since the player saw the whole terms first. Pure: the state,
// the content and the random source come in; the new state and step come out.
//
// The draws, in this order: the names of the statuses the terms grant (none for a decline),
// then, when the career goes on, the week's situation and its names (`openSituation`).

export interface SponsorTurnInput {
  /** The week as it stands (the state before the answer), with the content and the random source. */
  week: WeekInput;
  /** Every status, hidden ones too: the terms of a sponsor may grant one. */
  statuses: ReadonlyMap<StatusId, Status>;
  step: StoredSponsorOffer;
  accept: boolean;
}

export interface SponsorTurn {
  state: CareerState;
  step: StoredStep;
  granted: GrantedStatus[];
}

/**
 * Answers the offer. When accepting ends the career (the terms drove money below the bankruptcy
 * limit, or they end the career), the next step is the summary, with no outcome text and no
 * settlement: the sponsor's terms ended it before the week's settlement ran.
 */
export function answerSponsor(input: SponsorTurnInput): SponsorTurn {
  const { week, statuses, step } = input;
  if (!input.accept) {
    return { ...openSituation(week, false), granted: [] };
  }
  const after = acceptSponsor(
    week.state,
    step.sponsor,
    statuses,
    week.settings,
  );
  const source = {
    phrases: week.content.phrases,
    nickname: week.nickname,
    limits: week.limits,
    random: week.random,
  };
  const granted = grantedStatuses(
    week.state,
    after,
    statuses,
    source,
    step.cast,
  );
  if (after.endReason !== null) {
    return {
      state: after,
      granted,
      step: {
        kind: 'summary',
        endingText: null,
        cast: {},
        lastSettlement: null,
      },
    };
  }
  return { ...openSituation({ ...week, state: after }, false), granted };
}
