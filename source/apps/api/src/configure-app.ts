import type { INestApplication } from '@nestjs/common';
import type { Express } from 'express';
import type { TrustProxy } from './trust-proxy.js';

/** Settings shared by the real server and the tests. */
export function configureApp<T extends INestApplication>(
  app: T,
  options: { trustProxy?: TrustProxy } = {},
): T {
  app.setGlobalPrefix('api');
  // Without it the address of a caller is the address of the connection, which behind
  // the reverse proxy is always the proxy. See parseTrustProxy.
  const server = app.getHttpAdapter().getInstance() as Express;
  server.set('trust proxy', options.trustProxy ?? false);
  return app;
}
