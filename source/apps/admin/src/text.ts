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
