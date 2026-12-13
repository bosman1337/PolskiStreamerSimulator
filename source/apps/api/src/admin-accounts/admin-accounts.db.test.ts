import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ADMIN_ACCOUNTS_PATH,
  ADMIN_PASSWORD_MAX_LENGTH,
  type AdminAccount,
  type AdminAccountList,
} from '@pss/shared';
import pg from 'pg';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import { send, type Sent } from '../../test/send.js';
import { AppModule } from '../app.module.js';
import { type AppConfig, loadConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import { configureApp } from '../configure-app.js';

// The accounts API of docs/22-admin-accounts.md, through the whole app on a database of its
// own (it commits admins and sessions, which the other DB tests must never see): who may call
// it, the four calls, the sessions that end, the one superadmin, and the races of a reset or a
// removal with the login and the password change of the same account.

const SESSION_SECRET = 'a-session-secret-of-at-least-32-characters';
const OWNER = 'owner';
const FIRST_PASSWORD = 'the first password of the owner';
const NEW_PASSWORD = 'the new password of the owner';
const GAME_ORIGIN = 'https://game.example.test';
const ACCOUNTS = ADMIN_ACCOUNTS_PATH;
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

const FIRST = 'a first password for a new admin';
const SECOND = 'a second first password of an admin';
const OWN = 'the own password of the admin';

let database: IsolatedDatabase;
let sql: pg.Client;
let app: INestApplication;
let owner: string;
let ownerId: string;

beforeAll(async () => {
  database = await createIsolatedDatabase();
  sql = new pg.Client({ connectionString: database.url });
  await sql.connect();

  const config: AppConfig = loadConfig({
    DATABASE_URL: database.url,
    SESSION_SECRET,
    SUPERADMIN_LOGIN: OWNER,
    SUPERADMIN_INITIAL_PASSWORD: FIRST_PASSWORD,
    GAME_ORIGIN,
  });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG)
    .useValue(config)
    .compile();
  app = configureApp(moduleRef.createNestApplication(), {
    allowedOrigins: config.allowedOrigins,
  });
  await app.init();

  const first = await login(OWNER, FIRST_PASSWORD);
  const changed = await call('POST', '/api/admin/auth/change-password', {
    cookie: cookieOf(first),
    body: { currentPassword: FIRST_PASSWORD, newPassword: NEW_PASSWORD },
  });
  owner = cookieOf(changed);
  const { rows } = await sql.query<{ id: string }>(
    `SELECT id FROM admins WHERE login = $1`,
    [OWNER],
  );
  ownerId = rows[0]!.id;
  // A database to migrate and Argon2 hashes: more than the 10 s of a hook on a busy runner.
}, 60_000);

afterAll(async () => {
  await app.close();
  await sql.end();
  await database.drop();
});

beforeEach(async () => {
  // Every test starts with the superadmin alone.
  await sql.query(`DELETE FROM admins WHERE role = 'admin'`);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Every call comes from an address of its own, so the limit per address does not end a test.
let addresses = 0;
function nextAddress(): string {
  addresses += 1;
  return `10.${Math.floor(addresses / 250)}.${(addresses % 250) + 1}.1`;
}

interface Call {
  body?: object | string;
  cookie?: string;
  origin?: string;
}

function call(
  method: 'GET' | 'POST' | 'DELETE',
  url: string,
  { body, cookie, origin }: Call = {},
): Promise<Sent> {
  const headers: Record<string, string> = {};
  if (cookie !== undefined) headers.cookie = cookie;
  if (origin !== undefined) headers.origin = origin;
  return send(app, {
    method,
    url,
    headers,
    payload: body,
    remoteAddress: nextAddress(),
  });
}

const as = (cookie: string) => ({
  get: (url: string) => call('GET', url, { cookie }),
  post: (url: string, body: object) => call('POST', url, { cookie, body }),
  delete: (url: string) => call('DELETE', url, { cookie }),
});

const login = (loginName: string, password: string) =>
  call('POST', '/api/admin/auth/login', {
    body: { login: loginName, password },
  });

function cookieOf(response: Sent): string {
  const header = response.headers['set-cookie'];
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== 'string') throw new Error('no Set-Cookie header');
  return value.split(';')[0] ?? '';
}

const errorOf = (response: Sent): unknown =>
  (response.body as { error?: unknown }).error;
const detailsOf = (response: Sent): string[] =>
  ((response.body as { details?: { path: string }[] }).details ?? []).map(
    (detail) => detail.path,
  );
const accountOf = (response: Sent) => response.body as AdminAccount;
const itemsOf = (response: Sent) => (response.body as AdminAccountList).items;

const create = (loginName: string, password = FIRST) =>
  as(owner).post(ACCOUNTS, { login: loginName, password });
const reset = (id: string, password = SECOND) =>
  as(owner).post(`${ACCOUNTS}/${id}/reset-password`, { password });
const remove = (id: string) => as(owner).delete(`${ACCOUNTS}/${id}`);

/** An admin made through the API who has replaced the first password: a session cookie and id. */
async function admin(
  loginName: string,
): Promise<{ id: string; cookie: string }> {
  const created = await create(loginName);
  expect(created.status).toBe(201);
  const signedIn = await login(loginName, FIRST);
  const changed = await call('POST', '/api/admin/auth/change-password', {
    cookie: cookieOf(signedIn),
    body: { currentPassword: FIRST, newPassword: OWN },
  });
  expect(changed.status).toBe(200);
  return { id: accountOf(created).id, cookie: cookieOf(changed) };
}

async function row(id: string): Promise<Record<string, unknown> | undefined> {
  const { rows } = await sql.query('SELECT * FROM admins WHERE id = $1', [id]);
  return rows[0];
}

async function sessionsOf(id: string): Promise<number> {
  const { rows } = await sql.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM admin_sessions WHERE admin_id = $1',
    [id],
  );
  return rows[0]!.n;
}

describe('who may call the accounts API', () => {
  const calls = (id = MISSING_ID): [string, string, object?][] => [
    ['GET', ACCOUNTS],
    ['POST', ACCOUNTS, { login: 'newone', password: FIRST }],
    ['POST', `${ACCOUNTS}/${id}/reset-password`, { password: FIRST }],
    ['DELETE', `${ACCOUNTS}/${id}`],
  ];

  const make = (
    [method, url, body]: [string, string, object?],
    extra: Call = {},
  ) =>
    call(method as 'GET' | 'POST' | 'DELETE', url, {
      ...extra,
      ...(body === undefined ? {} : { body }),
    });

  it('refuses a call without a session with 401', async () => {
    for (const each of calls()) {
      const response = await make(each);
      expect(response.status).toBe(401);
      expect(errorOf(response)).toBe('unauthorized');
    }
  });

  it('refuses a session that still has the first password with 403 password_change_required', async () => {
    const created = await create('freshone');
    expect(created.status).toBe(201);
    const session = cookieOf(await login('freshone', FIRST));

    for (const each of calls()) {
      const response = await make(each, { cookie: session });
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('password_change_required');
    }
  });

  it('refuses an admin who is not the superadmin with 403 forbidden, on every call', async () => {
    const { id, cookie } = await admin('helper');
    const { id: other } = await admin('another');

    for (const each of calls(other)) {
      const response = await make(each, { cookie });
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('forbidden');
    }
    expect(await row(other)).toBeDefined();
    expect(await row(id)).toBeDefined();
    expect(itemsOf(await as(owner).get(ACCOUNTS))).toHaveLength(3);
  });

  it('refuses a change from a foreign origin with 403 forbidden, and writes nothing', async () => {
    const { id } = await admin('helper');
    const before = await row(id);

    for (const each of calls(id).slice(1)) {
      const response = await make(each, { cookie: owner, origin: GAME_ORIGIN });
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('forbidden');
    }
    expect(await row(id)).toEqual(before);
    expect(itemsOf(await as(owner).get(ACCOUNTS))).toHaveLength(2);
  });

  it('keeps every answer out of the caches, the refusals too', async () => {
    const { id, cookie } = await admin('helper');
    const answers = [
      await as(owner).get(ACCOUNTS),
      await create('anotherone'),
      await reset(id),
      await remove(id),
      await as(owner).get(`${ACCOUNTS}/not-an-id`),
      await call('GET', ACCOUNTS),
      await as(cookie).get(ACCOUNTS),
    ];
    for (const response of answers) {
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });
});

describe('the list', () => {
  it('has the superadmin first, then the admins by login, with the fields of the contract', async () => {
    await create('zed');
    await create('alpha');
    await create('Middle');

    const response = await as(owner).get(ACCOUNTS);

    expect(response.status).toBe(200);
    const items = itemsOf(response);
    expect(items.map((item) => [item.login, item.role])).toEqual([
      [OWNER, 'superadmin'],
      ['alpha', 'admin'],
      ['middle', 'admin'],
      ['zed', 'admin'],
    ]);
    expect(items[0]).toEqual({
      id: ownerId,
      login: OWNER,
      role: 'superadmin',
      mustChangePassword: false,
      lockedUntil: null,
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expect(items[1]).toMatchObject({
      mustChangePassword: true,
      lockedUntil: null,
    });
    expect(Object.keys(items[1]!).sort()).toEqual(
      [
        'createdAt',
        'id',
        'lockedUntil',
        'login',
        'mustChangePassword',
        'role',
      ].sort(),
    );
  });

  it('shows a lock while it lasts, and none once it has run out', async () => {
    const locked = accountOf(await create('lockedone'));
    const lapsed = accountOf(await create('lapsedone'));
    await sql.query(
      `UPDATE admins SET locked_until = now() + interval '10 minutes', failed_logins = 5 WHERE id = $1`,
      [locked.id],
    );
    await sql.query(
      `UPDATE admins SET locked_until = now() - interval '1 minute', failed_logins = 5 WHERE id = $1`,
      [lapsed.id],
    );

    const items = itemsOf(await as(owner).get(ACCOUNTS));

    const byLogin = Object.fromEntries(items.map((item) => [item.login, item]));
    expect(byLogin.lockedone?.lockedUntil).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(new Date(byLogin.lockedone!.lockedUntil!).getTime()).toBeGreaterThan(
      Date.now(),
    );
    expect(byLogin.lapsedone?.lockedUntil).toBeNull();
  });
});

describe('a new admin', () => {
  it('is made with the role admin and a forced change, and answers 201 with the account', async () => {
    const response = await create('  Newcomer  ');

    expect(response.status).toBe(201);
    expect(accountOf(response)).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      login: 'newcomer',
      role: 'admin',
      mustChangePassword: true,
      lockedUntil: null,
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    const stored = await row(accountOf(response).id);
    expect(stored).toMatchObject({
      login: 'newcomer',
      role: 'admin',
      must_change_password: true,
      failed_logins: 0,
      locked_until: null,
    });
    // An Argon2id hash, not the password; and no session is made.
    expect(String(stored?.password_hash)).toMatch(/^\$argon2id\$/);
    expect(String(stored?.password_hash)).not.toContain(FIRST);
    expect(await sessionsOf(accountOf(response).id)).toBe(0);
  });

  it('signs in with the first password, and sees only the change screen until it is replaced', async () => {
    await create('newcomer');

    const signedIn = await login('newcomer', FIRST);
    expect(signedIn.status).toBe(200);
    const cookie = cookieOf(signedIn);

    const blocked = await as(cookie).get('/api/admin/masked-words');
    expect(blocked.status).toBe(403);
    expect(errorOf(blocked)).toBe('password_change_required');
    const same = await call('POST', '/api/admin/auth/change-password', {
      cookie,
      body: { currentPassword: FIRST, newPassword: FIRST },
    });
    expect(same.status).toBe(422);
    expect(errorOf(same)).toBe('password_not_new');
  });

  it('refuses a body that is not valid with 400 validation_failed', async () => {
    for (const body of [
      {},
      { login: 'newcomer' },
      { password: FIRST },
      { login: 'newcomer', password: FIRST, role: 'superadmin' },
      { login: 42, password: FIRST },
      { login: 'newcomer', password: 42 },
      {
        login: 'newcomer',
        password: 'x'.repeat(ADMIN_PASSWORD_MAX_LENGTH + 1),
      },
    ]) {
      const response = await as(owner).post(ACCOUNTS, body);
      expect(response.status).toBe(400);
      expect(errorOf(response)).toBe('validation_failed');
    }
    expect(itemsOf(await as(owner).get(ACCOUNTS))).toHaveLength(1);
  });

  it('refuses a login that breaks the rules with 400 and the path login', async () => {
    for (const login of [
      'ab',
      'a'.repeat(33),
      'with space',
      'zażółć',
      'system',
    ]) {
      const response = await create(login);
      expect(response.status).toBe(400);
      expect(errorOf(response)).toBe('validation_failed');
      expect(detailsOf(response)).toEqual(['login']);
    }
    expect(itemsOf(await as(owner).get(ACCOUNTS))).toHaveLength(1);
  });

  it('refuses a password shorter than 12 characters with 422 password_too_short', async () => {
    const response = await create('newcomer', 'short one');

    expect(response.status).toBe(422);
    expect(errorOf(response)).toBe('password_too_short');
    expect(itemsOf(await as(owner).get(ACCOUNTS))).toHaveLength(1);
  });

  it('counts the characters of the password, not the bytes: twelve letters with accents pass', async () => {
    const response = await create('newcomer', 'żółwiąćpasło');

    expect(response.status).toBe(201);
  });

  it('refuses a login an account has with 409 conflict, the superadmin first, in any letter case', async () => {
    await create('newcomer');

    for (const login of ['newcomer', 'NEWCOMER', OWNER, 'Owner']) {
      const response = await create(login);
      expect(response.status).toBe(409);
      expect(errorOf(response)).toBe('conflict');
    }
    expect(itemsOf(await as(owner).get(ACCOUNTS))).toHaveLength(2);
  });

  it('makes one account and one 409 when two calls with the same login come at once', async () => {
    const answers = await Promise.all([create('twin'), create('twin')]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409]);
    expect(itemsOf(await as(owner).get(ACCOUNTS))).toHaveLength(2);
  });

  it('never has the password in an answer or in the log', async () => {
    const logged: string[] = [];
    for (const method of [
      'log',
      'warn',
      'error',
      'debug',
      'verbose',
    ] as const) {
      vi.spyOn(Logger.prototype, method).mockImplementation((message) => {
        logged.push(String(message));
      });
    }
    const secret = 'a-very-secret-first-password-1';

    const created = await create('newcomer', secret);
    const id = accountOf(created).id;
    const again = await reset(id, `${secret}-again`);
    const refused = await create('newcomer', secret);
    await remove(id);

    for (const response of [created, again, refused]) {
      expect(JSON.stringify(response.body)).not.toContain(secret);
      expect(JSON.stringify(response.body)).not.toContain('argon2');
    }
    expect(logged.join('\n')).not.toContain(secret);
    // One info line per change, naming the action and the id of the account, not the login.
    expect(logged).toEqual(
      expect.arrayContaining([
        `Admin account ${id} created`,
        `Admin account ${id} password reset`,
        `Admin account ${id} removed`,
      ]),
    );
    expect(logged.join('\n')).not.toContain('newcomer');
  });
});

describe('a new first password', () => {
  it('replaces the password, forces a change, lifts a lock and ends every session', async () => {
    const { id, cookie } = await admin('helper');
    await sql.query(
      `UPDATE admins SET failed_logins = 5, locked_until = now() + interval '10 minutes' WHERE id = $1`,
      [id],
    );
    expect(await sessionsOf(id)).toBeGreaterThan(0);

    const response = await reset(id);

    expect(response.status).toBe(200);
    expect(accountOf(response)).toMatchObject({
      id,
      login: 'helper',
      role: 'admin',
      mustChangePassword: true,
      lockedUntil: null,
    });
    expect(await row(id)).toMatchObject({
      must_change_password: true,
      failed_logins: 0,
      locked_until: null,
    });
    expect(await sessionsOf(id)).toBe(0);
    // The open panel of that admin is signed out at once.
    const open = await as(cookie).get('/api/admin/auth/me');
    expect(open.status).toBe(401);
    // The old password is no use, the new first password signs in and forces the change.
    expect((await login('helper', OWN)).status).toBe(401);
    expect(errorOf(await login('helper', OWN))).toBe('invalid_credentials');
    const signedIn = await login('helper', SECOND);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({ mustChangePassword: true });
  });

  it('is not compared with the old password', async () => {
    const { id } = await admin('helper');

    expect((await reset(id, OWN)).status).toBe(200);
  });

  it('checks the password before the account: a short one is 422 even for no account', async () => {
    const { id } = await admin('helper');

    for (const target of [id, MISSING_ID]) {
      const response = await reset(target, 'short one');
      expect(response.status).toBe(422);
      expect(errorOf(response)).toBe('password_too_short');
    }
    expect((await login('helper', OWN)).status).toBe(200);
  });

  it('refuses a body that is not valid with 400', async () => {
    const { id } = await admin('helper');

    for (const body of [
      {},
      { password: 42 },
      { password: SECOND, login: 'x' },
      { password: 'x'.repeat(ADMIN_PASSWORD_MAX_LENGTH + 1) },
    ]) {
      const response = await as(owner).post(
        `${ACCOUNTS}/${id}/reset-password`,
        body,
      );
      expect(response.status).toBe(400);
      expect(errorOf(response)).toBe('validation_failed');
    }
  });

  it('answers 404 not_found for an id that is not an account', async () => {
    for (const id of [MISSING_ID, 'not-an-id', '123']) {
      const response = await reset(id);
      expect(response.status).toBe(404);
      expect(errorOf(response)).toBe('not_found');
    }
  });

  it('is a 409 conflict for the superadmin, who is left as they were', async () => {
    const before = await row(ownerId);
    const sessions = await sessionsOf(ownerId);

    const response = await reset(ownerId);

    expect(response.status).toBe(409);
    expect(errorOf(response)).toBe('conflict');
    expect(await row(ownerId)).toEqual(before);
    expect(await sessionsOf(ownerId)).toBe(sessions);
    expect((await as(owner).get(ACCOUNTS)).status).toBe(200);
  });

  it('leaves the other admins alone', async () => {
    const { id } = await admin('helper');
    const { id: other, cookie } = await admin('another');
    const before = await row(other);

    await reset(id);

    expect(await row(other)).toEqual(before);
    expect((await as(cookie).get('/api/admin/auth/me')).status).toBe(200);
  });
});

describe('the removal of an admin', () => {
  it('answers 204, ends the sessions and frees the login', async () => {
    const { id, cookie } = await admin('helper');
    expect(await sessionsOf(id)).toBeGreaterThan(0);

    const response = await remove(id);

    expect(response.status).toBe(204);
    expect(response.body).toBe('');
    expect(await row(id)).toBeUndefined();
    expect(await sessionsOf(id)).toBe(0);
    expect((await as(cookie).get('/api/admin/auth/me')).status).toBe(401);
    const signedIn = await login('helper', OWN);
    expect(signedIn.status).toBe(401);
    expect(errorOf(signedIn)).toBe('invalid_credentials');
    // The login is free again, for the same person or another.
    expect((await create('helper')).status).toBe(201);
  });

  it('answers 404 for an account that is gone, a second removal included', async () => {
    const { id } = await admin('helper');
    expect((await remove(id)).status).toBe(204);

    for (const target of [id, MISSING_ID, 'not-an-id']) {
      const response = await remove(target);
      expect(response.status).toBe(404);
      expect(errorOf(response)).toBe('not_found');
    }
  });

  it('is a 409 conflict for the superadmin, who stays and keeps the session', async () => {
    const before = await row(ownerId);

    const response = await remove(ownerId);

    expect(response.status).toBe(409);
    expect(errorOf(response)).toBe('conflict');
    expect(await row(ownerId)).toEqual(before);
    expect((await as(owner).get(ACCOUNTS)).status).toBe(200);
  });

  it('keeps the history readable: what the admin changed stays under their login', async () => {
    const { id } = await admin('helper');
    await sql.query(
      `INSERT INTO settings_versions (settings, created_by_admin_id, created_by_login)
       SELECT settings, $1, 'helper' FROM settings_versions WHERE id = 1`,
      [id],
    );
    await sql.query(
      `INSERT INTO masked_words (word, updated_by_login) VALUES ('kabanos', 'helper')`,
    );

    expect((await remove(id)).status).toBe(204);

    const { rows } = await sql.query(
      `SELECT created_by_admin_id, created_by_login FROM settings_versions
       WHERE created_by_login = 'helper'`,
    );
    expect(rows).toEqual([
      { created_by_admin_id: null, created_by_login: 'helper' },
    ]);
    const words = await sql.query(
      `SELECT updated_by_login FROM masked_words WHERE word = 'kabanos'`,
    );
    expect(words.rows).toEqual([{ updated_by_login: 'helper' }]);
    await sql.query(`DELETE FROM masked_words WHERE word = 'kabanos'`);
    await sql.query(
      `DELETE FROM settings_versions WHERE created_by_login = 'helper'`,
    );
  });
});

describe('the one superadmin', () => {
  it('is never changed by the API: no call writes a role', async () => {
    await create('helper');

    const { rows } = await sql.query<{ role: string; n: number }>(
      `SELECT role, count(*)::int AS n FROM admins GROUP BY role ORDER BY role::text`,
    );
    expect(rows).toEqual([
      { role: 'admin', n: 1 },
      { role: 'superadmin', n: 1 },
    ]);
    // A role in the body is an unknown field.
    const response = await as(owner).post(ACCOUNTS, {
      login: 'second',
      password: FIRST,
      role: 'superadmin',
    });
    expect(response.status).toBe(400);
  });
});

// A reset or a removal meets a login or a password change of the same account (docs/22,
// "Races with the account's own calls"). The call is held at the row lock by a transaction of
// another connection that does what the reset or the removal does, and let go once the call
// waits for the lock: the order of the events is the one the test names, not a matter of luck.
describe('a reset or a removal that meets the own calls of the account', () => {
  let holder: pg.Client;

  beforeEach(async () => {
    holder = new pg.Client({ connectionString: database.url });
    await holder.connect();
  });

  afterEach(async () => {
    await holder.query('ROLLBACK').catch(() => undefined);
    await holder.end();
  });

  async function waitUntilSomeoneWaitsForALock(): Promise<void> {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const { rows } = await sql.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      if (rows[0]!.n > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('no call waited for the row lock');
  }

  /** What a reset does to the row, in a transaction that is not committed yet. */
  async function holdAReset(id: string): Promise<void> {
    await holder.query('BEGIN');
    await holder.query(
      `UPDATE admins SET password_hash = (SELECT password_hash FROM admins WHERE id = $2),
                         must_change_password = true
       WHERE id = $1`,
      [id, ownerId],
    );
    await holder.query('DELETE FROM admin_sessions WHERE admin_id = $1', [id]);
  }

  async function holdARemoval(id: string): Promise<void> {
    await holder.query('BEGIN');
    await holder.query('DELETE FROM admins WHERE id = $1', [id]);
  }

  it('gives a login no session when the password was reset after it was read, and counts no failure', async () => {
    const { id } = await admin('helper');
    await holdAReset(id);

    const attempt = login('helper', OWN);
    await waitUntilSomeoneWaitsForALock();
    await holder.query('COMMIT');
    const response = await attempt;

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('invalid_credentials');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(await sessionsOf(id)).toBe(0);
    expect(await row(id)).toMatchObject({ failed_logins: 0 });
  });

  it('gives a login 401 and not a 500 when the account was removed after the password was read', async () => {
    const { id } = await admin('helper');
    await holdARemoval(id);

    const attempt = login('helper', OWN);
    await waitUntilSomeoneWaitsForALock();
    await holder.query('COMMIT');
    const response = await attempt;

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('invalid_credentials');
    expect(await row(id)).toBeUndefined();
  });

  it('does not let a change of the own password undo a reset', async () => {
    const { id, cookie } = await admin('helper');
    await holdAReset(id);
    const resetHash = (
      await holder.query<{ password_hash: string }>(
        'SELECT password_hash FROM admins WHERE id = $1',
        [id],
      )
    ).rows[0]!.password_hash;

    const attempt = call('POST', '/api/admin/auth/change-password', {
      cookie,
      body: {
        currentPassword: OWN,
        newPassword: 'a newer password of the admin',
      },
    });
    await waitUntilSomeoneWaitsForALock();
    await holder.query('COMMIT');
    const response = await attempt;

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('unauthorized');
    expect(await row(id)).toMatchObject({
      password_hash: resetHash,
      must_change_password: true,
    });
    expect(await sessionsOf(id)).toBe(0);
  });

  it('answers a change of the own password 401 and not 500 when the account was removed meanwhile', async () => {
    const { id, cookie } = await admin('helper');
    await holdARemoval(id);

    const attempt = call('POST', '/api/admin/auth/change-password', {
      cookie,
      body: {
        currentPassword: OWN,
        newPassword: 'a newer password of the admin',
      },
    });
    await waitUntilSomeoneWaitsForALock();
    await holder.query('COMMIT');
    const response = await attempt;

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('unauthorized');
    expect(await row(id)).toBeUndefined();
  });

  it('lets a login that holds the row finish first, and then the reset ends its session too', async () => {
    const { id } = await admin('helper');
    const signedIn = await login('helper', OWN);
    expect(signedIn.status).toBe(200);
    const cookie = cookieOf(signedIn);

    const response = await reset(id);

    expect(response.status).toBe(200);
    expect(await sessionsOf(id)).toBe(0);
    expect((await as(cookie).get('/api/admin/auth/me')).status).toBe(401);
  });

  it('serves two resets at once: the last one wins and no session is left', async () => {
    const { id } = await admin('helper');

    const answers = await Promise.all([reset(id, FIRST), reset(id, SECOND)]);

    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    expect(await sessionsOf(id)).toBe(0);
    const winners = [
      (await login('helper', FIRST)).status,
      (await login('helper', SECOND)).status,
    ].sort();
    expect(winners).toEqual([200, 401]);
  });

  it('serves a reset and a removal at once: one account or none, never a 500', async () => {
    const { id } = await admin('helper');

    const answers = await Promise.all([reset(id), remove(id)]);

    expect([200, 404]).toContain(answers[0].status);
    expect([204, 404]).toContain(answers[1].status);
    expect(await row(id)).toBeUndefined();
    expect(await sessionsOf(id)).toBe(0);
  });
});

// A password is at most 128 UTF-16 code units (docs/14, "Rules"): what `String.length` and the
// `maxlength` of a browser field count, in any plane. Zod's own `.max()` counts code points, so a
// password of 64 characters outside the basic plane and a letter (129 units) once got through.
describe('the longest password', () => {
  const planes: [string, string, string][] = [
    ['ASCII', 'x'.repeat(128), 'x'.repeat(129)],
    ['outside the basic plane', '😀'.repeat(64), `${'😀'.repeat(64)}a`],
  ];

  it.each(planes)(
    'is taken at 128 code units and refused at 129 when an account is made and when it is reset: %s',
    async (_plane, longest, tooLong) => {
      const refused = await create('longone', tooLong);
      expect(refused.status).toBe(400);
      expect(errorOf(refused)).toBe('validation_failed');
      expect(detailsOf(refused)).toEqual(['password']);
      expect(JSON.stringify(refused.body)).not.toContain(tooLong);
      expect(itemsOf(await as(owner).get(ACCOUNTS))).toHaveLength(1);

      const created = await create('longone', longest);
      expect(created.status).toBe(201);
      const id = accountOf(created).id;
      const before = await row(id);
      const tooLongReset = await reset(id, tooLong);
      expect(tooLongReset.status).toBe(400);
      expect(errorOf(tooLongReset)).toBe('validation_failed');
      expect(detailsOf(tooLongReset)).toEqual(['password']);
      expect(await row(id)).toEqual(before);

      expect((await reset(id, longest)).status).toBe(200);
      expect((await login('longone', longest)).status).toBe(200);
    },
  );
});
