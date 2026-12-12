import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AccessLogEntry } from './json-logger.js';

/** The response header with the id of the call; the error body and the log lines repeat it. */
export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * First in the chain, so even a request that is refused before it reaches a route has an id.
 * The id is made here, never taken from the caller: a header from outside could put anything
 * into the log.
 *
 * With `accessLog` it also writes one line per finished request: the method, the route
 * pattern that matched (not the URL, which can carry identifiers or a query string), the
 * status, the duration, the caller's address and the id.
 */
export function requestContext(
  accessLog?: (entry: AccessLogEntry) => void,
): (request: Request, response: Response, next: NextFunction) => void {
  return (request, response, next) => {
    const requestId = randomUUID();
    response.setHeader(REQUEST_ID_HEADER, requestId);
    if (accessLog !== undefined) {
      const started = process.hrtime.bigint();
      response.on('finish', () => {
        const route: unknown = request.route?.path;
        accessLog({
          method: request.method,
          // Nest answers an unknown URL with a catch-all route (`*path`): that is no route.
          route:
            typeof route === 'string' && !route.startsWith('*')
              ? route
              : 'unmatched',
          status: response.statusCode,
          durationMs: Number((process.hrtime.bigint() - started) / 1_000_000n),
          ip: request.ip,
          requestId,
        });
      });
    }
    next();
  };
}
