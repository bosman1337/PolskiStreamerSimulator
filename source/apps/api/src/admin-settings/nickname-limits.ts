import type { OtherSettings } from '@pss/shared';

/** The shortest nickname the generator can build: one letter, `_`, one letter (RUL-7 rule 4). */
export const SHORTEST_GENERATED_NICKNAME = 3;

/** The `_` and at least one letter of the other part, as ADM-3 counts it for a phrase. */
const JOINT = 2;

/** A phrase of the nickname generator, as the service reads it. */
export interface NicknamePhraseRow {
  text: string;
  kind: 'beginning' | 'ending';
}

type NicknameLimits = Pick<
  OtherSettings,
  'nicknameMinLength' | 'nicknameMaxLength'
>;

/**
 * What new nickname limits break for these phrases, or null (docs/17-admin-settings.md):
 * - each phrase must fit a nickname with the shortest other part and the `_`, the rule ADM-3
 *   checks when a phrase is saved;
 * - no nickname the generator can build may be shorter than the shortest one allowed.
 */
export function nicknameLimitsProblem(
  limits: NicknameLimits,
  phrases: readonly NicknamePhraseRow[],
): string | null {
  let longest = 0;
  const shortest = { beginning: Infinity, ending: Infinity };
  for (const phrase of phrases) {
    const length = [...phrase.text].length;
    longest = Math.max(longest, length);
    shortest[phrase.kind] = Math.min(shortest[phrase.kind], length);
  }
  if (longest > limits.nicknameMaxLength - JOINT) {
    return 'A nickname phrase is too long for this longest nickname.';
  }
  // With no beginning or no ending the sum is Infinity: the generator builds nothing to check.
  if (limits.nicknameMinLength > shortest.beginning + 1 + shortest.ending) {
    return 'The phrases make nicknames shorter than this shortest one.';
  }
  return null;
}
