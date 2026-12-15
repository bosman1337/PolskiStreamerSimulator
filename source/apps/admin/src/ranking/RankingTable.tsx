import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import type { RefObject } from 'react';
import type { AdminRankingEntry } from '@pss/shared';
import { Link } from 'react-router';
import { END_REASON_LABELS, formatDateTime } from './labels';

interface RankingTableProps {
  items: AdminRankingEntry[];
  /** True while a removal or a restore is on its way: one at a time. */
  busy: boolean;
  onRemove: (entry: AdminRankingEntry) => void;
  onRestore: (entry: AdminRankingEntry) => void;
  /** The id of the row that just changed, so the button it has now ("Usuń" or "Przywróć") takes the focus. */
  refocusId: RefObject<string | null>;
}

function placeOf(entry: AdminRankingEntry): string {
  if (entry.removal === null) return String(entry.place);
  return `usunięty przez ${entry.removal.by}, ${formatDateTime(entry.removal.at)}`;
}

/** One page of the entries of the ranking, with the actions of the moderator. */
export function RankingTable({
  items,
  busy,
  onRemove,
  onRestore,
  refocusId,
}: RankingTableProps) {
  // A removal turns the row's button into "Przywróć" and a restore turns it back into "Usuń":
  // both take the focus the same way, so the keyboard keeps its place in the row.
  const takeFocus = (id: string) => (element: HTMLButtonElement | null) => {
    if (element && refocusId.current === id) {
      refocusId.current = null;
      element.focus();
    }
  };

  return (
    <TableContainer component={Paper}>
      <Table size="small" aria-label="Wpisy rankingu">
        <TableHead>
          <TableRow>
            {[
              'Miejsce',
              'Streamer',
              'Wynik',
              'Punkt startu',
              'Tygodnie',
              'Koniec',
              'Zapisany',
              'Akcje',
            ].map((header) => (
              <TableCell key={header} component="th" scope="col">
                {header}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell>{placeOf(entry)}</TableCell>
              <TableCell>
                {entry.nick}
                {entry.nickMasked && (
                  <Chip
                    size="small"
                    color="warning"
                    label="zakazane słowo"
                    // MUI's white text on the warning orange is 3.1:1; black is above 6:1 (WCAG AA wants 4.5:1).
                    sx={{ ml: 1, color: 'common.black' }}
                  />
                )}
              </TableCell>
              <TableCell>{entry.score.total.toLocaleString('pl-PL')}</TableCell>
              <TableCell>{entry.startingPoint.name}</TableCell>
              <TableCell>{entry.weeksSurvived}</TableCell>
              <TableCell>{END_REASON_LABELS[entry.endReason]}</TableCell>
              <TableCell>{formatDateTime(entry.createdAt)}</TableCell>
              <TableCell>
                <Button
                  size="small"
                  component={Link}
                  to={`/ranking/${entry.id}`}
                  state={{ entry }}
                  aria-label={`Szczegóły wpisu ${entry.nick}`}
                >
                  Szczegóły
                </Button>
                {entry.removal === null ? (
                  <Button
                    size="small"
                    color="error"
                    disabled={busy}
                    aria-label={`Usuń wpis ${entry.nick}`}
                    ref={takeFocus(entry.id)}
                    onClick={() => onRemove(entry)}
                  >
                    Usuń
                  </Button>
                ) : (
                  <Button
                    size="small"
                    disabled={busy}
                    aria-label={`Przywróć wpis ${entry.nick}`}
                    ref={takeFocus(entry.id)}
                    onClick={() => onRestore(entry)}
                  >
                    Przywróć
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
