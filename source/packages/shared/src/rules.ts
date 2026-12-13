/**
 * Rules of the game that are not settings (docs/10-admin-panel.md, "Game
 * settings"): one d20, a critical failure on a natural 1, a critical success
 * on a natural 20, four result tiers, four equipment items and the odklejka
 * scale of 0–100. Every other number of the game is a setting (settings.ts).
 *
 * The lists are runtime values, so the API can validate requests against them
 * and the admin panel can offer them; each type is derived from its list.
 */

/** Sides of the one die every check rolls. */
export const DIE_SIDES = 20;

/** A natural 1 is a critical failure, whatever the modifier. */
export const CRITICAL_FAILURE_ROLL = 1;

/** A natural 20 is a critical success, whatever the modifier. */
export const CRITICAL_SUCCESS_ROLL = 20;

/** Lowest odklejka: calm and composed. */
export const ODKLEJKA_MIN = 0;

/** Highest odklejka: controversial. */
export const ODKLEJKA_MAX = 100;

/**
 * The most subscriptions a career can hold (docs/rules/rul-2-effects.md, rule 3). It lies far
 * beyond what play reaches; it keeps every stored number within the database's int4, whatever
 * the content. A gain that would cross it stops at it.
 */
export const SUBSCRIPTIONS_MAX = 10_000_000;

/** The least money a career can hold, in zł. Bankruptcy ends a career long before it. */
export const MONEY_MIN = -100_000_000;

/** The most money a career can hold, in zł. A gain that would cross it stops at it. */
export const MONEY_MAX = 100_000_000;

/**
 * The most lines of chat a situation or an outcome shows (docs/19-chat.md). Fewer is right when
 * fewer messages fit the odklejka and the moment.
 */
export const CHAT_LINES_PER_STEP = 3;

/** The four equipment items; each has its own level. */
export const EQUIPMENT_ITEMS = [
  'microphone',
  'camera',
  'computer',
  'monitor',
] as const;
export type EquipmentItem = (typeof EQUIPMENT_ITEMS)[number];

/** A level for each equipment item, from 1 up to the maximum level. */
export type EquipmentLevels = Record<EquipmentItem, number>;

/**
 * Situation type of a rolled choice: talking (conversations, dramas,
 * interviews, arguments), appearance (IRL, galas, reactions), gaming
 * (tournaments, failures, lag) or chat handling (donations, moderation, quick
 * reactions).
 */
export const SITUATION_TYPES = [
  'talking',
  'appearance',
  'gaming',
  'chatHandling',
] as const;
export type SituationType = (typeof SITUATION_TYPES)[number];

/** The equipment item whose level modifies the roll of each situation type. */
export const EQUIPMENT_FOR_SITUATION_TYPE = {
  talking: 'microphone',
  appearance: 'camera',
  gaming: 'computer',
  chatHandling: 'monitor',
} as const satisfies Record<SituationType, EquipmentItem>;

/** Result tiers of a check, from the worst to the best. */
export const RESULT_TIERS = [
  'criticalFailure',
  'failure',
  'success',
  'criticalSuccess',
] as const;
export type ResultTier = (typeof RESULT_TIERS)[number];

/** Gender of the player's character; it selects grammatical forms in texts. */
export const GENDERS = ['male', 'female'] as const;
export type Gender = (typeof GENDERS)[number];
