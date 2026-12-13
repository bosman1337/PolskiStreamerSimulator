/** The real minus sign, as the mockups write it; a hyphen would read as a dash. */
const MINUS = '\u2212';

/** 1500 → "1 500" with a no-break space, so a sum never breaks across two lines. */
export function formatNumber(value: number): string {
  const digits = String(Math.abs(Math.trunc(value))).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    '\u00a0',
  );
  return value < 0 ? `${MINUS}${digits}` : digits;
}

/** 1500 → "1 500 zł". */
export function formatMoney(value: number): string {
  return `${formatNumber(value)} zł`;
}

/** A change with its sign: +14, −5; zero has no sign. */
export function signed(value: number): string {
  if (value === 0) return '0';
  return value > 0 ? `+${formatNumber(value)}` : formatNumber(value);
}

export function signedMoney(value: number): string {
  return `${signed(value)} zł`;
}

/** Polish plural: 1 tydzień, 2–4 tygodnie, 5 and more tygodni (12–14 are "many"). */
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
  if (last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14)) return few;
  return many;
}

/** 3 → "3 tygodnie". */
export function weeksText(weeks: number): string {
  return `${weeks} ${plural(weeks, 'tydzień', 'tygodnie', 'tygodni')}`;
}

/** A percentage the way Polish writes it: 2,5. */
export function formatPercent(value: number): string {
  return String(value).replace('.', ',');
}
