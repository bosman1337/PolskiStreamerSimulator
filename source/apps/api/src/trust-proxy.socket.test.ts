import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { requestJson } from '../test/transport-retry.js';
import { WhoAmIController } from '../test/who-am-i.controller.js';
import { configureApp } from './configure-app.js';
import type { TrustProxy } from './trust-proxy.js';

// A real socket, so in its own file: light-my-request (used by the other tests, without a
// socket) changes the prototype of the HTTP request of Express for the whole process.
const VISITOR = '203.0.113.9';

let app: INestApplication | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('X-Forwarded-For over a real connection', () => {
  /** Calls the app on a real socket (loopback) with the header and returns the address it saw. */
  async function ipOverSocket(trustProxy: TrustProxy): Promise<string> {
    const moduleRef = await Test.createTestingModule({
      controllers: [WhoAmIController],
    }).compile();
    app = configureApp(moduleRef.createNestApplication(), { trustProxy });
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    const { body } = await requestJson(`http://127.0.0.1:${port}/api/whoami`, {
      fetchImpl: (url, init) =>
        fetch(url, { ...init, headers: { 'x-forwarded-for': VISITOR } }),
    });
    return (body as { ip: string }).ip;
  }

  it('believes the header from a trusted address (here loopback)', async () => {
    expect(await ipOverSocket(['loopback'])).toBe(VISITOR);
  });

  it('ignores the header from an address that is not trusted', async () => {
    expect(await ipOverSocket(['10.0.0.0/8'])).toMatch(/127.0.0.1$/);
    expect(await ipOverSocket(false)).toMatch(/127.0.0.1$/);
  });
});
