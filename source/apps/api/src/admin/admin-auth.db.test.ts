import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AdminSession } from '@pss/shared';
import pg from 'pg';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { AdminProbeController } from '../../test/admin-probe.controller.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import { send, type Sent } from '../../test/send.js';
import { AppModule } from '../app.module.js';
import { type AppConfig, loadConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import { configureApp } from '../configure-app.js';
import { AdminModule } from './admin.module.js';
import { Clock } from './clock.js';
import { PasswordService } from './password.service.js';
import { hashSessionToken, SESSION_COOKIE } from './session-cookie.js';

// The admin authentication of docs/14-admin-auth.md, through the whole app on a database of its
// own (the other DB tests insert a superadmin in a transaction, and the index that allows one
// would let the two collide). The clock is moved by the test, so a lock of 15 minutes and a
// session of 12 hours cost no waiting.

const SESSION_SECRET = 'a-session-secret-of-at-least-32-characters';
const OWNER = 'owner';
const FIRST_PASSWORD = 'the first password of the owner';
const NEW_PASSWORD = 'the new password of the owner';
const ADMIN_ORIGIN = 'https://admin.example.test';
const GAME_ORIGIN = 'https://game.example.test';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

class FakeClock extends Clock {
  current = new Date('2026-12-14T10:00:00.000Z');
  now(): Date {
    return this.current;
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

let database: IsolatedDatabase;
let sql: pg.Client;

beforeAll(async () => {
  database = await createIsolatedDatabase();
  sql = new pg.Client({ connectionString: database.url });
  await sql.connect();
});

afterAll(async () => {
  await sql.end();
  await database.drop();
});

let clock: FakeClock;
let app: INestApplication | undefined;

function configFor(env: Record<string, string | undefined> = {}): AppConfig {
  return loadConfig({
    DATABASE_URL: database.url,
    SESSION_SECRET,
    SUPERADMIN_LOGIN: OWNER,
    SUPERADMIN_INITIAL_PASSWORD: FIRST_PASSWORD,
    ADMIN_ORIGIN,
    GAME_ORIGIN,
    ...env,
  });
}

/** Starts the whole app on the database of this file. */
async function start(
  config: AppConfig = configFor(),
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, AdminModule],
    controllers: [AdminProbeController],
  })
    .overrideProvider(APP_CONFIG)
    .useValue(config)
    .overrideProvider(Clock)
    .useValue(clock)
    .compile();
  const created = configureApp(moduleRef.createNestApplication(), {
    allowedOrigins: config.allowedOrigins,
  });
  app = created;
  await created.init();
  return created;
}

beforeEach(async () => {
  clock = new FakeClock();
  await sql.query('DELETE FROM admins');
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

// Every call comes from an address of its own, so the limit per address (10 logins a minute)
// does not end a test that logs in many times. The tests of that limit use one address.
let addresses = 0;
function nextAddress(): string {
  addresses += 1;
  return `10.${Math.floor(addresses / 250)}.${(addresses % 250) + 1}.1`;
}

interface Call {
  body?: object;
  cookie?: string;
  origin?: string;
  address?: string;
}

function call(
  method: 'GET' | 'POST',
  url: string,
  { body, cookie, origin, address }: Call = {},
): Promise<Sent> {
  if (app === undefined) throw new Error('start() first');
  const headers: Record<string, string> = {};
  if (cookie !== undefined) headers.cookie = cookie;
  if (origin !== undefined) headers.origin = origin;
  return send(app, {
    method,
    url,
    headers,
    payload: body,
    remoteAddress: address ?? nextAddress(),
  });
}

const login = (loginName: string, password: string, extra: Call = {}) =>
  call('POST', '/api/admin/auth/login', {
    ...extra,
    body: { login: loginName, password },
  });
const me = (cookie?: string) => call('GET', '/api/admin/auth/me', { cookie });
const changePassword = (
  cookie: string | undefined,
  currentPassword: string,
  newPassword: string,
) =>
  call('POST', '/api/admin/auth/change-password', {
    cookie,
    body: { currentPassword, newPassword },
  });

function setCookie(response: Sent): string {
  const header = response.headers['set-cookie'];
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== 'string') throw new Error('no Set-Cookie header');
  return value;
}

/** The `name=value` part of the cookie a response sets: what a browser sends back. */
function cookieOf(response: Sent): string {
  return setCookie(response).split(';')[0] ?? '';
}

/** Logs in and returns the cookie for the next calls. */
async function signIn(
  loginName = OWNER,
  password = FIRST_PASSWORD,
): Promise<string> {
  const response = await login(loginName, password);
  expect(response.status).toBe(200);
  return cookieOf(response);
}

/** The superadmin with a password of their own: no change is forced. */
async function signInAfterChange(): Promise<string> {
  const first = await signIn();
  const changed = await changePassword(first, FIRST_PASSWORD, NEW_PASSWORD);
  expect(changed.status).toBe(200);
  return cookieOf(changed);
}

/** An admin (not the superadmin) with the given password. */
async function createAdmin(
  loginName: string,
  password: string,
  mustChangePassword = false,
): Promise<void> {
  if (app === undefined) throw new Error('start() first');
  const hash = await app.get(PasswordService).hash(password);
  await sql.query(
    `INSERT INTO admins (login, password_hash, role, must_change_password)
     VALUES ($1, $2, 'admin', $3)`,
    [loginName, hash, mustChangePassword],
  );
}

async function adminRow(loginName = OWNER): Promise<Record<string, unknown>> {
  const result = await sql.query('SELECT * FROM admins WHERE login = $1', [
    loginName,
  ]);
  return (result.rows[0] ?? {}) as Record<string, unknown>;
}

async function sessionCount(): Promise<number> {
  const result = await sql.query(
    'SELECT count(*)::int AS n FROM admin_sessions',
  );
  return (result.rows[0] as { n: number }).n;
}

const errorOf = (response: Sent): unknown =>
  (response.body as { error?: unknown }).error;

describe('the superadmin account', () => {
  it('is created at the first start from the environment, with a hash and a forced change', async () => {
    await start(configFor({ SUPERADMIN_LOGIN: 'Owner' }));

    const row = await adminRow();
    expect(row.role).toBe('superadmin');
    expect(row.must_change_password).toBe(true);
    expect(row.failed_logins).toBe(0);
    expect(row.locked_until).toBeNull();
    expect(String(row.password_hash)).toMatch(/^\$argon2id\$/);
    expect(String(row.password_hash)).not.toContain(FIRST_PASSWORD);
  });

  it('is not made again, and not changed, by the next start', async () => {
    await start();
    const before = await adminRow();
    await app?.close();
    await start();

    expect(await adminRow()).toEqual(before);
    const count = await sql.query('SELECT count(*)::int AS n FROM admins');
    expect((count.rows[0] as { n: number }).n).toBe(1);
  });

  it('is not required outside production: the API starts and nobody can sign in', async () => {
    await start(
      configFor({ SUPERADMIN_LOGIN: '', SUPERADMIN_INITIAL_PASSWORD: '' }),
    );

    const response = await login(OWNER, FIRST_PASSWORD);

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('invalid_credentials');
  });

  it('is required in production: the API does not start without one', async () => {
    const config = configFor({
      NODE_ENV: 'production',
      SUPERADMIN_LOGIN: '',
      SUPERADMIN_INITIAL_PASSWORD: '',
    });

    await expect(start(config)).rejects.toThrow(/There is no superadmin/);
  });

  it('stops accepting the password of the environment once the owner has set their own', async () => {
    await start();
    await signInAfterChange();

    expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(401);
    expect((await login(OWNER, NEW_PASSWORD)).status).toBe(200);
  });

  it('keeps the new password when the API restarts without a reset', async () => {
    await start();
    await signInAfterChange();
    await app?.close();
    await start();

    expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(401);
    const signedIn = await login(OWNER, NEW_PASSWORD);
    expect(signedIn.status).toBe(200);
    expect((signedIn.body as AdminSession).mustChangePassword).toBe(false);
  });

  describe('with SUPERADMIN_RESET=true', () => {
    it('restores the password of the environment, forces a change and ends every session', async () => {
      await start();
      const cookie = await signInAfterChange();
      await app?.close();

      await start(configFor({ SUPERADMIN_RESET: 'true' }));

      expect((await me(cookie)).status).toBe(401);
      expect((await login(OWNER, NEW_PASSWORD)).status).toBe(401);
      const signedIn = await login(OWNER, FIRST_PASSWORD);
      expect(signedIn.status).toBe(200);
      expect((signedIn.body as AdminSession).mustChangePassword).toBe(true);
    });

    it('clears a lock and the failed logins', async () => {
      await start();
      for (let i = 0; i < 5; i += 1) await login(OWNER, 'a wrong password!!');
      expect((await adminRow()).locked_until).not.toBeNull();
      await app?.close();

      await start(configFor({ SUPERADMIN_RESET: 'true' }));

      const row = await adminRow();
      expect(row.failed_logins).toBe(0);
      expect(row.locked_until).toBeNull();
      expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(200);
    });

    it('takes the login of the environment too', async () => {
      await start();
      await app?.close();

      await start(
        configFor({ SUPERADMIN_RESET: 'true', SUPERADMIN_LOGIN: 'boss' }),
      );

      expect((await login('boss', FIRST_PASSWORD)).status).toBe(200);
      expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(401);
    });

    it('only creates the account when there is none yet', async () => {
      await start(configFor({ SUPERADMIN_RESET: 'true' }));

      expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(200);
    });

    it('leaves the admins alone', async () => {
      await start();
      await createAdmin('anna', 'the password of anna');
      await app?.close();

      await start(configFor({ SUPERADMIN_RESET: 'true' }));

      expect((await login('anna', 'the password of anna')).status).toBe(200);
    });
  });
});

describe('POST /api/admin/auth/login', () => {
  beforeEach(async () => {
    await start();
  });

  it('signs the superadmin in with a cookie that scripts cannot read and other sites cannot send', async () => {
    const response = await login(OWNER, FIRST_PASSWORD);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      login: OWNER,
      role: 'superadmin',
      mustChangePassword: true,
    });
    const cookie = setCookie(response).split('; ');
    expect(cookie[0]).toMatch(
      new RegExp(`^${SESSION_COOKIE}=[A-Za-z0-9_-]{43}$`),
    );
    expect(cookie).toEqual(
      expect.arrayContaining([
        'Max-Age=43200',
        'Path=/api/admin',
        'HttpOnly',
        'SameSite=Strict',
      ]),
    );
    // Tests run outside production, which has no HTTPS.
    expect(cookie).not.toContain('Secure');
  });

  it('marks the cookie Secure in production', async () => {
    await app?.close();
    await start(configFor({ NODE_ENV: 'production' }));

    expect(setCookie(await login(OWNER, FIRST_PASSWORD)).split('; ')).toContain(
      'Secure',
    );
  });

  it('stores only an HMAC of the token, never the token', async () => {
    const response = await login(OWNER, FIRST_PASSWORD);
    const token = cookieOf(response).slice(`${SESSION_COOKIE}=`.length);

    const rows = await sql.query('SELECT token_hash FROM admin_sessions');

    expect(rows.rows).toEqual([
      { token_hash: hashSessionToken(SESSION_SECRET, token) },
    ]);
  });

  it('does not mind the case of the login or the spaces around it', async () => {
    expect((await login('  OWNER ', FIRST_PASSWORD)).status).toBe(200);
  });

  it('answers a wrong password and an unknown login the same way', async () => {
    const wrong = await login(OWNER, 'not the password');
    const unknown = await login('nobody', FIRST_PASSWORD);

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(errorOf(wrong)).toBe('invalid_credentials');
    const strip = (body: unknown): unknown => ({
      ...(body as object),
      requestId: undefined,
    });
    expect(strip(unknown.body)).toEqual(strip(wrong.body));
    expect(wrong.headers['set-cookie']).toBeUndefined();
    expect(await sessionCount()).toBe(0);
  });

  it('does not repeat the password in the answer', async () => {
    const response = await login(OWNER, 'a secret that is wrong');

    expect(JSON.stringify(response.body)).not.toContain(
      'a secret that is wrong',
    );
  });

  it.each([
    ['no body', undefined],
    ['no password', { login: OWNER }],
    ['no login', { password: FIRST_PASSWORD }],
    ['a number for the password', { login: OWNER, password: 12345678 }],
    ['an empty password', { login: OWNER, password: '' }],
    [
      'a password of 129 characters',
      { login: OWNER, password: 'x'.repeat(129) },
    ],
    ['a login of 65 characters', { login: 'x'.repeat(65), password: 'x' }],
    ['a field it does not know', { login: OWNER, password: 'x', admin: true }],
  ])('refuses %s with validation_failed', async (_name, body) => {
    const response = await call('POST', '/api/admin/auth/login', { body });

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
  });

  it('refuses a call from the game: it is same-site with the API, so only the origin check stops it', async () => {
    const fromGame = await login(OWNER, FIRST_PASSWORD, {
      origin: GAME_ORIGIN,
    });

    expect(fromGame.status).toBe(403);
    expect(errorOf(fromGame)).toBe('forbidden');
    expect(fromGame.headers['set-cookie']).toBeUndefined();
  });

  it('refuses a call from another origin, and takes the panel and a call without one', async () => {
    const evil = await login(OWNER, FIRST_PASSWORD, {
      origin: 'https://evil.example',
    });
    const panel = await login(OWNER, FIRST_PASSWORD, { origin: ADMIN_ORIGIN });
    const none = await login(OWNER, FIRST_PASSWORD);

    expect(evil.status).toBe(403);
    expect(errorOf(evil)).toBe('forbidden');
    expect(panel.status).toBe(200);
    expect(none.status).toBe(200);
  });

  it('is limited to ten calls a minute from one address', async () => {
    const address = '203.0.113.50';
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      statuses.push((await login('nobody', 'x', { address })).status);
    }

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
    expect(statuses[10]).toBe(429);
    const refused = await login('nobody', 'x', { address });
    expect(errorOf(refused)).toBe('too_many_requests');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('removes the sessions that have run out', async () => {
    const admin = await adminRow();
    const at = (ms: number) => new Date(clock.current.getTime() + ms);
    await sql.query(
      `INSERT INTO admin_sessions (admin_id, token_hash, created_at, last_seen_at, expires_at)
       VALUES ($1, 'old-one', $2, $3, $4), ($1, 'idle-one', $5, $5, $6)`,
      [
        admin.id,
        at(-13 * HOUR),
        at(-1 * HOUR),
        at(-1 * MINUTE),
        at(-3 * HOUR),
        at(9 * HOUR),
      ],
    );

    await login(OWNER, FIRST_PASSWORD);

    const left = await sql.query('SELECT token_hash FROM admin_sessions');
    expect(left.rows).toHaveLength(1);
    expect(left.rows[0]).not.toEqual({ token_hash: 'old-one' });
    expect(left.rows[0]).not.toEqual({ token_hash: 'idle-one' });
  });
});

describe('the lock after failed logins', () => {
  const wrong = 'a wrong password!!';

  beforeEach(async () => {
    await start();
  });

  it('locks the account for 15 minutes at the fifth failed login', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      statuses.push((await login(OWNER, wrong)).status);
    }

    expect(statuses).toEqual([401, 401, 401, 401, 429]);
    const row = await adminRow();
    expect(row.failed_logins).toBe(5);
    expect(new Date(row.locked_until as Date).getTime()).toBe(
      clock.current.getTime() + 15 * MINUTE,
    );
  });

  it('answers account_locked with the seconds to wait, also to the right password', async () => {
    for (let i = 0; i < 5; i += 1) await login(OWNER, wrong);

    const locked = await login(OWNER, FIRST_PASSWORD);
    expect(locked.status).toBe(429);
    expect(errorOf(locked)).toBe('account_locked');
    expect(locked.headers['retry-after']).toBe('900');
    expect(locked.headers['set-cookie']).toBeUndefined();

    clock.advance(5 * MINUTE);
    const later = await login(OWNER, FIRST_PASSWORD);
    expect(later.headers['retry-after']).toBe('600');
    expect(await sessionCount()).toBe(0);
  });

  it('lets the owner in when the 15 minutes have passed, and clears the count', async () => {
    for (let i = 0; i < 5; i += 1) await login(OWNER, wrong);
    clock.advance(15 * MINUTE);

    expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(200);
    const row = await adminRow();
    expect(row.failed_logins).toBe(0);
    expect(row.locked_until).toBeNull();
  });

  it('starts counting again after a lock, so one more wrong password does not lock at once', async () => {
    for (let i = 0; i < 5; i += 1) await login(OWNER, wrong);
    clock.advance(15 * MINUTE + 1000);

    const response = await login(OWNER, wrong);

    expect(response.status).toBe(401);
    const row = await adminRow();
    expect(row.failed_logins).toBe(1);
    expect(row.locked_until).toBeNull();
  });

  it('counts only failures in a row: a good login clears the count', async () => {
    for (let i = 0; i < 4; i += 1) await login(OWNER, wrong);
    expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(200);
    for (let i = 0; i < 4; i += 1) {
      expect((await login(OWNER, wrong)).status).toBe(401);
    }

    expect((await adminRow()).locked_until).toBeNull();
  });

  it('does not extend the lock when more wrong passwords come during it', async () => {
    for (let i = 0; i < 5; i += 1) await login(OWNER, wrong);
    const lockedUntil = (await adminRow()).locked_until;
    clock.advance(5 * MINUTE);

    await login(OWNER, wrong);

    expect((await adminRow()).locked_until).toEqual(lockedUntil);
    expect((await adminRow()).failed_logins).toBe(5);
  });

  it('locks exactly once when the wrong passwords arrive at the same time', async () => {
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => login(OWNER, wrong)),
    );

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([401, 401, 401, 401, 429, 429, 429, 429]);
    expect((await adminRow()).failed_logins).toBe(5);
  });

  it('does not count a login that does not exist (there is no account to lock)', async () => {
    for (let i = 0; i < 6; i += 1) {
      const response = await login('nobody', wrong);
      expect(errorOf(response)).toBe('invalid_credentials');
    }

    expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(200);
  });

  it('locks one account without touching another', async () => {
    await createAdmin('anna', 'the password of anna');
    for (let i = 0; i < 5; i += 1) await login(OWNER, wrong);

    expect((await login('anna', 'the password of anna')).status).toBe(200);
  });
});

describe('sessions', () => {
  beforeEach(async () => {
    await start();
  });

  it('GET /me tells who is signed in', async () => {
    const cookie = await signIn();

    const response = await me(cookie);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      login: OWNER,
      role: 'superadmin',
      mustChangePassword: true,
    });
  });

  it('answers 401 without a cookie, and does not set one', async () => {
    const response = await me();

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('unauthorized');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('answers 401 to a cookie that is no session, and removes the cookie', async () => {
    const response = await me(`${SESSION_COOKIE}=${'a'.repeat(43)}`);

    expect(response.status).toBe(401);
    expect(setCookie(response)).toContain('Max-Age=0');
  });

  it('ends after two hours without a call, and the row goes', async () => {
    const cookie = await signIn();
    clock.advance(2 * HOUR + 1000);

    const response = await me(cookie);

    expect(response.status).toBe(401);
    expect(await sessionCount()).toBe(0);
  });

  it('stays while it is used, but not past 12 hours from the login', async () => {
    const cookie = await signIn();
    // Seven calls, 90 minutes apart: 10 hours 30 minutes in, and every call kept it alive.
    for (let i = 0; i < 7; i += 1) {
      clock.advance(90 * MINUTE);
      expect((await me(cookie)).status).toBe(200);
    }

    // 12 hours from the login, though the last call was only 90 minutes ago.
    clock.advance(90 * MINUTE);

    expect((await me(cookie)).status).toBe(401);
    expect(await sessionCount()).toBe(0);
  });

  it('writes the time of the last call at most once a minute', async () => {
    const cookie = await signIn();
    const seen = async () =>
      new Date(
        (await sql.query('SELECT last_seen_at FROM admin_sessions')).rows[0]
          .last_seen_at as Date,
      ).getTime();
    const first = await seen();

    clock.advance(30 * 1000);
    await me(cookie);
    expect(await seen()).toBe(first);

    clock.advance(31 * 1000);
    await me(cookie);
    expect(await seen()).toBe(clock.current.getTime());
  });

  it('is ended by a new SESSION_SECRET', async () => {
    const cookie = await signIn();
    await app?.close();
    await start(
      configFor({ SESSION_SECRET: 'another-session-secret-of-32-characters' }),
    );

    expect((await me(cookie)).status).toBe(401);
  });

  it('is ended by logout, which answers 204 and removes the cookie', async () => {
    const cookie = await signIn();

    const response = await call('POST', '/api/admin/auth/logout', { cookie });

    expect(response.status).toBe(204);
    expect(setCookie(response)).toContain('Max-Age=0');
    expect(await sessionCount()).toBe(0);
    expect((await me(cookie)).status).toBe(401);
  });

  it('logout without a session is still 204', async () => {
    const response = await call('POST', '/api/admin/auth/logout');

    expect(response.status).toBe(204);
    expect(setCookie(response)).toContain('Max-Age=0');
  });

  it('logout ends only the session it was called with', async () => {
    const mine = await signIn();
    const other = await signIn();

    await call('POST', '/api/admin/auth/logout', { cookie: mine });

    expect((await me(other)).status).toBe(200);
  });

  it.each([
    ['another site', 'https://evil.example'],
    ['the game', GAME_ORIGIN],
  ])(
    'logout refuses a call from %s, so it cannot sign the owner out',
    async (_name, origin) => {
      const cookie = await signIn();

      const response = await call('POST', '/api/admin/auth/logout', {
        cookie,
        origin,
      });

      expect(response.status).toBe(403);
      expect((await me(cookie)).status).toBe(200);
    },
  );

  it('lets the browser of the panel read Retry-After', async () => {
    const response = await call('GET', '/api/admin/auth/me', {
      origin: ADMIN_ORIGIN,
    });

    expect(response.status).toBe(401);
    expect(response.headers['access-control-expose-headers']).toBe(
      'Retry-After',
    );
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });
});

describe('what the guard does to an admin route', () => {
  beforeEach(async () => {
    await start();
  });

  it('answers 401 without a session', async () => {
    const response = await call('GET', '/api/admin/probe/any');

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('unauthorized');
  });

  it('answers password_change_required until the first password is replaced', async () => {
    const cookie = await signIn();

    const before = await call('GET', '/api/admin/probe/any', { cookie });
    const meCall = await me(cookie);
    expect(before.status).toBe(403);
    expect(errorOf(before)).toBe('password_change_required');
    expect(meCall.status).toBe(200);

    const after = await changePassword(cookie, FIRST_PASSWORD, NEW_PASSWORD);
    const allowed = await call('GET', '/api/admin/probe/any', {
      cookie: cookieOf(after),
    });
    expect(allowed.status).toBe(200);
    expect(allowed.body).toEqual({ login: OWNER });
  });

  it('keeps an admin out of what is for the superadmin, and lets the superadmin in', async () => {
    await createAdmin('anna', 'the password of anna');
    const anna = await signIn('anna', 'the password of anna');
    const owner = await signInAfterChange();

    const asAdmin = await call('GET', '/api/admin/probe/superadmin', {
      cookie: anna,
    });
    const asAdminAny = await call('GET', '/api/admin/probe/any', {
      cookie: anna,
    });
    const asOwner = await call('GET', '/api/admin/probe/superadmin', {
      cookie: owner,
    });

    expect(asAdmin.status).toBe(403);
    expect(errorOf(asAdmin)).toBe('forbidden');
    expect(asAdminAny.status).toBe(200);
    expect(asOwner.status).toBe(200);
  });

  it('tells an admin who must change the password so before it talks about roles', async () => {
    await createAdmin('ola', 'the password of ola', true);
    const cookie = await signIn('ola', 'the password of ola');

    const response = await call('GET', '/api/admin/probe/superadmin', {
      cookie,
    });

    expect(errorOf(response)).toBe('password_change_required');
  });
});

describe('POST /api/admin/auth/change-password', () => {
  beforeEach(async () => {
    await start();
  });

  it('replaces the first password, and the answer says no change is forced any more', async () => {
    const cookie = await signIn();

    const response = await changePassword(cookie, FIRST_PASSWORD, NEW_PASSWORD);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      login: OWNER,
      role: 'superadmin',
      mustChangePassword: false,
    });
    const row = await adminRow();
    expect(row.must_change_password).toBe(false);
    expect(String(row.password_hash)).toMatch(/^\$argon2id\$/);
    expect(String(row.password_hash)).not.toContain(NEW_PASSWORD);
  });

  it('gives the caller a new session and ends the old one and every other', async () => {
    const old = await signIn();
    const other = await signIn();

    const response = await changePassword(old, FIRST_PASSWORD, NEW_PASSWORD);

    const fresh = cookieOf(response);
    expect(fresh).not.toBe(old);
    expect((await me(old)).status).toBe(401);
    expect((await me(other)).status).toBe(401);
    expect((await me(fresh)).status).toBe(200);
    expect(await sessionCount()).toBe(1);
  });

  it('makes the new password the one that signs in', async () => {
    const cookie = await signIn();
    await changePassword(cookie, FIRST_PASSWORD, NEW_PASSWORD);

    expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(401);
    const signedIn = await login(OWNER, NEW_PASSWORD);
    expect(signedIn.status).toBe(200);
    expect((signedIn.body as AdminSession).mustChangePassword).toBe(false);
  });

  it('refuses a wrong current password, and does not count it as a failed login', async () => {
    const cookie = await signIn();
    for (let i = 0; i < 6; i += 1) {
      const response = await changePassword(
        cookie,
        'not the password!!',
        NEW_PASSWORD,
      );
      expect(response.status).toBe(422);
      expect(errorOf(response)).toBe('wrong_current_password');
    }

    const row = await adminRow();
    expect(row.failed_logins).toBe(0);
    expect(row.locked_until).toBeNull();
    expect((await login(OWNER, FIRST_PASSWORD)).status).toBe(200);
  });

  it('refuses a password shorter than 12 characters', async () => {
    const cookie = await signIn();

    const response = await changePassword(
      cookie,
      FIRST_PASSWORD,
      'x'.repeat(11),
    );

    expect(response.status).toBe(422);
    expect(errorOf(response)).toBe('password_too_short');
    expect((await adminRow()).must_change_password).toBe(true);
  });

  it('counts the characters of the new password, not the bytes', async () => {
    const cookie = await signIn();

    const response = await changePassword(
      cookie,
      FIRST_PASSWORD,
      'żółć'.repeat(3),
    );

    expect(response.status).toBe(200);
  });

  it('refuses the old password as the new one', async () => {
    const cookie = await signIn();

    const response = await changePassword(
      cookie,
      FIRST_PASSWORD,
      FIRST_PASSWORD,
    );

    expect(response.status).toBe(422);
    expect(errorOf(response)).toBe('password_not_new');
  });

  it('keeps the rule for an admin who changes the password later', async () => {
    await createAdmin('anna', 'the password of anna');
    const cookie = await signIn('anna', 'the password of anna');

    const same = await changePassword(
      cookie,
      'the password of anna',
      'the password of anna',
    );

    expect(errorOf(same)).toBe('password_not_new');
  });

  it.each([
    ['no body', undefined],
    ['no new password', { currentPassword: FIRST_PASSWORD }],
    [
      'a number',
      { currentPassword: FIRST_PASSWORD, newPassword: 123456789012 },
    ],
    [
      'a new password of 129 characters',
      { currentPassword: FIRST_PASSWORD, newPassword: 'x'.repeat(129) },
    ],
    [
      'a field it does not know',
      { currentPassword: FIRST_PASSWORD, newPassword: NEW_PASSWORD, role: 'x' },
    ],
  ])('refuses %s with validation_failed', async (_name, body) => {
    const cookie = await signIn();

    const response = await call('POST', '/api/admin/auth/change-password', {
      cookie,
      body,
    });

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
  });

  it('needs a session', async () => {
    const response = await changePassword(
      undefined,
      FIRST_PASSWORD,
      NEW_PASSWORD,
    );

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('unauthorized');
  });

  it.each([
    ['another site', 'https://evil.example'],
    ['the game', GAME_ORIGIN],
  ])('refuses a call from %s', async (_name, origin) => {
    const cookie = await signIn();

    const response = await call('POST', '/api/admin/auth/change-password', {
      cookie,
      origin,
      body: { currentPassword: FIRST_PASSWORD, newPassword: NEW_PASSWORD },
    });

    expect(response.status).toBe(403);
    expect((await adminRow()).must_change_password).toBe(true);
  });

  it('is limited to ten calls a minute from one address', async () => {
    const cookie = await signIn();
    const address = '203.0.113.60';
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const response = await call('POST', '/api/admin/auth/change-password', {
        cookie,
        address,
        body: {
          currentPassword: 'not the password!!',
          newPassword: NEW_PASSWORD,
        },
      });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(422));
    expect(statuses[10]).toBe(429);
  });
});

// A password is at most 128 UTF-16 code units (docs/14, "Rules"), counted as `String.length` and
// the `maxlength` of a browser field count them, in any plane: Zod's own `.max()` counts code
// points, so 64 characters outside the basic plane and a letter (129 units) once got through.
describe('the longest password', () => {
  const planes: [string, string, string][] = [
    ['ASCII', 'x'.repeat(128), 'x'.repeat(129)],
    ['outside the basic plane', '😀'.repeat(64), `${'😀'.repeat(64)}a`],
  ];

  beforeEach(async () => {
    await start();
  });

  it.each(planes)(
    'is taken at 128 code units and refused at 129 on login: %s',
    async (_plane, longest, tooLong) => {
      await createAdmin('longone', longest);

      const refused = await login('longone', tooLong);
      expect(refused.status).toBe(400);
      expect(errorOf(refused)).toBe('validation_failed');
      expect(refused.headers['set-cookie']).toBeUndefined();
      // Not a wrong password: nothing is counted against the account.
      expect((await adminRow('longone')).failed_logins).toBe(0);

      expect((await login('longone', longest)).status).toBe(200);
    },
  );

  it.each(planes)(
    'is taken at 128 code units and refused at 129 when the password is changed: %s',
    async (_plane, longest, tooLong) => {
      await createAdmin('longone', FIRST_PASSWORD);
      const cookie = await signIn('longone', FIRST_PASSWORD);
      const hash = (await adminRow('longone')).password_hash;

      for (const [current, next] of [
        [FIRST_PASSWORD, tooLong],
        [tooLong, NEW_PASSWORD],
      ] as const) {
        const refused = await changePassword(cookie, current, next);
        expect(refused.status).toBe(400);
        expect(errorOf(refused)).toBe('validation_failed');
      }
      expect((await adminRow('longone')).password_hash).toBe(hash);

      const changed = await changePassword(cookie, FIRST_PASSWORD, longest);
      expect(changed.status).toBe(200);
      expect((await login('longone', longest)).status).toBe(200);
    },
  );
});
