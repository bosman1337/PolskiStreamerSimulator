import type {
  AdminRankingSort,
  AdminRankingState,
  EndReason,
} from '@pss/shared';

/** How a career ended, for a moderator. */
export const END_REASON_LABELS: Record<EndReason, string> = {
  completed: 'ukończona',
  bankruptcy: 'bankructwo',
  endedByOutcome: 'zakończona wynikiem sytuacji',
};

export const STATE_LABELS: Record<AdminRankingState, string> = {
  all: 'Wszystkie',
  shown: 'Widoczne',
  removed: 'Usunięte',
};

export const SORT_LABELS: Record<AdminRankingSort, string> = {
  place: 'Według miejsca',
  newest: 'Najnowsze',
};

/** A date and time as the panel writes it. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
}
