import type { AdminContentAuthor } from './admin-content.js';
import type { ChoiceId, IsoDateTime } from './common.js';
import type { NoRollChoice, RolledChoice, Situation } from './content.js';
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
