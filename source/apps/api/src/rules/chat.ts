import {
  CHAT_LINES_PER_STEP,
  type ChatMessage,
  type ChatMoment,
  type NicknamePhrase,
  type ResultTier,
} from '@pss/shared';
import { ContentError } from './content-error.js';
import type { Random } from './random.js';
import { castNamesUsed } from './texts/placeholders.js';
import { generateNickname, type NicknameLimits } from './texts/nickname.js';

// The chat of the stream, docs/19-chat.md: which messages fit a step, and the draw of the lines
// it shows. Pure, like the rest of the rules: the pool and the random source come in.

/** Where a chat is shown: with a situation, or as the reaction to the outcome of a choice. */
export type ChatOccasion =
  | { kind: 'situation' }
  /** `tier` is null for a choice without a roll. */
  | { kind: 'outcome'; tier: ResultTier | null };

/** A line as it is kept with the step: the viewer's name and the message, a template. */
export interface ChatLineRecord {
  author: string;
  text: string;
}

/** The moments whose messages may be shown on an occasion; `any` always may. */
export function chatMoments(occasion: ChatOccasion): ChatMoment[] {
  if (occasion.kind === 'situation' || occasion.tier === null) return ['any'];
  switch (occasion.tier) {
    case 'success':
      return ['any', 'success'];
    case 'failure':
      return ['any', 'failure'];
    case 'criticalSuccess':
    case 'criticalFailure':
      return ['any', 'critical'];
  }
}

/** The messages that fit: the odklejka is inside their range and the moment is allowed. */
export function chatCandidates(
  messages: readonly ChatMessage[],
  odklejka: number,
  occasion: ChatOccasion,
): ChatMessage[] {
  const moments = chatMoments(occasion);
  return messages.filter(
    (message) =>
      message.odklejka.from <= odklejka &&
      odklejka <= message.odklejka.to &&
      moments.includes(message.moment),
  );
}

/**
 * Draws the lines of one step: `min(CHAT_LINES_PER_STEP, candidates)` messages, none twice, each
 * with a viewer name that is not the player's nickname and not a name of this step. `messages`
 * must be in the order of the pool (creation time, then id) so a drawn number always means the
 * same message.
 *
 * Draws, per line in turn: the message `int(0, left - 1)` among the candidates not taken yet,
 * then the name (`generateNickname`, 3 or 4 draws per candidate name). None when nothing fits.
 *
 * A message may hold the player's nickname and nothing else (a gender form too); another
 * placeholder, or one that does not exist, is a `ContentError` naming the message. A message that
 * is not drawn is not looked at.
 */
export function drawChat(
  messages: readonly ChatMessage[],
  odklejka: number,
  occasion: ChatOccasion,
  phrases: readonly NicknamePhrase[],
  nickname: string,
  limits: NicknameLimits,
  random: Random,
): ChatLineRecord[] {
  const left = chatCandidates(messages, odklejka, occasion);
  const lines: ChatLineRecord[] = [];
  const count = Math.min(CHAT_LINES_PER_STEP, left.length);
  for (let index = 0; index < count; index++) {
    const [message] = left.splice(random.int(0, left.length - 1), 1);
    const author = withMessage(message!, () => {
      if (castNamesUsed([message!.text]).length > 0) {
        throw new ContentError('it may hold only the nickname of the player');
      }
      return generateNickname(
        phrases,
        [nickname, ...lines.map((line) => line.author)],
        limits,
        random,
      );
    });
    lines.push({ author, text: message!.text });
  }
  return lines;
}

/** Names the message in a fault of the content, so the log says what to fix. */
function withMessage<T>(message: ChatMessage, action: () => T): T {
  try {
    return action();
  } catch (error) {
    if (error instanceof ContentError) {
      throw new ContentError(`chat message ${message.id}: ${error.message}`, {
        cause: error,
      });
    }
    throw error;
  }
}
