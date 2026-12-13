import type { INestApplication } from '@nestjs/common';
import inject from 'light-my-request';

export interface Sent {
  status: number;
  headers: Record<string, string | string[] | number | undefined>;
  /** Parsed when the answer is JSON, the text otherwise. */
  body: unknown;
}

/**
 * Sends any request straight into the app, without a network socket (see `get` in inject.ts
 * for why). `remoteAddress` is the address of the connection, which behind a trusted proxy is
 * the proxy.
 */
export async function send(
  app: INestApplication,
  request: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'OPTIONS';
    url: string;
    headers?: Record<string, string>;
    payload?: string | object;
    remoteAddress?: string;
  },
): Promise<Sent> {
  const response = await inject(
    app.getHttpAdapter().getInstance() as inject.DispatchFunc,
    { method: request.method ?? 'GET', ...request },
  );
  const isJson = String(response.headers['content-type']).includes('json');
  return {
    status: response.statusCode,
    headers: response.headers,
    body: isJson ? JSON.parse(response.payload) : response.payload,
  };
}
