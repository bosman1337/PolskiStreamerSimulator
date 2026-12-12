import type { INestApplication } from '@nestjs/common';
import inject from 'light-my-request';

/**
 * Sends a GET straight into the app, without a network socket. A random
 * connection reset (about 1 request in 100 on a loaded Windows machine, also
 * with plain `http`) would otherwise fail unrelated tests.
 */
export async function get(
  app: INestApplication,
  url: string,
): Promise<{ status: number; body: unknown }> {
  const response = await inject(
    app.getHttpAdapter().getInstance() as inject.DispatchFunc,
    { method: 'GET', url },
  );
  const isJson = String(response.headers['content-type']).includes('json');
  return {
    status: response.statusCode,
    body: isJson ? JSON.parse(response.payload) : response.payload,
  };
}
