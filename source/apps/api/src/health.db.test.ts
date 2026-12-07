import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HEALTH_PATH } from '@pss/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import apiPackage from '../package.json' with { type: 'json' };
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

describe(`GET ${HEALTH_PATH} with the test database`, () => {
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

  it('reports the database as up', async () => {
    const response = await request(app.getHttpServer()).get(HEALTH_PATH);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      version: apiPackage.version,
      database: 'up',
    });
  });
});
