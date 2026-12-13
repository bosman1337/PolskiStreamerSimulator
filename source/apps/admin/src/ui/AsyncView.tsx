import type { ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { describeFailure } from '../errors';
import type { AsyncState } from './useAsync';

interface AsyncViewProps<T> {
  state: AsyncState<T>;
  onRetry: () => void;
  children: (data: T) => ReactNode;
}

/**
 * The panel's one pattern for loading and errors: a spinner with a status text
 * while waiting, an error with a "try again" button when the call failed, and the
 * screen's own content once the data is there.
 */
export function AsyncView<T>({ state, onRetry, children }: AsyncViewProps<T>) {
  if (state.kind === 'loading') {
    return (
      <Stack
        direction="row"
        spacing={2}
        role="status"
        sx={{ alignItems: 'center', py: 2 }}
      >
        <CircularProgress size={24} aria-hidden="true" />
        <Typography>Ładowanie…</Typography>
      </Stack>
    );
  }
  if (state.kind === 'error') {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            Spróbuj ponownie
          </Button>
        }
      >
        {describeFailure(state.failure)}
      </Alert>
    );
  }
  return <>{children(state.data)}</>;
}
