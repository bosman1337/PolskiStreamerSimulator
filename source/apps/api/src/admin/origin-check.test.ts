import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { originAllowed } from './origin-check.js';

const ADMIN = 'https://admin.polskistreamersimulator.pl';

function request(
  method: string,
  origin: string | undefined,
  host = 'api.polskistreamersimulator.pl',
  protocol = 'https',
): Request {
  return {
    method,
    protocol,
    headers: origin === undefined ? {} : { origin },
    get: (name: string) => (name.toLowerCase() === 'host' ? host : undefined),
  } as unknown as Request;
}

describe('originAllowed', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])(
    'does not look at the origin of a %s',
    (method) => {
      expect(
        originAllowed(request(method, 'https://evil.example'), [ADMIN]),
      ).toBe(true);
    },
  );

  it('lets a call without an Origin header through: the cookie decides', () => {
    expect(originAllowed(request('POST', undefined), [ADMIN])).toBe(true);
  });

  it('lets a listed origin through', () => {
    expect(originAllowed(request('POST', ADMIN), [ADMIN])).toBe(true);
  });

  it('lets the origin of the API itself through (the panel is served from the same host)', () => {
    expect(
      originAllowed(
        request('POST', 'https://api.polskistreamersimulator.pl'),
        [],
      ),
    ).toBe(true);
  });

  it.each(['DELETE', 'PUT', 'PATCH', 'POST'])(
    'refuses another origin on a %s',
    (method) => {
      expect(
        originAllowed(request(method, 'https://evil.example'), [ADMIN]),
      ).toBe(false);
    },
  );

  it('refuses the origin of the API on another scheme, and "null"', () => {
    expect(
      originAllowed(
        request('POST', 'http://api.polskistreamersimulator.pl'),
        [],
      ),
    ).toBe(false);
    expect(originAllowed(request('POST', 'null'), [ADMIN])).toBe(false);
  });
});
