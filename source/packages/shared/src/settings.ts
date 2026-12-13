import type { IsoDateTime, StartingPointId } from './common.js';
import type { EquipmentLevels } from './rules.js';

/**
 * Gameplay settings: every number that changes how the game plays
 * (docs/10-admin-panel.md, "Game settings"). Only the superadmin changes them,
 * and every change makes a new version (GameplaySettingsVersion). A career
 * plays its whole run on the version it started with, and each version has
 * its own ranking table. The defaults, in brackets below, come from
 * docs/03-stats-and-dice.md and docs/05-career.md; the API's settings seed
 * writes them as version 1, in exactly this shape.
 */
export interface GameplaySettings {
  /** Weeks in a career (52). */
  careerLengthWeeks: number;
  /** The career ends when money drops below this, in zł (−1000). */
  bankruptcyLimit: number;
  /** Chance of one additional situation in a week, in percent (25). */
  extraSituationChancePercent: number;
  /** Income per subscription in every weekly settlement, in zł (2). */
  incomePerSubscription: number;
  /** Living costs taken in every weekly settlement, in zł (200). */
  livingCosts: number;
  /** Weekly base growth is subscriptions × this percentage (2)… */
  baseGrowthPercent: number;
  /** …but at least this many subscriptions (2). */
  baseGrowthMinimum: number;
  /** Odklejka of a new career, the same on every starting point (50). */
  startingOdklejka: number;
  /** Chance of a sponsor offer in a sponsor week, in percent (75). */
  sponsorChancePercent: number;
  /** Sponsor weeks are the multiples of this: weeks 4, 8, 12… (4). */
  sponsorIntervalWeeks: number;
  /** How long an accepted sponsor and its weekly effects last (4). */
  sponsorDurationWeeks: number;
  /**
   * Weeks after which a situation that offers a status can be drawn again
   * when the offer was refused or failed and the status is not held (8).
   */
  statusOfferRetryWeeks: number;
  /** Levels, prices and roll modifiers, the same for all four items. */
  equipment: EquipmentSettings;
  /** The starting points (difficulty levels) a new career chooses from. */
  startingPoints: StartingPoint[];
  scoreWeights: ScoreWeights;
}

/**
 * Equipment levels go from 1 up to `maxLevel`. Both lists are indexed from
 * their first level: `rollModifiers[level - 1]`, `upgradePrices[level - 2]`.
 */
export interface EquipmentSettings {
  /** The highest level of an item (5). */
  maxLevel: number;
  /**
   * What buying each level from the one below costs, in zł, from level 2 up
   * to the maximum: maxLevel − 1 entries (500, 1500, 4000, 10 000).
   */
  upgradePrices: number[];
  /**
   * Added to the d20 roll by an item at each level, from level 1 up to the
   * maximum: maxLevel entries (0, 1, 2, 3, 4).
   */
  rollModifiers: number[];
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
  subscription: number;
  /** Points per zł of money, counted only when money is positive (1). */
  money: number;
  /** Points per equipment level above level 1, all items together (500). */
  equipmentLevel: number;
  /** Points per week survived (100). */
  week: number;
}

/** One saved version of the gameplay settings. */
export interface GameplaySettingsVersion {
  /** 1 for the defaults the game ships with, then 2, 3… */
  version: number;
  settings: GameplaySettings;
  createdAt: IsoDateTime;
  /** Login of the superadmin who saved it; `system` for version 1. */
  createdBy: string;
}

/** A named threshold offered in the situation editor (easy 8, medium 12…). */
export interface ThresholdPreset {
  /** A key that does not change, e.g. `easy` or `very_hard`. */
  id: string;
  /** Shown in the editor, e.g. "Łatwy". */
  name: string;
  threshold: number;
}

/**
 * Settings that do not change how the game plays, so they are not versioned
 * and a change does not start a new ranking table (docs/10-admin-panel.md).
 */
export interface OtherSettings {
  /** Address of the support link (Buy Me a Coffee); null until it is set. */
  supportLink: string | null;
  thresholdPresets: ThresholdPreset[];
  /** Entries in a ranking table (100). */
  rankingSize: number;
  /** Shortest nickname, for a career and for the ranking (3). */
  nicknameMinLength: number;
  /** Longest nickname, for a career and for the ranking (20). */
  nicknameMaxLength: number;
  /**
   * A career without a ranking entry that no call changed for this many days is deleted,
   * whether it ended or not (30; docs/08-tech.md).
   */
  abandonedCareerDays: number;
}
