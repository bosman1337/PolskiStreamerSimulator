import type { NicknameLimits } from '../rules/index.js';

/** A control character, a separator other than the plain space, or an unassigned code point. */
const FORBIDDEN_CHARACTERS = /[\p{C}\p{Z}]/u;

/**
 * Checks the nickname a player typed for a career. The length counts code points, as the
 * generator and the masking do, so that every nickname is measured the same way
 * (docs/rules/rul-7-texts.md, "Not in this module"). Besides the length, only characters that
 * would break a layout or hide a name are refused: control and invisible characters, and every
 * separator but the plain space; a nickname does not start or end with a space.
 *
 * It returns what is wrong, in words that never repeat the nickname, or null when it is fine.
 */
export function nicknameProblem(
  nickname: string,
  limits: NicknameLimits,
): string | null {
  const length = [...nickname].length;
  if (length < limits.nicknameMinLength) {
    return `The nickname needs at least ${limits.nicknameMinLength} characters.`;
  }
  if (length > limits.nicknameMaxLength) {
    return `The nickname can have at most ${limits.nicknameMaxLength} characters.`;
  }
  if (nickname !== nickname.trim() || nickname.includes('  ')) {
    return 'The nickname cannot start or end with a space, or have two spaces in a row.';
  }
  for (const character of nickname) {
    if (character !== ' ' && FORBIDDEN_CHARACTERS.test(character)) {
      return 'The nickname has a character that is not allowed.';
    }
  }
  return null;
}
