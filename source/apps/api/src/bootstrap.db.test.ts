import type { INestApplication } from '@nestjs/common';
import { HEALTH_PATH } from '@pss/shared';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import apiPackage from '../package.json' with { type: 'json' };
import { bootstrap } from './bootstrap.js';

describe('bootstrap', () => {
  let app: INestApplication;
  let port: number;

  beforeAll(async () => {
    app = await bootstrap(0, { logger: false });
    port = (app.getHttpServer().address() as AddressInfo).port;
  });

  afterAll(async () => {
    await app.close();
  });

  // The only test that needs a real socket, so it is the only one that can meet
  // a random connection reset (about 1 request in 100 on a loaded Windows
  // machine); retried instead of failing the run.
  it('serves the API over a real socket', { retry: 2 }, async () => {
    const response = await fetch(`http://127.0.0.1:${port}${HEALTH_PATH}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: 'ok',
      version: apiPackage.version,
      database: 'up',
    });
  });
});
