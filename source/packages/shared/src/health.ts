/** Route of the API health check, used by Docker Compose and the frontends. */
export const HEALTH_PATH = '/api/health';

/** Whether the API could run a query on its database just now. */
export type DatabaseState = 'up' | 'down';

/**
 * Body of the health check. The API answers 200 with `status: 'ok'` when
 * everything works and 503 with `status: 'error'` when the database is down,
 * so Docker Compose and the deployment workflow can rely on the status code.
 */
export interface HealthResponse {
  status: 'ok' | 'error';
  version: string;
  database: DatabaseState;
}

/** Checks data that came over the network before the UI trusts it. */
export function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) return false;
  const { status, version, database } = value as Record<string, unknown>;
  return (
    (status === 'ok' || status === 'error') &&
    typeof version === 'string' &&
    version.length > 0 &&
    (database === 'up' || database === 'down')
  );
}
