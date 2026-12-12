import type { Request } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence on top of SameSite=Strict (docs/14-admin-auth.md). A call that changes
 * something may carry an `Origin` header; when it does, it has to be the origin of the API
 * itself or one of the origins of the panel (ADMIN_ORIGIN; not the game: it is same-site with the API,
 * so SameSite=Strict does not keep it from sending the cookie). A call without the header
 * (curl, another server) is judged by the cookie alone, as a browser always sends the header on
 * a cross-site POST.
 */
export function originAllowed(
  request: Request,
  allowedOrigins: readonly string[],
): boolean {
  if (SAFE_METHODS.has(request.method)) return true;
  const origin = request.headers.origin;
  if (origin === undefined) return true;
  if (allowedOrigins.includes(origin)) return true;
  const host = request.get('host');
  return host !== undefined && origin === `${request.protocol}://${host}`;
}
