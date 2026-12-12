import type { MaskedWord } from '@pss/shared';

// Streamer-friendly mode (docs/rules/rul-7-texts.md): a masked word keeps its first character
// and every other character becomes an asterisk. A character is a code point, not a UTF-16 unit.

const WORD = /[\p{L}\p{N}]+/gu;

/** The listed words that count: an empty entry would match everything. */
function usable(words: readonly MaskedWord[]): MaskedWord[] {
  return words.filter((entry) => entry.word.length > 0);
}

function mask(text: string): string {
  const [first = '', ...rest] = text;
  return first + '*'.repeat(rest.length);
}

/**
 * Masks the listed words of running text. Matching ignores case and takes whole words (a run of
 * letters and digits): an entry equals a word, and a stem also matches a word that starts with
 * it. A matched word is masked whole; everything else stays as it is.
 */
export function maskText(text: string, words: readonly MaskedWord[]): string {
  const entries = usable(words).map((entry) => ({
    word: entry.word.toLowerCase(),
    stem: entry.stem,
  }));
  if (entries.length === 0) return text;
  return text.replace(WORD, (found) => {
    const lower = found.toLowerCase();
    const listed = entries.some((entry) =>
      entry.stem ? lower.startsWith(entry.word) : lower === entry.word,
    );
    return listed ? mask(found) : found;
  });
}

/**
 * Whether the nickname holds any listed word anywhere, ignoring case. In a nickname a stem or a
 * whole word counts the same way: "Superkabanos" holds "kabanos".
 */
export function holdsMaskedWord(
  nickname: string,
  words: readonly MaskedWord[],
): boolean {
  const lower = nickname.toLowerCase();
  return usable(words).some((entry) =>
    lower.includes(entry.word.toLowerCase()),
  );
}

/** A nickname that holds a listed word anywhere is masked whole; otherwise it stays as it is. */
export function maskNickname(
  nickname: string,
  words: readonly MaskedWord[],
): string {
  return holdsMaskedWord(nickname, words) ? mask(nickname) : nickname;
}
