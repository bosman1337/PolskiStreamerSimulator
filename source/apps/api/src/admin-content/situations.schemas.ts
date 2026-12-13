import {
  ADMIN_SETTINGS_LIMITS,
  ADMIN_SITUATION_LIMITS,
  RESULT_TIERS,
  SITUATION_TYPES,
  type AdminSituationEnabledRequest,
  type AdminSituationInput,
} from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { odklejkaRange } from './chat-messages.schemas.js';
import { ID } from './content-http.js';
import { contentText } from './content-text.js';
import {
  isNegativeEffect,
  outcomeEffectSchema,
  statusIdSchema,
} from './effects.schemas.js';

// The body of a situation (docs/21-admin-situations.md). What needs the database (the choice ids
// of the stored situation, the statuses) is the service's check; everything else is here, with
// the path of the field in every message.

const LIMITS = ADMIN_SITUATION_LIMITS;

/** The odklejka of a choice: a range of 0–100 asks nothing, so it is stored as no range. */
const choiceOdklejka = odklejkaRange
  .nullable()
  .transform((range) =>
    range !== null && range.from === 0 && range.to === 100 ? null : range,
  );

const requirements = z
  .object({ odklejka: choiceOdklejka, statusId: statusIdSchema.nullable() })
  .strict();

const outcome = z
  .object({
    text: contentText({
      min: 1,
      max: LIMITS.outcomeTextMaxLength,
      placeholders: 'all',
    }),
    effects: z.array(outcomeEffectSchema).max(LIMITS.maxOutcomeEffects),
  })
  .strict();

const choiceBase = {
  id: z
    .string()
    .regex(ID, { message: 'This is not an id.' })
    .transform((id) => id.toLowerCase())
    .optional(),
  label: contentText({
    min: 1,
    max: LIMITS.labelMaxLength,
    placeholders: 'all',
  }),
  cost: z.number().int().min(0).max(LIMITS.maxCost),
  requirements,
};

const rolledChoice = z
  .object({
    kind: z.literal('rolled'),
    ...choiceBase,
    situationType: z.enum(SITUATION_TYPES),
    threshold: z.number().int().min(1).max(ADMIN_SETTINGS_LIMITS.maxThreshold),
    outcomes: z
      .object(
        Object.fromEntries(RESULT_TIERS.map((tier) => [tier, outcome])) as {
          [Tier in (typeof RESULT_TIERS)[number]]: typeof outcome;
        },
      )
      .strict(),
  })
  .strict();

const noRollChoice = z
  .object({ kind: z.literal('noRoll'), ...choiceBase, outcome })
  .strict()
  .refine((choice) => choice.outcome.effects.some(isNegativeEffect), {
    message: 'A choice without a roll needs an effect that is a loss.',
    path: ['outcome', 'effects'],
  });

const choice = z.discriminatedUnion('kind', [rolledChoice, noRollChoice]);

const weeks = z
  .object({
    from: z.number().int().min(1).max(ADMIN_SETTINGS_LIMITS.maxWeeks),
    to: z.number().int().min(1).max(ADMIN_SETTINGS_LIMITS.maxWeeks),
  })
  .strict()
  .refine((range) => range.from <= range.to, {
    message: 'The range must not end before it starts.',
    path: ['to'],
  });

/** Whether a choice asks nothing: no cost, no odklejka range, no status. */
function isFree(candidate: z.output<typeof choice>): boolean {
  return (
    candidate.cost === 0 &&
    candidate.requirements.odklejka === null &&
    candidate.requirements.statusId === null
  );
}

const situationBody = z
  .object({
    title: contentText({
      min: 1,
      max: LIMITS.titleMaxLength,
      placeholders: 'none',
    }),
    text: contentText({
      min: 1,
      max: LIMITS.textMaxLength,
      placeholders: 'all',
    }),
    enabled: z.boolean(),
    odklejka: odklejkaRange,
    weeks: weeks.nullable(),
    requiredStatusId: statusIdSchema.nullable(),
    priority: z.boolean(),
    sourceNote: contentText({
      min: 0,
      max: LIMITS.sourceNoteMaxLength,
      placeholders: 'none',
    })
      .nullable()
      .transform((note) => (note === '' ? null : note)),
    choices: z
      .array(choice)
      .min(LIMITS.minChoices, { message: 'A situation has 2 or 3 choices.' })
      .max(LIMITS.maxChoices, { message: 'A situation has 2 or 3 choices.' }),
  })
  .strict()
  .superRefine((situation, context) => {
    if (!situation.choices.some(isFree)) {
      context.addIssue({
        code: 'custom',
        path: ['choices'],
        message:
          'At least one choice must cost nothing and ask nothing of the player.',
      });
    }
    const seen = new Set<string>();
    for (const [index, candidate] of situation.choices.entries()) {
      if (candidate.id === undefined) continue;
      if (seen.has(candidate.id)) {
        context.addIssue({
          code: 'custom',
          path: ['choices', index, 'id'],
          message: 'Two choices have this id.',
        });
      }
      seen.add(candidate.id);
    }
  }) satisfies z.ZodType<AdminSituationInput>;

const enabledBody = z
  .object({ enabled: z.boolean() })
  .strict() satisfies z.ZodType<AdminSituationEnabledRequest>;

/** For `@Body(...)` of `POST` and `PUT` of a situation. */
export const situationPipe = new ZodValidationPipe(situationBody);

/** For `@Body(...)` of `PUT <id>/enabled`. */
export const situationEnabledPipe = new ZodValidationPipe(enabledBody);
