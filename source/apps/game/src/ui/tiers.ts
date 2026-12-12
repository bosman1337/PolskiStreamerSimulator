import type { ResultTier } from '@pss/shared';

/** Which way a result moves the player; the mark says it without colour. */
export type Direction = 'up' | 'down' | 'neutral';

export type TierView = { label: string; direction: Direction };

/** How each result tier is written; a tier is never told by colour alone. */
export const TIER_VIEWS = {
  criticalSuccess: { label: 'Krytyczny sukces', direction: 'up' },
  success: { label: 'Sukces', direction: 'up' },
  failure: { label: 'Porażka', direction: 'down' },
  criticalFailure: { label: 'Krytyczna porażka', direction: 'down' },
} as const satisfies Record<ResultTier, TierView>;

/** The result of a choice taken without a roll. */
export const CERTAIN_LABEL = 'Pewny skutek';

/** One or two marks: critical tiers get two. */
export function tierMark(direction: Direction, critical: boolean): string {
  if (direction === 'neutral') return '●';
  const mark = direction === 'up' ? '▲' : '▼';
  return critical ? mark + mark : mark;
}
