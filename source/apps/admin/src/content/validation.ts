/** Letters and digits of any alphabet, nothing else: what a phrase or a masked word may hold. */
const LETTERS_AND_DIGITS = /^[\p{L}\p{N}]+$/u;

/** Length the way the API counts it: in code points, after trimming and NFC. */
export function textLength(text: string): number {
  return [...text.trim().normalize('NFC')].length;
}

/**
 * What is wrong with a text that must be 1 to `max` letters and digits, in Polish;
 * null when it is fine. The API checks the same again, so this only saves a round trip.
 */
export function lettersAndDigitsProblem(
  text: string,
  max: number,
  what: string,
  /** Replaces "Za długie: najwyżej N znaków" when N is only a ceiling, not the real limit. */
  tooLong?: string,
): string | null {
  const length = textLength(text);
  if (length === 0) return `Wpisz ${what}.`;
  if (length > max) return tooLong ?? `Za długie: najwyżej ${max} znaków.`;
  if (!LETTERS_AND_DIGITS.test(text.trim().normalize('NFC'))) {
    return 'Tylko litery i cyfry, bez spacji, myślników i innych znaków.';
  }
  return null;
}

/**
 * The ceiling of a nickname phrase the panel can know: the longest nickname is a game
 * setting, so the API checks the exact limit (the longest nickname minus two). This only
 * stops absurd input, as the API's own ceiling does.
 */
export const PHRASE_CEILING = 4000;

/** A control character, a line or paragraph separator, or an invisible format character (the API's rule). */
const NOT_ONE_LINE = /[\p{Cc}\p{Zl}\p{Zp}]|(?!\u200D)\p{Cf}/u;

/** What is wrong with a text that must be one plain line, in Polish; null when it is fine. */
export function oneLineProblem(text: string): string | null {
  return NOT_ONE_LINE.test(text)
    ? 'Tekst ma być jedną linią, bez znaków sterujących.'
    : null;
}
