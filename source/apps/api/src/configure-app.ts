import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Express } from 'express';
import type { AccessLogEntry } from './logging/json-logger.js';
import { requestContext } from './logging/request-context.js';
import type { TrustProxy } from './trust-proxy.js';

/** The biggest JSON body the API reads. The calls of the game are a few hundred bytes. */
export const JSON_BODY_LIMIT = '16kb';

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

  (app as unknown as NestExpressApplication).useBodyParser('json', {
    limit: JSON_BODY_LIMIT,
  });
  return app;
}
