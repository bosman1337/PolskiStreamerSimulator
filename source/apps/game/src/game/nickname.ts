/** A control character, a separator other than the plain space, or an unassigned code point. */
const FORBIDDEN_CHARACTERS = /[\p{C}\p{Z}]/u;

/**
 * What is wrong with a nickname the player typed, in words for the player, or `null` when it
 * is fine. The server checks the same rules and has the last word; this only saves a round trip
 * and tells the player which rule failed. The length counts code points, as the server does.
 */
export function nicknameProblem(
  nickname: string,
  min: number,
  max: number,
): string | null {
  // The server measures the composed form, so a letter typed as two code points counts once.
  const text = nickname.normalize('NFC');
  const length = [...text].length;
  if (length < min || length > max) {
    return `Ksywka musi mieć od ${min} do ${max} znaków.`;
  }
  if (text !== text.trim() || text.includes('  ')) {
    return 'Ksywka nie może zaczynać się ani kończyć spacją ani mieć dwóch spacji pod rząd.';
  }
  for (const character of text) {
    if (character !== ' ' && FORBIDDEN_CHARACTERS.test(character)) {
      return 'Ksywka ma znak, który nie jest dozwolony.';
    }
  }
  return null;
}
