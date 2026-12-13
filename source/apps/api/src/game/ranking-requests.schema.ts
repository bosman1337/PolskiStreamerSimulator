import type { RankingSubmissionRequest } from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';

/**
 * The shapes of the two ranking calls (docs/18-ranking.md). The rules of the nick (its length, its
 * characters) need the settings, so the service checks them; a nick far beyond any limit stops
 * here, before it is measured.
 */
const NICK_FIELD_MAX = 200;
const REVISION_MAX = 2_147_483_647;

const submissionBody = z
  .object({
    revision: z.number().int().min(0).max(REVISION_MAX),
    nick: z.string().max(NICK_FIELD_MAX),
  })
  .strict() satisfies z.ZodType<RankingSubmissionRequest>;

/** A settings version: a whole number from 1 up, in the digits of an `int4`. */
const rankingQuery = z.object({
  settingsVersion: z
    .string()
    .regex(/^[1-9]\d{0,9}$/, { message: 'This is not a settings version.' })
    .transform(Number)
    .refine((version) => version <= REVISION_MAX, {
      message: 'This is not a settings version.',
    })
    .optional(),
});

/** For `@Body(...)` of `POST /api/careers/current/ranking`. */
export const rankingSubmissionPipe = new ZodValidationPipe(submissionBody);
/** For `@Query(...)` of `GET /api/ranking`. */
export const rankingQueryPipe = new ZodValidationPipe(rankingQuery);
