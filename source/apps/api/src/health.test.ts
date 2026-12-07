import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HEALTH_PATH, isHealthResponse } from '@pss/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import apiPackage from '../package.json' with { type: 'json' };

describe(`GET ${HEALTH_PATH}`, () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 200 with the status and the version of the API', async () => {
    const response = await request(app.getHttpServer()).get(HEALTH_PATH);

    expect(response.status).toBe(200);
    expect(isHealthResponse(response.body)).toBe(true);
    expect(response.body).toEqual({
      status: 'ok',
      version: apiPackage.version,
    });
  });

  it('answers 404 outside the /api prefix', async () => {
    const response = await request(app.getHttpServer()).get('/health');

    expect(response.status).toBe(404);
  });
});
