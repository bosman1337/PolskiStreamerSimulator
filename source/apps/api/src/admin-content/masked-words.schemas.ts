import { ADMIN_CONTENT_LIMITS, type AdminMaskedWordInput } from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { contentText, LETTERS_AND_DIGITS } from './content-text.js';

const wordBody = z
  .object({
    // Lower case is what the database holds and masking compares: "Kabanos" is "kabanos".
    word: contentText({
      min: 1,
      max: ADMIN_CONTENT_LIMITS.maskedWordMaxLength,
      placeholders: 'none',
    })
      .refine((word) => LETTERS_AND_DIGITS.test(word), {
        message: 'Use letters and digits only.',
      })
      .transform((word) => word.toLowerCase()),
    stem: z.boolean(),
  })
  .strict() satisfies z.ZodType<AdminMaskedWordInput>;

/** For `@Body(...)` of `POST` and `PUT` of a masked word. */
export const maskedWordPipe = new ZodValidationPipe(wordBody);
