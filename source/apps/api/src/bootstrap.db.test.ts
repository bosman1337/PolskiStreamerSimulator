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

  it('serves the API over a real socket', async () => {
    const response = await fetch(`http://127.0.0.1:${port}${HEALTH_PATH}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: 'ok',
      version: apiPackage.version,
      database: 'up',
    });
  });
});
