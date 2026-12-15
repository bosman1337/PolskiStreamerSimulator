import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useAuth } from '../auth/useAuth';
import { ContentCounts } from '../dashboard/ContentCounts';
import { ScaleCoverage } from '../dashboard/ScaleCoverage';
import { useDashboardLists } from '../dashboard/useDashboardLists';
import { useHealth } from '../useHealth';

export function DashboardPage() {
  const { state } = useAuth();
  const health = useHealth();
  const lists = useDashboardLists();

  return (
    <Stack spacing={3}>
      <Stack spacing={1}>
        <Typography component="h1" variant="h4">
          Pulpit
        </Typography>
        {state.kind === 'signedIn' && (
          <Typography>Witaj, {state.session.login}.</Typography>
        )}
      </Stack>
      <ContentCounts lists={lists} />
      <ScaleCoverage lists={lists} />
      <Stack component="section" spacing={1} aria-labelledby="health-title">
        <Typography component="h2" variant="h6" id="health-title">
          Stan serwera
        </Typography>
        {health.kind === 'loading' && (
          <Typography role="status">
            Sprawdzam połączenie z serwerem…
          </Typography>
        )}
        {health.kind === 'ok' && (
          <Alert severity="success">
            Serwer działa. Wersja API: <strong>{health.version}</strong>
          </Alert>
        )}
        {health.kind === 'error' && (
          <Alert severity="error">Nie udało się połączyć z serwerem.</Alert>
        )}
      </Stack>
    </Stack>
  );
}
