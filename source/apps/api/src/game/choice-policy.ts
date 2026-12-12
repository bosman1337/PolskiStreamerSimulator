import type { CareerState, Choice, NumberRange, StatusId } from '@pss/shared';

/** Why a choice cannot be taken now: the facts, without the names the view adds. */
export type Blocker =
  | { reason: 'odklejka'; required: NumberRange }
  | { reason: 'status'; statusId: StatusId }
  | { reason: 'money'; cost: number };

/**
 * What stops a choice from being taken with this state; empty when it can be. One rule for
 * the locks the player sees and for the call that takes the choice, so they never disagree.
 * A choice that costs nothing is never stopped by money, whatever it is: it can be taken below
 * 0 too, so the player can always act (docs/02-core-loop.md).
 */
export function blockersOf(choice: Choice, state: CareerState): Blocker[] {
  const { stats, statusIds } = state;
  const blockers: Blocker[] = [];
  const { odklejka, statusId } = choice.requirements;
  if (
    odklejka !== null &&
    (stats.odklejka < odklejka.from || stats.odklejka > odklejka.to)
  ) {
    blockers.push({ reason: 'odklejka', required: odklejka });
  }
  if (statusId !== null && !statusIds.includes(statusId)) {
    blockers.push({ reason: 'status', statusId });
  }
  if (choice.cost > 0 && choice.cost > stats.money) {
    blockers.push({ reason: 'money', cost: choice.cost });
  }
  return blockers;
}
