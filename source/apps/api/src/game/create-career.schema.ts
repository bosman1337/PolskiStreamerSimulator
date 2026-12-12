import { type CreateCareerRequest, GENDERS } from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';

/**
 * The shape of `POST /api/careers`. The rules of the nickname (its length, its characters) and
 * the starting point (it exists in the settings the career plays on) need the settings, so the
 * service checks them; a nickname far beyond any limit stops here, before it is measured.
 */
const NICKNAME_FIELD_MAX = 200;

const createCareerBody = z
  .object({
    nickname: z.string().max(NICKNAME_FIELD_MAX),
    gender: z.enum(GENDERS),
    startingPointId: z.string().min(1).max(64),
  })
  .strict() satisfies z.ZodType<CreateCareerRequest>;

/** For `@Body(...)` of `POST /api/careers`. */
export const createCareerPipe = new ZodValidationPipe(createCareerBody);
