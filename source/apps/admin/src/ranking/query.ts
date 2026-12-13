import { ADMIN_RANKING_PATH } from '@pss/shared';
import type { RankingFilters } from './RankingControls';

/** The URL of a page: only what differs from the defaults of the API. */
export function rankingQuery(filters: RankingFilters, page: number): string {
  const query = new URLSearchParams();
  if (filters.settingsVersion !== undefined) {
    query.set('settingsVersion', String(filters.settingsVersion));
  }
  if (filters.nick !== '') query.set('nick', filters.nick);
  if (filters.state !== 'all') query.set('state', filters.state);
  if (filters.sort !== 'place') query.set('sort', filters.sort);
  if (page > 1) query.set('page', String(page));
  const text = query.toString();
  return text === '' ? ADMIN_RANKING_PATH : `${ADMIN_RANKING_PATH}?${text}`;
}
