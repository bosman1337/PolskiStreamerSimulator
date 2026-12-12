import { createHmac, randomBytes } from 'node:crypto';

/** The cookie of the panel session. It is sent only to the admin routes (Path). */
export const SESSION_COOKIE = 'pss_admin_session';
export const SESSION_COOKIE_PATH = '/api/admin';

/** 32 random bytes in base64url: 43 characters. */
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

/** A new session token: 256 random bits. The browser holds it; the database never does. */
export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * What the database stores for a token: an HMAC keyed with SESSION_SECRET. A copy of the
 * database is no use for signing in, and a new secret ends every session.
 */
export function hashSessionToken(secret: string, token: string): string {
  return createHmac('sha256', secret).update(token).digest('hex');
}

/** The token in a `Cookie` header, or undefined when there is none or it cannot be one. */
export function readSessionToken(
  cookieHeader: string | undefined,
): string | undefined {
  if (cookieHeader === undefined) return undefined;
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(separator + 1).trim();
    return TOKEN_FORMAT.test(value) ? value : undefined;
  }
  return undefined;
}

function attributes(secure: boolean): string[] {
  return [
    `Path=${SESSION_COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Strict',
    ...(secure ? ['Secure'] : []),
  ];
}

/** The `Set-Cookie` value that gives the browser a session. */
export function sessionCookie(
  token: string,
  maxAgeSeconds: number,
  secure: boolean,
): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    `Max-Age=${maxAgeSeconds}`,
    ...attributes(secure),
  ].join('; ');
}

/** The `Set-Cookie` value that removes the cookie. */
export function clearedSessionCookie(secure: boolean): string {
  return [
    `${SESSION_COOKIE}=`,
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ...attributes(secure),
  ].join('; ');
}
