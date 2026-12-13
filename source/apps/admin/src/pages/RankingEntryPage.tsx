import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import {
  ADMIN_RANKING_PATH,
  type AdminRankingEntry,
  type AdminRankingEntryDetail,
} from '@pss/shared';
import { useCallback, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { CareerSummary } from '../ranking/CareerSummary';
import { END_REASON_LABELS, formatDateTime } from '../ranking/labels';
import { RemoveEntryDialog } from '../ranking/RemoveEntryDialog';
import { ScoreTable } from '../ranking/ScoreTable';
import { Timeline } from '../ranking/Timeline';
import { useModeration, type Moderation } from '../ranking/useModeration';
import { AsyncView } from '../ui/AsyncView';
import { useAsync } from '../ui/useAsync';

function BackToList() {
  return (
    <Button component={Link} to="/ranking" sx={{ alignSelf: 'flex-start' }}>
      Wróć do listy
    </Button>
  );
}

/** The buttons of an entry, for the page and for its fallback when the career cannot be read. */
function EntryActions({
  entry,
  removed,
  moderation,
  onAction,
}: {
  entry: AdminRankingEntry;
  removed: boolean;
  moderation: Moderation;
  onAction: () => void;
}) {
  return removed ? (
    <Button
      variant="outlined"
      disabled={moderation.busy}
      onClick={() => {
        onAction();
        void moderation.restore(entry);
      }}
    >
      Przywróć wpis
    </Button>
  ) : (
    <Button
      color="error"
      variant="outlined"
      disabled={moderation.busy}
      onClick={() => {
        onAction();
        moderation.askRemove(entry);
      }}
    >
      Usuń wpis
    </Button>
  );
}

/**
 * The page when the career of the entry cannot be read now (503): the removal and the restore
 * do not read it, so they stay, for the entry the list handed over (docs/23-admin-ranking.md).
 */
function Unavailable({
  entry,
  removed,
  moderation,
  onAction,
  onRetry,
}: {
  entry: AdminRankingEntry | null;
  removed: boolean;
  moderation: Moderation;
  onAction: () => void;
  onRetry: () => void;
}) {
  return (
    <Stack spacing={2}>
      <Alert
        severity="warning"
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            Spróbuj ponownie
          </Button>
        }
      >
        Kariery tego wpisu nie da się teraz pokazać.
        {entry === null
          ? ' Otwórz wpis z listy, żeby móc go usunąć lub przywrócić mimo to.'
          : ' Usunięcie i przywrócenie wpisu działają mimo to.'}
      </Alert>
      {entry !== null && (
        <>
          <Typography component="h1" variant="h4">
            {`Wpis: ${entry.nick}`}
          </Typography>
          <Stack direction="row" spacing={1}>
            <EntryActions
              entry={entry}
              removed={removed}
              moderation={moderation}
              onAction={onAction}
            />
          </Stack>
        </>
      )}
    </Stack>
  );
}

/**
 * One entry of the ranking with its score line by line, the career behind it and what the
 * player did week by week (docs/23-admin-ranking.md), with the removal and the restore.
 */
export function RankingEntryPage() {
  const { id = '' } = useParams();
  const { call } = useAuth();
  const load = useCallback(
    (signal: AbortSignal) =>
      call<AdminRankingEntryDetail>(
        `${ADMIN_RANKING_PATH}/${encodeURIComponent(id)}`,
        { signal },
      ),
    [call, id],
  );
  const { state, reload } = useAsync(load);
  const handedOver =
    (useLocation().state as { entry?: AdminRankingEntry } | null)?.entry ??
    null;
  const [notice, setNotice] = useState<string | null>(null);
  // Whether a removal or a restore of this page left the entry removed, for the 503 page that cannot read it.
  const [removedNow, setRemovedNow] = useState<boolean | null>(null);
  const moderation = useModeration({
    onChanged: (message, removed) => {
      setNotice(message);
      setRemovedNow(removed);
      reload();
    },
    onGone: () => {
      setNotice(null);
      reload();
    },
  });

  if (state.kind === 'error' && state.failure.code === 'not_found') {
    return (
      <Stack spacing={2}>
        <Typography component="h1" variant="h4">
          Wpis rankingu
        </Typography>
        <Alert severity="warning">Nie ma takiego wpisu rankingu.</Alert>
        <BackToList />
      </Stack>
    );
  }

  return (
    <Stack spacing={3}>
      <BackToList />
      {notice && (
        <Alert severity="success" role="status" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {moderation.problem && (
        <Alert severity="error">{moderation.problem}</Alert>
      )}
      {state.kind === 'error' &&
      state.failure.code === 'service_unavailable' ? (
        <Unavailable
          entry={handedOver}
          removed={removedNow ?? handedOver?.removal != null}
          moderation={moderation}
          onAction={() => setNotice(null)}
          onRetry={reload}
        />
      ) : (
        <AsyncView state={state} onRetry={reload}>
          {({ entry, career, timeline }) => (
            <Stack spacing={3}>
              <Typography component="h1" variant="h4">
                {`Wpis: ${entry.nick}`}
              </Typography>
              <Typography>
                {entry.removal === null
                  ? `Miejsce ${entry.place} w tabeli wersji ustawień ${entry.settingsVersion}.`
                  : `Usunięty przez ${entry.removal.by}, ${formatDateTime(entry.removal.at)}.`}{' '}
                {`Zapisany ${formatDateTime(entry.createdAt)}, ${END_REASON_LABELS[entry.endReason]}, przeżyte tygodnie: ${entry.weeksSurvived}.`}
              </Typography>
              <Stack direction="row" spacing={1}>
                <EntryActions
                  entry={entry}
                  removed={removedNow ?? entry.removal !== null}
                  moderation={moderation}
                  onAction={() => setNotice(null)}
                />
              </Stack>
              <Typography component="h2" variant="h6">
                Wynik
              </Typography>
              <ScoreTable score={entry.score} />
              <Typography component="h2" variant="h6">
                Kariera
              </Typography>
              <CareerSummary career={career} />
              <Typography component="h2" variant="h6">
                Co robił gracz
              </Typography>
              <Timeline items={timeline} />
            </Stack>
          )}
        </AsyncView>
      )}
      <RemoveEntryDialog moderation={moderation} />
    </Stack>
  );
}
