/** Injection token for the PostgreSQL connection string. */
export const DATABASE_URL = Symbol('DATABASE_URL');

/** Reads the connection string; the API cannot start without it. */
export function readDatabaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const url = env.DATABASE_URL;
  if (url === undefined || url.trim() === '') {
    throw new Error('DATABASE_URL is not set');
  }
  return url;
}
