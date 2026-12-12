import { HEALTH_PATH, isHealthResponse } from './health.js';

/** What a frontend knows about the API: still asking, healthy, or unreachable. */
export type HealthState =
  { kind: 'loading' } | { kind: 'ok'; version: string } | { kind: 'error' };

/**
 * Asks the API for its health. Never rejects: a network failure, an error
 * status and an answer of the wrong shape all become `{ kind: 'error' }`.
 * The game and the admin panel use it behind their own `useHealth` hook.
 */
export async function fetchHealth(
  signal: AbortSignal,
): Promise<Exclude<HealthState, { kind: 'loading' }>> {
  try {
    const response = await fetch(HEALTH_PATH, { signal });
    if (!response.ok) return { kind: 'error' };
    const body: unknown = await response.json();
    if (!isHealthResponse(body)) return { kind: 'error' };
    return { kind: 'ok', version: body.version };
  } catch {
    return { kind: 'error' };
  }
}
