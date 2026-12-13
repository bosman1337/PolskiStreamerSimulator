import { ADMIN_CONTENT_PATHS, type AdminStatus } from '@pss/shared';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import type { StatusOption } from './EffectsEditor';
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

/**
 * The statuses an effect may grant: the visible ones, and the hidden ones a sponsor
 * already names (the API lets them stay, so the editor must not lose them). A name that
 * is not in the list, e.g. while it is still loading, is a status that is not known.
 */
export function statusOptions(
  statuses: readonly AdminStatus[],
  named: readonly string[],
): StatusOption[] {
  const options = statuses
    .filter(({ hidden, id }) => !hidden || named.includes(id))
    .map(({ id, name, hidden }) => ({
      id,
      name: hidden ? `${name} (ukryty)` : name,
    }));
  const missing = [...new Set(named)]
    .filter((id) => !statuses.some((status) => status.id === id))
    .map((id) => ({ id, name: 'Nieznany status' }));
  return [...options, ...missing];
}
