import { ADMIN_CONTENT_LIMITS, type AdminStatusInput } from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { contentText } from './content-text.js';
import { statusEffectSchema } from './effects.schemas.js';

const statusBody = z
  .object({
    name: contentText({
      min: 1,
      max: ADMIN_CONTENT_LIMITS.nameMaxLength,
      placeholders: 'none',
    }),
    description: contentText({
      min: 0,
      max: ADMIN_CONTENT_LIMITS.descriptionMaxLength,
      placeholders: 'all',
    }),
    effects: z.array(statusEffectSchema).max(ADMIN_CONTENT_LIMITS.maxEffects),
  })
  .strict() satisfies z.ZodType<AdminStatusInput>;

/** For `@Body(...)` of `POST` and `PUT` of a status. */
export const statusPipe = new ZodValidationPipe(statusBody);
