import { ADMIN_CONTENT_LIMITS, type AdminSponsorInput } from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { odklejkaRange } from './chat-messages.schemas.js';
import { contentText } from './content-text.js';
import { sponsorEffectSchema } from './effects.schemas.js';

const sponsorBody = z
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
    odklejka: odklejkaRange,
    effects: z
      .array(sponsorEffectSchema)
      .min(1, { message: 'A sponsor needs at least one effect.' })
      .max(ADMIN_CONTENT_LIMITS.maxEffects),
  })
  .strict() satisfies z.ZodType<AdminSponsorInput>;

/** For `@Body(...)` of `POST` and `PUT` of a sponsor. */
export const sponsorPipe = new ZodValidationPipe(sponsorBody);
