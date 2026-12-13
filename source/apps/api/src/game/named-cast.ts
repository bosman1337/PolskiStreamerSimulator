import type {
  CareerState,
  NicknamePhrase,
  Status,
  StatusId,
} from '@pss/shared';
import {
  ContentError,
  drawCast,
  type Cast,
  type NicknameLimits,
  type Random,
} from '../rules/index.js';

/** What the names of a text are drawn from. */
export interface CastSource {
  phrases: readonly NicknamePhrase[];
  nickname: string;
  limits: NicknameLimits;
  random: Random;
}

/**
 * The names the texts of one situation, sponsor offer or held status need. A fault of the content
 * is re-thrown naming the content (`situation <id>`, `sponsor <id>`, `status <id>`), so the log
 * says what to fix; the message never holds the nickname of the player. `start` is the cast a
 * held status begins with (the cast of the step that grants it).
 */
export function drawNamedCast(
  what: string,
  texts: readonly string[],
  source: CastSource,
  start?: Cast,
): Cast {
  try {
    return drawCast(
      texts,
      source.phrases,
      source.nickname,
      source.limits,
      source.random,
      start,
    );
  } catch (error) {
    if (error instanceof ContentError) {
      throw new ContentError(`${what}: ${error.message}`, { cause: error });
    }
    throw error;
  }
}

/** A status a call granted, with the names its description uses (`career_statuses.cast_names`). */
export interface GrantedStatus {
  statusId: StatusId;
  cast: Cast;
}

/**
 * The statuses `after` holds and `before` did not, in the order they were granted, each with the
 * names its description needs that `start` (the cast of the step that grants them) lacks. One
 * draw sequence per status, in grant order: it is part of the behaviour of the call. The caller
 * has applied the effects, which refuse a status the content does not have, so every id exists.
 */
export function grantedStatuses(
  before: Pick<CareerState, 'statusIds'>,
  after: Pick<CareerState, 'statusIds'>,
  statuses: ReadonlyMap<StatusId, Status>,
  source: CastSource,
  start: Cast,
): GrantedStatus[] {
  return after.statusIds
    .filter((id) => !before.statusIds.includes(id))
    .map((statusId) => ({
      statusId,
      cast: drawNamedCast(
        `status ${statusId}`,
        [statuses.get(statusId)!.description],
        source,
        start,
      ),
    }));
}
