import type {
  CareerLogEntry,
  CareerState,
  ChatMessage,
  GameplaySettings,
  NicknamePhrase,
  Situation,
  Sponsor,
} from '@pss/shared';
import {
  drawChat,
  drawSituation,
  drawSponsorOffer,
  settleWeek,
  type Cast,
  type ChatLineRecord,
  type NicknameLimits,
  type Random,
} from '../rules/index.js';
import { drawNamedCast } from './named-cast.js';
import type { StoredStep } from './step-record.js';

// How a week opens, docs/02-core-loop.md, "Week sequence": the sponsor check, then the week's
// situation, and when nothing is eligible the week passes with the settlement alone. These are
// the functions both the start of a career (CAR-2) and the start of every later week (CAR-4)
// use, so the first step and every other one are made the same way. They only decide: storing
// the new state and step is up to the caller, in one transaction.

/** The content a week is drawn from; the caller leaves out hidden and disabled entries. */
export interface WeekContent {
  situations: readonly Situation[];
  sponsors: readonly Sponsor[];
  phrases: readonly NicknamePhrase[];
  /** The pool of chat messages, in creation order (then id). */
  chatMessages: readonly ChatMessage[];
}

export interface WeekInput {
  state: CareerState;
  settings: GameplaySettings;
  content: WeekContent;
  limits: NicknameLimits;
  /** The player's nickname: no side character gets it. */
  nickname: string;
  /** The career log, oldest first. */
  history: readonly Pick<CareerLogEntry, 'situationId' | 'week'>[];
  random: Random;
  /** Told the fault of the chat content that ended the chat of a step (it is logged). */
  onChatFault: (fault: string) => void;
}

/** The state after the step was made (a settlement changes it) and the step. */
export interface Opened {
  state: CareerState;
  step: StoredStep;
}

/** The first step of a week: a sponsor offer in a sponsor week, otherwise the situation. */
export function openWeek(input: WeekInput): Opened {
  const offer = drawSponsorOffer(
    input.content.sponsors,
    input.state,
    input.settings,
    input.random,
  );
  if (offer === null) return openSituation(input, false);
  return {
    state: input.state,
    step: {
      kind: 'sponsorOffer',
      sponsor: {
        id: offer.id,
        name: offer.name,
        description: offer.description,
        effects: offer.effects,
      },
      cast: castFor(`sponsor ${offer.id}`, [offer.description], input),
    },
  };
}

/**
 * The week's situation, or the additional one when `extra` is set. When nothing is eligible
 * the week goes straight to its settlement.
 */
export function openSituation(input: WeekInput, extra: boolean): Opened {
  const situation = drawSituation(
    input.content.situations,
    input.state,
    input.history,
    input.settings,
    input.random,
  );
  if (situation === null) return settle(input);
  const cast = castFor(
    `situation ${situation.id}`,
    situationTexts(situation),
    input,
  );
  return {
    state: input.state,
    step: {
      kind: 'situation',
      extra,
      situation: {
        id: situation.id,
        text: situation.text,
        choices: situation.choices,
      },
      cast,
      // After the names of the cast: the draws of the chat are the last of the call.
      chat: chatOf(input, cast),
    },
  };
}

/**
 * The weekly settlement: the step between streams, or the summary when the settlement ends the
 * career (the last week was completed, or money fell below the bankruptcy limit).
 */
export function settle(input: Pick<WeekInput, 'state' | 'settings'>): Opened {
  const { state, settlement } = settleWeek(input.state, input.settings);
  if (state.endReason === null) {
    return { state, step: { kind: 'betweenStreams', settlement } };
  }
  return {
    state,
    step: {
      kind: 'summary',
      endingText: null,
      cast: {},
      lastSettlement: settlement,
    },
  };
}

/** The chat of a situation: its lines, and the fault that ended them early reported. */
function chatOf(input: WeekInput, cast: Cast): ChatLineRecord[] {
  const { lines, fault } = drawChat(
    input.content.chatMessages,
    input.state.stats.odklejka,
    { kind: 'situation' },
    input.content.phrases,
    [input.nickname, ...Object.values(cast)],
    input.limits,
    input.random,
  );
  if (fault !== null) input.onChatFault(fault);
  return lines;
}

/** Every text of a situation that can hold a placeholder: its text, labels and outcome texts. */
export function situationTexts(
  situation: Pick<Situation, 'text' | 'choices'>,
): string[] {
  return [
    situation.text,
    ...situation.choices.flatMap((choice) => [
      choice.label,
      ...(choice.kind === 'rolled'
        ? Object.values(choice.outcomes).map((outcome) => outcome.text)
        : [choice.outcome.text]),
    ]),
  ];
}

/** The names the texts of one situation or sponsor offer need (see `drawNamedCast`). */
function castFor(
  what: string,
  texts: readonly string[],
  input: WeekInput,
): Cast {
  return drawNamedCast(what, texts, {
    phrases: input.content.phrases,
    nickname: input.nickname,
    limits: input.limits,
    random: input.random,
  });
}
