import type {
  ChatMessageId,
  ChoiceId,
  MaskedWordId,
  NicknamePhraseId,
  NumberRange,
  SituationId,
  SponsorId,
  StatusId,
} from './common.js';
import type { OutcomeEffect, SponsorEffect, StatusEffect } from './effects.js';
import type { ResultTier, SituationType } from './rules.js';

/**
 * Game content as the admin panel writes it and the rules read it
 * (docs/04-events.md, docs/05-career.md, docs/10-admin-panel.md). Texts are
 * templates: they may hold placeholders such as {{nazwa}} or
 * {{gracz:gotowy|gotowa}}, which the API fills before a player sees them.
 */

/** What happens on one result tier of a choice. */
export interface Outcome {
  text: string;
  effects: OutcomeEffect[];
}

/** What a player needs to take a choice; null means no requirement. */
export interface ChoiceRequirements {
  odklejka: NumberRange | null;
  statusId: StatusId | null;
}

export interface ChoiceBase {
  id: ChoiceId;
  /** The text on the button. */
  label: string;
  /** Money paid when the choice is taken, whatever the result (0 by default). */
  cost: number;
  requirements: ChoiceRequirements;
}

/** A choice decided by a d20 roll, with an outcome for each result tier. */
export interface RolledChoice extends ChoiceBase {
  kind: 'rolled';
  /** Selects the equipment item that modifies the roll. */
  situationType: SituationType;
  /** The number to reach with d20 + modifier. */
  threshold: number;
  outcomes: Record<ResultTier, Outcome>;
}

/**
 * A choice without a roll, meant for safe options such as declining. Its
 * single outcome carries at least one negative effect: no choice is free.
 */
export interface NoRollChoice extends ChoiceBase {
  kind: 'noRoll';
  outcome: Outcome;
}

export type Choice = RolledChoice | NoRollChoice;

export interface Situation {
  id: SituationId;
  /** For the admin list only; never shown to players. */
  title: string;
  /** What the player reads. */
  text: string;
  /** A disabled situation is never drawn. */
  enabled: boolean;
  /** Drawn only while the player's odklejka is inside (0–100 by default). */
  odklejka: NumberRange;
  /** Drawn only in these weeks; null means any week. */
  weeks: NumberRange | null;
  requiredStatusId: StatusId | null;
  /** Drawn before ordinary situations; used for those that offer a status. */
  priority: boolean;
  /** The real event behind it; for the author only, never shown to players. */
  sourceNote: string | null;
  /** Two or three. */
  choices: Choice[];
}

/** A career unlock, held from the moment it is granted (docs/05-career.md). */
export interface Status {
  id: StatusId;
  name: string;
  description: string;
  effects: StatusEffect[];
}

/** A temporary deal offered at random in sponsor weeks (docs/05-career.md). */
export interface Sponsor {
  id: SponsorId;
  name: string;
  description: string;
  /** Offered only while the player's odklejka is inside. */
  odklejka: NumberRange;
  effects: SponsorEffect[];
}

/**
 * When a chat message may appear: at any time, after a success, after a
 * failure, or after a critical result (a critical success or failure).
 */
export const CHAT_MOMENTS = ['any', 'success', 'failure', 'critical'] as const;
export type ChatMoment = (typeof CHAT_MOMENTS)[number];

/** A viewer message for the stream chat; decoration with no effect on play. */
export interface ChatMessage {
  id: ChatMessageId;
  /** May hold only the player's nickname placeholder. */
  text: string;
  odklejka: NumberRange;
  moment: ChatMoment;
}

/** A nickname is one beginning plus one ending, sometimes with a number. */
export const NICKNAME_PHRASE_KINDS = ['beginning', 'ending'] as const;
export type NicknamePhraseKind = (typeof NICKNAME_PHRASE_KINDS)[number];

export interface NicknamePhrase {
  id: NicknamePhraseId;
  text: string;
  kind: NicknamePhraseKind;
}

/** A word that streamer-friendly mode masks. */
export interface MaskedWord {
  id: MaskedWordId;
  word: string;
  /** A stem also covers the inflected forms that start with it. */
  stem: boolean;
}
