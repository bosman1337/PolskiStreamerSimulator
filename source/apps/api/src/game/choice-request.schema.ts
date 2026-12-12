import type { ChoiceRequest } from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';

/**
 * The shape of `POST /api/careers/current/choice`. Whether the choice belongs to the pending
 * situation, and whether the career can take it now, is the service's to judge: it needs the
 * career. A choice id is a UUID; anything longer than a reasonable id stops here.
 */
const REVISION_MAX = 2_147_483_647;

const choiceBody = z
  .object({
    revision: z.number().int().min(0).max(REVISION_MAX),
    choiceId: z.string().min(1).max(64),
  })
  .strict() satisfies z.ZodType<ChoiceRequest>;

/** For `@Body(...)` of `POST /api/careers/current/choice`. */
export const choicePipe = new ZodValidationPipe(choiceBody);
