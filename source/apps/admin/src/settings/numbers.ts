const NUMBER = new Intl.NumberFormat('pl-PL');

/** A whole number as people write it: spaces between thousands are fine. null when it is not one. */
export function parseWhole(text: string): number | null {
  const compact = text.replace(/\s/g, '');
  if (!/^[-+]?\d+$/.test(compact)) return null;
  const value = Number(compact);
  return Number.isSafeInteger(value) ? value : null;
}

/** What is wrong with a number that must be whole and within bounds, in Polish; null when fine. */
export function numberProblem(
  text: string,
  min: number,
  max: number,
): string | null {
  const value = parseWhole(text);
  if (value !== null && value >= min && value <= max) return null;
  return `Wpisz liczbę całkowitą od ${NUMBER.format(min)} do ${NUMBER.format(max)}.`;
}
