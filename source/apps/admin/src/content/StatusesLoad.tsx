import { ADMIN_CONTENT_PATHS, type AdminStatus } from '@pss/shared';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { useContentList } from './useContentCalls';

const NONE: AdminStatus[] = [];

/**
 * Every status, hidden ones too, for the screens that name statuses (sponsors, situations).
 * `failed` is true when they did not load: the screen still works, with the names missing.
 */
export function useStatuses() {
  const { state, reload } = useContentList<AdminStatus>(
    ADMIN_CONTENT_PATHS.statuses,
  );
  return {
    statuses: state.kind === 'ready' ? state.data.items : NONE,
    failed: state.kind === 'error',
    reload,
  };
}

/** The warning above a screen whose statuses did not load; `consequence` says what is missing. */
export function StatusesWarning({
  consequence,
  onRetry,
}: {
  consequence: string;
  onRetry: () => void;
}) {
  return (
    <Alert
      severity="warning"
      sx={{ mb: 2 }}
      action={
        <Button color="inherit" size="small" onClick={onRetry}>
          Spróbuj ponownie
        </Button>
      }
    >
      Nie udało się wczytać statusów, więc {consequence}
    </Alert>
  );
}
