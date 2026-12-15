import {
  ADMIN_SETTINGS_LIMITS,
  ADMIN_SITUATION_LIMITS,
  RESULT_TIERS,
  SUBSCRIPTIONS_MAX,
  type ChoiceAveragesRequest,
} from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { outcomeEffectSchema } from './effects.schemas.js';

// The body of `POST /api/admin/situation-editor/averages` (docs/21-admin-situations.md, "Chances
// and averages"): a rolled choice as drafted. The fields have the rules they have in the body of
// a situation, so the paths of the messages are the same without the `choices.N.` prefix. Nothing
// is read from the database, and the rules across a choice are not checked: the numbers are for
// a draft.

const outcome = z
  .object({
    effects: z
      .array(outcomeEffectSchema)
      .max(ADMIN_SITUATION_LIMITS.maxOutcomeEffects),
  })
  .strict();

const averagesBody = z
  .object({
    cost: z.number().int().min(0).max(ADMIN_SITUATION_LIMITS.maxCost),
    threshold: z.number().int().min(1).max(ADMIN_SETTINGS_LIMITS.maxThreshold),
    outcomes: z
      .object(
        Object.fromEntries(RESULT_TIERS.map((tier) => [tier, outcome])) as {
          [Tier in (typeof RESULT_TIERS)[number]]: typeof outcome;
        },
      )
      .strict(),
    subscriptions: z.number().int().min(0).max(SUBSCRIPTIONS_MAX),
  })
  .strict() satisfies z.ZodType<ChoiceAveragesRequest>;

/** For `@Body(...)` of `POST /api/admin/situation-editor/averages`. */
export const choiceAveragesPipe = new ZodValidationPipe(averagesBody);
