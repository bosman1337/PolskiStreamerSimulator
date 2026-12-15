import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import type { NumberRange } from '@pss/shared';
import { Link as RouterLink } from 'react-router';
import {
  ENOUGH_SITUATIONS,
  ODKLEJKA_SPANS,
  scaleCoverage,
  type CoverageCell,
} from '../situations/coverage';
import { CELL_WORDS, cellSx } from '../situations/coverageView';
import type { AsyncState } from '../ui/useAsync';
import { chatRanges, situationRanges, sponsorRanges } from './ranges';
import type { DashboardLists } from './useDashboardLists';

interface Column {
  label: string;
  /** One cell per ten of the scale, or null while the list is not there. */
  cells: CoverageCell[] | null;
  state: AsyncState<unknown>['kind'];
}

function column<Item>(
  label: string,
  list: { state: AsyncState<{ items: Item[] }> },
  ranges: (items: Item[]) => NumberRange[],
  enough?: number,
): Column {
  const { state } = list;
  return {
    label,
    cells:
      state.kind === 'ready'
        ? scaleCoverage(ranges(state.data.items), enough)
        : null,
    state: state.kind,
  };
}

/**
 * How many situations, sponsors and chat messages can be drawn in each ten of the odklejka
 * scale (docs/10-admin-panel.md, docs/21-admin-situations.md). The panel counts it from the
 * lists it has read, with the rule of the situations page (`scaleCoverage`).
 */
export function ScaleCoverage({ lists }: { lists: DashboardLists }) {
  const columns = [
    column('Sytuacje', lists.situations, situationRanges, ENOUGH_SITUATIONS),
    column('Sponsorzy', lists.sponsors, sponsorRanges),
    column('Wiadomości czatu', lists.chatMessages, chatRanges),
  ];
  const known = columns.flatMap(({ cells }) => (cells ? [cells] : []));
  const complete = known.length === columns.length;
  const empty = known.flat().filter(({ level }) => level === 'gap').length;
  const loading = columns.some(({ state }) => state === 'loading');

  return (
    <Stack component="section" spacing={1.5} aria-labelledby="scale-title">
      <Typography component="h2" variant="h6" id="scale-title">
        Pokrycie skali odklejki
      </Typography>
      {complete &&
        (empty > 0 ? (
          <Alert severity="warning">
            {empty === 1
              ? 'Jedno pole bez żadnej pozycji.'
              : `Pola bez żadnej pozycji: ${empty}.`}{' '}
            Gracz w takiej chwili nic stąd nie dostanie.
          </Alert>
        ) : (
          <Alert severity="success">
            W każdej dziesiątce skali jest co najmniej jedna pozycja z każdego
            rodzaju.
          </Alert>
        ))}
      {!complete && !loading && (
        <Alert severity="info">
          Nie wszystkie listy się wczytały, więc tabela jest niepełna. Spróbuj
          ponownie przy liście, która się nie wczytała.
        </Alert>
      )}
      <TableContainer component={Paper}>
        <Table size="small" aria-label="Pokrycie skali odklejki">
          <caption>
            W każdym polu: najmniej pozycji, z których można losować w
            jakimkolwiek punkcie tego przedziału odklejki. Sytuacje liczą się,
            gdy są włączone, nieukryte i bez wymaganego statusu, w dowolnym
            tygodniu; sponsorzy, gdy są nieukryci; wiadomości czatu wszystkie.
            „Mało” przy sytuacjach to mniej niż {ENOUGH_SITUATIONS}.
          </caption>
          <TableHead>
            <TableRow>
              <TableCell component="th" scope="col">
                Odklejka
              </TableCell>
              {columns.map(({ label }) => (
                <TableCell key={label} component="th" scope="col">
                  {label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {ODKLEJKA_SPANS.map(({ label }, row) => (
              <TableRow key={label}>
                <TableCell component="th" scope="row">
                  {label}
                </TableCell>
                {columns.map((one) => {
                  const cell = one.cells?.[row];
                  return (
                    <TableCell key={one.label} sx={cellSx(cell?.level ?? 'ok')}>
                      {cell
                        ? `${cell.count}${CELL_WORDS[cell.level]}`
                        : one.state === 'loading'
                          ? 'Ładowanie…'
                          : 'Nie wczytano'}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="body2">
        Pokrycie sytuacji w podziale na tygodnie jest na{' '}
        <Link component={RouterLink} to="/sytuacje">
          stronie Sytuacje
        </Link>
        .
      </Typography>
    </Stack>
  );
}
