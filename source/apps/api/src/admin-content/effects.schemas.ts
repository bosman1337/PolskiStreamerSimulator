import {
  ADMIN_CONTENT_LIMITS,
  ADMIN_SETTINGS_LIMITS,
  EQUIPMENT_ITEMS,
  type OutcomeEffect,
  type SponsorEffect,
  type StatusEffect,
} from '@pss/shared';
import { z } from 'zod';
import { ID } from './content-http.js';

// The effects of the catalog (docs/04-events.md) as the panel sends them, with the checks of
// docs/16-admin-content.md ("Effects"). Every number is whole, and an effect that moves nothing
// is a slip. Bounds catch typing errors; they do not make the numbers fit a column (that is a
// rule of the game, RUL-2 and RUL-3).

const { maxEffectAmount, maxEffectPercent, maxEquipmentLevels } =
  ADMIN_CONTENT_LIMITS;

/** A whole number, not 0, at most `max` either way. */
const moves = (max: number) =>
  z
    .number()
    .int()
    .min(-max)
    .max(max)
    .refine((value) => value !== 0, { message: 'The value cannot be 0.' });

const money = z
  .object({ kind: z.literal('money'), amount: moves(maxEffectAmount) })
  .strict();

const subscriptions = z
  .object({ kind: z.literal('subscriptions'), amount: moves(maxEffectAmount) })
  .strict();

const subscriptionsPercent = z
  .object({
    kind: z.literal('subscriptionsPercent'),
    percent: moves(maxEffectPercent),
    minimum: z.number().int().min(0).max(maxEffectAmount).nullable(),
  })
  .strict();

const odklejka = z
  .object({ kind: z.literal('odklejka'), amount: moves(100) })
  .strict();

const equipment = z
  .object({
    kind: z.literal('equipment'),
    item: z.enum(EQUIPMENT_ITEMS),
    levels: moves(maxEquipmentLevels),
  })
  .strict();

/**
 * Whether the status exists is the service's check: it needs the database. The id is kept in
 * lower case, as the database and the game have it: the game looks a status up by the exact id.
 */
export const statusIdSchema = z
  .string()
  .regex(ID, { message: 'This is not an id.' })
  .transform((id) => id.toLowerCase());

const grantStatus = z
  .object({ kind: z.literal('grantStatus'), statusId: statusIdSchema })
  .strict();

const endCareer = z.object({ kind: z.literal('endCareer') }).strict();

const growth = z
  .object({ kind: z.literal('growth'), percent: moves(maxEffectPercent) })
  .strict();

const weeklyPayment = z
  .object({
    kind: z.literal('weeklyPayment'),
    amount: moves(maxEffectAmount),
  })
  .strict();

/** What a status may carry: weekly effects only. */
export const statusEffectSchema = z.discriminatedUnion('kind', [
  growth,
  weeklyPayment,
]) satisfies z.ZodType<StatusEffect>;

/** What a sponsor may carry: every effect of the catalog, without a duration. */
export const sponsorEffectSchema = z.discriminatedUnion('kind', [
  money,
  subscriptions,
  subscriptionsPercent,
  odklejka,
  equipment,
  grantStatus,
  endCareer,
  growth,
  weeklyPayment,
]) satisfies z.ZodType<SponsorEffect>;

/** How many weekly settlements a weekly effect of an outcome takes part in (docs/21). */
const weeks = z.number().int().min(1).max(ADMIN_SETTINGS_LIMITS.maxWeeks);

/**
 * What an outcome of a situation may carry (docs/21-admin-situations.md): the effects of a
 * sponsor, and its weekly effects last a number of `weeks`.
 */
export const outcomeEffectSchema = z.discriminatedUnion('kind', [
  money,
  subscriptions,
  subscriptionsPercent,
  odklejka,
  equipment,
  grantStatus,
  endCareer,
  growth.extend({ weeks }).strict(),
  weeklyPayment.extend({ weeks }).strict(),
]) satisfies z.ZodType<OutcomeEffect>;

/**
 * Whether an effect is a loss for the player (docs/21, "A negative effect"): a choice without a
 * roll needs one. Odklejka is neither a gain nor a loss, and a status is never a loss.
 */
export function isNegativeEffect(effect: OutcomeEffect): boolean {
  switch (effect.kind) {
    case 'money':
    case 'subscriptions':
    case 'weeklyPayment':
      return effect.amount < 0;
    case 'subscriptionsPercent':
    case 'growth':
      return effect.percent < 0;
    case 'equipment':
      return effect.levels < 0;
    case 'endCareer':
      return true;
    case 'odklejka':
    case 'grantStatus':
      return false;
  }
}

/** The `statusId`s that effects name, in the order of the effects. */
export function grantedStatusIds(
  effects: readonly { kind: string; statusId?: string }[],
): string[] {
  return effects.flatMap((effect) =>
    effect.kind === 'grantStatus' && effect.statusId !== undefined
      ? [effect.statusId.toLowerCase()]
      : [],
  );
}
