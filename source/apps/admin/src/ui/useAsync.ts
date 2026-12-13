import { useEffect, useState } from 'react';
import type { ApiFailure, ApiResult } from '@pss/shared';

/** What a screen knows about data it asked the API for. */
export type AsyncState<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; data: T }
  | { kind: 'error'; failure: ApiFailure };

/**
 * Loads data when the screen opens and again on `reload` (the "try again" button).
 * Pass a `load` that does not change between renders (wrap it in `useCallback`).
 * Render the state with <AsyncView>: that is the panel's one pattern for loading
 * and errors.
 */
export function useAsync<T>(
  load: (signal: AbortSignal) => Promise<ApiResult<T>>,
): { state: AsyncState<T>; reload: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setState(
        result.ok
          ? { kind: 'ready', data: result.data }
          : { kind: 'error', failure: result },
      );
    });
    return () => controller.abort();
  }, [load, attempt]);

  return {
    state,
    reload: () => {
      setState({ kind: 'loading' });
      setAttempt((count) => count + 1);
    },
  };
}
