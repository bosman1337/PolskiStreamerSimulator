import {
  type AdminNicknamePhraseInput,
  NICKNAME_PHRASE_KINDS,
} from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { contentText, LETTERS_AND_DIGITS } from './content-text.js';

/**
 * The longest phrase is the longest nickname minus two (docs/16-admin-content.md), and the
 * longest nickname is a setting with no upper bound, so the service checks that. This is only a
 * ceiling against absurd values, far above any setting: the body is 16 kB at most.
 */
const PHRASE_CEILING = 4000;

const phraseBody = z
  .object({
    text: contentText({
      min: 1,
      max: PHRASE_CEILING,
      placeholders: 'none',
    }).refine((text) => LETTERS_AND_DIGITS.test(text), {
      message: 'Use letters and digits only.',
    }),
    kind: z.enum(NICKNAME_PHRASE_KINDS),
  })
  .strict() satisfies z.ZodType<AdminNicknamePhraseInput>;

/** For `@Body(...)` of `POST` and `PUT` of a nickname phrase. */
export const phrasePipe = new ZodValidationPipe(phraseBody);
