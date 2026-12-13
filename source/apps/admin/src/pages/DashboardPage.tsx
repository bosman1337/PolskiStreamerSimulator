import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useAuth } from '../auth/useAuth';
import { useHealth } from '../useHealth';

export function DashboardPage() {
  const { state } = useAuth();
  const health = useHealth();

  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4">
        Pulpit
      </Typography>
      {state.kind === 'signedIn' && (
        <Typography>Witaj, {state.session.login}.</Typography>
      )}
      <Typography component="h2" variant="h6">
        Stan serwera
      </Typography>
      {health.kind === 'loading' && (
        <Typography role="status">Sprawdzam połączenie z serwerem…</Typography>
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
  );
}
