import {
  EQUIPMENT_ITEMS,
  RESULT_TIERS,
  SITUATION_TYPES,
  type CareerStats,
  type CheckResult,
  type ChoiceId,
  type EffectView,
  type Situation,
  type Sponsor,
  type WeeklySettlement,
} from '@pss/shared';
import { z } from 'zod';
import type { Cast, ChatLineRecord } from '../rules/index.js';
import {
  outcomeEffectsSchema,
  sponsorEffectsSchema,
} from './effects-schema.js';

// What `careers.pending_step` holds (docs/08-tech.md, "Failure and edge cases": the situation
// shown to the player is stored with the step). A stored step keeps the TEMPLATES of its texts
// and the names drawn for them (the cast), not the final texts: streamer-friendly mode is a
// property of each request, so the texts are filled, and masked, when the step is read
// (`step-view.ts`). Everything the player has to see before choosing is copied here, so a later
// edit of the content changes nothing about a step that is already on screen.
//
// The type is internal to the API: the game sees only the view made from it. It has to outlive
// deploys, so it only changes by gaining a field that has a default (a missing field reads as
// that default); anything else needs a migration of the stored data. It is read through the
// schema below, never trusted.

/** The part of a sponsor that an offer needs; the sponsor's range is not part of the deal. */
export type SponsorSnapshot = Pick<
  Sponsor,
  'id' | 'name' | 'description' | 'effects'
>;

/** The part of a situation that the player sees and that the outcome needs. */
export type SituationSnapshot = Pick<Situation, 'id' | 'text' | 'choices'>;

export interface StoredSponsorOffer {
  kind: 'sponsorOffer';
  sponsor: SponsorSnapshot;
  cast: Cast;
}

export interface StoredSituation {
  kind: 'situation';
  /** The additional situation of the week. */
  extra: boolean;
  situation: SituationSnapshot;
  cast: Cast;
  /** The chat shown with the situation, as text (docs/19-chat.md); [] when nothing fits. */
  chat: ChatLineRecord[];
}

/**
 * The outcome of the choice just taken, written by CAR-3. Effects are kept in their final form
 * (they hold no text); the texts are templates, filled with `cast` when the step is read.
 */
export interface StoredOutcome {
  kind: 'outcome';
  /** Whether the situation was the additional one: it decides what `continue` leads to. */
  extra: boolean;
  cast: Cast;
  choice: { id: ChoiceId; label: string };
  check: CheckResult | null;
  text: string;
  cost: number;
  effects: EffectView[];
  before: CareerStats;
  after: CareerStats;
  ending: 'bankruptcy' | 'endedByOutcome' | null;
  /** The chat that reacts to the result, as text (docs/19-chat.md); [] when nothing fits. */
  chat: ChatLineRecord[];
}

export interface StoredBetweenStreams {
  kind: 'betweenStreams';
  settlement: WeeklySettlement;
}

/**
 * The end of the career. How it ended is the career's own `end_reason`, the weeks survived follow
 * from `lastSettlement`, and the score and the ranking entry are worked out when the step is
 * read, so none of them is kept here.
 */
export interface StoredSummary {
  kind: 'summary';
  /** The template of the outcome text that ended the career; otherwise null. */
  endingText: string | null;
  /** The cast of the situation that `endingText` belongs to. */
  cast: Cast;
  /** The settlement that ended the career; null when an outcome ended it. */
  lastSettlement: WeeklySettlement | null;
}

export type StoredStep =
  | StoredSponsorOffer
  | StoredSituation
  | StoredOutcome
  | StoredBetweenStreams
  | StoredSummary;

/**
 * The call that made the step, kept so that a repeat of it (a lost answer, a double click) is
 * recognised and gets the current state instead of being run twice (docs/08-tech.md).
 * It is the endpoint, the revision the call was made from and the values that make two calls
 * the same one, such as the chosen choice. `purchase` and `next-week` act on the same step, so
 * two purchases of one item are two calls, told apart by their revisions.
 */
export interface StepCall {
  name:
    'sponsor' | 'choice' | 'continue' | 'purchase' | 'next-week' | 'ranking';
  revision: number;
  args: Record<string, string | number | boolean>;
}

/** What `pending_step` holds: the step and the call that led to it (null for the first step). */
export interface StepEnvelope {
  step: StoredStep;
  madeBy: StepCall | null;
}

const wholeNumber = z.number().int();
const text = z.string();

/** The names drawn for a step or a held status; also how `career_statuses.cast_names` is read. */
export const castSchema = z.object({
  nazwa: text.optional(),
  nazwa2: text.optional(),
  nazwa3: text.optional(),
}) satisfies z.ZodType<Cast>;

const numberRange = z.object({ from: wholeNumber, to: wholeNumber });

const outcome = z.object({ text, effects: outcomeEffectsSchema });

const choiceBase = {
  id: z.string(),
  label: text,
  cost: wholeNumber,
  requirements: z.object({
    odklejka: numberRange.nullable(),
    statusId: z.string().nullable(),
  }),
};

const choice = z.discriminatedUnion('kind', [
  z.object({
    ...choiceBase,
    kind: z.literal('rolled'),
    situationType: z.enum(SITUATION_TYPES),
    threshold: wholeNumber,
    outcomes: z.object({
      criticalFailure: outcome,
      failure: outcome,
      success: outcome,
      criticalSuccess: outcome,
    }),
  }),
  z.object({ ...choiceBase, kind: z.literal('noRoll'), outcome }),
]);

const careerStats = z.object({
  money: wholeNumber,
  subscriptions: wholeNumber,
  odklejka: wholeNumber,
  equipment: z.object({
    microphone: wholeNumber,
    camera: wholeNumber,
    computer: wholeNumber,
    monitor: wholeNumber,
  }),
});

const checkResult = z.object({
  situationType: z.enum(SITUATION_TYPES),
  item: z.enum(EQUIPMENT_ITEMS),
  threshold: wholeNumber,
  modifier: wholeNumber,
  roll: wholeNumber,
  total: wholeNumber,
  tier: z.enum(RESULT_TIERS),
});

const weeklyEffect = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('growth'), percent: wholeNumber }),
  z.object({ kind: z.literal('weeklyPayment'), amount: wholeNumber }),
]);

const effectSource = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('outcome'), week: wholeNumber }),
  z.object({ kind: z.literal('sponsor'), sponsorId: z.string(), name: text }),
  z.object({ kind: z.literal('status'), statusId: z.string(), name: text }),
]);

const activeEffect = z.object({
  effect: weeklyEffect,
  weeksLeft: wholeNumber.nullable(),
  source: effectSource,
});

const settlement = z.object({
  week: wholeNumber,
  subscriptions: z.object({
    before: wholeNumber,
    basePercent: z.number(),
    baseGrowth: z.number(),
    effectsPercent: z.number(),
    growth: wholeNumber,
    after: wholeNumber,
  }),
  incomePerSubscription: wholeNumber,
  subscriptionIncome: wholeNumber,
  payments: z.array(z.object({ source: effectSource, amount: wholeNumber })),
  livingCosts: wholeNumber,
  money: z.object({ before: wholeNumber, after: wholeNumber }),
  expiredEffects: z.array(activeEffect),
});

/** A step stored before the chat existed has none: a missing field reads as no lines. */
const chatLines = z.array(z.object({ author: text, text })).default([]);

const effectView = z.union([
  z.object({ kind: z.literal('money'), amount: wholeNumber }),
  z.object({ kind: z.literal('subscriptions'), amount: wholeNumber }),
  z.object({
    kind: z.literal('subscriptionsPercent'),
    percent: wholeNumber,
    minimum: wholeNumber.nullable(),
  }),
  z.object({ kind: z.literal('odklejka'), amount: wholeNumber }),
  z.object({
    kind: z.literal('equipment'),
    item: z.enum(EQUIPMENT_ITEMS),
    levels: wholeNumber,
  }),
  z.object({
    kind: z.literal('grantStatus'),
    statusId: z.string(),
    statusName: text,
  }),
  z.object({ kind: z.literal('endCareer') }),
  z.object({
    kind: z.literal('growth'),
    percent: wholeNumber,
    weeks: wholeNumber.nullable(),
  }),
  z.object({
    kind: z.literal('weeklyPayment'),
    amount: wholeNumber,
    weeks: wholeNumber.nullable(),
  }),
]);

const storedOutcome = z.object({
  kind: z.literal('outcome'),
  extra: z.boolean(),
  cast: castSchema,
  choice: z.object({ id: z.string(), label: text }),
  check: checkResult.nullable(),
  text,
  cost: wholeNumber,
  effects: z.array(effectView),
  before: careerStats,
  after: careerStats,
  ending: z.enum(['bankruptcy', 'endedByOutcome']).nullable(),
  chat: chatLines,
}) satisfies z.ZodType<StoredOutcome>;

const storedStep = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('sponsorOffer'),
    sponsor: z.object({
      id: z.string(),
      name: text,
      description: text,
      effects: sponsorEffectsSchema,
    }),
    cast: castSchema,
  }),
  z.object({
    kind: z.literal('situation'),
    extra: z.boolean(),
    situation: z.object({ id: z.string(), text, choices: z.array(choice) }),
    cast: castSchema,
    chat: chatLines,
  }),
  storedOutcome,
  z.object({ kind: z.literal('betweenStreams'), settlement }),
  z.object({
    kind: z.literal('summary'),
    endingText: text.nullable(),
    cast: castSchema,
    lastSettlement: settlement.nullable(),
  }),
]) satisfies z.ZodType<StoredStep>;

const stepCall = z.object({
  name: z.enum([
    'sponsor',
    'choice',
    'continue',
    'purchase',
    'next-week',
    'ranking',
  ]),
  revision: wholeNumber,
  args: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
}) satisfies z.ZodType<StepCall>;

const stepEnvelope = z.object({
  step: storedStep,
  madeBy: stepCall.nullable().default(null),
}) satisfies z.ZodType<StepEnvelope, unknown>;

/**
 * Reads the stored outcome of a choice (`career_log.outcome`, the step the choice made). The
 * column is written only by the API, so a value that is not a valid outcome is a bug or a damaged
 * row: it throws an Error and nothing is guessed.
 */
export function readStoredOutcome(value: unknown): StoredOutcome {
  const parsed = storedOutcome.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      `the stored outcome of a choice cannot be read: ${parsed.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join('.')} ${issue.message}`)
        .join('; ')}`,
    );
  }
  return parsed.data;
}

/**
 * Reads `pending_step`. The column is written only by the API, so a value that is not a valid
 * envelope is a bug or a damaged row: it throws an Error, the call fails with 500 and nothing
 * is guessed.
 */
export function readEnvelope(value: unknown): StepEnvelope {
  const parsed = stepEnvelope.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      `the pending step of the career cannot be read: ${parsed.error.issues
        .slice(0, 3)
        .map((issue) => `${issue.path.join('.')} ${issue.message}`)
        .join('; ')}`,
    );
  }
  return parsed.data;
}
