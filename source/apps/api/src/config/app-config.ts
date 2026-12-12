import { parseTrustProxy, type TrustProxy } from '../trust-proxy.js';

/** Everything the API reads from its environment, checked once at start. */
export interface AppConfig {
  /** True when NODE_ENV is "production" (the Docker images set it). */
  production: boolean;
  port: number;
  /** Holds the password: never log it. */
  databaseUrl: string;
  trustProxy: TrustProxy;
  /** Origins that may call the API from a browser page of another origin (CORS). */
  allowedOrigins: string[];
  rateLimit: { max: number; windowSeconds: number };
}

/** The API does not start with this configuration. The message lists every problem, never a value. */
export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(
      `The configuration is not valid (${problems.length} problem${problems.length === 1 ? '' : 's'}):\n` +
        problems.map((problem) => `  - ${problem}`).join('\n'),
    );
    this.name = 'ConfigError';
  }
}

type Env = Record<string, string | undefined>;

/** Where the Vite dev servers of the game and the panel listen (see their vite.config.ts). */
const DEV_ORIGINS = ['http://localhost:5173', 'http://localhost:5174'];

const DEFAULT_PORT = 3000;
const DEFAULT_RATE_LIMIT_MAX = 300;
const DEFAULT_RATE_LIMIT_WINDOW_SECONDS = 60;

/** The value of a variable; a variable that is empty or only spaces counts as not set. */
function read(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? undefined : value;
}

/** A whole number within a range, or a problem that names the variable. */
function readInteger(
  env: Env,
  name: string,
  fallback: number,
  min: number,
  max: number,
  problems: string[],
): number {
  const value = read(env, name);
  if (value === undefined) return fallback;
  if (!/^\d{1,9}$/.test(value) || Number(value) < min || Number(value) > max) {
    problems.push(`${name} must be a whole number from ${min} to ${max}`);
    return fallback;
  }
  return Number(value);
}

function checkDatabaseUrl(
  value: string | undefined,
  problems: string[],
): string {
  if (value === undefined) {
    problems.push('DATABASE_URL is not set');
    return '';
  }
  // The text of the URL is never part of a message: it holds the password.
  let url: URL | undefined;
  try {
    url = new URL(value);
  } catch {
    url = undefined;
  }
  if (
    url === undefined ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    url.hostname === '' ||
    url.pathname.length <= 1
  ) {
    problems.push(
      'DATABASE_URL must be a PostgreSQL connection URL: postgresql://user:password@host:5432/database',
    );
  }
  return value;
}

function readOrigin(
  env: Env,
  name: string,
  problems: string[],
): string | undefined {
  const value = read(env, name);
  if (value === undefined) return undefined;
  let origin: string | undefined;
  try {
    const url = new URL(value);
    origin =
      ['http:', 'https:'].includes(url.protocol) && url.origin === value
        ? url.origin
        : undefined;
  } catch {
    origin = undefined;
  }
  if (origin === undefined) {
    problems.push(
      `${name} must be an origin: http(s)://host[:port], with no path and no trailing slash (for example https://polskistreamersimulator.pl)`,
    );
  }
  return origin;
}

/**
 * Reads and checks the environment. Every problem is collected, so one start shows them all.
 * A message names the variable and the rule, never its value (a connection string holds a
 * password); the one exception is the address that TRUST_PROXY lists, which is no secret.
 *
 * Optional: GAME_ORIGIN and ADMIN_ORIGIN (browser pages of another origin may call the API;
 * the game and the panel are served from the same host as the API, so in production they are
 * normally not needed; outside production the Vite dev servers are allowed when neither is
 * set), RATE_LIMIT_MAX and RATE_LIMIT_WINDOW_SECONDS.
 */
export function loadConfig(env: Env = process.env): AppConfig {
  const problems: string[] = [];
  const production = read(env, 'NODE_ENV') === 'production';

  const databaseUrl = checkDatabaseUrl(read(env, 'DATABASE_URL'), problems);
  const port = readInteger(env, 'PORT', DEFAULT_PORT, 0, 65535, problems);

  let trustProxy: TrustProxy = false;
  try {
    trustProxy = parseTrustProxy(env.TRUST_PROXY);
  } catch (error) {
    problems.push(
      error instanceof Error ? error.message : 'TRUST_PROXY is not valid',
    );
  }

  const configured = [
    readOrigin(env, 'GAME_ORIGIN', problems),
    readOrigin(env, 'ADMIN_ORIGIN', problems),
  ].filter((origin): origin is string => origin !== undefined);
  const allowedOrigins =
    configured.length === 0 && !production
      ? DEV_ORIGINS
      : [...new Set(configured)];

  const rateLimit = {
    max: readInteger(
      env,
      'RATE_LIMIT_MAX',
      DEFAULT_RATE_LIMIT_MAX,
      1,
      100000,
      problems,
    ),
    windowSeconds: readInteger(
      env,
      'RATE_LIMIT_WINDOW_SECONDS',
      DEFAULT_RATE_LIMIT_WINDOW_SECONDS,
      1,
      3600,
      problems,
    ),
  };

  if (problems.length > 0) throw new ConfigError(problems);
  return {
    production,
    port,
    databaseUrl,
    trustProxy,
    allowedOrigins,
    rateLimit,
  };
}
