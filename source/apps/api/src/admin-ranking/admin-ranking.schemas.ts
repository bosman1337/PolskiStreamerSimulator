import {
  ADMIN_RANKING_LIMITS,
  ADMIN_RANKING_SORTS,
  ADMIN_RANKING_STATES,
  type AdminRankingSort,
  type AdminRankingState,
} from '@pss/shared';
import { z } from 'zod';
import type { PipeTransform } from '@nestjs/common';
import type { ApiErrorDetail } from '@pss/shared';
import { ValidationException } from '../errors/api-error.js';

// The query of `GET /api/admin/ranking/entries` (docs/23-admin-ranking.md). A query string
// holds text only, so the numbers are read from digits: a sign, a fraction, an exponent or a
// repeated parameter is not a number. A parameter that is not listed is a 400 (`.strict()`).

/** Nine digits at most, so the number stays far below the range of the database's integers. */
const WHOLE = /^[0-9]{1,9}$/;

const wholeFrom = (minimum: number) =>
  z
    .string()
    .regex(WHOLE, { message: `must be a whole number from ${minimum}` })
    .transform(Number)
    .refine((value) => value >= minimum, {
      message: `must be a whole number from ${minimum}`,
    });

const nick = z
  .string()
  .transform((value) => value.trim().normalize('NFC'))
  .refine(
    (value) => [...value].length <= ADMIN_RANKING_LIMITS.nickSearchMaxLength,
    {
      message: `must have at most ${ADMIN_RANKING_LIMITS.nickSearchMaxLength} characters`,
    },
  );

const queryBody = z.object({
  settingsVersion: wholeFrom(1).optional(),
  nick: nick.optional(),
  state: z.enum(ADMIN_RANKING_STATES).optional(),
  sort: z.enum(ADMIN_RANKING_SORTS).optional(),
  page: wholeFrom(1).optional(),
  pageSize: wholeFrom(1)
    .refine((value) => value <= ADMIN_RANKING_LIMITS.maxPageSize, {
      message: `must be at most ${ADMIN_RANKING_LIMITS.maxPageSize}`,
    })
    .optional(),
}); // A parameter that is not listed is refused by the pipe below, with its own name as the path.

/** The query with its defaults filled in, as the service reads it. */
export interface RankingListQuery {
  /** Undefined: the current version. */
  settingsVersion: number | undefined;
  /** Empty: no filter. */
  nick: string;
  state: AdminRankingState;
  sort: AdminRankingSort;
  page: number;
  pageSize: number;
}

const listQuery = queryBody.transform((query): RankingListQuery => ({
  settingsVersion: query.settingsVersion,
  nick: query.nick ?? '',
  state: query.state ?? 'all',
  sort: query.sort ?? 'place',
  page: query.page ?? 1,
  pageSize: query.pageSize ?? ADMIN_RANKING_LIMITS.defaultPageSize,
}));

const KNOWN = new Set(Object.keys(queryBody.shape));

/**
 * For `@Query(...)` of `GET /api/admin/ranking/entries`. A parameter that is not listed is a 400
 * with its own name as the path (Zod's `.strict()` would leave the path empty); the value of a
 * parameter is never repeated in a message.
 */
export class RankingListPipe implements PipeTransform {
  transform(value: unknown): RankingListQuery {
    const input =
      typeof value === 'object' && value !== null
        ? (value as Record<string, unknown>)
        : {};
    const unknown: ApiErrorDetail[] = Object.keys(input)
      .filter((key) => !KNOWN.has(key))
      .map((key) => ({
        path: key,
        message: 'is not a parameter of this call',
      }));
    const parsed = listQuery.safeParse(input);
    if (unknown.length === 0 && parsed.success) return parsed.data;
    const invalid: ApiErrorDetail[] = parsed.success
      ? []
      : parsed.error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message.slice(0, 200),
        }));
    throw new ValidationException([...invalid, ...unknown]);
  }
}

export const rankingListPipe = new RankingListPipe();
