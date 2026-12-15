import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { AdminRankingPage } from '@pss/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import {
  RankingControls,
  type RankingFilters,
} from '../ranking/RankingControls';
import { rankingQuery } from '../ranking/query';
import { RankingTable } from '../ranking/RankingTable';
import { RemoveEntryDialog } from '../ranking/RemoveEntryDialog';
import { useModeration } from '../ranking/useModeration';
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
  const [notice, setNotice] = useState<string | null>(null);
  // After a removal or a restore the list is loaded again and the button is gone for a
  // moment: the focus goes back to the button the row has now ("Przywróć" after a removal,
  // "Usuń" after a restore), or to the heading when the row left the list (a removal under
  // the "Widoczne" filter, a restore under "Usunięte").
  const heading = useRef<HTMLHeadingElement>(null);
  const refocusEntryId = useRef<string | null>(null);
  const moderation = useModeration({
    onChanged: (message, _removed, entry) => {
      setNotice(message);
      refocusEntryId.current = entry.id;
      reload();
    },
    // A 404 on a removal or a restore: the entry, or its whole table, is gone.
    onGone: () => {
      setNotice('Tego wpisu już nie ma. Lista została odświeżona.');
      reload();
    },
  });

  // When the row that changed is gone from the list, the focus falls back to the heading.
  useEffect(() => {
    if (state.kind === 'ready' && refocusEntryId.current !== null) {
      heading.current?.focus();
      refocusEntryId.current = null;
    }
  }, [state.kind]);

  const change = (next: RankingFilters) => {
    setFilters(next);
    setPage(1);
    setNotice(null);
  };

  return (
    <Stack spacing={3}>
      <Typography component="h1" variant="h4" ref={heading} tabIndex={-1}>
        Ranking
      </Typography>
      {notice && (
        <Alert severity="success" role="status" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {moderation.problem && (
        <Alert severity="error">{moderation.problem}</Alert>
      )}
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
                  busy={moderation.busy}
                  refocusId={refocusEntryId}
                  onRemove={(entry) => {
                    setNotice(null);
                    moderation.askRemove(entry);
                  }}
                  onRestore={(entry) => {
                    setNotice(null);
                    void moderation.restore(entry);
                  }}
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
      <RemoveEntryDialog moderation={moderation} />
    </Stack>
  );
}
