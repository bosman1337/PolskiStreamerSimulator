import type { INestApplication } from '@nestjs/common';

/** Settings shared by the real server and the tests. */
export function configureApp<T extends INestApplication>(app: T): T {
  app.setGlobalPrefix('api');
  return app;
}
