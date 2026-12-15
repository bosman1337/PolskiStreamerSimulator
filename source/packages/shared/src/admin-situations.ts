import type { AdminContentAuthor } from './admin-content.js';
import type { ChoiceId, IsoDateTime } from './common.js';
import type {
  NoRollChoice,
  Outcome,
  RolledChoice,
  Situation,
} from './content.js';
import type { ResultTier } from './rules.js';
import type { ThresholdPreset } from './settings.js';

/**
 * The situations API of the admin panel (SIT-1, docs/21-admin-situations.md): read, add,
 * edit, switch on or off, and hide or restore a situation, saved as one with its choices
 * and their outcomes.
 *
 * Every call needs the admin session of docs/14-admin-auth.md; both roles may use them.
 * Bodies are JSON. A text goes in as typed; the API trims it, turns it into NFC and answers
 * with the stored form. An invalid value is answered with 400 `validation_failed` and one
 * `details` entry per field (`path` such as `choices.1.outcomes.failure.effects.0.amount`),
 * see api-error.ts.
 */

/** The collection of situations. A situation is at `<path>/<id>`. */
export const ADMIN_SITUATIONS_PATH = '/api/admin/situations';

/**
 * What the situation editor reads besides a situation: `GET` gives `SituationEditorConfig`, to
 * both roles (docs/21-admin-situations.md, "The editor's settings").
 */
export const ADMIN_SITUATION_EDITOR_PATH = '/api/admin/situation-editor';

/** The answer of `GET ADMIN_SITUATION_EDITOR_PATH`. */
export interface SituationEditorConfig {
  /**
   * The threshold presets of the other settings, in the order the superadmin set; empty when
   * there are none. Only the superadmin may change them (docs/17-admin-settings.md).
   */
  thresholdPresets: ThresholdPreset[];
}

/**
 * `GET`: the success chance at every equipment level and threshold, by the rules of the game
 * (docs/21-admin-situations.md, "Chances and averages"). Both roles.
 */
export const ADMIN_SITUATION_CHANCES_PATH =
  '/api/admin/situation-editor/chances';

/** `POST`: the averages of a rolled choice as drafted in the editor. It stores nothing. */
export const ADMIN_SITUATION_AVERAGES_PATH =
  '/api/admin/situation-editor/averages';

/** The chances at one equipment level of the current gameplay settings. */
export interface SituationEditorLevelChances {
  level: number;
  /** `equipment.rollModifiers[level − 1]`, the same for every item. */
  modifier: number;
  /**
   * The success chance in whole percent at each threshold: `chancePercent[t − 1]` for
   * threshold `t`, from 1 to `ADMIN_SETTINGS_LIMITS.maxThreshold`.
   */
  chancePercent: number[];
}

/** The answer of `GET ADMIN_SITUATION_CHANCES_PATH`. */
export interface SituationEditorChances {
  /** The current gameplay settings version, which the numbers come from. */
  settingsVersion: number;
  /** One entry per level, from 1 to `equipment.maxLevel` of that version. */
  levels: SituationEditorLevelChances[];
}

/** The body of `POST ADMIN_SITUATION_AVERAGES_PATH`: a rolled choice as drafted, saved or not. */
export interface ChoiceAveragesRequest extends Pick<
  RolledChoice,
  'cost' | 'threshold'
> {
  /** The effects of the outcome of each result tier; the texts are not sent. */
  outcomes: Record<ResultTier, Pick<Outcome, 'effects'>>;
  /**
   * The player's subscriptions the averages are counted for: percentages and the floor at 0
   * depend on them.
   */
  subscriptions: number;
}

/** The averages of a choice at one equipment level, over the 20 faces of the die. */
export interface ChoiceLevelAverages {
  level: number;
  /** The average change of subscriptions, from the instant effects on them. */
  subscriptions: number;
  /** The average change of money: money effects and weekly payments, minus the cost. */
  money: number;
}

/** The answer of `POST ADMIN_SITUATION_AVERAGES_PATH`. */
export interface ChoiceAverages {
  /** The current gameplay settings version, which the numbers come from. */
  settingsVersion: number;
  /** One entry per level, from 1 to `equipment.maxLevel` of that version. */
  levels: ChoiceLevelAverages[];
}

/**
 * The limits the API checks besides the effect limits of `ADMIN_CONTENT_LIMITS` and the
 * `maxThreshold` and `maxWeeks` of `ADMIN_SETTINGS_LIMITS`. A length counts code points, as
 * everywhere (docs/rules/rul-7-texts.md). The panel may use them for its counters; the API
 * is the one that decides.
 */
export const ADMIN_SITUATION_LIMITS = {
  /** The internal title, for the admin list only. */
  titleMaxLength: 100,
  /** The text of the situation. */
  textMaxLength: 500,
  /** The private source note. May be empty. */
  sourceNoteMaxLength: 500,
  /** The label of a choice: the text on its button. */
  labelMaxLength: 100,
  /** The text of an outcome. */
  outcomeTextMaxLength: 300,
  /** Choices of one situation, at least (docs/04-events.md: 2–3). */
  minChoices: 2,
  /** Choices of one situation, at most. */
  maxChoices: 3,
  /** Effects of one outcome. */
  maxOutcomeEffects: 10,
  /** The cost of a choice. */
  maxCost: 1_000_000,
  /**
   * The biggest body of a call on these paths, in bytes. A situation at every limit is about
   * 30 kB; every other call of the API takes 16 kB.
   */
  maxBodyBytes: 65_536,
} as const;

/**
 * A situation as the panel sees it: the shape the game reads, plus its state and the login of
 * the admin who changed it last (`updatedByLogin`, set by every call that writes it). A removed
 * situation is `hidden`: it stays in the database, as the career log refers to it
 * (docs/08-tech.md). Neither a hidden nor a disabled situation is drawn.
 */
export interface AdminSituation extends Situation, AdminContentAuthor {
  hidden: boolean;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

/**
 * A situation in the list: what the filters and the coverage view need, and who changed it
 * last, without its texts and choices. The panel filters the list itself.
 */
export type AdminSituationSummary = Omit<
  AdminSituation,
  'text' | 'sourceNote' | 'choices'
>;

/**
 * A choice in the body. Without `id` it is a new choice. With the `id` of a choice the
 * situation has, a `PUT` keeps that choice, and the career log that refers to it keeps the
 * reference. A `POST` takes no `id`, so the panel's copy of a situation sends none.
 */
export type AdminChoiceInput =
  | (Omit<RolledChoice, 'id'> & { id?: ChoiceId })
  | (Omit<NoRollChoice, 'id'> & { id?: ChoiceId });

/** The body of `POST` and `PUT`: the whole situation, as there is no partial update. */
export interface AdminSituationInput extends Omit<Situation, 'id' | 'choices'> {
  /** 2 or 3, in the order of the buttons. */
  choices: AdminChoiceInput[];
}

/** The body of `PUT <path>/<id>/enabled`: switches the situation on or off, nothing else. */
export interface AdminSituationEnabledRequest {
  enabled: boolean;
}
