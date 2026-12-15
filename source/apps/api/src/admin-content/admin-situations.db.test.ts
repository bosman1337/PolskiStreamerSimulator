import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AdminSituation } from '@pss/shared';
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
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import { send, type Sent } from '../../test/send.js';
import { PasswordService } from '../admin/password.service.js';
import { AppModule } from '../app.module.js';
import { type AppConfig, loadConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import { configureApp } from '../configure-app.js';
import { ContentService } from '../game/content.service.js';

// The situations API of docs/21-admin-situations.md, through the whole app on a database of its
// own (it commits admins and sessions, which the other DB tests must never see).

const SESSION_SECRET = 'a-session-secret-of-at-least-32-characters';
const OWNER = 'owner';
const FIRST_PASSWORD = 'the first password of the owner';
const NEW_PASSWORD = 'the new password of the owner';
const HELPER = 'helper';
const HELPER_PASSWORD = 'the password of the helper';
const GAME_ORIGIN = 'https://game.example.test';

const SPONSORS = '/api/admin/sponsors';
const SITUATIONS = '/api/admin/situations';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

let database: IsolatedDatabase;
let sql: pg.Client;
let app: INestApplication;
let owner: string;
let helper: string;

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

  // The superadmin with a password of their own, and an admin (not the superadmin).
  const first = await login(OWNER, FIRST_PASSWORD);
  const changed = await call('POST', '/api/admin/auth/change-password', {
    cookie: cookieOf(first),
    body: { currentPassword: FIRST_PASSWORD, newPassword: NEW_PASSWORD },
  });
  owner = cookieOf(changed);
  const hash = await app.get(PasswordService).hash(HELPER_PASSWORD);
  await sql.query(
    `INSERT INTO admins (login, password_hash, role, must_change_password)
     VALUES ($1, $2, 'admin', false)`,
    [HELPER, hash],
  );
  helper = cookieOf(await login(HELPER, HELPER_PASSWORD));
  // A database to migrate and two Argon2 hashes: more than the 10 s of a hook on a busy runner.
}, 60_000);

afterAll(async () => {
  await app.close();
  await sql.end();
  await database.drop();
});

beforeEach(async () => {
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM statuses');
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
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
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

const as = (cookie: string) => ({
  get: (url: string) => call('GET', url, { cookie }),
  post: (url: string, body: object | string = {}) =>
    call('POST', url, { cookie, body }),
  put: (url: string, body: object | string) =>
    call('PUT', url, { cookie, body }),
  delete: (url: string) => call('DELETE', url, { cookie }),
});

const api = () => as(owner);
const errorOf = (response: Sent): unknown =>
  (response.body as { error?: unknown }).error;
const detailsOf = (response: Sent): string[] =>
  ((response.body as { details?: { path: string }[] }).details ?? []).map(
    (detail) => detail.path,
  );
const itemsOf = (response: Sent): Record<string, unknown>[] =>
  (response.body as { items: Record<string, unknown>[] }).items;
const situationOf = (response: Sent): AdminSituation =>
  response.body as AdminSituation;

type Body = Record<string, unknown>;

/** A copy of an object without some of its fields. */
function omit(value: object, ...keys: string[]): Body {
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !keys.includes(key)),
  );
}

const outcome = (text: string, effects: unknown[] = []) => ({ text, effects });

const rolled = (over: Body = {}): Body => ({
  kind: 'rolled',
  label: 'Spróbuj',
  cost: 0,
  requirements: { odklejka: null, statusId: null },
  situationType: 'talking',
  threshold: 12,
  outcomes: {
    criticalFailure: outcome('Katastrofa.'),
    failure: outcome('Nie wyszło.'),
    success: outcome('Wyszło.', [{ kind: 'money', amount: 100 }]),
    criticalSuccess: outcome('Hit.'),
  },
  ...over,
});

const noRoll = (over: Body = {}): Body => ({
  kind: 'noRoll',
  label: 'Odpuść',
  cost: 0,
  requirements: { odklejka: null, statusId: null },
  outcome: outcome('Tracisz widzów.', [{ kind: 'subscriptions', amount: -5 }]),
  ...over,
});

const body = (over: Body = {}): Body => ({
  title: 'Awaria streamu',
  text: 'Stream pada w najgorszym momencie.',
  enabled: true,
  odklejka: { from: 0, to: 100 },
  weeks: null,
  requiredStatusId: null,
  priority: false,
  sourceNote: null,
  choices: [noRoll(), rolled()],
  ...over,
});

async function addSituation(over: Body = {}): Promise<AdminSituation> {
  const created = await api().post(SITUATIONS, body(over));
  expect(created.status).toBe(201);
  return situationOf(created);
}

/** The body of a PUT that holds the situation as it is, with the changes of `over`. */
function bodyOf(situation: AdminSituation, over: Body = {}): Body {
  return {
    ...omit(
      situation,
      'id',
      'hidden',
      'createdAt',
      'updatedAt',
      'updatedByLogin',
    ),
    ...over,
  };
}

async function addStatus(name: string, hidden = false): Promise<string> {
  const { rows } = await sql.query(
    `INSERT INTO statuses (name, deleted_at)
     VALUES ($1, ${hidden ? 'now()' : 'NULL'}) RETURNING id`,
    [name],
  );
  return rows[0].id as string;
}

async function count(table: string, where = 'true'): Promise<number> {
  const { rows } = await sql.query(
    `SELECT count(*)::int AS n FROM ${table} WHERE ${where}`,
  );
  return rows[0].n as number;
}

let careers = 0;
/** A career with one step of the log that took the choice. */
async function logged(situationId: string, choiceId: string): Promise<string> {
  careers += 1;
  const { rows } = await sql.query(
    `INSERT INTO careers (token_hash, nickname, gender, starting_point, settings_version_id,
                          money, subscriptions, microphone_level, camera_level, computer_level,
                          monitor_level, odklejka)
     VALUES ($1, 'Tester', 'male', 'normal', (SELECT max(id) FROM settings_versions),
             1500, 25, 1, 1, 1, 1, 50) RETURNING id`,
    [`hash-${careers}`],
  );
  await sql.query(
    `INSERT INTO career_log (career_id, step_number, week, situation_id, choice_id, outcome)
     VALUES ($1, 1, 1, $2, $3, '{}')`,
    [rows[0].id, situationId, choiceId],
  );
  return rows[0].id as string;
}

const drawable = () =>
  app.get(ContentService, { strict: false }).drawableSituations();

describe('who may call the situations API', () => {
  it('refuses a call without a session with 401', async () => {
    const calls: [string, Sent][] = [
      ['GET list', await call('GET', SITUATIONS)],
      ['GET one', await call('GET', `${SITUATIONS}/${MISSING_ID}`)],
      ['POST', await call('POST', SITUATIONS, { body: body() })],
      [
        'PUT',
        await call('PUT', `${SITUATIONS}/${MISSING_ID}`, { body: body() }),
      ],
      [
        'PUT enabled',
        await call('PUT', `${SITUATIONS}/${MISSING_ID}/enabled`, {
          body: { enabled: true },
        }),
      ],
      ['DELETE', await call('DELETE', `${SITUATIONS}/${MISSING_ID}`)],
      [
        'restore',
        await call('POST', `${SITUATIONS}/${MISSING_ID}/restore`, { body: {} }),
      ],
    ];
    for (const [name, response] of calls) {
      expect(response.status, name).toBe(401);
      expect(errorOf(response), name).toBe('unauthorized');
    }
  });

  it('refuses a session that still has the first password with 403 password_change_required', async () => {
    const first = cookieOf(await login(OWNER, NEW_PASSWORD));
    await sql.query(
      `UPDATE admins SET must_change_password = true WHERE login = $1`,
      [OWNER],
    );
    for (const url of [SITUATIONS, `${SITUATIONS}/${MISSING_ID}`]) {
      const response = await as(first).get(url);
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('password_change_required');
    }
    await sql.query(
      `UPDATE admins SET must_change_password = false WHERE login = $1`,
      [OWNER],
    );
  });

  it('refuses a change from a foreign origin with 403 forbidden', async () => {
    const created = await addSituation();
    const url = `${SITUATIONS}/${created.id}`;
    const foreign = (
      method: 'POST' | 'PUT' | 'DELETE',
      to: string,
      payload?: object,
    ) =>
      call(method, to, { cookie: owner, origin: GAME_ORIGIN, body: payload });
    for (const response of [
      await foreign('POST', SITUATIONS, body({ title: 'Obca' })),
      await foreign('PUT', url, body({ title: 'Obca' })),
      await foreign('PUT', `${url}/enabled`, { enabled: false }),
      await foreign('DELETE', url),
      await foreign('POST', `${url}/restore`, {}),
    ]) {
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('forbidden');
      expect(response.headers['cache-control']).toBe('no-store');
    }
    expect(situationOf(await api().get(url))).toEqual(created);
    expect(await count('situations')).toBe(1);
  });

  it('serves the admin as well as the superadmin', async () => {
    for (const cookie of [owner, helper]) {
      expect((await as(cookie).get(SITUATIONS)).status).toBe(200);
    }
    const created = await as(helper).post(SITUATIONS, body());
    expect(created.status).toBe(201);
    const url = `${SITUATIONS}/${situationOf(created).id}`;
    const off = await as(helper).put(`${url}/enabled`, { enabled: false });
    expect(off.status).toBe(200);
    expect((await as(helper).delete(url)).status).toBe(204);
    expect((await as(helper).post(`${url}/restore`)).status).toBe(200);
  });

  it('keeps every answer out of the caches', async () => {
    const created = await api().post(SITUATIONS, body());
    expect(created.headers['cache-control']).toBe('no-store');
    const list = await api().get(SITUATIONS);
    expect(list.headers['cache-control']).toBe('no-store');
    const missing = await api().get(`${SITUATIONS}/${MISSING_ID}`);
    expect(missing.headers['cache-control']).toBe('no-store');
    const unauthorized = await call('GET', SITUATIONS);
    expect(unauthorized.headers['cache-control']).toBe('no-store');
  });

  it('keeps the refusals of the body parser out of the caches too', async () => {
    const malformed = await send(app, {
      method: 'POST',
      url: SITUATIONS,
      headers: { cookie: owner, 'content-type': 'application/json' },
      payload: '{"internalTitle": ',
      remoteAddress: nextAddress(),
    });
    expect(malformed.status).toBe(400);
    expect(malformed.headers['cache-control']).toBe('no-store');

    const tooBig = await api().post(
      SITUATIONS,
      body({ text: 'a'.repeat(70_000) }),
    );
    expect(tooBig.status).toBe(413);
    expect(tooBig.headers['cache-control']).toBe('no-store');

    const elsewhere = await call('POST', SPONSORS, {
      cookie: owner,
      body: { description: 'a'.repeat(20_000) },
    });
    expect(elsewhere.status).toBe(413);
    expect(elsewhere.headers['cache-control']).toBe('no-store');
  });
});

describe('adding and reading a situation', () => {
  it('stores one situation with its choices and outcomes, and answers it as stored', async () => {
    const created = await api().post(
      SITUATIONS,
      body({
        weeks: { from: 2, to: 8 },
        priority: true,
        sourceNote: 'Prawdziwa afera.',
        odklejka: { from: 10, to: 60 },
        choices: [
          noRoll(),
          rolled({
            cost: 50,
            requirements: { odklejka: { from: 20, to: 90 }, statusId: null },
          }),
        ],
      }),
    );
    expect(created.status).toBe(201);
    const situation = situationOf(created);
    expect(situation).toMatchObject({
      title: 'Awaria streamu',
      text: 'Stream pada w najgorszym momencie.',
      enabled: true,
      odklejka: { from: 10, to: 60 },
      weeks: { from: 2, to: 8 },
      requiredStatusId: null,
      priority: true,
      sourceNote: 'Prawdziwa afera.',
      hidden: false,
    });
    expect(situation.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(situation.choices.map((choice) => choice.kind)).toEqual([
      'noRoll',
      'rolled',
    ]);
    expect(situation.choices[1]).toMatchObject({
      cost: 50,
      requirements: { odklejka: { from: 20, to: 90 }, statusId: null },
      situationType: 'talking',
      threshold: 12,
    });
    expect(Date.parse(situation.createdAt)).not.toBeNaN();

    const read = await api().get(`${SITUATIONS}/${situation.id}`);
    expect(read.body).toEqual(situation);
    expect(await count('choices')).toBe(2);
    expect(await count('outcomes')).toBe(5);
    const { rows } = await sql.query(
      `SELECT position FROM choices ORDER BY position`,
    );
    expect(rows.map((row) => row.position)).toEqual([1, 2]);
  });

  it('stores the texts as the schema normalized them', async () => {
    const created = await addSituation({
      title: '  Awaria  ',
      sourceNote: '  ',
      choices: [
        noRoll({
          requirements: { odklejka: { from: 0, to: 100 }, statusId: null },
        }),
        rolled(),
      ],
    });
    expect(created.title).toBe('Awaria');
    expect(created.sourceNote).toBeNull();
    expect(created.choices[0]?.requirements.odklejka).toBeNull();
    const { rows } = await sql.query(
      `SELECT odklejka_min, odklejka_max FROM choices WHERE no_roll`,
    );
    expect(rows).toEqual([{ odklejka_min: null, odklejka_max: null }]);
  });

  it('lists every situation, hidden ones too, without texts and choices, in the Polish order', async () => {
    for (const title of ['Żaba', 'Zebra', 'Ćma', 'Czapka', 'Ananas']) {
      await addSituation({ title });
    }
    const twin = await addSituation({ title: 'Ananas' });
    await api().delete(`${SITUATIONS}/${twin.id}`);
    const list = await api().get(SITUATIONS);
    expect(list.status).toBe(200);
    const items = itemsOf(list);
    expect(items.map((item) => item.title)).toEqual([
      'Ananas',
      'Ananas',
      'Czapka',
      'Ćma',
      'Zebra',
      'Żaba',
    ]);
    const ananas = items.map((item) => item.id as string).slice(0, 2);
    expect(ananas).toEqual([...ananas].sort());
    expect(items.find((item) => item.id === twin.id)?.hidden).toBe(true);
    expect(Object.keys(items[0] ?? {}).sort()).toEqual(
      [
        'createdAt',
        'enabled',
        'hidden',
        'id',
        'odklejka',
        'priority',
        'requiredStatusId',
        'title',
        'updatedAt',
        'updatedByLogin',
        'weeks',
      ].sort(),
    );
  });

  it('answers 404 for an id that does not exist or is not an id, on every call', async () => {
    for (const id of [MISSING_ID, 'abc']) {
      const url = `${SITUATIONS}/${id}`;
      for (const response of [
        await api().get(url),
        await api().put(url, body()),
        await api().put(`${url}/enabled`, { enabled: true }),
        await api().delete(url),
        await api().post(`${url}/restore`),
      ]) {
        expect(response.status, id).toBe(404);
        expect(errorOf(response), id).toBe('not_found');
      }
    }
  });

  it('refuses a body that is not valid with 400 and the path, and stores nothing', async () => {
    const cases: [Body, string][] = [
      [{ title: '' }, 'title'],
      [{ text: 'Cześć {{ktos}}' }, 'text'],
      [{ choices: [noRoll()] }, 'choices'],
      [{ extra: true }, ''],
    ];
    for (const [over, path] of cases) {
      const response = await api().post(SITUATIONS, body(over));
      expect(response.status).toBe(400);
      expect(errorOf(response)).toBe('validation_failed');
      expect(detailsOf(response)).toEqual([path]);
    }
    expect((await api().post(SITUATIONS, '{"title"')).status).toBe(400);
    expect(await count('situations')).toBe(0);
  });

  it('is what the draw of the game reads, and a situation switched off or hidden is not', async () => {
    const created = await addSituation({ weeks: { from: 1, to: 520 } });
    const asRead = omit(
      created,
      'hidden',
      'createdAt',
      'updatedAt',
      'updatedByLogin',
    );
    expect(await drawable()).toEqual([asRead]);
    const url = `${SITUATIONS}/${created.id}`;
    await api().put(`${url}/enabled`, { enabled: false });
    expect(await drawable()).toEqual([]);
    await api().put(`${url}/enabled`, { enabled: true });
    await api().delete(url);
    expect(await drawable()).toEqual([]);
  });
});

describe('editing a situation: which choice is which', () => {
  it('keeps the choice that comes with its id, and the career log that took it', async () => {
    const created = await addSituation();
    const [first, second] = created.choices;
    const careerId = await logged(created.id, second!.id);
    const saved = await api().put(
      `${SITUATIONS}/${created.id}`,
      bodyOf(created, {
        title: 'Nowy tytuł',
        choices: [
          { ...first, label: 'Pierwszy' },
          { ...second, label: 'Drugi', threshold: 20 },
        ],
      }),
    );
    expect(saved.status).toBe(200);
    const after = situationOf(saved);
    expect(after.title).toBe('Nowy tytuł');
    expect(after.choices.map((choice) => choice.id)).toEqual([
      first!.id,
      second!.id,
    ]);
    expect(after.choices.map((choice) => choice.label)).toEqual([
      'Pierwszy',
      'Drugi',
    ]);
    expect(after.createdAt).toBe(created.createdAt);
    expect(Date.parse(after.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(created.updatedAt),
    );
    const { rows } = await sql.query(
      `SELECT choice_id FROM career_log WHERE career_id = $1`,
      [careerId],
    );
    expect(rows).toEqual([{ choice_id: second!.id }]);
    expect(await count('outcomes')).toBe(5);
  });

  it('adds a choice that has no id, and takes an id in upper case', async () => {
    const created = await addSituation();
    const [first, second] = created.choices;
    const saved = situationOf(
      await api().put(
        `${SITUATIONS}/${created.id}`,
        bodyOf(created, {
          choices: [
            { ...first, id: first!.id.toUpperCase() },
            second,
            rolled({ label: 'Trzeci', threshold: 5 }),
          ],
        }),
      ),
    );
    expect(saved.choices).toHaveLength(3);
    expect(saved.choices.map((choice) => choice.label)).toEqual([
      'Odpuść',
      'Spróbuj',
      'Trzeci',
    ]);
    expect(saved.choices.slice(0, 2).map((choice) => choice.id)).toEqual([
      first!.id,
      second!.id,
    ]);
    expect(saved.choices[2]!.id).not.toBe(first!.id);
    expect(await count('choices')).toBe(3);
  });

  it('removes a choice the body leaves out, and the log keeps its step without the reference', async () => {
    const created = await addSituation({
      choices: [noRoll(), rolled(), rolled({ label: 'Trzeci' })],
    });
    const [first, second, third] = created.choices;
    const careerId = await logged(created.id, third!.id);
    const saved = situationOf(
      await api().put(
        `${SITUATIONS}/${created.id}`,
        bodyOf(created, { choices: [first, second] }),
      ),
    );
    expect(saved.choices.map((choice) => choice.id)).toEqual([
      first!.id,
      second!.id,
    ]);
    expect(await count('choices')).toBe(2);
    expect(await count('outcomes')).toBe(5);
    const { rows } = await sql.query(
      `SELECT choice_id FROM career_log WHERE career_id = $1`,
      [careerId],
    );
    expect(rows).toEqual([{ choice_id: null }]);
  });

  it('puts the kept choices in the new order, also when they swap places', async () => {
    const created = await addSituation({
      choices: [noRoll(), rolled(), rolled({ label: 'Trzeci' })],
    });
    const [first, second, third] = created.choices;
    const saved = situationOf(
      await api().put(
        `${SITUATIONS}/${created.id}`,
        bodyOf(created, { choices: [third, first, second] }),
      ),
    );
    expect(saved.choices.map((choice) => choice.id)).toEqual([
      third!.id,
      first!.id,
      second!.id,
    ]);
    const { rows } = await sql.query(
      `SELECT id, position FROM choices ORDER BY position`,
    );
    expect(rows.map((row) => [row.id, row.position])).toEqual([
      [third!.id, 1],
      [first!.id, 2],
      [second!.id, 3],
    ]);
  });

  it('lets a kept choice change its kind, and change it back', async () => {
    const created = await addSituation();
    const [first, second] = created.choices;
    const careerId = await logged(created.id, second!.id);
    const saved = situationOf(
      await api().put(
        `${SITUATIONS}/${created.id}`,
        bodyOf(created, {
          choices: [
            first,
            noRoll({ id: second!.id, label: 'Teraz bez rzutu' }),
          ],
        }),
      ),
    );
    expect(saved.choices[1]).toMatchObject({ id: second!.id, kind: 'noRoll' });
    const { rows } = await sql.query(
      `SELECT no_roll, situation_type, threshold FROM choices WHERE id = $1`,
      [second!.id],
    );
    expect(rows).toEqual([
      { no_roll: true, situation_type: null, threshold: null },
    ]);
    expect(await count('outcomes', `choice_id = '${second!.id}'`)).toBe(1);
    expect(
      await count('outcomes', `choice_id = '${second!.id}' AND tier IS NULL`),
    ).toBe(1);
    expect(
      await count(
        'career_log',
        `career_id = '${careerId}' AND choice_id IS NOT NULL`,
      ),
    ).toBe(1);

    const back = situationOf(
      await api().put(
        `${SITUATIONS}/${created.id}`,
        bodyOf(saved, { choices: [first, rolled({ id: second!.id })] }),
      ),
    );
    expect(back.choices[1]).toMatchObject({ id: second!.id, kind: 'rolled' });
    expect(await count('outcomes', `choice_id = '${second!.id}'`)).toBe(4);
  });

  it('refuses an id that is not of this situation, and on a new situation any id, with 400', async () => {
    const created = await addSituation();
    const other = await addSituation({ title: 'Inna' });
    const [first] = created.choices;
    const url = `${SITUATIONS}/${created.id}`;
    for (const foreign of [other.choices[0]!.id, MISSING_ID]) {
      const response = await api().put(
        url,
        bodyOf(created, { choices: [first, rolled({ id: foreign })] }),
      );
      expect(response.status).toBe(400);
      expect(detailsOf(response)).toEqual(['choices.1.id']);
    }
    expect(situationOf(await api().get(url))).toEqual(created);

    const post = await api().post(
      SITUATIONS,
      body({ choices: [noRoll({ id: first!.id }), rolled()] }),
    );
    expect(post.status).toBe(400);
    expect(detailsOf(post)).toEqual(['choices.0.id']);
    expect(await count('situations')).toBe(2);
  });

  it('leaves the situation as it was when the save is refused', async () => {
    const created = await addSituation();
    const hidden = await addStatus('Ukryty', true);
    const response = await api().put(
      `${SITUATIONS}/${created.id}`,
      bodyOf(created, { title: 'Zmiana', requiredStatusId: hidden }),
    );
    expect(response.status).toBe(400);
    const read = await api().get(`${SITUATIONS}/${created.id}`);
    expect(situationOf(read)).toEqual(created);
  });

  it('answers 404 for a valid body on a situation that does not exist, and 400 for an invalid one', async () => {
    const url = `${SITUATIONS}/${MISSING_ID}`;
    expect((await api().put(url, body())).status).toBe(404);
    expect((await api().put(url, body({ title: '' }))).status).toBe(400);
  });

  it('ends as one of two saves of the same situation, whole, when they come together', async () => {
    const created = await addSituation({
      choices: [noRoll(), rolled(), rolled({ label: 'Trzeci' })],
    });
    const url = `${SITUATIONS}/${created.id}`;
    const [first, second, third] = created.choices;
    const labelled = (names: string[], order: unknown[]) =>
      bodyOf(created, {
        choices: order.map((choice, index) => ({
          ...(choice as Body),
          label: names[index],
        })),
      });
    const one = labelled(['A1', 'A2', 'A3'], [third, first, second]);
    const two = labelled(['B1', 'B2', 'B3'], [second, third, first]);
    const [a, b] = await Promise.all([
      api().put(url, one),
      api().put(url, two),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const final = situationOf(await api().get(url));
    const labels = final.choices.map((choice) => choice.label);
    expect([
      ['A1', 'A2', 'A3'],
      ['B1', 'B2', 'B3'],
    ]).toContainEqual(labels);
    const { rows } = await sql.query(
      `SELECT position FROM choices WHERE situation_id = $1 ORDER BY position`,
      [created.id],
    );
    expect(rows.map((row) => row.position)).toEqual(
      labels.map((_label, index) => index + 1),
    );
    const outcomes = final.choices.reduce(
      (total, choice) => total + (choice.kind === 'rolled' ? 4 : 1),
      0,
    );
    expect(await count('outcomes')).toBe(outcomes);
  });
});

describe('the statuses of a situation', () => {
  it('takes a status that exists in all three places, whatever the case of its id', async () => {
    const status = await addStatus('Znany');
    const created = await addSituation({
      requiredStatusId: status.toUpperCase(),
      choices: [
        noRoll(),
        rolled({
          requirements: { odklejka: null, statusId: status },
          outcomes: {
            ...(rolled().outcomes as Body),
            success: outcome('Dostajesz status.', [
              { kind: 'grantStatus', statusId: status.toUpperCase() },
            ]),
          },
        }),
      ],
    });
    expect(created.requiredStatusId).toBe(status);
    expect(created.choices[1]).toMatchObject({
      requirements: { statusId: status },
    });
  });

  it('refuses a status that does not exist or is hidden, naming every field', async () => {
    const hidden = await addStatus('Ukryty', true);
    const response = await api().post(
      SITUATIONS,
      body({
        requiredStatusId: hidden,
        choices: [
          noRoll({
            outcome: outcome('Koniec.', [
              { kind: 'subscriptions', amount: -1 },
              { kind: 'grantStatus', statusId: MISSING_ID },
            ]),
          }),
          rolled({
            requirements: { odklejka: null, statusId: hidden },
            outcomes: {
              ...(rolled().outcomes as Body),
              failure: outcome('Nie.', [
                { kind: 'grantStatus', statusId: hidden },
              ]),
            },
          }),
        ],
      }),
    );
    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
    expect(detailsOf(response)).toEqual([
      'requiredStatusId',
      'choices.0.outcome.effects.1.statusId',
      'choices.1.requirements.statusId',
      'choices.1.outcomes.failure.effects.0.statusId',
    ]);
    expect(await count('situations')).toBe(0);
  });

  it('lets a situation keep a status hidden after it named it, also when the reference moves', async () => {
    const status = await addStatus('Znany');
    const created = await addSituation({ requiredStatusId: status });
    await sql.query(`UPDATE statuses SET deleted_at = now() WHERE id = $1`, [
      status,
    ]);
    const url = `${SITUATIONS}/${created.id}`;

    expect((await api().put(url, bodyOf(created))).status).toBe(200);

    // The same status, now asked by a choice instead of by the situation: not a new reference.
    const moved = await api().put(
      url,
      bodyOf(created, {
        requiredStatusId: null,
        choices: [
          noRoll(),
          rolled({ requirements: { odklejka: null, statusId: status } }),
        ],
      }),
    );
    expect(moved.status).toBe(200);

    // A hidden status that the stored situation does not name is a new reference.
    const another = await addStatus('Inny', true);
    const refused = await api().put(
      url,
      bodyOf(situationOf(moved), { requiredStatusId: another }),
    );
    expect(refused.status).toBe(400);
    expect(detailsOf(refused)).toEqual(['requiredStatusId']);
  });

  it('applies the rule to the copy of a situation as to any new one', async () => {
    const status = await addStatus('Znany');
    const created = await addSituation({ requiredStatusId: status });
    await sql.query(`UPDATE statuses SET deleted_at = now() WHERE id = $1`, [
      status,
    ]);
    const copy = {
      ...bodyOf(created),
      choices: created.choices.map((choice) => omit(choice, 'id')),
    };
    const response = await api().post(SITUATIONS, copy);
    expect(response.status).toBe(400);
    expect(detailsOf(response)).toEqual(['requiredStatusId']);
  });
});

describe('switching a situation on or off, hiding and restoring it', () => {
  it('switches on and off, twice in a row, and changes nothing else', async () => {
    const created = await addSituation();
    const url = `${SITUATIONS}/${created.id}`;
    const off = await api().put(`${url}/enabled`, { enabled: false });
    expect(off.status).toBe(200);
    expect(situationOf(off)).toMatchObject({
      ...bodyOf(created, { enabled: false }),
      id: created.id,
    });
    for (const enabled of [false, true, true]) {
      const response = await api().put(`${url}/enabled`, { enabled });
      expect(response.status).toBe(200);
      expect(situationOf(response).enabled).toBe(enabled);
    }
    for (const wrong of [
      {},
      { enabled: 'yes' },
      { enabled: true, title: 'x' },
    ]) {
      expect((await api().put(`${url}/enabled`, wrong)).status).toBe(400);
    }
  });

  it('hides a situation without removing it: it stays in the list and open to every call', async () => {
    const created = await addSituation();
    const url = `${SITUATIONS}/${created.id}`;
    expect((await api().delete(url)).status).toBe(204);
    expect((await api().delete(url)).status).toBe(204);
    expect(await count('situations')).toBe(1);
    expect(await count('choices')).toBe(2);
    expect(situationOf(await api().get(url)).hidden).toBe(true);
    expect(itemsOf(await api().get(SITUATIONS))[0]?.hidden).toBe(true);
    // It can still be edited and switched, and it stays hidden.
    const edited = await api().put(
      url,
      bodyOf(created, { title: 'Poprawiony' }),
    );
    expect(edited.status).toBe(200);
    expect(situationOf(edited)).toMatchObject({
      title: 'Poprawiony',
      hidden: true,
    });
    const off = await api().put(`${url}/enabled`, { enabled: false });
    expect(situationOf(off).hidden).toBe(true);
    expect(await drawable()).toEqual([]);
  });

  it('restores a situation, keeping the switch it had, and answers a restore of a shown one as it is', async () => {
    const created = await addSituation({ enabled: false });
    const url = `${SITUATIONS}/${created.id}`;
    const untouched = await api().post(`${url}/restore`);
    expect(untouched.status).toBe(200);
    expect(situationOf(untouched)).toEqual(created);
    await api().delete(url);
    const restored = await api().post(`${url}/restore`);
    expect(restored.status).toBe(200);
    expect(situationOf(restored)).toMatchObject({
      hidden: false,
      enabled: false,
    });
    expect(situationOf(await api().post(`${url}/restore`)).hidden).toBe(false);
  });
});

describe('who changed a situation', () => {
  const authorOf = async (id: string): Promise<unknown> =>
    situationOf(await api().get(`${SITUATIONS}/${id}`)).updatedByLogin;
  const stored = async (id: string): Promise<string | null> =>
    (
      await sql.query('SELECT updated_by_login FROM situations WHERE id = $1', [
        id,
      ])
    ).rows[0].updated_by_login;
  const changedAt = async (id: string): Promise<number> =>
    (
      await sql.query('SELECT updated_at FROM situations WHERE id = $1', [id])
    ).rows[0].updated_at.getTime();
  const later = () => new Promise((resolve) => setTimeout(resolve, 20));

  it('keeps the login of the admin whose session saved it, in the item, the list and the table', async () => {
    const created = situationOf(await as(owner).post(SITUATIONS, body()));
    expect(created.updatedByLogin).toBe(OWNER);

    const edited = await as(helper).put(
      `${SITUATIONS}/${created.id}`,
      bodyOf(created, { title: 'Poprawiony' }),
    );

    expect(edited.status).toBe(200);
    expect(situationOf(edited).updatedByLogin).toBe(HELPER);
    expect(await authorOf(created.id)).toBe(HELPER);
    expect(await stored(created.id)).toBe(HELPER);
    expect(itemsOf(await api().get(SITUATIONS))[0]).toMatchObject({
      updatedByLogin: HELPER,
    });
  });

  it('is written by switching, hiding and restoring as well', async () => {
    const created = await addSituation();
    const url = `${SITUATIONS}/${created.id}`;

    const off = await as(helper).put(`${url}/enabled`, { enabled: false });
    expect(situationOf(off).updatedByLogin).toBe(HELPER);

    // It writes the row also with the value it had, and the author and the time move together.
    const written = await changedAt(created.id);
    await later();
    await as(owner).put(`${url}/enabled`, { enabled: false });
    expect(await stored(created.id)).toBe(OWNER);
    expect(await changedAt(created.id)).toBeGreaterThan(written);
    await as(helper).put(`${url}/enabled`, { enabled: false });

    expect((await as(owner).delete(url)).status).toBe(204);
    expect(await stored(created.id)).toBe(OWNER);

    const restored = await as(helper).post(`${url}/restore`);
    expect(situationOf(restored).updatedByLogin).toBe(HELPER);
    expect(await stored(created.id)).toBe(HELPER);
  });

  it('is not changed by a call that changes nothing: a second hide, a restore of a shown one', async () => {
    const created = await addSituation();
    const url = `${SITUATIONS}/${created.id}`;

    // Another admin restores a situation that is shown: nothing changes, neither author nor time.
    const shownAt = await changedAt(created.id);
    await later();
    const untouched = await as(helper).post(`${url}/restore`);
    expect(untouched.status).toBe(200);
    expect(await stored(created.id)).toBe(OWNER);
    expect(await changedAt(created.id)).toBe(shownAt);

    await as(owner).delete(url);
    const hiddenAt = await changedAt(created.id);
    await later();
    await as(helper).delete(url);

    expect(await stored(created.id)).toBe(OWNER);
    expect(await changedAt(created.id)).toBe(hiddenAt);
  });

  it('is not changed by a save that is refused', async () => {
    const created = await addSituation();
    const url = `${SITUATIONS}/${created.id}`;
    const foreignChoice = { ...(created.choices[0] as object), id: MISSING_ID };

    const refused = [
      await as(helper).put(url, bodyOf(created, { title: '' })),
      await as(helper).put(
        url,
        bodyOf(created, { choices: [foreignChoice, created.choices[1]] }),
      ),
      await as(helper).put(`${url}/enabled`, { enabled: 'yes' }),
    ];

    expect(refused.map((response) => response.status)).toEqual([400, 400, 400]);
    expect(await stored(created.id)).toBe(OWNER);
  });

  it('is never taken from the body', async () => {
    const created = await addSituation();
    const url = `${SITUATIONS}/${created.id}`;

    const posted = await api().post(
      SITUATIONS,
      body({ updatedByLogin: 'somebody else' }),
    );
    const put = await api().put(
      url,
      bodyOf(created, { updatedByLogin: 'somebody else' }),
    );
    const switched = await api().put(`${url}/enabled`, {
      enabled: false,
      updatedByLogin: 'somebody else',
    });

    expect([posted.status, put.status, switched.status]).toEqual([
      400, 400, 400,
    ]);
    expect(await count('situations')).toBe(1);
    expect(await stored(created.id)).toBe(OWNER);
  });

  it('is empty for a situation from before it was kept, and the draw does not carry it', async () => {
    const { rows } = await sql.query(
      `INSERT INTO situations (internal_title, text) VALUES ('Stara', 'Tekst.') RETURNING id`,
    );
    const id = rows[0].id as string;

    expect(await authorOf(id)).toBeNull();
    expect(itemsOf(await api().get(SITUATIONS))[0]).toMatchObject({
      updatedByLogin: null,
    });
    const created = await addSituation();
    for (const situation of await drawable()) {
      expect(situation).not.toHaveProperty('updatedByLogin');
    }
    expect(created.updatedByLogin).toBe(OWNER);
  });
});

describe('the size of a body', () => {
  /** A situation at every limit, in four-byte characters: about the biggest a valid one gets. */
  function biggest(): Body {
    const text = (length: number) =>
      String.fromCodePoint(0x1f600).repeat(length);
    const effects = Array.from({ length: 10 }, () => ({
      kind: 'money',
      amount: 5,
    }));
    const heavy = () => outcome(text(300), effects);
    return body({
      title: text(100),
      text: text(500),
      sourceNote: text(500),
      choices: [
        noRoll({
          label: text(100),
          outcome: outcome(text(300), [
            ...effects.slice(1),
            { kind: 'money', amount: -5 },
          ]),
        }),
        ...[1, 2].map(() =>
          rolled({
            label: text(100),
            outcomes: {
              criticalFailure: heavy(),
              failure: heavy(),
              success: heavy(),
              criticalSuccess: heavy(),
            },
          }),
        ),
      ],
    });
  }

  it('takes a situation of 20 kB here, and a body of that size elsewhere is still 413', async () => {
    const big = biggest();
    expect(Buffer.byteLength(JSON.stringify(big))).toBeGreaterThan(16 * 1024);
    const created = await api().post(SITUATIONS, big);
    expect(created.status).toBe(201);
    const url = `${SITUATIONS}/${situationOf(created).id}`;
    expect((await api().put(url, big)).status).toBe(200);

    const elsewhere = await api().post(SPONSORS, {
      name: 'Za duży',
      description: 'a'.repeat(20_000),
      odklejka: { from: 0, to: 100 },
      effects: [],
    });
    expect(elsewhere.status).toBe(413);
    expect(errorOf(elsewhere)).toBe('payload_too_large');
  });

  it('uses the 64 kB limit for enabling a situation as well', async () => {
    const situation = await addSituation({ enabled: false });
    const url = `${SITUATIONS}/${situation.id}`;
    const json = JSON.stringify({ enabled: true });
    const atLimit = json.padEnd(64 * 1024);
    const putEnabled = (payload: string) =>
      send(app, {
        method: 'PUT',
        url: `${url}/enabled`,
        headers: { cookie: owner, 'content-type': 'application/json' },
        payload,
        remoteAddress: nextAddress(),
      });

    const tooBig = await putEnabled(atLimit + ' ');
    expect(tooBig.status).toBe(413);
    expect(errorOf(tooBig)).toBe('payload_too_large');
    expect(situationOf(await api().get(url)).enabled).toBe(false);

    const enabled = await putEnabled(atLimit);
    expect(enabled.status).toBe(200);
    expect(situationOf(enabled).enabled).toBe(true);
    expect(enabled.headers['cache-control']).toBe('no-store');
  });

  it('refuses a body over 64 kB with 413', async () => {
    const response = await api().post(
      SITUATIONS,
      body({ text: 'a'.repeat(70_000) }),
    );
    expect(response.status).toBe(413);
    expect(errorOf(response)).toBe('payload_too_large');
    expect(await count('situations')).toBe(0);
  });
});

// GET /api/admin/situation-editor (docs/21, "The editor's settings"): the threshold presets for
// the editor, to both roles.
describe('GET /api/admin/situation-editor', () => {
  const EDITOR = '/api/admin/situation-editor';
  const SEEDED_PRESETS = [
    { id: 'easy', name: 'Łatwy', threshold: 8 },
    { id: 'medium', name: 'Średni', threshold: 12 },
    { id: 'hard', name: 'Trudny', threshold: 16 },
    { id: 'very_hard', name: 'Bardzo trudny', threshold: 19 },
  ];
  const OTHER = '/api/admin/settings/other';

  async function setPresets(presets: object[]): Promise<Sent> {
    const current = (await as(owner).get(OTHER)).body as {
      settings: object;
    };
    return as(owner).put(OTHER, {
      ...current.settings,
      thresholdPresets: presets,
    });
  }

  afterEach(async () => {
    await setPresets(SEEDED_PRESETS);
  });

  it('gives an admin and the superadmin the presets in the order they were saved, unmasked, with no-store', async () => {
    for (const cookie of [helper, owner]) {
      const response = await as(cookie).get(EDITOR);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ thresholdPresets: SEEDED_PRESETS });
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });

  it('shows a change the superadmin saves in the next call, in the order saved, and [] when there are none', async () => {
    const reordered = [
      { id: 'b', name: 'Drugi', threshold: 20 },
      { id: 'a', name: 'Pierwszy', threshold: 5 },
    ];
    expect((await setPresets(reordered)).status).toBe(200);
    expect((await as(helper).get(EDITOR)).body).toEqual({
      thresholdPresets: reordered,
    });

    expect((await setPresets([])).status).toBe(200);
    const none = await as(helper).get(EDITOR);
    expect(none.status).toBe(200);
    expect(none.body).toEqual({ thresholdPresets: [] });
  });

  it('is not part of the game config: GET /api/config has no thresholdPresets', async () => {
    const response = await call('GET', '/api/config');

    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty('thresholdPresets');
  });

  it('refuses a call without a session with 401 and no-store', async () => {
    const response = await call('GET', EDITOR);

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('unauthorized');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('refuses a session that still has the first password with 403 password_change_required', async () => {
    const first = cookieOf(await login(HELPER, HELPER_PASSWORD));
    await sql.query(
      `UPDATE admins SET must_change_password = true WHERE login = $1`,
      [HELPER],
    );

    const response = await as(first).get(EDITOR);
    await sql.query(
      `UPDATE admins SET must_change_password = false WHERE login = $1`,
      [HELPER],
    );

    expect(response.status).toBe(403);
    expect(errorOf(response)).toBe('password_change_required');
  });

  it('is a read: it does not check the origin', async () => {
    const foreign = await call('GET', EDITOR, {
      cookie: helper,
      origin: 'https://evil.example.test',
    });

    expect(foreign.status).toBe(200);
  });
});

// GET /api/admin/situation-editor/chances and POST .../averages (docs/21, "Chances and
// averages"): numbers for the editor, counted with the rules, storing nothing.
describe('the numbers of the situation editor', () => {
  const CHANCES = '/api/admin/situation-editor/chances';
  const AVERAGES = '/api/admin/situation-editor/averages';

  const draft = (change: object = {}) => ({
    cost: 100,
    threshold: 12,
    subscriptions: 100,
    outcomes: {
      criticalFailure: {
        effects: [
          { kind: 'subscriptionsPercent', percent: -10, minimum: 15 },
          { kind: 'money', amount: -300 },
        ],
      },
      failure: { effects: [{ kind: 'subscriptions', amount: -20 }] },
      success: {
        effects: [
          { kind: 'subscriptionsPercent', percent: 14, minimum: 20 },
          { kind: 'weeklyPayment', amount: 50, weeks: 4 },
        ],
      },
      criticalSuccess: {
        effects: [
          { kind: 'subscriptions', amount: 60 },
          { kind: 'money', amount: 500 },
        ],
      },
    },
    ...change,
  });

  const detailsOf = (response: Sent): { path: string }[] =>
    (response.body as { details: { path: string }[] }).details;

  describe('GET chances', () => {
    it('gives both roles one row per level of the current version, 30 thresholds each, with no-store', async () => {
      for (const cookie of [helper, owner]) {
        const response = await as(cookie).get(CHANCES);
        const body = response.body as {
          settingsVersion: number;
          levels: { level: number; modifier: number; chancePercent: number[] }[];
        };

        expect(response.status).toBe(200);
        expect(response.headers['cache-control']).toBe('no-store');
        expect(body.levels.map((row) => row.level)).toEqual([1, 2, 3, 4, 5]);
        expect(body.levels.map((row) => row.modifier)).toEqual([0, 1, 2, 3, 4]);
        expect(body.levels.every((row) => row.chancePercent.length === 30)).toBe(
          true,
        );
        // 45% at threshold 12 with +0, 65% with +4 (docs/03-stats-and-dice.md).
        expect(body.levels[0]!.chancePercent[11]).toBe(45);
        expect(body.levels[4]!.chancePercent[11]).toBe(65);
      }
    });

    it('has a row for each level of a new version, with the numbers of that version', async () => {
      const before = (await as(owner).get(CHANCES)).body as {
        settingsVersion: number;
      };
      const current = (await as(owner).get('/api/admin/settings/gameplay'))
        .body as { version: number; settings: { equipment: object } };
      const save = (equipment: object) =>
        as(owner).post('/api/admin/settings/gameplay', {
          basedOnVersion: current.version,
          settings: { ...current.settings, equipment },
        });
      try {
        const saved = await save({
          maxLevel: 3,
          upgradePrices: [500, 1500],
          rollModifiers: [0, 2, 5],
        });
        expect(saved.status).toBe(201);

        const after = (await as(helper).get(CHANCES)).body as {
          settingsVersion: number;
          levels: { level: number; modifier: number }[];
        };
        expect(after.settingsVersion).toBeGreaterThan(before.settingsVersion);
        expect(after.levels.map((row) => [row.level, row.modifier])).toEqual([
          [1, 0],
          [2, 2],
          [3, 5],
        ]);
        const averages = await as(helper).post(AVERAGES, draft());
        expect(
          (averages.body as { levels: { level: number }[] }).levels.map(
            (row) => row.level,
          ),
        ).toEqual([1, 2, 3]);
      } finally {
        // The settings the other tests of this file expect.
        const latest = (await as(owner).get('/api/admin/settings/gameplay'))
          .body as { version: number };
        await as(owner).post('/api/admin/settings/gameplay', {
          basedOnVersion: latest.version,
          settings: current.settings,
        });
      }
    });

    it('refuses a call without a session with 401', async () => {
      const response = await call('GET', CHANCES);

      expect(response.status).toBe(401);
      expect(errorOf(response)).toBe('unauthorized');
    });
  });

  describe('POST averages', () => {
    it('gives both roles the averages of a draft at every level, as counted by hand, with no-store', async () => {
      for (const cookie of [helper, owner]) {
        const response = await as(cookie).post(AVERAGES, draft());
        const body = response.body as {
          settingsVersion: number;
          levels: object[];
        };

        expect(response.status).toBe(200);
        expect(response.headers['cache-control']).toBe('no-store');
        expect(typeof body.settingsVersion).toBe('number');
        // The sum over the 20 faces divided by 20: subscriptions -15, -20, +20, +60 and money
        // -400, -100, +100, +400 by tier (the cost of 100 and the 4 payments of 50 included).
        expect(body.levels).toEqual([
          { level: 1, subscriptions: 0.25, money: -10 },
          { level: 2, subscriptions: 2.25, money: 0 },
          { level: 3, subscriptions: 4.25, money: 10 },
          { level: 4, subscriptions: 6.25, money: 20 },
          { level: 5, subscriptions: 8.25, money: 30 },
        ]);
      }
    });

    it('stores nothing and does not need the status of a grantStatus to exist', async () => {
      const before = await count('situations');
      const response = await api().post(
        AVERAGES,
        draft({
          outcomes: {
            ...draft().outcomes,
            success: {
              effects: [{ kind: 'grantStatus', statusId: MISSING_ID }],
            },
          },
        }),
      );

      expect(response.status).toBe(200);
      expect(await count('situations')).toBe(before);
    });

    it('refuses a draft that breaks a rule of a field with 400 and the path without the choice prefix', async () => {
      const cases: [string, object, string][] = [
        [
          'an effect with amount 0',
          {
            outcomes: {
              ...draft().outcomes,
              failure: { effects: [{ kind: 'money', amount: 0 }] },
            },
          },
          'outcomes.failure.effects.0.amount',
        ],
        ['a threshold of 0', { threshold: 0 }, 'threshold'],
        ['a threshold of 31', { threshold: 31 }, 'threshold'],
        ['a negative cost', { cost: -1 }, 'cost'],
        ['a cost above the limit', { cost: 1_000_001 }, 'cost'],
        ['negative subscriptions', { subscriptions: -1 }, 'subscriptions'],
        [
          'subscriptions above the maximum',
          { subscriptions: 10_000_001 },
          'subscriptions',
        ],
        ['fractional subscriptions', { subscriptions: 1.5 }, 'subscriptions'],
      ];
      for (const [name, change, path] of cases) {
        const response = await api().post(AVERAGES, draft(change));
        expect(response.status, name).toBe(400);
        expect(errorOf(response), name).toBe('validation_failed');
        expect(detailsOf(response).map((issue) => issue.path), name).toContain(
          path,
        );
      }
    });

    it('refuses a body without a tier, with a key it does not know, or without subscriptions with 400', async () => {
      const withoutFailure: Record<string, unknown> = { ...draft().outcomes };
      delete withoutFailure.failure;
      const withoutSubscriptions: Record<string, unknown> = { ...draft() };
      delete withoutSubscriptions.subscriptions;
      const bodies: [string, object][] = [
        ['a missing tier', draft({ outcomes: withoutFailure })],
        ['an extra key', { ...draft(), kind: 'rolled' }],
        ['missing subscriptions', withoutSubscriptions],
      ];
      for (const [name, body] of bodies) {
        const response = await api().post(AVERAGES, body);
        expect(response.status, name).toBe(400);
        expect(errorOf(response), name).toBe('validation_failed');
      }
    });

    it('refuses a call without a session with 401, and a foreign origin with 403', async () => {
      const anonymous = await call('POST', AVERAGES, { body: draft() });
      expect(anonymous.status).toBe(401);

      const foreign = await call('POST', AVERAGES, {
        cookie: helper,
        body: draft(),
        origin: 'https://evil.example.test',
      });
      expect(foreign.status).toBe(403);
      expect(errorOf(foreign)).toBe('forbidden');
    });
  });
});
