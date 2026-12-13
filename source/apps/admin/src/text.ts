/** "za chwilę", "za minutę", "za 2 minuty", "za 5 minut": a wait written for people. */
export function waitText(seconds: number | undefined): string {
  if (seconds === undefined) return 'za chwilę';
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes === 1) return 'za minutę';
  const lastDigit = minutes % 10;
  const lastTwo = minutes % 100;
  const noun =
    lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)
      ? 'minuty'
      : 'minut';
  return `za ${minutes} ${noun}`;
}

/** Polish plural: 1 poziom, 2–4 poziomy, 5 and more poziomów (12–14 are "many"). */
export function plural(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const n = Math.abs(count);
  if (n === 1) return one;
  const lastTwo = n % 100;
  const last = n % 10;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)
    ? few
    : many;
}
