import type { Theme } from '@mui/material/styles';
import { alpha } from '@mui/material/styles';
import type { CoverageLevel } from './coverage';

/** What a count is followed by in a coverage table, so the meaning does not rest on colour. */
export const CELL_WORDS: Record<CoverageLevel, string> = {
  gap: ' (brak)',
  low: ' (mało)',
  ok: '',
};

/** The tint of a coverage cell that is empty or thin; none for a cell that is fine. */
export function cellSx(level: CoverageLevel) {
  if (level === 'ok') return undefined;
  return (theme: Theme) => ({
    bgcolor: alpha(
      level === 'gap' ? theme.palette.error.main : theme.palette.warning.main,
      0.18,
    ),
  });
}
