import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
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

// The content API of docs/16-admin-content.md, through the whole app on a database of its own
// (it commits admins and sessions, which the other DB tests must never see).

const SESSION_SECRET = 'a-session-secret-of-at-least-32-characters';
const OWNER = 'owner';
const FIRST_PASSWORD = 'the first password of the owner';
const NEW_PASSWORD = 'the new password of the owner';
const HELPER = 'helper';
const HELPER_PASSWORD = 'the password of the helper';
const GAME_ORIGIN = 'https://game.example.test';

const PHRASES = '/api/admin/nickname-phrases';
const CHAT = '/api/admin/chat-messages';
const WORDS = '/api/admin/masked-words';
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
  await sql.query('DELETE FROM nickname_phrases');
  await sql.query('DELETE FROM chat_messages');
  await sql.query('DELETE FROM masked_words');
  await sql.query(
    `UPDATE other_settings SET value = '20'::jsonb WHERE key = 'nicknameMaxLength'`,
  );
});

afterEach(async () => {
  await sql.query(
    `UPDATE other_settings SET value = '20'::jsonb WHERE key = 'nicknameMaxLength'`,
  );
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
  post: (url: string, body: object | string) =>
    call('POST', url, { cookie, body }),
  put: (url: string, body: object | string) =>
    call('PUT', url, { cookie, body }),
  delete: (url: string) => call('DELETE', url, { cookie }),
});

const errorOf = (response: Sent): unknown =>
  (response.body as { error?: unknown }).error;
const detailsOf = (response: Sent): string[] =>
  ((response.body as { details?: { path: string }[] }).details ?? []).map(
    (detail) => detail.path,
  );
const idOf = (response: Sent): string => (response.body as { id: string }).id;
const itemsOf = (response: Sent): Record<string, unknown>[] =>
  (response.body as { items: Record<string, unknown>[] }).items;

async function addPhrase(text: string, kind: 'beginning' | 'ending') {
  const created = await as(owner).post(PHRASES, { text, kind });
  expect(created.status).toBe(201);
  return idOf(created);
}

describe('who may call the content API', () => {
  const collections = [PHRASES, CHAT, WORDS];

  it('refuses a call without a session with 401', async () => {
    for (const path of collections) {
      for (const response of [
        await call('GET', path),
        await call('POST', path, { body: {} }),
        await call('PUT', `${path}/${MISSING_ID}`, { body: {} }),
        await call('DELETE', `${path}/${MISSING_ID}`),
      ]) {
        expect(response.status).toBe(401);
        expect(errorOf(response)).toBe('unauthorized');
      }
    }
  });

  it('refuses a session that still has the first password with 403 password_change_required', async () => {
    const first = cookieOf(await login(OWNER, NEW_PASSWORD).then((r) => r));
    await sql.query(
      `UPDATE admins SET must_change_password = true WHERE login = $1`,
      [OWNER],
    );
    for (const path of collections) {
      const response = await as(first).get(path);
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('password_change_required');
    }
    await sql.query(
      `UPDATE admins SET must_change_password = false WHERE login = $1`,
      [OWNER],
    );
  });

  it('refuses a change from a foreign origin with 403 forbidden, the game included', async () => {
    const response = await call('POST', PHRASES, {
      cookie: owner,
      origin: GAME_ORIGIN,
      body: { text: 'Szalony', kind: 'beginning' },
    });
    expect(response.status).toBe(403);
    expect(errorOf(response)).toBe('forbidden');
    expect((await as(owner).get(PHRASES)).body).toEqual({ items: [] });
  });

  it('serves the admin as well as the superadmin', async () => {
    for (const cookie of [owner, helper]) {
      expect((await as(cookie).get(PHRASES)).status).toBe(200);
      expect((await as(cookie).get(CHAT)).status).toBe(200);
      expect((await as(cookie).get(WORDS)).status).toBe(200);
    }
    const created = await as(helper).post(WORDS, { word: 'dzik', stem: false });
    expect(created.status).toBe(201);
  });

  it('keeps every answer out of the caches', async () => {
    const list = await as(owner).get(PHRASES);
    expect(list.headers['cache-control']).toBe('no-store');
    const refused = await as(owner).get(`${PHRASES}/${MISSING_ID}`);
    expect(refused.headers['cache-control']).toBe('no-store');
    // The refusals of the guard too: it comes after the header.
    const unauthorized = await call('GET', PHRASES);
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers['cache-control']).toBe('no-store');
    const foreign = await call('POST', CHAT, {
      cookie: owner,
      origin: GAME_ORIGIN,
      body: {},
    });
    expect(foreign.status).toBe(403);
    expect(foreign.headers['cache-control']).toBe('no-store');
  });
});

describe('nickname phrases', () => {
  it('adds, reads, edits and removes a phrase', async () => {
    const api = as(owner);
    await addPhrase('Wąsaty', 'beginning');
    const created = await api.post(PHRASES, { text: 'Dzik', kind: 'ending' });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      id: idOf(created),
      text: 'Dzik',
      kind: 'ending',
      maskedWords: [],
    });
    const id = idOf(created);

    expect((await api.get(`${PHRASES}/${id}`)).body).toEqual(created.body);

    // A second ending, so that the first can be edited and removed.
    await addPhrase('Kabanos', 'ending');
    const edited = await api.put(`${PHRASES}/${id}`, {
      text: 'Dziczek',
      kind: 'ending',
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ id, text: 'Dziczek' });

    expect((await api.delete(`${PHRASES}/${id}`)).status).toBe(204);
    expect((await api.get(`${PHRASES}/${id}`)).status).toBe(404);
    expect((await api.delete(`${PHRASES}/${id}`)).status).toBe(404);
  });

  it('lists the phrases in the Polish alphabet', async () => {
    await addPhrase('Żaba', 'beginning');
    await addPhrase('Zebra', 'beginning');
    await addPhrase('Ćma', 'beginning');
    await addPhrase('Cyk', 'ending');
    const list = await as(owner).get(PHRASES);
    expect(itemsOf(list).map((item) => item.text)).toEqual([
      'Cyk',
      'Ćma',
      'Zebra',
      'Żaba',
    ]);
  });

  it('answers an unknown id, or a value that is no id, with 404', async () => {
    for (const id of [MISSING_ID, 'abc', '1']) {
      expect((await as(owner).get(`${PHRASES}/${id}`)).status).toBe(404);
      expect(
        (
          await as(owner).put(`${PHRASES}/${id}`, {
            text: 'Dzik',
            kind: 'ending',
          })
        ).status,
      ).toBe(404);
    }
    expect(errorOf(await as(owner).get(`${PHRASES}/abc`))).toBe('not_found');
  });

  it('trims the text and turns it into NFC', async () => {
    const created = await as(owner).post(PHRASES, {
      text: '  Wąsaty ',
      kind: 'beginning',
    });
    expect(created.status).toBe(201);
    expect((created.body as { text: string }).text).toBe('Wąsaty');
  });

  it('refuses a text that is not letters and digits, with the path of the field', async () => {
    for (const text of [
      'Dwa słowa',
      'Pod_kreska',
      '{{gracz}}',
      'Kro.pka',
      '',
      '   ',
      '\n',
    ]) {
      const response = await as(owner).post(PHRASES, {
        text,
        kind: 'beginning',
      });
      expect(response.status, text).toBe(400);
      expect(errorOf(response)).toBe('validation_failed');
      expect(detailsOf(response)).toContain('text');
    }
    expect(itemsOf(await as(owner).get(PHRASES))).toHaveLength(0);
  });

  it('refuses a body with an unknown field, a missing field or a wrong kind', async () => {
    const api = as(owner);
    for (const body of [
      { text: 'Dzik', kind: 'ending', extra: 1 },
      { text: 'Dzik' },
      { kind: 'ending' },
      { text: 'Dzik', kind: 'middle' },
      { text: 5, kind: 'ending' },
      [],
    ]) {
      expect((await api.post(PHRASES, body)).status, JSON.stringify(body)).toBe(
        400,
      );
    }
    expect((await api.post(PHRASES, '{"text":')).status).toBe(400);
  });

  it('allows a phrase up to the longest nickname minus two, a setting', async () => {
    const api = as(owner);
    expect(
      (await api.post(PHRASES, { text: 'a'.repeat(19), kind: 'beginning' }))
        .status,
    ).toBe(400);
    expect(
      (await api.post(PHRASES, { text: 'a'.repeat(18), kind: 'beginning' }))
        .status,
    ).toBe(201);
    await sql.query(
      `UPDATE other_settings SET value = '12'::jsonb WHERE key = 'nicknameMaxLength'`,
    );
    const tooLong = await api.post(PHRASES, {
      text: 'b'.repeat(11),
      kind: 'beginning',
    });
    expect(tooLong.status).toBe(400);
    expect(detailsOf(tooLong)).toEqual(['text']);
    expect(
      (await api.post(PHRASES, { text: 'b'.repeat(10), kind: 'beginning' }))
        .status,
    ).toBe(201);
  });

  it('takes a phrase of any length the nickname setting allows', async () => {
    await sql.query(
      `UPDATE other_settings SET value = '100'::jsonb WHERE key = 'nicknameMaxLength'`,
    );
    const api = as(owner);
    expect(
      (await api.post(PHRASES, { text: 'a'.repeat(98), kind: 'beginning' }))
        .status,
    ).toBe(201);
    expect(
      (await api.post(PHRASES, { text: 'b'.repeat(99), kind: 'beginning' }))
        .status,
    ).toBe(400);
    await sql.query(
      `UPDATE other_settings SET value = '500'::jsonb WHERE key = 'nicknameMaxLength'`,
    );
    expect(
      (await api.post(PHRASES, { text: 'c'.repeat(498), kind: 'ending' }))
        .status,
    ).toBe(201);
  });

  it('counts the length in code points', async () => {
    await sql.query(
      `UPDATE other_settings SET value = '8'::jsonb WHERE key = 'nicknameMaxLength'`,
    );
    // Six letters of two UTF-16 units each would be twelve units; they are six characters.
    const response = await as(owner).post(PHRASES, {
      text: '\u{1D400}\u{1D401}\u{1D402}\u{1D403}\u{1D404}\u{1D405}',
      kind: 'beginning',
    });
    expect(response.status).toBe(201);
  });

  it('refuses a phrase that is there already, whatever the case, in the same kind only', async () => {
    const api = as(owner);
    await addPhrase('Dzik', 'ending');
    for (const text of ['Dzik', 'dzik', 'DZIK']) {
      const response = await api.post(PHRASES, { text, kind: 'ending' });
      expect(response.status, text).toBe(409);
      expect(errorOf(response)).toBe('conflict');
    }
    expect(
      (await api.post(PHRASES, { text: 'dzik', kind: 'beginning' })).status,
    ).toBe(201);
    expect(
      (await api.post(PHRASES, { text: 'Ćma', kind: 'ending' })).status,
    ).toBe(201);
    expect(
      (await api.post(PHRASES, { text: 'ćMA', kind: 'ending' })).status,
    ).toBe(409);
  });

  it('refuses an edit to the text of another phrase, and takes its own text again', async () => {
    const api = as(owner);
    const own = await addPhrase('Dzik', 'ending');
    await addPhrase('Kabanos', 'ending');
    const taken = await api.put(`${PHRASES}/${own}`, {
      text: 'kabanos',
      kind: 'ending',
    });
    expect(taken.status).toBe(409);
    const same = await api.put(`${PHRASES}/${own}`, {
      text: 'DZIK',
      kind: 'ending',
    });
    expect(same.status).toBe(200);
    expect((same.body as { text: string }).text).toBe('DZIK');
  });

  it('keeps one beginning and one ending: the last of a kind cannot be removed', async () => {
    const api = as(owner);
    const beginning = await addPhrase('Szalony', 'beginning');
    const ending = await addPhrase('Kabanos', 'ending');
    for (const id of [beginning, ending]) {
      const response = await api.delete(`${PHRASES}/${id}`);
      expect(response.status).toBe(409);
      expect(errorOf(response)).toBe('conflict');
    }
    expect(itemsOf(await api.get(PHRASES))).toHaveLength(2);

    const second = await addPhrase('Wąsaty', 'beginning');
    expect((await api.delete(`${PHRASES}/${second}`)).status).toBe(204);
    expect((await api.delete(`${PHRASES}/${beginning}`)).status).toBe(409);
  });

  it('keeps one of each kind when an edit changes the kind of the last phrase of its kind', async () => {
    const api = as(owner);
    const beginning = await addPhrase('Szalony', 'beginning');
    await addPhrase('Kabanos', 'ending');
    const refused = await api.put(`${PHRASES}/${beginning}`, {
      text: 'Szalony',
      kind: 'ending',
    });
    expect(refused.status).toBe(409);
    expect((await api.get(`${PHRASES}/${beginning}`)).body).toMatchObject({
      kind: 'beginning',
    });

    await addPhrase('Wąsaty', 'beginning');
    const moved = await api.put(`${PHRASES}/${beginning}`, {
      text: 'Szalony',
      kind: 'ending',
    });
    expect(moved.status).toBe(200);
    // The text of an edit that keeps the kind is no change of the count.
    const renamed = await api.put(`${PHRASES}/${beginning}`, {
      text: 'Szalonyy',
      kind: 'ending',
    });
    expect(renamed.status).toBe(200);
  });

  it('keeps one beginning when all of them are removed at once', async () => {
    const api = as(owner);
    const ids: string[] = [];
    for (const text of ['Szalony', 'Wąsaty', 'Dziki', 'Pijany', 'Zły']) {
      ids.push(await addPhrase(text, 'beginning'));
    }
    await addPhrase('Kabanos', 'ending');
    const results = await Promise.all(
      ids.map((id) => api.delete(`${PHRASES}/${id}`)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([
      204, 204, 204, 204, 409,
    ]);
    expect(
      itemsOf(await api.get(PHRASES)).filter(
        (item) => item.kind === 'beginning',
      ),
    ).toHaveLength(1);
  });

  it('warns of the masked words a phrase holds, in the list and after every write', async () => {
    const api = as(owner);
    await api.post(WORDS, { word: 'kabanos', stem: false });
    await api.post(WORDS, { word: 'dzik', stem: true });
    const created = await api.post(PHRASES, {
      text: 'SuperKabanos',
      kind: 'ending',
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ maskedWords: ['kabanos'] });

    const both = await api.post(PHRASES, {
      text: 'DzikiKabanos',
      kind: 'ending',
    });
    expect((both.body as { maskedWords: string[] }).maskedWords).toEqual([
      'dzik',
      'kabanos',
    ]);

    const list = await api.get(PHRASES);
    const byText = Object.fromEntries(
      itemsOf(list).map((item) => [item.text, item.maskedWords]),
    );
    expect(byText).toEqual({
      SuperKabanos: ['kabanos'],
      DzikiKabanos: ['dzik', 'kabanos'],
    });

    // The warning follows the list of words.
    const words = itemsOf(await api.get(WORDS));
    const dzik = words.find((word) => word.word === 'dzik');
    await api.delete(`${WORDS}/${String(dzik?.id)}`);
    expect((await api.get(`${PHRASES}/${idOf(both)}`)).body).toMatchObject({
      maskedWords: ['kabanos'],
    });
    // A phrase that holds a masked word is saved all the same.
    expect((await api.get(`${PHRASES}/${idOf(created)}`)).status).toBe(200);
  });
});

describe('chat messages', () => {
  const message = {
    text: 'Siema {{gracz}}, dawaj!',
    odklejka: { from: 10, to: 60 },
    moment: 'any',
  };

  it('adds, reads, edits and removes a message', async () => {
    const api = as(owner);
    const created = await api.post(CHAT, message);
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: idOf(created), ...message });
    const id = idOf(created);

    expect((await api.get(`${CHAT}/${id}`)).body).toEqual(created.body);
    expect(itemsOf(await api.get(CHAT))).toHaveLength(1);

    const edited = await api.put(`${CHAT}/${id}`, {
      text: 'Ale lipa',
      odklejka: { from: 0, to: 100 },
      moment: 'critical',
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toEqual({
      id,
      text: 'Ale lipa',
      odklejka: { from: 0, to: 100 },
      moment: 'critical',
    });

    expect((await api.delete(`${CHAT}/${id}`)).status).toBe(204);
    expect((await api.get(`${CHAT}/${id}`)).status).toBe(404);
    expect((await api.delete(`${CHAT}/${id}`)).status).toBe(404);
    expect((await api.put(`${CHAT}/${id}`, message)).status).toBe(404);
  });

  it('takes the player placeholder only', async () => {
    const api = as(owner);
    for (const text of [
      'Hej {{nazwa}}',
      'Hej {{gracz:a|b}}',
      'Hej {{gracz',
      'Hej }}',
      'Hej {{nic}}',
    ]) {
      const response = await api.post(CHAT, { ...message, text });
      expect(response.status, text).toBe(400);
      expect(detailsOf(response)).toEqual(['text']);
    }
    expect(
      (await api.post(CHAT, { ...message, text: 'Hej {{gracz}} i {{gracz}}' }))
        .status,
    ).toBe(201);
    expect(
      (await api.post(CHAT, { ...message, text: 'Klamra { sama' })).status,
    ).toBe(201);
  });

  it('checks the text, the range and the moment', async () => {
    const api = as(owner);
    const cases: [object, string][] = [
      [{ ...message, text: '' }, 'text'],
      [{ ...message, text: 'a'.repeat(201) }, 'text'],
      [{ ...message, text: 'dwie\nlinie' }, 'text'],
      [{ ...message, odklejka: { from: 60, to: 10 } }, 'odklejka.to'],
      [{ ...message, odklejka: { from: -1, to: 10 } }, 'odklejka.from'],
      [{ ...message, odklejka: { from: 0, to: 101 } }, 'odklejka.to'],
      [{ ...message, odklejka: { from: 1.5, to: 10 } }, 'odklejka.from'],
      [{ ...message, odklejka: { from: 0 } }, 'odklejka.to'],
      [{ ...message, moment: 'sometimes' }, 'moment'],
      [{ ...message, extra: true }, ''],
    ];
    for (const [body, path] of cases) {
      const response = await api.post(CHAT, body);
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(detailsOf(response)).toContain(path);
    }
    expect(
      (await api.post(CHAT, { ...message, text: 'a'.repeat(200) })).status,
    ).toBe(201);
    expect(
      (await api.post(CHAT, { ...message, odklejka: { from: 40, to: 40 } }))
        .status,
    ).toBe(201);
    expect(itemsOf(await api.get(CHAT))).toHaveLength(2);
  });

  it('sorts the list in the Polish alphabet', async () => {
    const api = as(owner);
    for (const text of ['Żaba', 'Ćma', 'Cyk']) {
      await api.post(CHAT, { ...message, text });
    }
    expect(itemsOf(await api.get(CHAT)).map((item) => item.text)).toEqual([
      'Cyk',
      'Ćma',
      'Żaba',
    ]);
  });
});

describe('masked words', () => {
  it('adds, reads, edits and removes a word, kept in lower case', async () => {
    const api = as(owner);
    const created = await api.post(WORDS, { word: '  Kabanos ', stem: false });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      id: idOf(created),
      word: 'kabanos',
      stem: false,
    });
    const id = idOf(created);

    expect((await api.get(`${WORDS}/${id}`)).body).toEqual(created.body);

    const edited = await api.put(`${WORDS}/${id}`, {
      word: 'DZIK',
      stem: true,
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toEqual({ id, word: 'dzik', stem: true });

    expect((await api.delete(`${WORDS}/${id}`)).status).toBe(204);
    expect((await api.get(`${WORDS}/${id}`)).status).toBe(404);
    expect((await api.delete(`${WORDS}/${id}`)).status).toBe(404);
    expect(
      (await api.put(`${WORDS}/${id}`, { word: 'dzik', stem: true })).status,
    ).toBe(404);
  });

  it('lowers the Polish capitals too', async () => {
    const created = await as(owner).post(WORDS, { word: 'ŻÓŁĆ', stem: true });
    expect((created.body as { word: string }).word).toBe('żółć');
  });

  it('refuses a word that is there already, however it is written', async () => {
    const api = as(owner);
    const first = await api.post(WORDS, { word: 'kabanos', stem: false });
    for (const word of ['kabanos', 'Kabanos', 'KABANOS']) {
      const response = await api.post(WORDS, { word, stem: true });
      expect(response.status, word).toBe(409);
      expect(errorOf(response)).toBe('conflict');
    }
    const other = await api.post(WORDS, { word: 'dzik', stem: false });
    const taken = await api.put(`${WORDS}/${idOf(other)}`, {
      word: 'Kabanos',
      stem: false,
    });
    expect(taken.status).toBe(409);
    // Its own word again, with another stem flag, is fine.
    const same = await api.put(`${WORDS}/${idOf(first)}`, {
      word: 'kabanos',
      stem: true,
    });
    expect(same.status).toBe(200);
    expect(same.body).toMatchObject({ stem: true });
  });

  it('takes letters and digits only', async () => {
    const api = as(owner);
    for (const word of [
      'dwa słowa',
      'my-slnik',
      'kro.pka',
      '{{gracz}}',
      'a_b',
      '',
      '  ',
      'x'.repeat(41),
    ]) {
      const response = await api.post(WORDS, { word, stem: false });
      expect(response.status, word).toBe(400);
      expect(detailsOf(response)).toContain('word');
    }
    expect(
      (await api.post(WORDS, { word: 'x'.repeat(40), stem: false })).status,
    ).toBe(201);
    expect(
      (await api.post(WORDS, { word: 'mem2024', stem: false })).status,
    ).toBe(201);
  });

  it('wants the stem flag as a boolean, and no other field', async () => {
    const api = as(owner);
    for (const body of [
      { word: 'dzik' },
      { word: 'dzik', stem: 'yes' },
      { word: 'dzik', stem: 1 },
      { word: 'dzik', stem: false, extra: 1 },
    ]) {
      expect((await api.post(WORDS, body)).status, JSON.stringify(body)).toBe(
        400,
      );
    }
  });

  it('sorts the list in the Polish alphabet', async () => {
    const api = as(owner);
    for (const word of ['żaba', 'ćma', 'cyk']) {
      await api.post(WORDS, { word, stem: false });
    }
    expect(itemsOf(await api.get(WORDS)).map((item) => item.word)).toEqual([
      'cyk',
      'ćma',
      'żaba',
    ]);
  });
});
