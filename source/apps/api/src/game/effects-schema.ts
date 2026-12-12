import {
  EQUIPMENT_ITEMS,
  type OutcomeEffect,
  type SponsorEffect,
  type StatusEffect,
} from '@pss/shared';
import { z } from 'zod';

// The effects of content rows (docs/04-events.md, "Effects catalog"). The admin panel validates
// them when it saves (ADM-3); a row that does not fit is a bug somewhere else, so the game reads
// it through a schema and gets one clear error here instead of a wrong number in a career.

const wholeNumber = z.number().int();

const growth = z.object({ kind: z.literal('growth'), percent: wholeNumber });
const weeklyPayment = z.object({
  kind: z.literal('weeklyPayment'),
  amount: wholeNumber,
});
const money = z.object({ kind: z.literal('money'), amount: wholeNumber });
const subscriptions = z.object({
  kind: z.literal('subscriptions'),
  amount: wholeNumber,
});
const subscriptionsPercent = z.object({
  kind: z.literal('subscriptionsPercent'),
  percent: wholeNumber,
  minimum: wholeNumber.nullable(),
});
const odklejka = z.object({ kind: z.literal('odklejka'), amount: wholeNumber });
const equipment = z.object({
  kind: z.literal('equipment'),
  item: z.enum(EQUIPMENT_ITEMS),
  levels: wholeNumber,
});
const grantStatus = z.object({
  kind: z.literal('grantStatus'),
  statusId: z.string().min(1),
});
const endCareer = z.object({ kind: z.literal('endCareer') });

/** The weekly effects of an outcome last a number of weeks (docs/04-events.md). */
const duration = { weeks: wholeNumber.min(1) };

export const outcomeEffectsSchema = z.array(
  z.discriminatedUnion('kind', [
    money,
    subscriptions,
    subscriptionsPercent,
    odklejka,
    equipment,
    grantStatus,
    endCareer,
    growth.extend(duration),
    weeklyPayment.extend(duration),
  ]),
) satisfies z.ZodType<OutcomeEffect[]>;

export const sponsorEffectsSchema = z.array(
  z.discriminatedUnion('kind', [
    money,
    subscriptions,
    subscriptionsPercent,
    odklejka,
    equipment,
    grantStatus,
    endCareer,
    growth,
    weeklyPayment,
  ]),
) satisfies z.ZodType<SponsorEffect[]>;

export const statusEffectsSchema = z.array(
  z.discriminatedUnion('kind', [growth, weeklyPayment]),
) satisfies z.ZodType<StatusEffect[]>;
