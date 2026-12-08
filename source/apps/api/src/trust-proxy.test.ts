import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import inject from 'light-my-request';
import { afterEach, describe, expect, it } from 'vitest';
import { WhoAmIController } from '../test/who-am-i.controller.js';
import { configureApp } from './configure-app.js';
import { parseTrustProxy, type TrustProxy } from './trust-proxy.js';

let app: INestApplication | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

/** One request from `peer` (the address of the connection) with an X-Forwarded-For header. */
async function ipSeenFor(
  trustProxy: TrustProxy | undefined,
  peer: string,
  forwardedFor?: string,
): Promise<string | undefined> {
  const moduleRef = await Test.createTestingModule({
    controllers: [WhoAmIController],
  }).compile();
  app = configureApp(
    moduleRef.createNestApplication(),
    trustProxy === undefined ? {} : { trustProxy },
  );
  await app.init();
  const response = await inject(
    app.getHttpAdapter().getInstance() as inject.DispatchFunc,
    {
      method: 'GET',
      url: '/api/whoami',
      remoteAddress: peer,
      headers:
        forwardedFor === undefined ? {} : { 'x-forwarded-for': forwardedFor },
    },
  );
  return (JSON.parse(response.payload) as { ip?: string }).ip;
}

const CADDY = '172.18.0.5';
const VISITOR = '203.0.113.9';

describe('X-Forwarded-For', () => {
  it('is ignored when nothing is trusted (the default)', async () => {
    expect(await ipSeenFor(undefined, CADDY, VISITOR)).toBe(CADDY);
    expect(await ipSeenFor(false, CADDY, VISITOR)).toBe(CADDY);
  });

  it('sets the address of the visitor when the connection comes from a trusted proxy', async () => {
    expect(await ipSeenFor(['uniquelocal'], CADDY, VISITOR)).toBe(VISITOR);
  });

  it('is ignored when the connection does not come from a trusted address', async () => {
    // A caller that reaches the API directly cannot pick its own address.
    expect(await ipSeenFor(['uniquelocal'], '198.51.100.7', VISITOR)).toBe(
      '198.51.100.7',
    );
    expect(await ipSeenFor(['uniquelocal'], '8.8.8.8', '10.0.0.1')).toBe(
      '8.8.8.8',
    );
  });

  it('takes the last address that is not trusted, so a chain filled in by the caller does not help', async () => {
    expect(await ipSeenFor(['uniquelocal'], CADDY, `1.2.3.4, ${VISITOR}`)).toBe(
      VISITOR,
    );
    expect(
      await ipSeenFor(['uniquelocal'], CADDY, `${VISITOR}, 172.18.0.7`),
    ).toBe(VISITOR);
  });

  it('trusts only the listed range', async () => {
    const range = ['172.18.0.0/16'];

    expect(await ipSeenFor(range, CADDY, VISITOR)).toBe(VISITOR);
    expect(await ipSeenFor(range, '172.19.0.5', VISITOR)).toBe('172.19.0.5');
    expect(await ipSeenFor(range, '10.0.0.5', VISITOR)).toBe('10.0.0.5');
  });

  it('recognises a trusted IPv4 address that arrives in the IPv6 form', async () => {
    expect(await ipSeenFor(['172.18.0.0/16'], `::ffff:${CADDY}`, VISITOR)).toBe(
      VISITOR,
    );
  });

  it('falls back to the connection when the header is missing', async () => {
    expect(await ipSeenFor(['uniquelocal'], CADDY)).toBe(CADDY);
  });
});

describe('parseTrustProxy', () => {
  it('trusts nobody when the variable is not set, empty or "false"', () => {
    for (const value of [undefined, '', '   ', 'false', 'FALSE']) {
      expect(parseTrustProxy(value)).toBe(false);
    }
  });

  it('accepts the range names, addresses and ranges, in a list', () => {
    expect(parseTrustProxy('uniquelocal')).toEqual(['uniquelocal']);
    expect(parseTrustProxy(' loopback , 172.18.0.0/16,10.1.2.3 ')).toEqual([
      'loopback',
      '172.18.0.0/16',
      '10.1.2.3',
    ]);
    expect(parseTrustProxy('fd00::/8, ::1, linklocal')).toEqual([
      'fd00::/8',
      '::1',
      'linklocal',
    ]);
  });

  it.each([
    'true',
    'TRUE',
    '1',
    '2',
    '0.0.0.0/0',
    '::/0',
    '172.18.0.0/33',
    '::1/129',
    '172.18.0.0/',
    '172.18.0.0/16/8',
    'caddy',
    'uniquelocal,',
    ',',
    '*',
    '300.1.1.1',
    '172.18.0.0/-1',
    '172.18.0.0/08',
  ])(
    'refuses %j, because it would trust too much or is not an address',
    (value) => {
      expect(() => parseTrustProxy(value)).toThrow(/TRUST_PROXY/);
    },
  );

  it('names the bad item and never prints the whole variable', () => {
    expect(() => parseTrustProxy('uniquelocal, banana')).toThrow(
      /"banana" is not accepted/,
    );
  });
});
