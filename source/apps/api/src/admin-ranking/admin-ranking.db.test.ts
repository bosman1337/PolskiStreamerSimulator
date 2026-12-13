import { Logger, type INestApplication } from '@nestjs/common';
import {
  ADMIN_RANKING_PATH,
  type AdminCareerChoice,
  type AdminCareerPurchase,
  type AdminCareerSponsorAnswer,
  type AdminRankingEntry,
  type AdminRankingEntryDetail,
  type AdminRankingPage,
  type ApiErrorBody,
  type CareerView,
  type CreateCareerResponse,
  type RankingTable,
  type SummaryStep,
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
import { insertSituation } from '../../test/content-fixtures.js';
import { call, GAME_ORIGIN, startGameApp } from '../../test/game-app.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import { send, type Sent } from '../../test/send.js';
import { PasswordService } from '../admin/password.service.js';
import { AdminRankingService } from './admin-ranking.service.js';
import type { Random } from '../rules/index.js';

// The ranking moderation API of docs/23-admin-ranking.md, through the whole app on a database of
// its own (it commits admins, sessions and entries, which the other DB tests must never see).
// Careers are made with the real game API: with a career of one week and no situations the first
// settlement ends it, so it starts on its summary and can enter the ranking.

const OWNER = 'owner';
const FIRST_PASSWORD = 'the first password of the owner';
const NEW_PASSWORD = 'the new password of the owner';
const HELPER = 'helper';
const HELPER_PASSWORD = 'the password of the helper';
const FRESH = 'freshone';
const FRESH_PASSWORD = 'the first password of freshone';
const ENTRIES = ADMIN_RANKING_PATH;
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

let database: IsolatedDatabase;
let sql: pg.Client;
let app: INestApplication;
let baseVersion: number;
let owner: string;
let helper: string;
let fresh: string;

// What the game's random source answers: the numbers queued for the next draws, then the lowest.
const queued: number[] = [];
const random: Random = { int: (min) => queued.shift() ?? min };
const SUCCESS = 15;
const NO_EXTRA = 100;

beforeAll(async () => {
  database = await createIsolatedDatabase();
  sql = new pg.Client({ connectionString: database.url });
  await sql.connect();
  const { rows } = await sql.query(
    'SELECT max(id)::int AS id FROM settings_versions',
  );
  baseVersion = rows[0].id as number;
  app = await startGameApp(database.url, { int: (a, b) => random.int(a, b) });

  const first = await login(OWNER, FIRST_PASSWORD);
  const changed = await admin('POST', '/api/admin/auth/change-password', {
    cookie: cookieOf(first),
    body: { currentPassword: FIRST_PASSWORD, newPassword: NEW_PASSWORD },
  });
  owner = cookieOf(changed);
  const passwords = app.get(PasswordService);
  await sql.query(
    `INSERT INTO admins (login, password_hash, role, must_change_password)
     VALUES ($1, $2, 'admin', false), ($3, $4, 'admin', true)`,
    [
      HELPER,
      await passwords.hash(HELPER_PASSWORD),
      FRESH,
      await passwords.hash(FRESH_PASSWORD),
    ],
  );
  helper = cookieOf(await login(HELPER, HELPER_PASSWORD));
  fresh = cookieOf(await login(FRESH, FRESH_PASSWORD));
  // A database to migrate and Argon2 hashes: more than the 10 s of a hook on a busy runner.
}, 60_000);

afterAll(async () => {
  await app.close();
  await sql.end();
  await database.drop();
});

beforeEach(async () => {
  queued.length = 0;
  await sql.query('DELETE FROM ranking_entries');
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM sponsors');
  await sql.query('DELETE FROM masked_words');
  await sql.query('DELETE FROM settings_versions WHERE id > $1', [baseVersion]);
  await setSettings({ careerLengthWeeks: 1 });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** A new version of the settings with these values replaced: careers started now play on it. */
async function setSettings(patch: Record<string, unknown>): Promise<number> {
  const { rows } = await sql.query(
    `INSERT INTO settings_versions (settings, created_by_login)
     SELECT settings || $1::jsonb, 'owner' FROM settings_versions ORDER BY id DESC LIMIT 1
     RETURNING id`,
    [JSON.stringify(patch)],
  );
  return rows[0].id as number;
}

interface Call {
  body?: object;
  cookie?: string;
  origin?: string;
  headers?: Record<string, string>;
}

let addresses = 0;
function admin(
  method: 'GET' | 'POST' | 'DELETE',
  url: string,
  { body, cookie, origin, headers = {} }: Call = {},
): Promise<Sent> {
  addresses += 1;
  const all: Record<string, string> = { ...headers };
  if (cookie !== undefined) all.cookie = cookie;
  if (origin !== undefined) all.origin = origin;
  return send(app, {
    method,
    url,
    headers: all,
    payload: body,
    remoteAddress: `10.9.${Math.floor(addresses / 250)}.${(addresses % 250) + 1}`,
  });
}

const login = (loginName: string, password: string) =>
  admin('POST', '/api/admin/auth/login', {
    body: { login: loginName, password },
  });

function cookieOf(response: Sent): string {
  const header = response.headers['set-cookie'];
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== 'string') throw new Error('no Set-Cookie header');
  return value.split(';')[0] ?? '';
}

const errorOf = (response: Sent) => (response.body as ApiErrorBody).error;
const pathsOf = (response: Sent) =>
  ((response.body as ApiErrorBody).details ?? []).map((detail) => detail.path);

const list = (
  query = '',
  cookie = owner,
  headers: Record<string, string> = {},
) => admin('GET', `${ENTRIES}${query}`, { cookie, headers });
const detail = (id: string, cookie = owner, headers = {}) =>
  admin('GET', `${ENTRIES}/${id}`, { cookie, headers });
const remove = (id: string, cookie = owner) =>
  admin('DELETE', `${ENTRIES}/${id}`, { cookie });
const restore = (id: string, cookie = owner) =>
  admin('POST', `${ENTRIES}/${id}/restore`, { cookie });
const pageOf = (response: Sent) => response.body as AdminRankingPage;
const entryOf = (response: Sent) => response.body as AdminRankingEntry;
const nicksOf = (response: Sent) => pageOf(response).items.map((i) => i.nick);

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

/** An ended career: it starts on its summary. */
async function endedCareer(nickname = 'Wąsaty_Dzik77'): Promise<string> {
  const response = await call(app, 'POST', '/api/careers', {
    body: { nickname, gender: 'female', startingPointId: 'normal' },
  });
  expect(response.status).toBe(201);
  return (response.body as CreateCareerResponse).token;
}

async function show(
  token: string,
  headers: Record<string, string> = {},
): Promise<CareerView> {
  const response = await call(app, 'GET', '/api/careers/current', {
    headers: { ...bearer(token), ...headers },
  });
  expect(response.status).toBe(200);
  return response.body as CareerView;
}

interface Made {
  id: string;
  token: string;
  careerId: string;
}

/**
 * A career that has entered the ranking with this nick. `score` and `at` replace what the entry
 * got, so the order of the table is the test's.
 */
async function entry(
  nick: string,
  { score, at }: { score?: number; at?: string } = {},
): Promise<Made> {
  const token = await endedCareer();
  const view = await show(token);
  const response = await call(app, 'POST', '/api/careers/current/ranking', {
    body: { revision: view.revision, nick },
    headers: bearer(token),
  });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  const { entryId } = ((response.body as CareerView).step as SummaryStep)
    .ranking as { entryId: string };
  if (score !== undefined || at !== undefined) {
    await sql.query(
      `UPDATE ranking_entries SET score = COALESCE($2::int, score),
         created_at = COALESCE($3::timestamptz, created_at) WHERE id = $1`,
      [entryId, score ?? null, at ?? null],
    );
  }
  const { rows } = await sql.query(
    'SELECT career_id FROM ranking_entries WHERE id = $1',
    [entryId],
  );
  return { id: entryId, token, careerId: rows[0].career_id as string };
}

async function rowOf(id: string): Promise<Record<string, unknown>> {
  const { rows } = await sql.query(
    'SELECT * FROM ranking_entries WHERE id = $1',
    [id],
  );
  return rows[0];
}

async function publicTable(token?: string, query = ''): Promise<Sent> {
  return call(app, 'GET', `/api/ranking${query}`, {
    headers: token === undefined ? {} : bearer(token),
  });
}

describe('who may call the ranking moderation API', () => {
  const calls = (id = MISSING_ID): [string, string][] => [
    ['GET', ENTRIES],
    ['GET', `${ENTRIES}/${id}`],
    ['DELETE', `${ENTRIES}/${id}`],
    ['POST', `${ENTRIES}/${id}/restore`],
  ];

  const make = ([method, url]: [string, string], extra: Call = {}) =>
    admin(method as 'GET' | 'POST' | 'DELETE', url, extra);

  it('refuses a call without a session with 401', async () => {
    for (const each of calls()) {
      const response = await make(each);
      expect(response.status).toBe(401);
      expect(errorOf(response)).toBe('unauthorized');
    }
  });

  it('refuses a session that still has the first password with 403 password_change_required', async () => {
    for (const each of calls()) {
      const response = await make(each, { cookie: fresh });
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('password_change_required');
    }
  });

  it('lets both roles in: the superadmin and an admin', async () => {
    const made = await entry('Kabanos_Pro');

    for (const cookie of [owner, helper]) {
      expect((await list('', cookie)).status).toBe(200);
      expect((await detail(made.id, cookie)).status).toBe(200);
      expect((await remove(made.id, cookie)).status).toBe(204);
      expect((await restore(made.id, cookie)).status).toBe(200);
    }
  });

  it('refuses a change from a foreign origin with 403 forbidden, and writes nothing', async () => {
    const made = await entry('Kabanos_Pro');
    await remove(made.id);
    const before = await rowOf(made.id);

    for (const response of [
      await admin('DELETE', `${ENTRIES}/${made.id}`, {
        cookie: owner,
        origin: GAME_ORIGIN,
      }),
      await admin('POST', `${ENTRIES}/${made.id}/restore`, {
        cookie: owner,
        origin: GAME_ORIGIN,
      }),
    ]) {
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('forbidden');
    }
    expect(await rowOf(made.id)).toEqual(before);
  });

  it('keeps every answer out of the caches, the refusals and the 404s too', async () => {
    const made = await entry('Kabanos_Pro');
    const answers = [
      await list(),
      await detail(made.id),
      await remove(made.id),
      await restore(made.id),
      await list('?bogus=1'),
      await detail(MISSING_ID),
      await admin('GET', ENTRIES),
      await make(['GET', ENTRIES], { cookie: fresh }),
    ];
    for (const response of answers) {
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });
});

describe('the list', () => {
  it('shows the entries of the current version in the order of the table, with their places', async () => {
    const low = await entry('Low_One', {
      score: 100,
      at: '2026-12-01T10:00:00Z',
    });
    const tieLate = await entry('Tie_Late', {
      score: 500,
      at: '2026-12-01T12:00:00Z',
    });
    const tieEarly = await entry('Tie_Early', {
      score: 500,
      at: '2026-12-01T11:00:00Z',
    });
    const top = await entry('Top_One', {
      score: 900,
      at: '2026-12-01T13:00:00Z',
    });

    const response = await list();

    expect(response.status).toBe(200);
    const page = pageOf(response);
    expect(page).toMatchObject({
      current: true,
      total: 4,
      page: 1,
      pageSize: 50,
    });
    expect(page.items.map((item) => [item.id, item.place])).toEqual([
      [top.id, 1],
      [tieEarly.id, 2],
      [tieLate.id, 3],
      [low.id, 4],
    ]);
    expect(page.versions[0]).toBe(page.settingsVersion);
  });

  it('shows an entry as the table holds it: the score line by line, the stats, the starting point', async () => {
    const made = await entry('Kabanos_Pro');
    const summary = (await show(made.token)).step as SummaryStep;

    const [item] = pageOf(await list()).items;

    expect(item).toEqual({
      id: made.id,
      careerId: made.careerId,
      nick: 'Kabanos_Pro',
      settingsVersion: expect.any(Number),
      startingPointId: 'normal',
      score: summary.score,
      finalStats: expect.objectContaining({
        subscriptions: expect.any(Number),
      }),
      endReason: summary.endReason,
      weeksSurvived: summary.weeksSurvived,
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      removal: null,
      place: 1,
      startingPoint: { id: 'normal', name: expect.any(String) },
      nickMasked: false,
    });
    expect(item!.score.sum).toBe(
      item!.score.subscriptions.points +
        item!.score.money.points +
        item!.score.equipment.points +
        item!.score.weeks.points,
    );
  });

  it('shows a removed entry with its removal and no place, and counts the places without it', async () => {
    const first = await entry('First_One', { score: 900 });
    const gone = await entry('Gone_One', { score: 800 });
    const third = await entry('Third_One', { score: 700 });
    await remove(gone.id, helper);

    const page = pageOf(await list());

    expect(page.items.map((item) => [item.id, item.place])).toEqual([
      [first.id, 1],
      [gone.id, null],
      [third.id, 2],
    ]);
    expect(page.items[1]!.removal).toEqual({
      at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
      by: HELPER,
    });
  });

  it('filters by state: all, shown and removed', async () => {
    await entry('Shown_One', { score: 900 });
    const gone = await entry('Gone_One', { score: 800 });
    await remove(gone.id);

    expect(nicksOf(await list())).toEqual(['Shown_One', 'Gone_One']);
    expect(nicksOf(await list('?state=all'))).toEqual([
      'Shown_One',
      'Gone_One',
    ]);
    expect(nicksOf(await list('?state=shown'))).toEqual(['Shown_One']);
    expect(nicksOf(await list('?state=removed'))).toEqual(['Gone_One']);
    expect(pageOf(await list('?state=removed')).total).toBe(1);
  });

  it('orders by place or by the latest entry first', async () => {
    await entry('Old_Best', { score: 900, at: '2026-12-01T10:00:00Z' });
    await entry('New_Worst', { score: 100, at: '2026-12-03T10:00:00Z' });
    await entry('Mid_Mid', { score: 500, at: '2026-12-02T10:00:00Z' });

    expect(nicksOf(await list('?sort=place'))).toEqual([
      'Old_Best',
      'Mid_Mid',
      'New_Worst',
    ]);
    expect(nicksOf(await list('?sort=newest'))).toEqual([
      'New_Worst',
      'Mid_Mid',
      'Old_Best',
    ]);
  });

  it('searches the nick anywhere, whatever the case, Polish letters included', async () => {
    await entry('Wąsaty_Dzik', { score: 900 });
    await entry('Łódzki_Kabanos', { score: 800 });
    await entry('Zwykły_Gracz', { score: 700 });

    expect(nicksOf(await list('?nick=dzik'))).toEqual(['Wąsaty_Dzik']);
    expect(nicksOf(await list('?nick=WĄSATY'))).toEqual(['Wąsaty_Dzik']);
    expect(
      nicksOf(await list(`?nick=${encodeURIComponent('łódzki')}`)),
    ).toEqual(['Łódzki_Kabanos']);
    expect(
      nicksOf(await list(`?nick=${encodeURIComponent('ŁÓDZKI')}`)),
    ).toEqual(['Łódzki_Kabanos']);
    expect(nicksOf(await list('?nick=_'))).toEqual([
      'Wąsaty_Dzik',
      'Łódzki_Kabanos',
      'Zwykły_Gracz',
    ]);
  });

  it('takes %, _ and \\ in the search as themselves', async () => {
    await entry('Fifty%_Off', { score: 900 });
    await entry('Fiftyxx_Off', { score: 800 });
    await entry('Back\\Slash', { score: 700 });

    expect(nicksOf(await list(`?nick=${encodeURIComponent('%')}`))).toEqual([
      'Fifty%_Off',
    ]);
    expect(nicksOf(await list(`?nick=${encodeURIComponent('y%_O')}`))).toEqual([
      'Fifty%_Off',
    ]);
    expect(nicksOf(await list(`?nick=${encodeURIComponent('\\')}`))).toEqual([
      'Back\\Slash',
    ]);
    expect(pageOf(await list(`?nick=${encodeURIComponent('x_')}`)).total).toBe(
      1,
    );
  });

  it('trims the search, puts it into NFC, and an empty one filters nothing', async () => {
    await entry('Wąsaty_Dzik', { score: 900 });
    await entry('Inny_Gracz', { score: 800 });
    // "ą" as "a" and a combining ogonek: the stored nick is NFC, so the search must be too.
    const decomposed = 'wąs';

    expect(
      nicksOf(await list(`?nick=${encodeURIComponent(`  ${decomposed}  `)}`)),
    ).toEqual(['Wąsaty_Dzik']);
    expect(nicksOf(await list('?nick='))).toHaveLength(2);
    expect(
      nicksOf(await list(`?nick=${encodeURIComponent('   ')}`)),
    ).toHaveLength(2);
  });

  it('pages: total counts every match, a page past the last is empty', async () => {
    for (let n = 1; n <= 5; n += 1) {
      await entry(`Gracz_${n}`, { score: 1000 - n });
    }

    const second = pageOf(await list('?pageSize=2&page=2'));
    expect(second.items.map((item) => item.nick)).toEqual([
      'Gracz_3',
      'Gracz_4',
    ]);
    expect(second).toMatchObject({ total: 5, page: 2, pageSize: 2 });
    expect(second.items.map((item) => item.place)).toEqual([3, 4]);
    expect(nicksOf(await list('?pageSize=2&page=3'))).toEqual(['Gracz_5']);
    const past = pageOf(await list('?pageSize=2&page=4'));
    expect(past.items).toEqual([]);
    expect(past.total).toBe(5);
    const farPast = await list('?page=999999999&pageSize=100');
    expect(farPast.status).toBe(200);
    expect(pageOf(farPast).items).toEqual([]);
  });

  it('shows another version, and lists the versions that have a table, removed entries included', async () => {
    const older = (
      await sql.query('SELECT max(id)::int AS id FROM settings_versions')
    ).rows[0].id as number;
    const first = await entry('Old_Table', { score: 900 });
    await remove(first.id);
    const newer = await setSettings({ careerLengthWeeks: 1, livingCosts: 111 });
    await entry('New_Table', { score: 900 });
    const empty = await setSettings({ careerLengthWeeks: 1, livingCosts: 112 });

    const current = pageOf(await list());
    expect(current).toMatchObject({ settingsVersion: empty, current: true });
    expect(current.items).toEqual([]);
    expect(current.total).toBe(0);
    expect(current.versions).toEqual([empty, newer, older]);
    const archived = pageOf(await list(`?settingsVersion=${older}`));
    expect(archived).toMatchObject({ settingsVersion: older, current: false });
    expect(archived.items.map((item) => [item.nick, item.place])).toEqual([
      ['Old_Table', null],
    ]);
    expect(nicksOf(await list(`?settingsVersion=${newer}`))).toEqual([
      'New_Table',
    ]);
    // The public table of that version is gone (its only entry is removed), the moderator's is not.
    expect(
      (await publicTable(undefined, `?settingsVersion=${older}`)).status,
    ).toBe(404);
  });

  it('answers 404 for a settings version that does not exist', async () => {
    const response = await list('?settingsVersion=999999');

    expect(response.status).toBe(404);
    expect(errorOf(response)).toBe('not_found');
  });

  it.each([
    ['?bogus=1', 'bogus'],
    ['?settingsVersion=0', 'settingsVersion'],
    ['?settingsVersion=abc', 'settingsVersion'],
    ['?settingsVersion=1.5', 'settingsVersion'],
    ['?settingsVersion=-1', 'settingsVersion'],
    ['?settingsVersion=99999999999', 'settingsVersion'],
    ['?state=gone', 'state'],
    ['?sort=best', 'sort'],
    ['?page=0', 'page'],
    ['?page=-2', 'page'],
    ['?page=x', 'page'],
    ['?pageSize=0', 'pageSize'],
    ['?pageSize=101', 'pageSize'],
    ['?pageSize=ten', 'pageSize'],
    [`?nick=${'a'.repeat(101)}`, 'nick'],
    ['?page=1&page=2', 'page'],
    ['?nick[a]=b', 'nick[a]'],
  ])(
    'refuses the query %s with 400 and the parameter as the path',
    async (query, path) => {
      const response = await list(query);

      expect(response.status).toBe(400);
      expect(errorOf(response)).toBe('validation_failed');
      expect(pathsOf(response)).toContain(path);
      expect(JSON.stringify(response.body)).not.toContain('aaaaaaaaaa');
    },
  );

  it('counts the length of the search in characters, not in bytes', async () => {
    expect(
      (await list(`?nick=${encodeURIComponent('ą'.repeat(100))}`)).status,
    ).toBe(200);
    expect(
      (await list(`?nick=${encodeURIComponent('😀'.repeat(100))}`)).status,
    ).toBe(200);
    expect(
      (await list(`?nick=${encodeURIComponent('😀'.repeat(101))}`)).status,
    ).toBe(400);
  });

  it('shows the nick as stored and marks one the streamer mode would mask', async () => {
    await sql.query(
      `INSERT INTO masked_words (word, updated_by_login) VALUES ('kabanos', 'owner')`,
    );
    await entry('Superkabanos', { score: 900 });
    await entry('Zwykły_Gracz', { score: 800 });

    const modes: Record<string, string>[] = [{}, { 'x-streamer-mode': '1' }];
    for (const headers of modes) {
      const page = pageOf(await list('', owner, headers));
      expect(page.items.map((item) => [item.nick, item.nickMasked])).toEqual([
        ['Superkabanos', true],
        ['Zwykły_Gracz', false],
      ]);
    }
  });
});

describe('one entry and its career', () => {
  it('shows the entry, the career as its player sees it, and an empty timeline for a career without choices', async () => {
    const made = await entry('Kabanos_Pro');

    const response = await detail(made.id);

    expect(response.status).toBe(200);
    const body = response.body as AdminRankingEntryDetail;
    expect(body.entry).toMatchObject({
      id: made.id,
      nick: 'Kabanos_Pro',
      place: 1,
    });
    expect(body.career).toEqual(await show(made.token));
    expect(body.career.step.kind).toBe('summary');
    expect(body.timeline).toEqual([]);
  });

  it('still shows an ended career whose held status cannot be named any more, with that description empty', async () => {
    const made = await entry('Kabanos_Pro');
    const { rows } = await sql.query(
      `INSERT INTO statuses (name, description) VALUES ('Sieć', '{{nazwa}} Cię wspiera.') RETURNING id`,
    );
    await sql.query(
      'INSERT INTO career_statuses (career_id, status_id, acquired_week) VALUES ($1, $2, 1)',
      [made.careerId, rows[0].id],
    );
    await sql.query('DELETE FROM nickname_phrases');
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const response = await detail(made.id);

    expect(response.status).toBe(200);
    expect((response.body as AdminRankingEntryDetail).career.statuses).toEqual([
      expect.objectContaining({
        id: rows[0].id,
        name: 'Sieć',
        description: '',
      }),
    ]);
    await sql.query('DELETE FROM career_statuses');
    await sql.query('DELETE FROM statuses');
  });

  it('never masks the career, the streamer header included', async () => {
    await sql.query(
      `INSERT INTO masked_words (word, updated_by_login) VALUES ('wąsaty', 'owner')`,
    );
    const made = await entry('Wąsaty_Kabanos');

    const modes: Record<string, string>[] = [{}, { 'x-streamer-mode': '1' }];
    for (const headers of modes) {
      const body = (await detail(made.id, owner, headers))
        .body as AdminRankingEntryDetail;
      expect(body.career.nickname).toBe('Wąsaty_Dzik77');
      expect(body.entry.nick).toBe('Wąsaty_Kabanos');
    }
    // The player's own view with the header is masked: the moderator's is not.
    expect(
      (await show(made.token, { 'x-streamer-mode': '1' })).nickname,
    ).not.toBe('Wąsaty_Dzik77');
  });

  it('answers 404 for an id that is not an entry', async () => {
    for (const id of [MISSING_ID, 'not-an-id', '123']) {
      const response = await detail(id);
      expect(response.status).toBe(404);
      expect(errorOf(response)).toBe('not_found');
    }
  });

  it('shows what the player did, in the order it happened, from a career played through the game', async () => {
    await setSettings({ careerLengthWeeks: 2, sponsorIntervalWeeks: 1 });
    const situation = await insertSituation(sql);
    await sql.query(
      `INSERT INTO sponsors (name, description, odklejka_min, odklejka_max, effects)
       VALUES ('Kabanos Cola', 'Sponsor.', 0, 100, $1::jsonb)`,
      [JSON.stringify([{ kind: 'money', amount: 5000 }])],
    );
    const response = await call(app, 'POST', '/api/careers', {
      body: {
        nickname: 'Wąsaty_Dzik77',
        gender: 'female',
        startingPointId: 'normal',
      },
    });
    const token = (response.body as CreateCareerResponse).token;
    let view = await show(token);
    while (view.step.kind !== 'summary') {
      queued.length = 0;
      const step = view.step;
      const revision = view.revision;
      let path: string;
      let body: object;
      if (step.kind === 'sponsorOffer') {
        path = 'sponsor';
        body = { revision, accept: true };
      } else if (step.kind === 'situation') {
        queued.push(SUCCESS);
        path = 'choice';
        body = {
          revision,
          choiceId: step.choices.find((choice) => choice.kind === 'rolled')!.id,
        };
      } else if (step.kind === 'outcome') {
        queued.push(NO_EXTRA);
        path = 'continue';
        body = { revision };
      } else if (
        step.kind === 'betweenStreams' &&
        view.stats.equipment.computer === 1
      ) {
        path = 'purchase';
        body = { revision, item: 'computer' };
      } else {
        path = 'next-week';
        body = { revision };
      }
      const moved = await call(app, 'POST', `/api/careers/current/${path}`, {
        body,
        headers: bearer(token),
      });
      expect(moved.status, JSON.stringify(moved.body)).toBe(200);
      view = moved.body as CareerView;
    }
    const entered = await call(app, 'POST', '/api/careers/current/ranking', {
      body: { revision: view.revision, nick: 'Kabanos_Pro' },
      headers: bearer(token),
    });
    const entryId = (
      ((entered.body as CareerView).step as SummaryStep).ranking as {
        entryId: string;
      }
    ).entryId;

    const { timeline, career } = (await detail(entryId))
      .body as AdminRankingEntryDetail;

    const kinds = timeline.map((item) => item.kind);
    expect(kinds).toEqual(
      expect.arrayContaining(['sponsorAnswer', 'choice', 'purchase']),
    );
    expect(kinds[0]).toBe('sponsorAnswer');
    const times = timeline.map((item) => item.createdAt);
    expect([...times].sort()).toEqual(times);
    const answer = timeline.find(
      (item): item is AdminCareerSponsorAnswer => item.kind === 'sponsorAnswer',
    )!;
    expect(answer).toMatchObject({
      week: 1,
      accepted: true,
      sponsor: { name: 'Kabanos Cola' },
    });
    const purchase = timeline.find(
      (item): item is AdminCareerPurchase => item.kind === 'purchase',
    )!;
    expect(purchase).toMatchObject({ week: 1, item: 'computer', level: 2 });
    expect(purchase.cost).toBeGreaterThan(0);
    const choices = timeline.filter(
      (item): item is AdminCareerChoice => item.kind === 'choice',
    );
    expect(choices.map((item) => item.stepNumber)).toEqual([1, 2]);
    expect(choices.map((item) => item.week)).toEqual([1, 2]);
    expect(choices[0]).toMatchObject({
      situation: { id: situation.id, title: expect.any(String) },
      outcome: {
        kind: 'outcome',
        choice: { id: situation.rolledChoiceId, label: 'Odbierasz' },
        check: { tier: 'success', roll: SUCCESS },
      },
    });
    // The settlements are not kept, except the last one, which the summary holds.
    expect(JSON.stringify(timeline)).not.toContain('settlement');
    expect(career.step.kind).toBe('summary');
  });

  it('puts a choice before an event of the same millisecond, and the events by revision', async () => {
    const made = await entry('Kabanos_Pro');
    await insertSituation(sql);
    await sql.query(
      `INSERT INTO sponsors (name, description, odklejka_min, odklejka_max, effects)
       VALUES ('Kabanos Cola', 'Sponsor.', 0, 100, $1::jsonb)`,
      [JSON.stringify([{ kind: 'money', amount: 500 }])],
    );
    // A log row and two events at the very same moment, written in the wrong order.
    const { rows: situations } = await sql.query('SELECT id FROM situations');
    const { rows: sponsors } = await sql.query('SELECT id FROM sponsors');
    const stats = {
      money: 0,
      subscriptions: 0,
      odklejka: 0,
      equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
    };
    const outcome = {
      kind: 'outcome',
      extra: false,
      cast: {},
      choice: { id: situations[0].id, label: 'Wybór' },
      check: null,
      text: 'Wynik.',
      cost: 0,
      effects: [],
      before: stats,
      after: stats,
      ending: null,
      chat: [],
    };
    const at = '2026-12-05T12:00:00.000Z';
    await sql.query(
      `INSERT INTO career_events (career_id, revision, kind, week, item, level, cost, created_at)
       VALUES ($1, 92, 'purchase', 1, 'camera', 2, 100, $2), ($1, 91, 'purchase', 1, 'monitor', 2, 100, $2)`,
      [made.careerId, at],
    );
    await sql.query(
      `INSERT INTO career_events (career_id, revision, kind, week, sponsor_id, sponsor_name, created_at)
       VALUES ($1, 90, 'sponsor_declined', 1, $3, 'Stara nazwa', $2)`,
      [made.careerId, at, sponsors[0].id],
    );
    await sql.query(
      `INSERT INTO career_log (career_id, step_number, week, situation_id, outcome, created_at)
       VALUES ($1, 1, 1, $3, $4::jsonb, $2)`,
      [made.careerId, at, situations[0].id, JSON.stringify(outcome)],
    );

    const { timeline } = (await detail(made.id))
      .body as AdminRankingEntryDetail;

    expect(
      timeline.map((item) =>
        item.kind === 'purchase' ? `${item.kind}:${item.item}` : item.kind,
      ),
    ).toEqual([
      'choice',
      'sponsorAnswer',
      'purchase:monitor',
      'purchase:camera',
    ]);
    expect(timeline[1]).toMatchObject({
      accepted: false,
      sponsor: { name: 'Stara nazwa' },
    });
  });
});

describe('removing an entry', () => {
  it('records the time and the login of the session, answers 204, and keeps the entry, its career and its log', async () => {
    const made = await entry('Kabanos_Pro');
    const before = await rowOf(made.id);

    const response = await remove(made.id, helper);

    expect(response.status).toBe(204);
    expect(response.body).toBe('');
    const after = await rowOf(made.id);
    expect(after.removed_by_login).toBe(HELPER);
    expect(after.removed_at).toBeInstanceOf(Date);
    expect({ ...after, removed_at: null, removed_by_login: null }).toEqual({
      ...before,
      removed_at: null,
      removed_by_login: null,
    });
    const { rows } = await sql.query('SELECT count(*)::int AS n FROM careers');
    expect(rows[0].n).toBe(1);
  });

  it('is idempotent: the second removal is 204 and keeps the time and the login of the first', async () => {
    const made = await entry('Kabanos_Pro');
    await remove(made.id, helper);
    const first = await rowOf(made.id);

    const again = await remove(made.id, owner);

    expect(again.status).toBe(204);
    expect(await rowOf(made.id)).toEqual(first);
  });

  it('keeps the first removal when two moderators remove the same entry at once', async () => {
    const made = await entry('Kabanos_Pro');

    const answers = await Promise.all([
      remove(made.id, owner),
      remove(made.id, helper),
    ]);

    expect(answers.map((answer) => answer.status)).toEqual([204, 204]);
    const row = await rowOf(made.id);
    expect([OWNER, HELPER]).toContain(row.removed_by_login);
    const settled = await remove(made.id, owner);
    expect(settled.status).toBe(204);
    expect(await rowOf(made.id)).toEqual(row);
  });

  it('answers 404 for an entry that does not exist', async () => {
    for (const id of [MISSING_ID, 'not-an-id']) {
      const response = await remove(id);
      expect(response.status).toBe(404);
      expect(errorOf(response)).toBe('not_found');
    }
  });

  it('takes the entry out of the public table at once: the others move up, the own entry is gone', async () => {
    const first = await entry('First_One', { score: 900 });
    const gone = await entry('Gone_One', { score: 800 });
    const third = await entry('Third_One', { score: 700 });
    const before = (await publicTable(gone.token)).body as RankingTable;
    expect(before.ownEntryId).toBe(gone.id);

    await remove(gone.id);

    const after = (await publicTable(gone.token)).body as RankingTable;
    expect(after.rows.map((row) => [row.entryId, row.position])).toEqual([
      [first.id, 1],
      [third.id, 2],
    ]);
    expect(after.ownEntryId).toBeNull();
  });

  it('tells the player in the summary: removed, with the place the entry would have', async () => {
    await entry('First_One', { score: 900 });
    const gone = await entry('Gone_One', { score: 800 });
    await entry('Third_One', { score: 700 });

    const shown = ((await show(gone.token)).step as SummaryStep).ranking;
    expect(shown).toMatchObject({
      submitted: true,
      removed: false,
      position: 2,
    });

    await remove(gone.id);

    const removed = ((await show(gone.token)).step as SummaryStep).ranking;
    expect(removed).toMatchObject({
      submitted: true,
      removed: true,
      entryId: gone.id,
      nick: 'Gone_One',
      position: 2,
    });
  });

  it('does not let a removed career be submitted again', async () => {
    const gone = await entry('Gone_One');
    await remove(gone.id);
    const view = await show(gone.token);

    const response = await call(app, 'POST', '/api/careers/current/ranking', {
      body: { revision: view.revision, nick: 'Another_Nick' },
      headers: bearer(gone.token),
    });

    expect(response.status).toBe(409);
    expect(
      (await sql.query('SELECT count(*)::int AS n FROM ranking_entries'))
        .rows[0].n,
    ).toBe(1);
  });

  it('writes one info line per change, with the action, the entry and the account, never the login or the nick', async () => {
    const logged: string[] = [];
    vi.spyOn(Logger.prototype, 'log').mockImplementation((message) => {
      logged.push(String(message));
    });
    const made = await entry('Tajny_Nick_123');
    const { rows } = await sql.query('SELECT id FROM admins WHERE login = $1', [
      HELPER,
    ]);
    const helperId = rows[0].id as string;

    await remove(made.id, helper);
    await remove(made.id, helper);
    await restore(made.id, helper);
    await restore(made.id, helper);

    expect(logged.filter((line) => line.includes(made.id))).toEqual([
      `Ranking entry ${made.id} removed by admin ${helperId}`,
      `Ranking entry ${made.id} restored by admin ${helperId}`,
    ]);
    expect(logged.join('\n')).not.toContain('Tajny_Nick_123');
    expect(logged.join('\n')).not.toContain(HELPER_PASSWORD);
  });

  it('drops an archived table when its last shown entry is removed, and brings it back with a restore', async () => {
    const older = (
      await sql.query('SELECT max(id)::int AS id FROM settings_versions')
    ).rows[0].id as number;
    const only = await entry('Only_One');
    await setSettings({ careerLengthWeeks: 1, livingCosts: 111 });
    const archivedQuery = `?settingsVersion=${older}`;
    expect((await publicTable(undefined, archivedQuery)).status).toBe(200);

    await remove(only.id);
    expect((await publicTable(undefined, archivedQuery)).status).toBe(404);
    expect(((await publicTable()).body as RankingTable).versions).not.toContain(
      older,
    );

    await restore(only.id);
    expect((await publicTable(undefined, archivedQuery)).status).toBe(200);
  });
});

describe('restoring an entry', () => {
  it('clears both columns and answers 200 with the entry: no removal, its place again', async () => {
    await entry('First_One', { score: 900 });
    const gone = await entry('Gone_One', { score: 800 });
    await entry('Third_One', { score: 700 });
    await remove(gone.id);

    const response = await restore(gone.id);

    expect(response.status).toBe(200);
    expect(entryOf(response)).toMatchObject({
      id: gone.id,
      removal: null,
      place: 2,
    });
    const row = await rowOf(gone.id);
    expect(row.removed_at).toBeNull();
    expect(row.removed_by_login).toBeNull();
    const table = (await publicTable(gone.token)).body as RankingTable;
    expect(table.ownEntryId).toBe(gone.id);
    expect(
      ((await show(gone.token)).step as SummaryStep).ranking,
    ).toMatchObject({
      removed: false,
      position: 2,
    });
  });

  it('puts the entry back where its score and time put it, behind the ones that came in ahead meanwhile', async () => {
    const gone = await entry('Gone_One', {
      score: 800,
      at: '2026-12-01T10:00:00Z',
    });
    await remove(gone.id);
    await entry('Newcomer', { score: 850, at: '2026-12-02T10:00:00Z' });

    expect(entryOf(await restore(gone.id)).place).toBe(2);
  });

  it('is 200 with the entry as it is when it is not removed, and changes nothing', async () => {
    const made = await entry('Kabanos_Pro');
    const before = await rowOf(made.id);

    const response = await restore(made.id);

    expect(response.status).toBe(200);
    expect(entryOf(response)).toMatchObject({
      id: made.id,
      removal: null,
      place: 1,
    });
    expect(await rowOf(made.id)).toEqual(before);
  });

  it('answers 404 for an entry that does not exist', async () => {
    for (const id of [MISSING_ID, 'not-an-id']) {
      const response = await restore(id);
      expect(response.status).toBe(404);
      expect(errorOf(response)).toBe('not_found');
    }
  });

  it('forgets the removal: a new removal records its own time and login', async () => {
    const made = await entry('Kabanos_Pro');
    await remove(made.id, helper);
    await restore(made.id, owner);

    await remove(made.id, owner);

    expect((await rowOf(made.id)).removed_by_login).toBe(OWNER);
  });
});

// A removal is one statement on one row, so a removal that meets another write to the row waits
// for it and then sees what that write left. The row is held by a transaction of another
// connection, so the order of the events is the one the test names, not a matter of luck.
describe('a removal that meets other calls', () => {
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

  it('keeps the first removal when another removal is still open on the row, and the reader sees the entry shown until it commits', async () => {
    const made = await entry('Kabanos_Pro');
    await holder.query('BEGIN');
    await holder.query(
      `UPDATE ranking_entries SET removed_at = now(), removed_by_login = 'first-one' WHERE id = $1`,
      [made.id],
    );

    // A read of the table while the removal is open sees the entry shown, never anything between.
    expect(
      ((await publicTable()).body as RankingTable).rows.map(
        (row) => row.entryId,
      ),
    ).toEqual([made.id]);
    const waiting = remove(made.id, helper);
    await waitUntilSomeoneWaitsForALock();
    await holder.query('COMMIT');
    const response = await waiting;

    expect(response.status).toBe(204);
    expect((await rowOf(made.id)).removed_by_login).toBe('first-one');
    expect(((await publicTable()).body as RankingTable).rows).toEqual([]);
  });

  it('is not held up by a submission of another career: both finish, the table is right', async () => {
    const first = await entry('First_One', { score: 900 });
    const token = await endedCareer('Wąsaty_Dzik77');
    const view = await show(token);

    const [removed, submitted] = await Promise.all([
      remove(first.id),
      call(app, 'POST', '/api/careers/current/ranking', {
        body: { revision: view.revision, nick: 'Second_One' },
        headers: bearer(token),
      }),
    ]);

    expect(removed.status).toBe(204);
    expect(submitted.status).toBe(200);
    expect(nicksOf(await list('?state=shown'))).toEqual(['Second_One']);
    expect(pageOf(await list()).items.map((item) => item.place)).toContain(1);
  });

  // The ids of a page and its rows are read in one snapshot: a moderation that commits between the
  // two reads is not seen by the list, whichever side of it the list began on (QA-4 finding 4).
  // The pause is taken after the ids are chosen, when the rows are about to be read.
  function pauseBeforeRows(between: () => Promise<unknown>): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const service = app.get(AdminRankingService) as any;
    const original = service.rowsInOrder.bind(service);
    vi.spyOn(service, 'rowsInOrder').mockImplementation(
      async (...args: unknown[]) => {
        await between();
        return original(...args);
      },
    );
  }

  it('does not give a removed entry in the shown filter when it is removed between the choice of the page and the read of its rows', async () => {
    const made = await entry('Kabanos_Pro');
    pauseBeforeRows(() =>
      sql.query(
        `UPDATE ranking_entries SET removed_at = now(), removed_by_login = 'racer' WHERE id = $1`,
        [made.id],
      ),
    );

    const during = await list('?state=shown');

    expect(during.status).toBe(200);
    // The table as it was before the removal: the entry, shown, counted once.
    expect(pageOf(during).total).toBe(1);
    expect(pageOf(during).items.map((item) => item.id)).toEqual([made.id]);
    expect(pageOf(during).items.every((item) => item.removal === null)).toBe(
      true,
    );
    // The next read sees the removal.
    vi.restoreAllMocks();
    const after = await list('?state=shown');
    expect(pageOf(after).total).toBe(0);
    expect(pageOf(after).items).toEqual([]);
  });

  it('does not give a shown entry in the removed filter when it is restored in the same gap', async () => {
    const made = await entry('Kabanos_Pro');
    await remove(made.id);
    pauseBeforeRows(() =>
      sql.query(
        'UPDATE ranking_entries SET removed_at = NULL, removed_by_login = NULL WHERE id = $1',
        [made.id],
      ),
    );

    const during = await list('?state=removed');

    expect(pageOf(during).total).toBe(1);
    expect(pageOf(during).items.map((item) => item.id)).toEqual([made.id]);
    expect(pageOf(during).items.every((item) => item.removal !== null)).toBe(
      true,
    );
    vi.restoreAllMocks();
    expect(pageOf(await list('?state=removed')).total).toBe(0);
  });

  it('gives the places of the table the rows are of when the leader is removed in the gap, never two entries on place 1', async () => {
    const first = await entry('First_One', { score: 900 });
    const second = await entry('Second_One', { score: 800 });
    const third = await entry('Third_One', { score: 700 });
    pauseBeforeRows(() =>
      sql.query(
        `UPDATE ranking_entries SET removed_at = now(), removed_by_login = 'racer' WHERE id = $1`,
        [first.id],
      ),
    );

    const during = await list('?state=shown&sort=place');

    expect(pageOf(during).items.map((item) => [item.id, item.place])).toEqual([
      [first.id, 1],
      [second.id, 2],
      [third.id, 3],
    ]);
    // The next read is the table after the removal, places counted again.
    vi.restoreAllMocks();
    expect(
      pageOf(await list('?state=shown&sort=place')).items.map((item) => [
        item.id,
        item.place,
      ]),
    ).toEqual([
      [second.id, 1],
      [third.id, 2],
    ]);
    // The public table is what it was: the places it gives are the ones of the table now.
    expect(
      ((await publicTable()).body as RankingTable).rows.map((row) => [
        row.entryId,
        row.position,
      ]),
    ).toEqual([
      [second.id, 1],
      [third.id, 2],
    ]);
  });

  it('keeps the other entries of the page as they were when one of them is removed in the gap', async () => {
    const first = await entry('First_One', { score: 900 });
    const second = await entry('Second_One', { score: 800 });
    pauseBeforeRows(() =>
      sql.query(
        `UPDATE ranking_entries SET removed_at = now(), removed_by_login = 'racer' WHERE id = $1`,
        [first.id],
      ),
    );

    const during = await list('?state=shown&sort=place');

    expect(pageOf(during).total).toBe(2);
    expect(pageOf(during).items.map((item) => item.id)).toEqual([
      first.id,
      second.id,
    ]);
    expect(pageOf(during).items.map((item) => item.removal)).toEqual([
      null,
      null,
    ]);
  });

  it('lets the last of a restore and a removal at the same time win, never a half state', async () => {
    const made = await entry('Kabanos_Pro');
    await remove(made.id, helper);

    const answers = await Promise.all([
      restore(made.id),
      remove(made.id, owner),
    ]);

    expect(answers.map((answer) => answer.status)).toEqual([200, 204]);
    const row = await rowOf(made.id);
    expect((row.removed_at === null) === (row.removed_by_login === null)).toBe(
      true,
    );
  });
});
