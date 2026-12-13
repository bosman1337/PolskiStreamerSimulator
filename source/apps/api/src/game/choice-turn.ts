import type {
  CareerState,
  ChatMessage,
  CheckResult,
  Choice,
  EffectView,
  GameplaySettings,
  NicknamePhrase,
  Outcome,
  Status,
  StatusId,
} from '@pss/shared';
import {
  applyOutcome,
  checkFacts,
  drawChat,
  payChoiceCost,
  rollCheck,
  type NicknameLimits,
  type Random,
} from '../rules/index.js';
import { effectViewOf } from './effect-view.js';
import { grantedStatuses, type GrantedStatus } from './named-cast.js';
import type { StoredOutcome, StoredSituation } from './step-record.js';

// Taking a choice, docs/02-core-loop.md and docs/rules (RUL-1, RUL-2, RUL-7): pay the cost, roll
// the check, apply the effects of the outcome that came up, and draw the names of the statuses
// it grants. Pure: the state, the content and the random source come in, and the new state and
// the stored outcome come out. Writing them down is the endpoint's (`take-choice.service.ts`).
//
// The draws, in this order, are part of the behaviour: the d20 of the check (none for a choice
// without a roll), then, for each status the outcome granted in the order it was granted, the
// names of its description that the step's cast lacks, then the chat that reacts to the result
// (docs/19-chat.md): the draws of the chat come last.

export interface ChoiceTurnInput {
  state: CareerState;
  settings: GameplaySettings;
  /** Every status, hidden ones too: an outcome may grant one and the rules look it up. */
  statuses: ReadonlyMap<StatusId, Status>;
  /** The situation the player took the choice in, as it was stored with the step. */
  step: StoredSituation;
  choice: Choice;
  nickname: string;
  phrases: readonly NicknamePhrase[];
  /** The pool of chat messages, in creation order (then id). */
  chatMessages: readonly ChatMessage[];
  limits: NicknameLimits;
  random: Random;
  /** Told the fault of the chat content that ended the chat of the step (it is logged). */
  onChatFault: (fault: string) => void;
}

export interface ChoiceTurn {
  /** The career after the cost and the effects; it has ended when `step.ending` is set. */
  state: CareerState;
  step: StoredOutcome;
  granted: GrantedStatus[];
}

/**
 * Takes the choice. The caller has checked that nothing blocks it (`blockersOf`); a cost the
 * money cannot pay is a `RangeError`, a broken precondition and not a mistake of the player.
 */
export function takeChoice(input: ChoiceTurnInput): ChoiceTurn {
  const { state, settings, statuses, step, choice } = input;
  const paid = payChoiceCost(state, choice.cost);
  let check: CheckResult | null = null;
  let outcome: Outcome;
  if (choice.kind === 'rolled') {
    check = rollCheck(
      checkFacts(choice, state.stats.equipment, settings.equipment),
      input.random,
    );
    outcome = choice.outcomes[check.tier];
  } else {
    outcome = choice.outcome;
  }
  const after = applyOutcome(paid, outcome.effects, statuses, settings);

  // `applyOutcome` has refused a status the content does not have, so every id here exists.
  const statusName = (id: StatusId): string => statuses.get(id)!.name;
  const effects: EffectView[] = outcome.effects.map((effect) =>
    effectViewOf(effect, null, statusName),
  );
  const granted = grantedStatuses(state, after, statuses, input, step.cast);

  if (after.endReason === 'completed') {
    throw new RangeError('an outcome never completes a career');
  }
  // The viewers differ from every name already on the step: the player, the cast of the
  // situation, and the names of the statuses the outcome granted and of their descriptions.
  const { lines: chat, fault } = drawChat(
    input.chatMessages,
    after.stats.odklejka,
    { kind: 'outcome', tier: check === null ? null : check.tier },
    input.phrases,
    [
      input.nickname,
      ...Object.values(step.cast),
      ...granted.flatMap((status) => [
        statusName(status.statusId),
        ...Object.values(status.cast),
      ]),
    ],
    input.limits,
    input.random,
  );
  if (fault !== null) input.onChatFault(fault);
  return {
    state: after,
    granted,
    step: {
      kind: 'outcome',
      extra: step.extra,
      cast: step.cast,
      choice: { id: choice.id, label: choice.label },
      check,
      text: outcome.text,
      cost: choice.cost,
      effects,
      before: state.stats,
      after: after.stats,
      ending: after.endReason,
      chat,
    },
  };
}
