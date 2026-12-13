import type { IsoDateTime } from './common.js';
import type {
  ChatMessage,
  MaskedWord,
  NicknamePhrase,
  Sponsor,
  Status,
} from './content.js';

/**
 * The content API of the admin panel (ADM-3, docs/16-admin-content.md): read, add, edit
 * and hide or remove the five kinds of content that are not situations or settings.
 *
 * Every call needs the admin session of docs/14-admin-auth.md; both roles may use them.
 * Bodies are JSON. A text goes in as typed; the API trims it, turns it into NFC and
 * answers with the stored form. An invalid value is answered with 400
 * `validation_failed` and one `details` entry per field (`path` such as
 * `effects.0.percent`), see api-error.ts.
 */

/** The collections of the content API. An item is at `<path>/<id>`. */
export const ADMIN_CONTENT_PATHS = {
  statuses: '/api/admin/statuses',
  sponsors: '/api/admin/sponsors',
  nicknamePhrases: '/api/admin/nickname-phrases',
  chatMessages: '/api/admin/chat-messages',
  maskedWords: '/api/admin/masked-words',
} as const;

/**
 * The limits the API checks. A length counts code points, as everywhere (docs/rules/rul-7-texts.md).
 * The panel may use them for its counters; the API is the one that decides.
 */
export const ADMIN_CONTENT_LIMITS = {
  /** A status or sponsor name. */
  nameMaxLength: 60,
  /** A status or sponsor description. May be empty. */
  descriptionMaxLength: 500,
  /** A chat message. */
  chatTextMaxLength: 200,
  /** A masked word. */
  maskedWordMaxLength: 40,
  /** Effects of one status or sponsor. */
  maxEffects: 20,
  /** The most a money, subscriptions or weekly payment effect may move, in either direction. */
  maxEffectAmount: 1_000_000,
  /** The most a percentage effect may move, in either direction. */
  maxEffectPercent: 1000,
  /** The most an equipment effect may move, in either direction. */
  maxEquipmentLevels: 10,
} as const;

/** Every list answers with its items, sorted by name or text in the Polish alphabet. */
export interface AdminContentList<Item> {
  items: Item[];
}

/** Kept by the API for the content that is hidden instead of removed. */
interface AdminContentTimes {
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

/**
 * Who made the last change (docs/20-career-journal.md): the login of the admin whose session made
 * it, kept as it was then, so it stays after the admin is removed. `null` for an item written
 * before the author was kept. The API writes it; it is not part of any body.
 */
export interface AdminContentAuthor {
  updatedByLogin: string | null;
}

/**
 * A status as the panel sees it. A removed status is `hidden`: it stays in the database, so a
 * career that holds it or whose pending step names it keeps working (docs/08-tech.md).
 */
export interface AdminStatus
  extends Status, AdminContentTimes, AdminContentAuthor {
  hidden: boolean;
}
/** The body of `POST` and `PUT` for a status. Its effects are weekly ones only. */
export type AdminStatusInput = Omit<Status, 'id'>;

/** A sponsor as the panel sees it; `hidden` as for a status. */
export interface AdminSponsor
  extends Sponsor, AdminContentTimes, AdminContentAuthor {
  hidden: boolean;
}
/** The body of `POST` and `PUT` for a sponsor. At least one effect. */
export type AdminSponsorInput = Omit<Sponsor, 'id'>;

/**
 * A nickname phrase. `maskedWords` is the warning of docs/10-admin-panel.md: the listed
 * masked words the phrase holds anywhere inside (the rule for nicknames), in the order of the
 * list. Empty when there is none. The phrase is saved all the same, and the field is answered by
 * the list and by every write, so it follows the list of masked words.
 */
export interface AdminNicknamePhrase
  extends NicknamePhrase, AdminContentAuthor {
  maskedWords: string[];
}
/** The body of `POST` and `PUT` for a phrase. */
export type AdminNicknamePhraseInput = Omit<NicknamePhrase, 'id'>;

/** A chat message. */
export type AdminChatMessage = ChatMessage & AdminContentAuthor;
/** The body of `POST` and `PUT` for a chat message. */
export type AdminChatMessageInput = Omit<ChatMessage, 'id'>;

/** A masked word, in lower case. */
export type AdminMaskedWord = MaskedWord & AdminContentAuthor;
/** The body of `POST` and `PUT` for a masked word. The API turns the word into lower case. */
export type AdminMaskedWordInput = Omit<MaskedWord, 'id'>;
