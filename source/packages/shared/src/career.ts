import type {
  CareerId,
  ChoiceId,
  IsoDateTime,
  RankingEntryId,
  SituationId,
  SponsorId,
  StartingPointId,
  StatusId,
} from './common.js';
import type { WeeklyEffect } from './effects.js';
import type {
  EquipmentItem,
  EquipmentLevels,
  ResultTier,
  SituationType,
} from './rules.js';

/** The numbers of a career (docs/03-stats-and-dice.md). */
export interface CareerStats {
  /** In zł; below 0 only through living costs and penalties of outcomes. */
  money: number;
  /** 0 or more. */
  subscriptions: number;
  /** 0–100. */
  odklejka: number;
  /** From 1 up to the maximum level of the career's settings. */
  equipment: EquipmentLevels;
}

/**
 * Where an active weekly effect came from. Sponsor and status names are kept
 * as the player saw them, so a later edit of the content changes nothing.
 */
export type EffectSource =
  | { kind: 'outcome'; week: number }
  | { kind: 'sponsor'; sponsorId: SponsorId; name: string }
  | { kind: 'status'; statusId: StatusId; name: string };

/** A weekly effect working on a career. */
export interface ActiveEffect {
  effect: WeeklyEffect;
  /**
   * Weekly settlements it still takes part in, the current week's included.
   * null for the effects of a held status, which last until the career ends.
   * A status's effects are copied here when it is granted, so a later edit
   * of the status does not change a running career.
   */
  weeksLeft: number | null;
  source: EffectSource;
}

/** The sponsor whose deal is running; no new offer comes while it lasts. */
export interface ActiveSponsor {
  sponsorId: SponsorId;
  name: string;
  /** Weekly settlements left, the current week's included. */
  weeksLeft: number;
}

/**
 * How a career ended: its last week was completed, money dropped below the
 * bankruptcy limit, or an outcome ended it (an endCareer effect).
 */
export const END_REASONS = [
  'completed',
  'bankruptcy',
  'endedByOutcome',
] as const;
export type EndReason = (typeof END_REASONS)[number];

/** What the rules need to know about a career between two steps. */
export interface CareerState {
  /** The current week, from 1 up to the career length. */
  week: number;
  stats: CareerStats;
  activeEffects: ActiveEffect[];
  /** Held statuses, in the order they were granted. */
  statusIds: StatusId[];
  activeSponsor: ActiveSponsor | null;
  /** null while the career goes on. */
  endReason: EndReason | null;
}

/** What the player sees about a rolled choice before taking it. */
export interface CheckFacts {
  situationType: SituationType;
  /** The equipment item that modifies the roll. */
  item: EquipmentItem;
  threshold: number;
  /** The roll modifier of the item at its current level. */
  modifier: number;
  /**
   * Chance of a success or a critical success, in whole percent. A natural 20
   * always succeeds and a natural 1 always fails, so it is between 5 and 95.
   */
  chancePercent: number;
}

/** A roll that was made (docs/03-stats-and-dice.md, check procedure). */
export interface CheckResult {
  situationType: SituationType;
  item: EquipmentItem;
  threshold: number;
  modifier: number;
  /** The natural d20 roll, 1–20. */
  roll: number;
  /** roll + modifier. */
  total: number;
  tier: ResultTier;
}

/** Subscription growth in one weekly settlement (docs/03-stats-and-dice.md). */
export interface SubscriptionGrowth {
  before: number;
  /** The base percentage of the career's settings. */
  basePercent: number;
  /** before × basePercent, but at least the minimum; may be fractional. */
  baseGrowth: number;
  /** All active growth effects added together, in percent (+50, −50). */
  effectsPercent: number;
  /** baseGrowth × (100 + effectsPercent)%, rounded, never below 0. */
  growth: number;
  after: number;
}

/** A weekly payment counted in a settlement. */
export interface PaymentLine {
  source: EffectSource;
  amount: number;
}

/** One weekly settlement, in the order it is done (docs/02-core-loop.md). */
export interface WeeklySettlement {
  week: number;
  subscriptions: SubscriptionGrowth;
  /** The income per subscription of the career's settings. */
  incomePerSubscription: number;
  /** subscriptions.after × incomePerSubscription. */
  subscriptionIncome: number;
  /** Weekly payments of sponsors, statuses and outcomes. */
  payments: PaymentLine[];
  livingCosts: number;
  money: { before: number; after: number };
  /** Weekly effects that ended with this settlement. */
  expiredEffects: ActiveEffect[];
}

/** One line of the score: value × weight = points. */
export interface ScoreLine {
  value: number;
  weight: number;
  points: number;
}

/** The score of a finished career, line by line (docs/05-career.md). */
export interface ScoreBreakdown {
  subscriptions: ScoreLine;
  /** value is the final money; its points are 0 unless it is positive. */
  money: ScoreLine;
  /** value is the number of equipment levels above 1, all items together. */
  equipment: ScoreLine;
  /** value is the number of weeks survived. */
  weeks: ScoreLine;
  /** The points of the four lines added up. */
  sum: number;
  /** The starting point's multiplier in percent (140 is ×1.4). */
  multiplierPercent: number;
  /** sum × multiplierPercent / 100, rounded down. */
  total: number;
}

/** One resolved choice of a career, kept for ranking moderation. */
export interface CareerLogEntry {
  week: number;
  /** Situations are only ever hidden, so the reference stays. */
  situationId: SituationId;
  /** null once the choice was deleted from its situation. */
  choiceId: ChoiceId | null;
  /** null for a choice without a roll. */
  check: CheckResult | null;
  createdAt: IsoDateTime;
}

/** A finished career submitted to the ranking (docs/05-career.md). */
export interface RankingEntry {
  id: RankingEntryId;
  careerId: CareerId;
  nick: string;
  /** The settings version, which is also the ranking table of the entry. */
  settingsVersion: number;
  startingPointId: StartingPointId;
  score: ScoreBreakdown;
  finalStats: CareerStats;
  endReason: EndReason;
  weeksSurvived: number;
  createdAt: IsoDateTime;
  /** Set when an admin removed the entry from the ranking. */
  removal: { at: IsoDateTime; by: string } | null;
}
