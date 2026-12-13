import type { IsoDateTime } from './common.js';
import type {
  GameplaySettings,
  GameplaySettingsVersion,
  OtherSettings,
} from './settings.js';

/**
 * The settings API of the admin panel (ADM-4, docs/17-admin-settings.md):
 * read the gameplay settings and their versions, save a new version, read
 * and change the other settings.
 *
 * Only the superadmin may call it (docs/10-admin-panel.md); another admin
 * gets 403 `forbidden`. Every call needs the admin session of
 * docs/14-admin-auth.md. Bodies are JSON. A name goes in as typed; the API
 * trims it, turns it into NFC and answers with the stored form. An invalid
 * value is answered with 400 `validation_failed` and one `details` entry per
 * field (`path` such as `startingPoints.0.money`), see api-error.ts.
 */

/** The calls of the settings API. */
export const ADMIN_SETTINGS_PATHS = {
  /** GET: the current version. POST: save a new one. */
  gameplay: '/api/admin/settings/gameplay',
  /** GET: every version, the newest first. */
  gameplayVersions: '/api/admin/settings/gameplay/versions',
  /** GET and PUT: the settings that are not versioned. */
  other: '/api/admin/settings/other',
} as const;

/**
 * The bounds the API checks besides the limits of the rules
 * (`SUBSCRIPTIONS_MAX`, `MONEY_MIN`, `MONEY_MAX`, `ODKLEJKA_MIN`,
 * `ODKLEJKA_MAX`). They are far beyond the defaults and only keep a typo
 * from breaking the game. A length counts code points. The panel may use them
 * for its fields; the API is the one that decides.
 */
export const ADMIN_SETTINGS_LIMITS = {
  /** The career length, and every other count of weeks. */
  maxWeeks: 520,
  /**
   * The highest equipment level, `equipment.maxLevel`. Five, as docs/04-events.md says and as the
   * database holds it (the columns of the careers and of the ranking entries check levels 1 to 5):
   * a higher one would be saved here and fail when a career starts.
   */
  maxEquipmentLevel: 5,
  /** A roll modifier, in either direction. */
  maxRollModifier: 20,
  /** Starting points of one version. */
  maxStartingPoints: 10,
  /** The score multiplier of a starting point, in percent. */
  maxScoreMultiplierPercent: 1000,
  /** The id of a starting point or a threshold preset. */
  idMaxLength: 30,
  /** The name of a starting point or a threshold preset. */
  nameMaxLength: 60,
  /** Threshold presets of the situation editor. */
  maxThresholdPresets: 10,
  /** The threshold of a preset. */
  maxThreshold: 30,
  /** Entries in a ranking table. */
  maxRankingSize: 1000,
  /** The highest value of `nicknameMaxLength`. */
  maxNicknameLength: 40,
  /** Days after which an abandoned career is deleted. */
  maxAbandonedCareerDays: 3650,
  /** The support link. */
  supportLinkMaxLength: 500,
} as const;

/** Body of `POST gameplay`: save the settings as a new version. */
export interface SaveGameplaySettingsRequest {
  /**
   * The version the form was filled from. When another version was saved
   * since, the call is refused with 409 `conflict`, so a tab that is behind
   * cannot undo a change it never saw.
   */
  basedOnVersion: number;
  /** All of them; there is no partial update. */
  settings: GameplaySettings;
}

/** Answer of `GET gameplay/versions`. */
export interface GameplaySettingsVersionList {
  /** Every version, the newest first. */
  items: GameplaySettingsVersion[];
}

/**
 * Answer of `GET other` and of `PUT other`. The body of `PUT other` is the
 * whole `OtherSettings`.
 */
export interface AdminOtherSettings {
  settings: OtherSettings;
  /** The latest change of any of the values. */
  updatedAt: IsoDateTime;
  /**
   * Login of who made that change: `system` for the defaults. null when it
   * was not recorded.
   */
  updatedBy: string | null;
}
