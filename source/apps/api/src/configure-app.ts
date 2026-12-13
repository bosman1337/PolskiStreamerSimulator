import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ADMIN_SITUATIONS_PATH, ADMIN_SITUATION_LIMITS } from '@pss/shared';
import type { Express, Request } from 'express';
import { noStore } from './admin-content/content-http.js';
import type { AccessLogEntry } from './logging/json-logger.js';
import { requestContext } from './logging/request-context.js';
import type { TrustProxy } from './trust-proxy.js';

/** The biggest JSON body the API reads. The calls of the game are a few hundred bytes. */
export const JSON_BODY_LIMIT = '16kb';

/** A request to the situations API of the admin panel, whose body may be bigger (docs/21). */
function isSituationRequest(request: Request): boolean {
  return (
    request.path === ADMIN_SITUATIONS_PATH ||
    request.path.startsWith(`${ADMIN_SITUATIONS_PATH}/`)
  );
}

/** What the JSON parsers read: `application/json`, as the default of the parser has it. */
function isJson(request: Request): boolean {
  return typeof request.is('application/json') === 'string';
}

export interface ConfigureOptions {
  trustProxy?: TrustProxy;
  /** Origins of other pages that may call the API from a browser (CORS). None: only the same origin. */
  allowedOrigins?: string[];
  /** Called once per finished request; without it nothing is logged per request. */
  accessLog?: (entry: AccessLogEntry) => void;
}

/** Settings shared by the real server and the tests. */
export function configureApp<T extends INestApplication>(
  app: T,
  options: ConfigureOptions = {},
): T {
  app.setGlobalPrefix('api');
  // Without it the address of a caller is the address of the connection, which behind
  // the reverse proxy is always the proxy. See parseTrustProxy.
  const server = app.getHttpAdapter().getInstance() as Express;
  server.set('trust proxy', options.trustProxy ?? false);

  // First, so every answer has a request id, even one that is refused by the body parser.
  app.use(requestContext(options.accessLog));

  // Every answer of the admin API is private to the admin: no cache keeps it. It is set here, before
  // the body parsers, so that their refusals (400, 413) have it too; the modules of the content and
  // of the settings set it for their routes as well.
  app.use('/api/admin', noStore);

  const origins = options.allowedOrigins ?? [];
  if (origins.length > 0) {
    // Cookies of the admin panel may go along; only the listed origins get an answer a
    // browser accepts. Requests of other kinds (curl, the game on the same host) are untouched.
    app.enableCors({
      origin: origins,
      credentials: true,
      // The panel reads how long a locked account has to wait.
      exposedHeaders: ['Retry-After'],
      maxAge: 600,
    });
  }

  const parsers = app as unknown as NestExpressApplication;
  // The situations of the admin panel may be bigger than the rest of the API. Each body is read
  // by one parser only: a parser that reads a body that is read already would fail.
  parsers.useBodyParser('json', {
    limit: ADMIN_SITUATION_LIMITS.maxBodyBytes,
    type: (request) =>
      isSituationRequest(request as Request) && isJson(request as Request),
  });
  parsers.useBodyParser('json', {
    limit: JSON_BODY_LIMIT,
    type: (request) =>
      !isSituationRequest(request as Request) && isJson(request as Request),
  });
  return app;
}
