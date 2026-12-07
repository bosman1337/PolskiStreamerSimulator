import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HEALTH_PATH, isHealthResponse } from '@pss/shared';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import apiPackage from '../package.json' with { type: 'json' };
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { DatabaseService } from './database/database.service.js';

let app: INestApplication | undefined;

/** The whole app with a database that is either up or down. */
async function startApp(databaseIsUp: boolean): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DatabaseService)
    .useValue({ isUp: () => Promise.resolve(databaseIsUp) })
    .compile();
  app = configureApp(moduleRef.createNestApplication());
  await app.init();
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe(`GET ${HEALTH_PATH}`, () => {
  it('answers 200 with the status, the version and the database state', async () => {
    const response = await request((await startApp(true)).getHttpServer()).get(
      HEALTH_PATH,
    );

    expect(response.status).toBe(200);
    expect(isHealthResponse(response.body)).toBe(true);
    expect(response.body).toEqual({
      status: 'ok',
      version: apiPackage.version,
      database: 'up',
    });
  });

  it('answers 503 when the database does not answer', async () => {
    const response = await request((await startApp(false)).getHttpServer()).get(
      HEALTH_PATH,
    );

    expect(response.status).toBe(503);
    expect(isHealthResponse(response.body)).toBe(true);
    expect(response.body).toEqual({
      status: 'error',
      version: apiPackage.version,
      database: 'down',
    });
  });

  it('answers 404 outside the /api prefix', async () => {
    const response = await request((await startApp(true)).getHttpServer()).get(
      '/health',
    );

    expect(response.status).toBe(404);
  });
});
