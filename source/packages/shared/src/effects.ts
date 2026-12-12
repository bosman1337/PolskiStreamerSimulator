import type { StatusId } from './common.js';
import type { EquipmentItem } from './rules.js';

/**
 * The effects catalog (docs/04-events.md). Outcomes of choices, sponsors and
 * statuses are all built from these entries.
 *
 * Instant effects apply once: when the outcome happens or the offer is
 * accepted. Weekly effects act in every weekly settlement while they last.
 * The limits are applied by the rules, not by these types: equipment stays
 * between level 1 and the maximum level, odklejka within 0–100 and
 * subscriptions at 0 or more; a change that would cross a limit is cut there.
 *
 * Money is in whole złoty and percentages are in percent (8 means 8%).
 * Negative values are losses.
 */

/** Money once: a donation (+500) or a fine (−300). */
export interface MoneyEffect {
  kind: 'money';
  amount: number;
}

/** Subscriptions once, by a fixed number (+50, −20). */
export interface SubscriptionsEffect {
  kind: 'subscriptions';
  amount: number;
}

/**
 * Subscriptions once, by a percentage of the current subscriptions (+8, −5).
 * The change is rounded down: +14% of 320 is +44, −5% of 330 is −17
 * (docs/03-stats-and-dice.md). `minimum`, when set, is the smallest size of
 * the change, in the direction of the percentage: +8% with a minimum of 10
 * adds at least 10 subscriptions.
 */
export interface SubscriptionsPercentEffect {
  kind: 'subscriptionsPercent';
  percent: number;
  minimum: number | null;
}

/** Odklejka once (+7, −5). */
export interface OdklejkaEffect {
  kind: 'odklejka';
  amount: number;
}

/** The level of one equipment item, up or down (+1 microphone, −1 computer). */
export interface EquipmentEffect {
  kind: 'equipment';
  item: EquipmentItem;
  levels: number;
}

/** Grants a status, which is then held for the rest of the career. */
export interface GrantStatusEffect {
  kind: 'grantStatus';
  statusId: StatusId;
}

/** Ends the career at once, e.g. a permanent ban. */
export interface EndCareerEffect {
  kind: 'endCareer';
}

/**
 * Changes the weekly subscription growth by a percentage of the base growth
 * (+50, −50). All active growth effects are added together
 * (docs/03-stats-and-dice.md, weekly growth formula).
 */
export interface GrowthEffect {
  kind: 'growth';
  percent: number;
}

/** Money in every weekly settlement: +300 zł a week, or a weekly cost. */
export interface WeeklyPaymentEffect {
  kind: 'weeklyPayment';
  amount: number;
}

export type InstantEffect =
  | MoneyEffect
  | SubscriptionsEffect
  | SubscriptionsPercentEffect
  | OdklejkaEffect
  | EquipmentEffect
  | GrantStatusEffect
  | EndCareerEffect;

export type WeeklyEffect = GrowthEffect | WeeklyPaymentEffect;

/** Any entry of the catalog. */
export type Effect = InstantEffect | WeeklyEffect;

export type EffectKind = Effect['kind'];

/** Every kind of effect, in the order the effects picker offers them. */
export const EFFECT_KINDS = [
  'money',
  'subscriptions',
  'subscriptionsPercent',
  'odklejka',
  'equipment',
  'grantStatus',
  'endCareer',
  'growth',
  'weeklyPayment',
] as const satisfies readonly EffectKind[];

/**
 * How long a weekly effect of an outcome lasts: the number of weekly
 * settlements it takes part in, starting with the settlement of the week it
 * was gained in. +50% growth for 4 weeks gained in week 5 counts in weeks 5–8.
 */
export interface Duration {
  weeks: number;
}

/** An effect of a choice's outcome; its weekly effects carry their duration. */
export type OutcomeEffect = InstantEffect | (WeeklyEffect & Duration);

/**
 * An effect of a sponsor. Its weekly effects last as long as the sponsor: the
 * sponsor duration of the gameplay settings (4 weeks by default).
 */
export type SponsorEffect = InstantEffect | WeeklyEffect;

/**
 * A permanent effect of a status, such as a weekly payment. It works in every
 * weekly settlement from the week the status is granted until the career ends.
 */
export type StatusEffect = WeeklyEffect;
