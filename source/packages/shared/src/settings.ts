import type { IsoDateTime, LengthLimits, StartingPointId } from './common.js';
import type { EquipmentLevels } from './rules.js';

/**
 * Gameplay settings: every number that changes how the game plays
 * (docs/10-admin-panel.md, "Game settings"). Only the superadmin changes them,
 * and every change makes a new version (GameplaySettingsVersion). A career
 * plays its whole run on the version it started with, and each version has
 * its own ranking table. The defaults, in brackets below, come from
 * docs/03-stats-and-dice.md and docs/05-career.md.
 */
export interface GameplaySettings {
  /** Weeks in a career (52). */
  careerWeeks: number;
  /** The career ends when money drops below this, in zł (−1000). */
  bankruptcyLimit: number;
  /** Chance of one additional situation in a week, in percent (25). */
  extraSituationChancePercent: number;
  /** Income per subscription in every weekly settlement, in zł (2). */
  incomePerSubscription: number;
  /** Living costs taken in every weekly settlement, in zł (200). */
  livingCosts: number;
  growth: GrowthSettings;
  /** Odklejka of a new career, the same on every starting point (50). */
  startingOdklejka: number;
  sponsor: SponsorSettings;
  /**
   * Weeks after which a situation that offers a status can be drawn again
   * when the offer was refused or failed and the status is not held (8).
   */
  statusOfferRetryWeeks: number;
  /**
   * One entry per equipment level, from level 1 up; the last entry is the
   * maximum level. Prices and modifiers are the same for all four items.
   */
  equipmentLevels: EquipmentLevelSetting[];
  /** The starting points (difficulty levels) a new career chooses from. */
  startingPoints: StartingPoint[];
  score: ScoreWeights;
}

/** Weekly subscription growth before effects. */
export interface GrowthSettings {
  /** Base growth is subscriptions × this percentage (2)… */
  basePercent: number;
  /** …but at least this many subscriptions (2). */
  minimum: number;
}

export interface SponsorSettings {
  /** Chance of an offer in a sponsor week, in percent (75). */
  chancePercent: number;
  /** Sponsor weeks are the multiples of this: weeks 4, 8, 12… (4). */
  intervalWeeks: number;
  /** How long an accepted sponsor and its weekly effects last (4). */
  durationWeeks: number;
}

export interface EquipmentLevelSetting {
  /** The level, from 1. */
  level: number;
  /** Added to the d20 roll by an item at this level (level − 1 by default). */
  rollModifier: number;
  /** What buying this level from the one below costs, in zł; 0 for level 1. */
  price: number;
}

/**
 * A starting point: the character's background, which sets the starting
 * money, equipment and subscriptions. The rules are the same on all of them.
 */
export interface StartingPoint {
  id: StartingPointId;
  /** Shown to the player, e.g. "Laptop w pokoju u rodziców". */
  name: string;
  money: number;
  equipment: EquipmentLevels;
  subscriptions: number;
  /**
   * The score multiplier in percent: 200 is ×2, 140 is ×1.4, 100 is ×1. A
   * whole number keeps rounding the score down exact; with a fractional
   * multiplier JavaScript gets 100 × 1.15 = 114.999…, which rounds down to 114.
   */
  scoreMultiplierPercent: number;
}

/** Points per unit of each score component (docs/05-career.md). */
export interface ScoreWeights {
  /** Points per subscription (10). */
  perSubscription: number;
  /** Points per zł of money, counted only when money is positive (1). */
  perZloty: number;
  /** Points per equipment level above level 1, all items together (500). */
  perEquipmentLevel: number;
  /** Points per week survived (100). */
  perWeek: number;
}

/** One saved version of the gameplay settings. */
export interface GameplaySettingsVersion {
  /** 1 for the defaults the game ships with, then 2, 3… */
  version: number;
  settings: GameplaySettings;
  createdAt: IsoDateTime;
  /** Login of the superadmin who saved it; null for version 1. */
  createdBy: string | null;
}

/** A named threshold offered in the situation editor (easy 8, medium 12…). */
export interface ThresholdPreset {
  label: string;
  threshold: number;
}

/**
 * Settings that do not change how the game plays, so they are not versioned
 * and a change does not start a new ranking table (docs/10-admin-panel.md).
 */
export interface OtherSettings {
  /** Address of the support link (Buy Me a Coffee); null until it is set. */
  supportUrl: string | null;
  thresholdPresets: ThresholdPreset[];
  /** Entries in a ranking table (100). */
  rankingSize: number;
  /** Length of a nickname, for a career and for the ranking (3–20). */
  nicknameLength: LengthLimits;
  /** Unfinished careers untouched for this many days are deleted (30). */
  abandonedCareerDays: number;
}
