import type { RankingEntry } from './career.js';
import type { IsoDateTime, SituationId, SponsorId } from './common.js';
import type {
  CareerView,
  OutcomeStep,
  StartingPointLabel,
} from './game-api.js';
import type { EquipmentItem } from './rules.js';

/**
 * The ranking moderation API of the admin panel (ADM-9, docs/23-admin-ranking.md): page
 * through the entries of a settings version, open an entry with its career and what the player
 * did, remove an entry from the ranking and bring it back.
 *
 * Every call needs the admin session of docs/14-admin-auth.md; both roles may use them. Nicks
 * and texts are shown as stored, never masked. A removal keeps the entry, its career and its log;
 * places are worked out when they are read, so nothing is counted again.
 */

/**
 * The collection of entries. An entry is at `<path>/<id>` (GET, DELETE), and its restore at
 * `<path>/<id>/restore` (POST, no body).
 */
export const ADMIN_RANKING_PATH = '/api/admin/ranking/entries';

/** Which entries a page holds: all, only those not removed, or only the removed ones. */
export const ADMIN_RANKING_STATES = ['all', 'shown', 'removed'] as const;
export type AdminRankingState = (typeof ADMIN_RANKING_STATES)[number];

/**
 * The order of a page: `place` is the order of the table (the best score first, the earlier entry
 * ahead on a tie, then the id), `newest` the latest entries first.
 */
export const ADMIN_RANKING_SORTS = ['place', 'newest'] as const;
export type AdminRankingSort = (typeof ADMIN_RANKING_SORTS)[number];

/** The bounds of the query. A length counts code points. */
export const ADMIN_RANKING_LIMITS = {
  /** Entries per page when `pageSize` is not given. */
  defaultPageSize: 50,
  /** The most entries per page. */
  maxPageSize: 100,
  /** The longest text for the nick search. */
  nickSearchMaxLength: 100,
} as const;

/**
 * The query of `GET`. Every parameter is optional; an unknown one, or a value outside these, is
 * 400 `validation_failed`.
 */
export interface AdminRankingQuery {
  /** A whole number from 1; the current version when absent. One that does not exist is 404. */
  settingsVersion?: number;
  /**
   * Only the entries whose nick contains this text, whatever the case. Trimmed and put into NFC;
   * empty filters nothing.
   */
  nick?: string;
  /** `all` when absent. */
  state?: AdminRankingState;
  /** `place` when absent. */
  sort?: AdminRankingSort;
  /** From 1; 1 when absent. A page past the last one is empty. */
  page?: number;
  /** 1 to `maxPageSize`; `defaultPageSize` when absent. */
  pageSize?: number;
}

/** An entry as the moderator sees it. */
export interface AdminRankingEntry extends RankingEntry {
  /**
   * The place in its table among the entries that are not removed (docs/18-ranking.md); null
   * for a removed entry.
   */
  place: number | null;
  /** The starting point, named from the settings of the entry's version. */
  startingPoint: StartingPointLabel;
  /**
   * True when streamer-friendly mode masks the nick: a word of the masked list is in it
   * anywhere. The nick itself is shown as stored.
   */
  nickMasked: boolean;
}

/** Answer of `GET`: one page of the entries of one settings version. */
export interface AdminRankingPage {
  settingsVersion: number;
  /** True for the newest version. */
  current: boolean;
  /** The current version and every version with at least one entry, removed or not, newest first. */
  versions: number[];
  items: AdminRankingEntry[];
  /** The entries that match the filters, on every page. */
  total: number;
  page: number;
  pageSize: number;
}

/** A choice the player took: a row of the career log. */
export interface AdminCareerChoice {
  kind: 'choice';
  /** 1, 2, 3 … in the order the choices were taken. */
  stepNumber: number;
  week: number;
  /** The situation, named by its internal title as it is now. */
  situation: { id: SituationId; title: string };
  /** The outcome as the player saw it, filled with the career's nickname and cast, not masked. */
  outcome: OutcomeStep;
  createdAt: IsoDateTime;
}

/** The answer to a sponsor offer: a row of the career journal (docs/20-career-journal.md). */
export interface AdminCareerSponsorAnswer {
  kind: 'sponsorAnswer';
  week: number;
  accepted: boolean;
  /** The sponsor, with the name the offer showed. */
  sponsor: { id: SponsorId; name: string };
  createdAt: IsoDateTime;
}

/** Equipment bought between streams: a row of the career journal. */
export interface AdminCareerPurchase {
  kind: 'purchase';
  week: number;
  item: EquipmentItem;
  /** The level the purchase reached. */
  level: number;
  /** The money paid. */
  cost: number;
  createdAt: IsoDateTime;
}

export type AdminCareerTimelineItem =
  | AdminCareerChoice
  | AdminCareerSponsorAnswer
  | AdminCareerPurchase;

/** Answer of `GET <id>`: the entry, its career and what the player did. */
export interface AdminRankingEntryDetail {
  entry: AdminRankingEntry;
  /** The career as its player sees it now (the summary step), streamer-friendly mode off. */
  career: CareerView;
  /**
   * In the order it happened (`createdAt`; a choice before an event in the same millisecond).
   * The weekly settlements are not kept, except the last one, in `career.step`.
   */
  timeline: AdminCareerTimelineItem[];
}
