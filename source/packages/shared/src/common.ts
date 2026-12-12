/**
 * Small building blocks of the shared types.
 *
 * Identifiers are opaque strings chosen by the API (the primary keys of its
 * database rows). Clients never build or parse them; they only send back what
 * the API gave them.
 */

/** Inclusive range of whole numbers, e.g. odklejka 70–100 or weeks 1–10. */
export interface NumberRange {
  from: number;
  to: number;
}

/** Shortest and longest allowed length of a text, in characters. */
export interface LengthLimits {
  min: number;
  max: number;
}

/** A point in time as an ISO 8601 string in UTC, the way JSON carries it. */
export type IsoDateTime = string;

export type SituationId = string;
export type ChoiceId = string;
export type StatusId = string;
export type SponsorId = string;
export type ChatMessageId = string;
export type NicknamePhraseId = string;
export type MaskedWordId = string;
export type CareerId = string;
export type RankingEntryId = string;

/**
 * Key of a starting point, e.g. `hard`, `normal` or `easy`. Starting points
 * live in the gameplay settings, so the key is unique within one settings
 * version; their names can change, their keys do not.
 */
export type StartingPointId = string;
