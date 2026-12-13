import type { AdminSituationSummary } from '@pss/shared';
import { numberProblem, parseWhole } from '../settings/numbers';

/** What the list of situations is narrowed to; every field starts at "no filter". */
export interface SituationFilter {
  enabled: 'all' | 'on' | 'off';
  /** `all`, `none` (no required status) or the id of a status. */
  status: string;
  /** What the author typed: the odklejka a player has, to see what can be drawn then. */
  odklejka: string;
}

export const NO_FILTER: SituationFilter = {
  enabled: 'all',
  status: 'all',
  odklejka: '',
};

/** The odklejka the filter asks about; null when the field is empty or not a value of the scale. */
export function filterOdklejka(text: string): number | null {
  const value = parseWhole(text);
  return value !== null && value >= 0 && value <= 100 ? value : null;
}

/** What is wrong with the typed odklejka, in Polish; null when it is empty or fine. */
export function odklejkaFilterProblem(text: string): string | null {
  return text.trim() === '' ? null : numberProblem(text, 0, 100);
}

/** Whether a situation stays in the list. An odklejka that is not a value is no filter. */
export function keepSituation(
  filter: SituationFilter,
): (item: AdminSituationSummary) => boolean {
  const odklejka = filterOdklejka(filter.odklejka);
  return (item) =>
    (filter.enabled === 'all' || item.enabled === (filter.enabled === 'on')) &&
    (filter.status === 'all' ||
      (filter.status === 'none'
        ? item.requiredStatusId === null
        : item.requiredStatusId === filter.status)) &&
    (odklejka === null ||
      (item.odklejka.from <= odklejka && odklejka <= item.odklejka.to));
}
