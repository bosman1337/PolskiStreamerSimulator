import type { Gender, MaskedWord, NicknamePhrase } from '@pss/shared';
import { ContentError } from '../content-error.js';
import type { Random } from '../random.js';
import { maskNickname, maskText } from './masking.js';
import { generateNickname, type NicknameLimits } from './nickname.js';

// Placeholders, docs/rules/rul-7-texts.md. The editors insert them as blocks that cannot be
// misspelled, so a `{{...}}` that is not one of them is a content bug and throws a ContentError.

/** The names a text can hold, in this order. */
export const CAST_NAMES = ['nazwa', 'nazwa2', 'nazwa3'] as const;
export type CastName = (typeof CAST_NAMES)[number];
/** The generated names of one situation or one sponsor offer. */
export type Cast = Partial<Record<CastName, string>>;

export interface TextContext {
  player: { nickname: string; gender: Gender };
  cast: Cast;
}

const PLACEHOLDER = /\{\{([^{}]*)\}\}/g;
const GENDER_FORMS = /^gracz:([^|{}]*)\|([^|{}]*)$/;

type Parsed =
  | { kind: 'name'; name: CastName }
  | { kind: 'player' }
  | { kind: 'forms'; male: string; female: string };

function parse(inner: string): Parsed {
  if ((CAST_NAMES as readonly string[]).includes(inner)) {
    return { kind: 'name', name: inner as CastName };
  }
  if (inner === 'gracz') return { kind: 'player' };
  const forms = GENDER_FORMS.exec(inner);
  if (forms !== null) {
    return { kind: 'forms', male: forms[1]!, female: forms[2]! };
  }
  throw new ContentError(`unknown placeholder {{${inner}}}`);
}

/** The cast names the texts use, in the order of `CAST_NAMES`. Unknown placeholders throw. */
export function castNamesUsed(texts: readonly string[]): CastName[] {
  const used = new Set<CastName>();
  for (const text of texts) {
    for (const match of text.matchAll(PLACEHOLDER)) {
      const parsed = parse(match[1]!);
      if (parsed.kind === 'name') used.add(parsed.name);
    }
  }
  return CAST_NAMES.filter((name) => used.has(name));
}

/**
 * Draws the names of a situation (its text, every choice label and every outcome text) or of a
 * sponsor offer (its description), once, for the placeholders the texts use, in the order of
 * `CAST_NAMES`. The player's nickname and the names drawn before are never repeated.
 *
 * A held status keeps its own cast (docs/rules/rul-7-texts.md, call 10): the cast of the step
 * that grants it is passed as `start`. Its names are kept, whether the texts use them or not,
 * and only the names the texts use and `start` lacks are drawn; nothing is drawn when it has
 * them all.
 */
export function drawCast(
  texts: readonly string[],
  phrases: readonly NicknamePhrase[],
  playerNickname: string,
  limits: NicknameLimits,
  random: Random,
  start: Cast = {},
): Cast {
  const cast: Cast = { ...start };
  const taken = [playerNickname, ...Object.values(start)];
  for (const name of castNamesUsed(texts)) {
    if (cast[name] !== undefined) continue;
    const nickname = generateNickname(phrases, taken, limits, random);
    cast[name] = nickname;
    taken.push(nickname);
  }
  return cast;
}

/**
 * Fills the placeholders of a text; text outside `{{...}}`, single braces included, stays as it
 * is. When `maskedWords` is not null the streamer-friendly mode is on: the nicknames are masked
 * before they are put in, then the whole text is masked word by word.
 */
export function fillText(
  template: string,
  context: TextContext,
  maskedWords: readonly MaskedWord[] | null,
): string {
  const nickname = (name: string) =>
    maskedWords === null ? name : maskNickname(name, maskedWords);
  const filled = template.replace(PLACEHOLDER, (_whole, inner: string) => {
    const parsed = parse(inner);
    switch (parsed.kind) {
      case 'name': {
        const name = context.cast[parsed.name];
        if (name === undefined) {
          throw new ContentError(`the cast has no name for {{${parsed.name}}}`);
        }
        return nickname(name);
      }
      case 'player':
        return nickname(context.player.nickname);
      case 'forms':
        return context.player.gender === 'male' ? parsed.male : parsed.female;
    }
  });
  return maskedWords === null ? filled : maskText(filled, maskedWords);
}
