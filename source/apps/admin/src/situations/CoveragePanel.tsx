import type { AdminSituationSummary } from '@pss/shared';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { alpha } from '@mui/material/styles';
import { useId, useMemo, useState } from 'react';
import {
  buildCoverage,
  ENOUGH_SITUATIONS,
  statusUse,
  WEEK_SPANS,
  type CoverageCell,
} from './coverage';

interface PanelStatus {
  id: string;
  name: string;
  hidden: boolean;
}

const CELL_WORDS: Record<CoverageCell['level'], string> = {
  gap: ' (brak)',
  low: ' (mało)',
  ok: '',
};

function CoverageTable({
  rows,
}: {
  rows: ReturnType<typeof buildCoverage>['rows'];
}) {
  return (
    <TableContainer component={Paper}>
      <Table size="small" aria-label="Pokrycie odklejki i tygodni">
        <caption>
          W każdym polu: najmniej sytuacji, z których można losować w
          jakimkolwiek punkcie tego przedziału odklejki (wiersze) i tygodni
          (kolumny). „Mało” to mniej niż {ENOUGH_SITUATIONS}.
        </caption>
        <TableHead>
          <TableRow>
            <TableCell component="th" scope="col">
              Odklejka
            </TableCell>
            {WEEK_SPANS.map(({ label }) => (
              <TableCell key={label} component="th" scope="col">
                Tydzień {label}
              </TableCell>
            ))}
            <TableCell component="th" scope="col">
              Razem w przedziale
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(({ odklejka, cells, total }) => (
            <TableRow key={odklejka.label}>
              <TableCell component="th" scope="row">
                {odklejka.label}
              </TableCell>
              {cells.map(({ count, level }, index) => (
                <TableCell
                  key={WEEK_SPANS[index]?.label}
                  sx={
                    level === 'ok'
                      ? undefined
                      : (theme) => ({
                          bgcolor: alpha(
                            level === 'gap'
                              ? theme.palette.error.main
                              : theme.palette.warning.main,
                            0.18,
                          ),
                        })
                  }
                >
                  {count}
                  {CELL_WORDS[level]}
                </TableCell>
              ))}
              <TableCell>{total}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/**
 * Where the content has gaps: the situations a player can be given at each part of the
 * odklejka scale and of the weeks, and the statuses that no situation asks for. The list
 * below it is not narrowed by this view; it always looks at every situation.
 */
export function CoveragePanel({
  situations,
  statuses,
}: {
  situations: readonly AdminSituationSummary[];
  statuses: readonly PanelStatus[];
}) {
  const [open, setOpen] = useState(false);
  const regionId = useId();
  const coverage = useMemo(() => buildCoverage(situations), [situations]);
  const unused = useMemo(
    () =>
      statusUse(situations, statuses).filter(({ situations: n }) => n === 0),
    [situations, statuses],
  );
  const { drawable, needStatus, off, hidden } = coverage.counts;
  const low = coverage.rows.flatMap(({ cells }) =>
    cells.filter(({ level }) => level === 'low'),
  ).length;

  return (
    <Stack component="section" spacing={1.5} aria-label="Pokrycie treści">
      <Typography component="h2" variant="h6">
        Pokrycie treści
      </Typography>
      <Typography variant="body2">
        Wypadają: {drawable}. Z wymaganym statusem: {needStatus}. Wyłączone:{' '}
        {off}. Ukryte: {hidden}.
      </Typography>
      {coverage.gaps.length > 0 ? (
        <Alert severity="warning">
          {coverage.gaps.length === 1
            ? 'Jedno pole bez żadnej sytuacji.'
            : `Pola bez żadnej sytuacji: ${coverage.gaps.length}.`}{' '}
          Gracz w takiej chwili nie dostanie sytuacji i tydzień minie samym
          rozliczeniem.
        </Alert>
      ) : low > 0 ? (
        <Alert severity="info">
          Nie ma luk, ale w {low} {low === 1 ? 'polu' : 'polach'} jest mniej niż{' '}
          {ENOUGH_SITUATIONS} sytuacji.
        </Alert>
      ) : (
        <Alert severity="success">
          Każde pole ma co najmniej {ENOUGH_SITUATIONS} sytuacji.
        </Alert>
      )}
      <Button
        variant="outlined"
        sx={{ alignSelf: 'flex-start' }}
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((now) => !now)}
      >
        {open ? 'Ukryj tabelę pokrycia' : 'Pokaż tabelę pokrycia'}
      </Button>
      <div id={regionId}>
        {open && (
          <Stack spacing={2}>
            <CoverageTable rows={coverage.rows} />
            {coverage.gaps.length > 0 && (
              <div>
                <Typography component="h3" variant="subtitle1">
                  Luki
                </Typography>
                <ul>
                  {coverage.gaps.map((gap) => (
                    <li key={gap}>{gap}</li>
                  ))}
                </ul>
              </div>
            )}
            {statuses.length > 0 && (
              <div>
                <Typography component="h3" variant="subtitle1">
                  Statusy, których nie wymaga żadna sytuacja
                </Typography>
                {unused.length === 0 ? (
                  <Typography variant="body2">
                    Każdy status ma sytuację, która go wymaga.
                  </Typography>
                ) : (
                  <ul>
                    {unused.map(({ id, name }) => (
                      <li key={id}>{name}</li>
                    ))}
                  </ul>
                )}
                <Typography variant="body2" color="text.secondary">
                  Liczy tylko sytuacje z wymaganym statusem; status może też
                  wymagać pojedynczy wybór, tego tu nie widać.
                </Typography>
              </div>
            )}
          </Stack>
        )}
      </div>
    </Stack>
  );
}
