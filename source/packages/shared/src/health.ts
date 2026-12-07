/** Route of the API health check, used by Docker Compose and the frontends. */
export const HEALTH_PATH = '/api/health';

export interface HealthResponse {
  status: 'ok';
  version: string;
}

/** Checks data that came over the network before the UI trusts it. */
export function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) return false;
  const { status, version } = value as Record<string, unknown>;
  return status === 'ok' && typeof version === 'string' && version.length > 0;
}
