import { useCallback } from 'react';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { AdminSession } from '@pss/shared';
import { useAuth } from '../auth/useAuth';
import { ROLE_LABELS } from '../roles';
import { AsyncView } from '../ui/AsyncView';
import { useAsync } from '../ui/useAsync';
import { ChangePasswordForm } from './ChangePasswordForm';

export function AccountPage() {
  const { call } = useAuth();
  const load = useCallback(
    (signal: AbortSignal) =>
      call<AdminSession>('/api/admin/auth/me', { signal }),
    [call],
  );
  const { state, reload } = useAsync(load);

  return (
    <Stack spacing={3}>
      <Typography component="h1" variant="h4">
        Konto
      </Typography>
      <AsyncView state={state} onRetry={reload}>
        {(session) => (
          <Typography>
            Zalogowano jako <strong>{session.login}</strong> (
            {ROLE_LABELS[session.role]}).
          </Typography>
        )}
      </AsyncView>
      <Typography component="h2" variant="h6">
        Zmiana hasła
      </Typography>
      <ChangePasswordForm />
    </Stack>
  );
}
