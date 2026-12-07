import { HEALTH_PATH, isHealthResponse } from '@pss/shared';
import { useEffect, useState } from 'react';

export type HealthState =
  { kind: 'loading' } | { kind: 'ok'; version: string } | { kind: 'error' };

/** Asks the API for its health once, when the component appears. */
export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    async function load(): Promise<void> {
      try {
        const response = await fetch(HEALTH_PATH, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body: unknown = await response.json();
        if (!isHealthResponse(body)) throw new Error('Unexpected response');
        setState({ kind: 'ok', version: body.version });
      } catch {
        if (!controller.signal.aborted) setState({ kind: 'error' });
      }
    }

    void load();
    return () => controller.abort();
  }, []);

  return state;
}
