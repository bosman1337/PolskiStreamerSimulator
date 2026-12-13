import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import {
  ADMIN_RANKING_PATH,
  type AdminRankingEntry,
  type AdminRankingPage,
} from '@pss/shared';
import { useCallback, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { ConfirmDialog } from '../content/ConfirmDialog';
import { describeFailure } from '../errors';
import {
  RankingControls,
  type RankingFilters,
} from '../ranking/RankingControls';
import { rankingQuery } from '../ranking/query';
import { RankingTable } from '../ranking/RankingTable';
import { AsyncView } from '../ui/AsyncView';
import { useAsync } from '../ui/useAsync';

const FIRST_FILTERS: RankingFilters = { nick: '', state: 'all', sort: 'place' };

/**
 * The moderation of the ranking, for both roles (docs/23-admin-ranking.md): the entries of one
 * settings version with a search, a filter, an order and pages, and the removal and the
 * restore of an entry.
 */
export function RankingPage() {
  const { call } = useAuth();
  const [filters, setFilters] = useState<RankingFilters>(FIRST_FILTERS);
  const [page, setPage] = useState(1);
  const load = useCallback(
    (signal: AbortSignal) =>
      call<AdminRankingPage>(rankingQuery(filters, page), { signal }),
    [call, filters, page],
  );
  const { state, reload } = useAsync(load);
  const [removing, setRemoving] = useState<AdminRankingEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogProblem, setDialogProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const change = (next: RankingFilters) => {
    setFilters(next);
    setPage(1);
    setNotice(null);
    setProblem(null);
  };

  // A 404 on a removal or a restore: the entry, or its whole table, is gone.
  const gone = () => {
    setRemoving(null);
    setNotice('Tego wpisu już nie ma. Lista została odświeżona.');
    reload();
  };

  const remove = async (entry: AdminRankingEntry) => {
    setBusy(true);
    setDialogProblem(null);
    const result = await call<undefined>(`${ADMIN_RANKING_PATH}/${entry.id}`, {
      method: 'DELETE',
    });
    setBusy(false);
    if (result.ok) {
      setRemoving(null);
      setNotice(
        `Wpis „${entry.nick}” został usunięty z rankingu. Można go przywrócić.`,
      );
      reload();
    } else if (result.code === 'not_found') {
      gone();
    } else {
      setDialogProblem(describeFailure(result));
    }
  };

  const restore = async (entry: AdminRankingEntry) => {
    setBusy(true);
    setNotice(null);
    setProblem(null);
    const result = await call<AdminRankingEntry>(
      `${ADMIN_RANKING_PATH}/${entry.id}/restore`,
      { method: 'POST' },
    );
    setBusy(false);
    if (result.ok) {
      setNotice(`Wpis „${entry.nick}” wrócił do rankingu.`);
      reload();
    } else if (result.code === 'not_found') {
      gone();
    } else {
      setProblem(describeFailure(result));
    }
  };

  return (
    <Stack spacing={3}>
      <Typography component="h1" variant="h4">
        Ranking
      </Typography>
      {notice && (
        <Alert severity="success" role="status" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {problem && <Alert severity="error">{problem}</Alert>}
      {state.kind === 'error' &&
      state.failure.code === 'not_found' &&
      filters.settingsVersion !== undefined ? (
        <Alert
          severity="warning"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => change({ ...filters, settingsVersion: undefined })}
            >
              Pokaż aktualną tabelę
            </Button>
          }
        >
          Tej tabeli nie ma już w rankingu.
        </Alert>
      ) : (
        <AsyncView state={state} onRetry={reload}>
          {(data) => (
            <Stack spacing={2}>
              <RankingControls
                filters={filters}
                versions={data.versions}
                shownVersion={data.settingsVersion}
                onChange={change}
              />
              <Typography variant="body2" role="status">
                {`Razem: ${data.total.toLocaleString('pl-PL')}. Strona ${data.page} z ${Math.max(1, Math.ceil(data.total / data.pageSize))}.`}
              </Typography>
              {data.items.length === 0 ? (
                <Alert severity="info">
                  {data.total === 0
                    ? 'Żaden wpis nie pasuje do tych ustawień.'
                    : 'Ta strona jest już pusta. Wróć do poprzedniej.'}
                </Alert>
              ) : (
                <RankingTable
                  items={data.items}
                  busy={busy}
                  onRemove={(entry) => {
                    setNotice(null);
                    setDialogProblem(null);
                    setRemoving(entry);
                  }}
                  onRestore={(entry) => void restore(entry)}
                />
              )}
              <Stack direction="row" spacing={1}>
                <Button
                  disabled={data.page <= 1}
                  onClick={() => setPage(data.page - 1)}
                >
                  Poprzednia strona
                </Button>
                <Button
                  disabled={data.page * data.pageSize >= data.total}
                  onClick={() => setPage(data.page + 1)}
                >
                  Następna strona
                </Button>
              </Stack>
            </Stack>
          )}
        </AsyncView>
      )}
      {removing && (
        <ConfirmDialog
          title={`Usunąć wpis „${removing.nick}” z rankingu?`}
          confirmLabel="Usuń wpis"
          busy={busy}
          problem={dialogProblem}
          onConfirm={() => void remove(removing)}
          onCancel={() => setRemoving(null)}
        >
          Wpis zniknie z tabeli rankingu, a wpisy za nim awansują o jedno
          miejsce. Kariera i jej dziennik zostają, a wpis można później
          przywrócić. Gracz zobaczy w podsumowaniu, że wpis usunięto.
        </ConfirmDialog>
      )}
    </Stack>
  );
}
