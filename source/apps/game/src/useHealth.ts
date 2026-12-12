import { fetchHealth, type HealthState } from '@pss/shared';
import { useEffect, useState } from 'react';

/** Asks the API for its health once, when the component appears. */
export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    void fetchHealth(controller.signal).then((next) => {
      if (!controller.signal.aborted) setState(next);
    });
    return () => controller.abort();
  }, []);

  return state;
}
