import type { INestApplication } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { createProbeApp, testConfig } from '../../test/probe-app.js';
import { send } from '../../test/send.js';

let app: INestApplication | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(
  env: Record<string, string> = {},
): Promise<INestApplication> {
  app = await createProbeApp(testConfig({ RATE_LIMIT_MAX: '3', ...env }));
  return app;
}

/** One call from `peer` (the connection); behind the proxy `forwarded` is the visitor. */
function call(
  running: INestApplication,
  peer: string,
  forwarded?: string,
  url = '/api/probe/ok',
) {
  return send(running, {
    url,
    remoteAddress: peer,
    headers: forwarded === undefined ? {} : { 'x-forwarded-for': forwarded },
  });
}

describe('rate limiting', () => {
  it('lets a caller make RATE_LIMIT_MAX calls, then answers 429 in the error format', async () => {
    const running = await start();

    const statuses: number[] = [];
    for (let i = 0; i < 5; i++)
      statuses.push((await call(running, '203.0.113.9')).status);
    const refused = await call(running, '203.0.113.9');

    expect(statuses).toEqual([200, 200, 200, 429, 429]);
    expect(refused.body).toEqual({
      statusCode: 429,
      error: 'too_many_requests',
      message: 'Too many requests. Try again later.',
      requestId: expect.any(String),
    });
  });

  it('tells the caller the limit, what is left and when it ends', async () => {
    const running = await start();

    const first = await call(running, '203.0.113.9');
    await call(running, '203.0.113.9');
    await call(running, '203.0.113.9');
    const refused = await call(running, '203.0.113.9');

    expect(first.headers['ratelimit-limit']).toBe('3');
    expect(first.headers['ratelimit-remaining']).toBe('2');
    expect(Number(first.headers['ratelimit-reset'])).toBeGreaterThan(0);
    expect(refused.headers['ratelimit-remaining']).toBe('0');
    expect(refused.headers['retry-after']).toBe(
      refused.headers['ratelimit-reset'],
    );
  });

  it('counts every caller on its own', async () => {
    const running = await start();
    for (let i = 0; i < 4; i++) await call(running, '203.0.113.9');

    expect((await call(running, '203.0.113.9')).status).toBe(429);
    expect((await call(running, '203.0.113.10')).status).toBe(200);
  });

  describe('behind the reverse proxy (TRUST_PROXY)', () => {
    it('counts the visitor from X-Forwarded-For, not the proxy', async () => {
      const running = await start({ TRUST_PROXY: 'loopback' });

      for (let i = 0; i < 3; i++)
        await call(running, '127.0.0.1', '198.51.100.1');

      // The same proxy, another visitor: not limited.
      expect((await call(running, '127.0.0.1', '198.51.100.2')).status).toBe(
        200,
      );
      // The first visitor is.
      expect((await call(running, '127.0.0.1', '198.51.100.1')).status).toBe(
        429,
      );
    });

    it('takes the address that the proxy saw, not one the visitor wrote in front of it', async () => {
      const running = await start({ TRUST_PROXY: 'loopback' });

      // The visitor 198.51.100.1 sends X-Forwarded-For with a made-up address each time;
      // the proxy appends the real one at the end.
      for (let i = 0; i < 3; i++) {
        await call(running, '127.0.0.1', `10.9.9.${i}, 198.51.100.1`);
      }

      expect(
        (await call(running, '127.0.0.1', '10.9.9.77, 198.51.100.1')).status,
      ).toBe(429);
    });

    it('does not trust X-Forwarded-For from a caller that is not the proxy', async () => {
      const running = await start({ TRUST_PROXY: 'loopback' });

      for (let i = 0; i < 3; i++)
        await call(running, '203.0.113.9', `10.0.0.${i}`);

      expect((await call(running, '203.0.113.9', '10.0.0.99')).status).toBe(
        429,
      );
    });

    it('without TRUST_PROXY, X-Forwarded-For does not choose the caller', async () => {
      const running = await start();

      for (let i = 0; i < 3; i++)
        await call(running, '203.0.113.9', `10.0.0.${i}`);

      expect((await call(running, '203.0.113.9', '10.0.0.99')).status).toBe(
        429,
      );
    });

    it('counts the IPv6 addresses of one /64 as one visitor', async () => {
      const running = await start({ TRUST_PROXY: 'loopback' });

      for (let i = 0; i < 3; i++)
        await call(running, '127.0.0.1', `2001:db8:1:2::${i + 1}`);

      expect(
        (await call(running, '127.0.0.1', '2001:db8:1:2:aaaa::5')).status,
      ).toBe(429);
      expect((await call(running, '127.0.0.1', '2001:db8:1:3::1')).status).toBe(
        200,
      );
    });
  });

  describe('a rule of its own for a route', () => {
    it('limits the route by its own rule, counted apart from the general limit', async () => {
      const running = await start({ RATE_LIMIT_MAX: '100' });

      const statuses: number[] = [];
      for (let i = 0; i < 4; i++) {
        statuses.push(
          (await call(running, '203.0.113.9', undefined, '/api/probe/limited'))
            .status,
        );
      }

      expect(statuses).toEqual([200, 200, 429, 429]);
      expect((await call(running, '203.0.113.9')).status).toBe(200);
    });
  });
});
