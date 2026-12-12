import {
  RESULT_TIERS,
  type CareerLogEntry,
  type CareerState,
  type GameplaySettings,
  type Outcome,
  type Situation,
  type StatusId,
} from '@pss/shared';
import type { Random } from './random.js';

// Drawing a situation, docs/rules/rul-4-situation-draw.md: which situations are eligible,
// priority first, unused first, the fallback to the one used longest ago, status offers that come
// back after `statusOfferRetryWeeks`, and the chance of the week's extra situation.

/** The outcomes of a situation in the order the rules read them. */
function outcomesOf(situation: Situation): Outcome[] {
  return situation.choices.flatMap((choice) =>
    choice.kind === 'rolled'
      ? RESULT_TIERS.map((tier) => choice.outcomes[tier])
      : [choice.outcome],
  );
}

/**
 * The statuses a situation offers: the `grantStatus` effects of the outcomes of its choices, in
 * the order of the choices and, for a rolled choice, of `RESULT_TIERS`. Each status appears once,
 * where it first appears.
 */
export function offeredStatusIds(situation: Situation): StatusId[] {
  const ids = new Set<StatusId>();
  for (const outcome of outcomesOf(situation)) {
    for (const effect of outcome.effects) {
      if (effect.kind === 'grantStatus') ids.add(effect.statusId);
    }
  }
  return [...ids];
}

interface Considered {
  situation: Situation;
  offers: StatusId[];
  /** Position of the situation's last entry in the history; -1 when it was never drawn. */
  lastPosition: number;
  lastWeek: number;
}

/**
 * Draws the week's next situation, or returns null when nothing is eligible (the week then
 * passes with the settlement alone). `history` is the career log, oldest first; entries of
 * situations that are not in `situations`, such as removed ones, are ignored. The candidates
 * keep the order in which `situations` is passed, so a drawn number always means the same
 * situation.
 *
 * Draws: one `random.int(0, n - 1)` when there are fresh candidates, even a single one; none
 * for the fallback and none when nothing is eligible.
 */
export function drawSituation(
  situations: readonly Situation[],
  state: CareerState,
  history: readonly Pick<CareerLogEntry, 'situationId' | 'week'>[],
  settings: GameplaySettings,
  random: Random,
): Situation | null {
  if (state.endReason !== null) {
    throw new RangeError(`the career has ended (${state.endReason})`);
  }
  const { week } = state;
  if (
    !Number.isInteger(week) ||
    week < 1 ||
    week > settings.careerLengthWeeks
  ) {
    throw new RangeError(
      `week ${week} is outside 1..${settings.careerLengthWeeks}`,
    );
  }

  const lastDraws = new Map<string, { position: number; week: number }>();
  history.forEach((entry, position) => {
    lastDraws.set(entry.situationId, { position, week: entry.week });
  });

  const fresh: Situation[] = [];
  const fallback: Considered[] = [];
  for (const situation of situations) {
    const last = lastDraws.get(situation.id);
    const considered: Considered = {
      situation,
      offers: offeredStatusIds(situation),
      lastPosition: last?.position ?? -1,
      lastWeek: last?.week ?? 0,
    };
    // Not twice in one week, so the extra situation never repeats the first one.
    if (!isEligible(considered, state) || considered.lastWeek === week)
      continue;
    const unused = last === undefined;
    const offersStatus = considered.offers.length > 0;
    if (
      unused ||
      (offersStatus &&
        week - considered.lastWeek >= settings.statusOfferRetryWeeks)
    ) {
      fresh.push(situation);
    } else if (!offersStatus) {
      fallback.push(considered);
    }
  }

  if (fresh.length > 0) {
    const pool = priorityFirst(fresh, (situation) => situation.priority);
    return pool[random.int(0, pool.length - 1)]!;
  }
  if (fallback.length > 0) {
    const pool = priorityFirst(fallback, (item) => item.situation.priority);
    // The entries of the log have distinct positions, so the earliest one is unique.
    const longestAgo = [...pool].sort(
      (x, y) => x.lastPosition - y.lastPosition,
    )[0]!;
    return longestAgo.situation;
  }
  return null;
}

/** The priority items when there are any, otherwise all of them. */
function priorityFirst<T>(items: T[], isPriority: (item: T) => boolean): T[] {
  const priority = items.filter(isPriority);
  return priority.length > 0 ? priority : items;
}

function isEligible(
  { situation, offers }: Considered,
  state: CareerState,
): boolean {
  const { odklejka } = state.stats;
  const held = new Set(state.statusIds);
  return (
    situation.enabled &&
    odklejka >= situation.odklejka.from &&
    odklejka <= situation.odklejka.to &&
    (situation.weeks === null ||
      (state.week >= situation.weeks.from &&
        state.week <= situation.weeks.to)) &&
    (situation.requiredStatusId === null ||
      held.has(situation.requiredStatusId)) &&
    // A situation that offers statuses is only worth drawing while one of them is missing.
    (offers.length === 0 || offers.some((id) => !held.has(id)))
  );
}

/** Whether the week gets an extra situation: one draw, even at 0% and 100%. */
export function rollExtraSituation(
  settings: GameplaySettings,
  random: Random,
): boolean {
  return random.int(1, 100) <= settings.extraSituationChancePercent;
}
