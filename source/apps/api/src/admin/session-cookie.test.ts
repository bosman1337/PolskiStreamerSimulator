import { describe, expect, it } from 'vitest';
import {
  clearedSessionCookie,
  hashSessionToken,
  newSessionToken,
  readSessionToken,
  SESSION_COOKIE,
  sessionCookie,
} from './session-cookie.js';

describe('newSessionToken', () => {
  it('makes 256 random bits in base64url, never the same twice', () => {
    const first = newSessionToken();

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newSessionToken()).not.toBe(first);
  });
});

describe('hashSessionToken', () => {
  const token = newSessionToken();

  it('is a hex HMAC that does not hold the token', () => {
    const hash = hashSessionToken(
      'a secret of at least 32 characters!!',
      token,
    );

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
  });

  it('is the same for the same secret and token', () => {
    const secret = 'a secret of at least 32 characters!!';

    expect(hashSessionToken(secret, token)).toBe(
      hashSessionToken(secret, token),
    );
  });

  it('changes with the secret, so a new secret ends every session', () => {
    expect(
      hashSessionToken('one secret of at least 32 chars!!!!', token),
    ).not.toBe(
      hashSessionToken('another secret of at least 32 chars!!', token),
    );
  });
});

describe('readSessionToken', () => {
  const token = newSessionToken();

  it('finds the token among other cookies', () => {
    expect(
      readSessionToken(`theme=dark; ${SESSION_COOKIE}=${token}; lang=pl`),
    ).toBe(token);
  });

  it('finds it when it is the only cookie, and with spaces around', () => {
    expect(readSessionToken(`${SESSION_COOKIE}=${token}`)).toBe(token);
    expect(readSessionToken(`  ${SESSION_COOKIE} = ${token} `)).toBe(token);
  });

  it.each([
    undefined,
    '',
    'theme=dark',
    'noequalsign',
    `${SESSION_COOKIE}=`,
    `${SESSION_COOKIE}=short`,
    `${SESSION_COOKIE}=${'a'.repeat(44)}`,
    `${SESSION_COOKIE}=${'a'.repeat(42)}!`,
    `x${SESSION_COOKIE}=${'a'.repeat(43)}`,
  ])('finds no token in %j', (header) => {
    expect(readSessionToken(header)).toBeUndefined();
  });

  it('takes the first cookie of that name', () => {
    const other = newSessionToken();

    expect(
      readSessionToken(
        `${SESSION_COOKIE}=${token}; ${SESSION_COOKIE}=${other}`,
      ),
    ).toBe(token);
  });
});

describe('the Set-Cookie values', () => {
  const token = newSessionToken();

  it('give a session that scripts cannot read and other sites cannot send', () => {
    const header = sessionCookie(token, 43200, true);

    expect(header.split('; ')).toEqual([
      `${SESSION_COOKIE}=${token}`,
      'Max-Age=43200',
      'Path=/api/admin',
      'HttpOnly',
      'SameSite=Strict',
      'Secure',
    ]);
  });

  it('leave out Secure outside production, where there is no HTTPS', () => {
    expect(sessionCookie(token, 60, false)).not.toContain('Secure');
    expect(clearedSessionCookie(false)).not.toContain('Secure');
  });

  it('remove the cookie with the same attributes', () => {
    const header = clearedSessionCookie(true);

    expect(header).toContain(`${SESSION_COOKIE}=;`);
    expect(header).toContain('Max-Age=0');
    expect(header).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    expect(header).toContain('Path=/api/admin');
    expect(header).toContain('HttpOnly');
    expect(header).toContain('SameSite=Strict');
    expect(header).toContain('Secure');
  });
});
