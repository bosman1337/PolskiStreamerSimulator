import type {
  ActiveEffect,
  ActiveSponsor,
  CareerStats,
  CheckFacts,
  CheckResult,
  EndReason,
  ScoreBreakdown,
  WeeklySettlement,
} from './career.js';
import type {
  ChoiceId,
  NumberRange,
  RankingEntryId,
  SponsorId,
  StartingPointId,
  StatusId,
} from './common.js';
import type {
  GrantStatusEffect,
  InstantEffect,
  WeeklyEffect,
} from './effects.js';
import type { EquipmentItem, Gender, ResultTier } from './rules.js';
import type { StartingPoint } from './settings.js';

/**
 * The public game API (docs/08-tech.md, "API"): what the game sends and what
 * it gets back.
 *
 * - The career token travels as `Authorization: Bearer <token>` on every call
 *   about the current career.
 * - Every text in a response is final: placeholders are filled and, when the
 *   request asks for streamer-friendly mode, listed words are masked.
 * - Every call that moves a career on answers with the whole CareerView, so
 *   the game always draws its screen from the server's state.
 */

/** Paths of the game API. */
export const GAME_API_PATHS = {
  config: '/api/config',
  nickname: '/api/nickname',
  careers: '/api/careers',
  currentCareer: '/api/careers/current',
  sponsorAnswer: '/api/careers/current/sponsor',
  choice: '/api/careers/current/choice',
  continue: '/api/careers/current/continue',
  purchase: '/api/careers/current/purchase',
  nextWeek: '/api/careers/current/next-week',
  rankingSubmission: '/api/careers/current/ranking',
  ranking: '/api/ranking',
} as const;

/**
 * Request header for streamer-friendly mode. The value `1` asks the API to
 * mask listed words in every text it returns; without it the mode is off.
 */
export const STREAMER_MODE_HEADER = 'x-streamer-mode';

/** GET /api/config: what the start screens need. */
export interface GameConfig {
  /** The gameplay settings version a career started now plays on. */
  settingsVersion: number;
  careerLengthWeeks: number;
  startingOdklejka: number;
  startingPoints: StartingPoint[];
  nicknameMinLength: number;
  nicknameMaxLength: number;
  supportLink: string | null;
}

/** GET /api/nickname: a generated nickname. */
export interface NicknameResponse {
  nickname: string;
}

/** POST /api/careers: starts a career; the browser drops its old token. */
export interface CreateCareerRequest {
  nickname: string;
  gender: Gender;
  startingPointId: StartingPointId;
}

/**
 * The token is sent only once, here; the server keeps only its hash. The game keeps it and
 * loads the career with GET /api/careers/current, the call it also uses to continue a career.
 */
export interface CreateCareerResponse {
  token: string;
}

/**
 * The body of every call that moves a career on. `revision` is the revision
 * of the CareerView the call was made from. The API runs the call only when
 * that revision is current and the call fits the pending step. A call that
 * repeats the last accepted one (a lost answer, a double click) is not run
 * again: it gets the current CareerView. Any other call is rejected with 409
 * (`conflict`), and the game fetches the current career.
 */
export interface StepRequest {
  revision: number;
}

/** POST …/sponsor on a `sponsorOffer` step. */
export interface SponsorAnswerRequest extends StepRequest {
  accept: boolean;
}

/** POST …/choice on a `situation` step; the answer shows the outcome. */
export interface ChoiceRequest extends StepRequest {
  choiceId: ChoiceId;
}

/** POST …/continue on an `outcome` step. */
export type ContinueRequest = StepRequest;

/**
 * POST …/purchase on a `betweenStreams` step: the next level of one item. The
 * step stays, at the next revision, so the player may buy again. An item at the
 * maximum level, or one the money does not cover, is 422 (`unprocessable`).
 */
export interface PurchaseRequest extends StepRequest {
  item: EquipmentItem;
}

/** POST …/next-week on a `betweenStreams` step. */
export type NextWeekRequest = StepRequest;

/**
 * POST …/ranking on a `summary` step; optional, and once per career
 * (docs/18-ranking.md). The nick is normalised to NFC and checked like the
 * nickname of a career; a problem is 400 (`validation_failed`, path `nick`).
 * A career that was submitted already is 409 (`conflict`). The score is
 * computed by the API, never taken from the request.
 */
export interface RankingSubmissionRequest extends StepRequest {
  nick: string;
}

/** A granted status, named for the player. */
export interface GrantStatusView extends GrantStatusEffect {
  statusName: string;
}

/**
 * A weekly effect with its duration known: the outcome's weeks, the sponsor
 * duration, or null for a status's effect, which lasts until the career ends.
 */
export type WeeklyEffectView = WeeklyEffect & { weeks: number | null };

/** An effect as the player sees it. */
export type EffectView =
  | Exclude<InstantEffect, GrantStatusEffect>
  | GrantStatusView
  | WeeklyEffectView;

export interface StatusView {
  id: StatusId;
  name: string;
  /**
   * Filled with the status's own cast. Empty when it names someone the phrases
   * cannot give a name to (docs/rules/rul-7-texts.md, call 10): the status is
   * shown all the same.
   */
  description: string;
  effects: EffectView[];
}

/** Why a choice cannot be taken now; a choice may have several reasons. */
export type ChoiceLock =
  | { reason: 'odklejka'; required: NumberRange }
  | { reason: 'status'; statusId: StatusId; statusName: string }
  | { reason: 'money'; cost: number };

export interface ChoiceViewBase {
  id: ChoiceId;
  label: string;
  cost: number;
  /** Empty when the choice can be taken. */
  locks: ChoiceLock[];
}

/**
 * A rolled choice: its facts and the effects of every result tier. Outcome
 * texts stay on the server until the roll.
 */
export interface RolledChoiceView extends ChoiceViewBase {
  kind: 'rolled';
  check: CheckFacts;
  effects: Record<ResultTier, EffectView[]>;
}

/** A choice without a roll and the effects of its single outcome. */
export interface NoRollChoiceView extends ChoiceViewBase {
  kind: 'noRoll';
  effects: EffectView[];
}

export type ChoiceView = RolledChoiceView | NoRollChoiceView;

/**
 * A viewer message in the stream chat (docs/19-chat.md): the viewer's name and the message with
 * the player's nickname filled in. A step has at most CHAT_LINES_PER_STEP of them, in the order
 * they are shown, and none when no message fits; masked in streamer-friendly mode.
 */
export interface ChatLine {
  author: string;
  text: string;
}

/** An offer at the start of a sponsor week; accepted or declined, no roll. */
export interface SponsorOfferStep {
  kind: 'sponsorOffer';
  sponsor: { id: SponsorId; name: string; description: string };
  /** The terms; the weekly effects last durationWeeks. */
  effects: EffectView[];
  durationWeeks: number;
}

/** A situation and its choices. */
export interface SituationStep {
  kind: 'situation';
  /** The additional situation of the week. */
  extra: boolean;
  text: string;
  choices: ChoiceView[];
  chat: ChatLine[];
}

/** The outcome of the choice just taken. */
export interface OutcomeStep {
  kind: 'outcome';
  choice: { id: ChoiceId; label: string };
  /** null for a choice without a roll. */
  check: CheckResult | null;
  text: string;
  /** Money paid for the choice. */
  cost: number;
  effects: EffectView[];
  /** The stats before the choice, and after its cost and effects. */
  before: CareerStats;
  after: CareerStats;
  /** Set when the career ends here; the next step is the summary. */
  ending: Exclude<EndReason, 'completed'> | null;
  chat: ChatLine[];
}

/** The next level of an equipment item in the shop. */
export interface ShopUpgrade {
  level: number;
  rollModifier: number;
  price: number;
  /** Whether the player has the money; buying never takes money below 0. */
  affordable: boolean;
}

/** One equipment item in the shop. */
export interface ShopItem {
  item: EquipmentItem;
  level: number;
  rollModifier: number;
  /** null when the item is at the maximum level. */
  upgrade: ShopUpgrade | null;
}

/** After the week's situations: the weekly settlement and the shop. */
export interface BetweenStreamsStep {
  kind: 'betweenStreams';
  /**
   * The week's settlement as it ran. It stays the same while the player buys;
   * the money left after purchases is in `CareerView.stats`.
   */
  settlement: WeeklySettlement;
  shop: ShopItem[];
}

export interface RankingNotSubmitted {
  submitted: false;
  /** The career's nickname, to fill the nick field. */
  suggestedNick: string;
}

export interface RankingSubmitted {
  submitted: true;
  entryId: RankingEntryId;
  nick: string;
  /**
   * The entry's place in its ranking table among the entries that are not
   * removed, worked out when the view is read: it moves as others submit. It
   * may be past the table size; the entry is kept all the same. For a removed
   * entry it is the place the entry would have, and the game does not show it.
   */
  position: number;
  /**
   * True when a moderator removed the entry from the ranking (docs/23-admin-ranking.md):
   * the summary then says so instead of showing `position`.
   */
  removed: boolean;
}

/** Whether the career was submitted to the ranking, which is optional. */
export type RankingSubmission = RankingNotSubmitted | RankingSubmitted;

/** The end of a career: how it ended, the score and the ranking entry. */
export interface SummaryStep {
  kind: 'summary';
  endReason: EndReason;
  /**
   * The text of the outcome the career ended at (an `endCareer` effect, or
   * bankruptcy right after the outcome). null when a settlement or a sponsor's
   * terms ended it.
   */
  endingText: string | null;
  /**
   * The settlement that ended the career: the last week's, or the one that
   * took money below the bankruptcy limit. null when the career ended before
   * the week's settlement: at an outcome or at a sponsor's terms.
   */
  lastSettlement: WeeklySettlement | null;
  weeksSurvived: number;
  score: ScoreBreakdown;
  ranking: RankingSubmission;
}

/** What the player has to do next; each kind has its own screen. */
export type PendingStep =
  | SponsorOfferStep
  | SituationStep
  | OutcomeStep
  | BetweenStreamsStep
  | SummaryStep;

export type StepKind = PendingStep['kind'];

/** A starting point named for the player. */
export interface StartingPointLabel {
  id: StartingPointId;
  name: string;
}

/**
 * GET /api/careers/current, and the answer to every call that moves the
 * career on: the career's state and its pending step.
 */
export interface CareerView {
  /** Grows by one with every accepted call (see StepRequest). */
  revision: number;
  nickname: string;
  gender: Gender;
  startingPoint: StartingPointLabel;
  settingsVersion: number;
  careerLengthWeeks: number;
  /** The current week; on the summary, the week the career ended in. */
  week: number;
  maxEquipmentLevel: number;
  stats: CareerStats;
  /** Weekly effects working now, with the weeks they have left. */
  activeEffects: ActiveEffect[];
  statuses: StatusView[];
  /**
   * On the summary: the sponsor whose deal was running when the career ended,
   * also when its own terms ended it (RUL-2, `acceptSponsor`).
   */
  activeSponsor: ActiveSponsor | null;
  step: PendingStep;
}

/**
 * GET /api/ranking; without settingsVersion, the current table. A version
 * without a table is 404 (`not_found`), one that is not a whole number from 1
 * up is 400 (`validation_failed`).
 */
export interface RankingQuery {
  settingsVersion?: number;
}

export interface RankingRow {
  entryId: RankingEntryId;
  /** From 1; on equal scores the earlier entry ranks higher. */
  position: number;
  nick: string;
  score: number;
  startingPoint: StartingPointLabel;
}

export interface RankingTable {
  settingsVersion: number;
  /** false for the archived table of earlier settings. */
  current: boolean;
  /** The best entries, at most the ranking size. */
  rows: RankingRow[];
  /**
   * The entry of the career whose token came with the request, when it is in
   * this table and not removed. The token is optional; a bad one is ignored.
   */
  ownEntryId: RankingEntryId | null;
  /**
   * Settings versions that have a table, newest first: the current one, and
   * every other with at least one entry that is not removed.
   */
  versions: number[];
}
