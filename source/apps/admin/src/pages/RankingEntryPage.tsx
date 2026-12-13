import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { ADMIN_RANKING_PATH, type AdminRankingEntryDetail } from '@pss/shared';
import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { CareerSummary } from '../ranking/CareerSummary';
import { END_REASON_LABELS, formatDateTime } from '../ranking/labels';
import { RemoveEntryDialog } from '../ranking/RemoveEntryDialog';
import { ScoreTable } from '../ranking/ScoreTable';
import { Timeline } from '../ranking/Timeline';
import { useModeration } from '../ranking/useModeration';
import { AsyncView } from '../ui/AsyncView';
import { useAsync } from '../ui/useAsync';

function BackToList() {
  return (
    <Button component={Link} to="/ranking" sx={{ alignSelf: 'flex-start' }}>
      Wróć do listy
    </Button>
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
  const [notice, setNotice] = useState<string | null>(null);
  const moderation = useModeration({
    onChanged: (message) => {
      setNotice(message);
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
              {entry.removal === null ? (
                <Button
                  color="error"
                  variant="outlined"
                  disabled={moderation.busy}
                  onClick={() => {
                    setNotice(null);
                    moderation.askRemove(entry);
                  }}
                >
                  Usuń wpis
                </Button>
              ) : (
                <Button
                  variant="outlined"
                  disabled={moderation.busy}
                  onClick={() => {
                    setNotice(null);
                    void moderation.restore(entry);
                  }}
                >
                  Przywróć wpis
                </Button>
              )}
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
      <RemoveEntryDialog moderation={moderation} />
    </Stack>
  );
}
