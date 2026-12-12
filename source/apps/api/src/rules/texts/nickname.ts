import type { MaskedWord, NicknamePhrase, OtherSettings } from '@pss/shared';
import { ContentError } from '../content-error.js';
import type { Random } from '../random.js';
import { holdsMaskedWord } from './masking.js';

export type NicknameLimits = Pick<
  OtherSettings,
  'nicknameMinLength' | 'nicknameMaxLength'
>;

/** One nickname in four ends with a number from 1 to 99 (a fixed rule, not a setting). */
export const NICKNAME_NUMBER_CHANCE_PERCENT = 25;
export const NICKNAME_NUMBER_MAX = 99;
/** Candidates drawn before the generator gives up: the phrase list is too small. */
export const NICKNAME_ATTEMPTS = 20;

/**
 * Generates a nickname: one beginning and one ending joined with an underscore, sometimes
 * followed by a number (`Szalony_Kabanos`, `Wąsaty_Dzik77`). It serves the player's nickname
 * field, side characters and viewer names in chat.
 *
 * A candidate is drawn again when its length in code points is outside the limits, when it
 * equals one of `exclude` (ignoring case), or, when `avoidWords` is given, when it would be
 * masked. After `NICKNAME_ATTEMPTS` rejected candidates it throws a `ContentError`.
 *
 * Draws per candidate: the beginning `int(0, b - 1)`, the ending `int(0, e - 1)`, the chance of
 * a number `int(1, 100)`, and only on a hit the number `int(1, 99)`. None when a list is empty.
 */
export function generateNickname(
  phrases: readonly NicknamePhrase[],
  exclude: readonly string[],
  limits: NicknameLimits,
  random: Random,
  avoidWords?: readonly MaskedWord[],
): string {
  const beginnings = phrases.filter((phrase) => phrase.kind === 'beginning');
  const endings = phrases.filter((phrase) => phrase.kind === 'ending');
  if (beginnings.length === 0 || endings.length === 0) {
    throw new ContentError('the phrase list needs a beginning and an ending');
  }
  const excluded = new Set(exclude.map((name) => name.toLowerCase()));

  for (let attempt = 0; attempt < NICKNAME_ATTEMPTS; attempt++) {
    const beginning = beginnings[random.int(0, beginnings.length - 1)]!;
    const ending = endings[random.int(0, endings.length - 1)]!;
    const number =
      random.int(1, 100) <= NICKNAME_NUMBER_CHANCE_PERCENT
        ? String(random.int(1, NICKNAME_NUMBER_MAX))
        : '';
    const candidate = `${beginning.text}_${ending.text}${number}`;
    const length = [...candidate].length;
    if (
      length >= limits.nicknameMinLength &&
      length <= limits.nicknameMaxLength &&
      !excluded.has(candidate.toLowerCase()) &&
      !(avoidWords !== undefined && holdsMaskedWord(candidate, avoidWords))
    ) {
      return candidate;
    }
  }
  throw new ContentError(
    `no nickname fits after ${NICKNAME_ATTEMPTS} candidates: the phrase list is too small`,
  );
}
