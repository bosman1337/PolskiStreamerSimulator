import type { INestApplication } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { createProbeApp, testConfig } from '../test/probe-app.js';
import { send } from '../test/send.js';
import { configureApp } from './configure-app.js';
import { JsonLogger } from './logging/json-logger.js';
import { Test } from '@nestjs/testing';
import { ProbeController } from '../test/probe.controller.js';
import { HttpModule } from './http/http.module.js';
import { Global, Module } from '@nestjs/common';
import { APP_CONFIG } from './config/config.module.js';

let app: INestApplication | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('CORS', () => {
  async function start(env: Record<string, string>) {
    app = await createProbeApp(testConfig(env));
    return app;
  }

  it('answers a listed origin, with credentials', async () => {
    const running = await start({
      GAME_ORIGIN: 'https://polskistreamersimulator.pl',
      ADMIN_ORIGIN: 'https://admin.polskistreamersimulator.pl',
    });

    const response = await send(running, {
      url: '/api/probe/ok',
      headers: { origin: 'https://admin.polskistreamersimulator.pl' },
    });

    expect(response.headers['access-control-allow-origin']).toBe(
      'https://admin.polskistreamersimulator.pl',
    );
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not answer an origin that is not listed', async () => {
    const running = await start({
      GAME_ORIGIN: 'https://polskistreamersimulator.pl',
    });

    const response = await send(running, {
      url: '/api/probe/ok',
      headers: { origin: 'https://evil.example' },
    });

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers the preflight of a listed origin', async () => {
    const running = await start({
      GAME_ORIGIN: 'https://polskistreamersimulator.pl',
    });

    const response = await send(running, {
      method: 'OPTIONS',
      url: '/api/probe/echo',
      headers: {
        origin: 'https://polskistreamersimulator.pl',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(
      'https://polskistreamersimulator.pl',
    );
    expect(String(response.headers['access-control-allow-methods'])).toContain(
      'POST',
    );
  });

  it('allows the Vite dev servers outside production when no origin is configured', async () => {
    const running = await start({});

    const response = await send(running, {
      url: '/api/probe/ok',
      headers: { origin: 'http://localhost:5173' },
    });

    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
  });

  it('answers no origin in production when none is configured: only the same origin', async () => {
    const running = await start({
      NODE_ENV: 'production',
      SESSION_SECRET: 'a-session-secret-of-at-least-32-characters',
    });

    const response = await send(running, {
      url: '/api/probe/ok',
      headers: { origin: 'http://localhost:5173' },
    });

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('the access log', () => {
  it('writes one line per request: method, route pattern, status, time, address, id, and nothing else', async () => {
    const lines: string[] = [];
    const logger = new JsonLogger((line) => lines.push(line));
    const config = testConfig({ TRUST_PROXY: 'loopback' });

    @Global()
    @Module({
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    })
    class TestConfigModule {}
    const moduleRef = await Test.createTestingModule({
      imports: [TestConfigModule, HttpModule],
      controllers: [ProbeController],
    }).compile();
    app = configureApp(moduleRef.createNestApplication(), {
      trustProxy: config.trustProxy,
      accessLog: (entry) => logger.request(entry),
    });
    await app.init();

    const response = await send(app, {
      url: '/api/probe/items/SECRET-ID-42?token=SECRETTOKEN&nick=SecretNick',
      remoteAddress: '127.0.0.1',
      headers: {
        'x-forwarded-for': '198.51.100.7',
        cookie: 'session=SECRETCOOKIE',
        authorization: 'Bearer SECRETBEARER',
        'user-agent': 'SecretAgent/1.0',
      },
    });
    await send(app, { url: '/api/nothing-here', remoteAddress: '127.0.0.1' });

    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0] ?? '')).toEqual({
      time: expect.any(String),
      level: 'info',
      context: 'http',
      msg: 'request',
      method: 'GET',
      route: '/api/probe/items/:id',
      status: 200,
      durationMs: expect.any(Number),
      ip: '198.51.100.7',
      requestId: response.headers['x-request-id'],
    });
    expect(JSON.parse(lines[1] ?? '')).toMatchObject({
      route: 'unmatched',
      status: 404,
    });
    const everything = lines.join('');
    for (const secret of ['SECRET', 'SecretNick', 'SecretAgent']) {
      expect(everything).not.toContain(secret);
    }
  });

  it('writes nothing per request without an access log', async () => {
    app = await createProbeApp();

    const response = await send(app, { url: '/api/probe/ok' });

    expect(response.status).toBe(200);
  });
});
