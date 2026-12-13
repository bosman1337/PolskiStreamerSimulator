import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ADMIN_CONTENT_PATHS,
  ADMIN_SETTINGS_PATHS,
  type AdminOtherSettings,
  type GameConfig,
  type GameplaySettings,
  type GameplaySettingsVersion,
  type GameplaySettingsVersionList,
  type OtherSettings,
} from '@pss/shared';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { insertPhrases, insertSituation } from '../../test/content-fixtures.js';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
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

// The settings API of docs/17-admin-settings.md, through the whole app on a database of its
// own (it commits admins, sessions and versions, which the other DB tests must never see).

const SESSION_SECRET = 'a-session-secret-of-at-least-32-characters';
const OWNER = 'owner';
const FIRST_PASSWORD = 'the first password of the owner';
const NEW_PASSWORD = 'the new password of the owner';
const HELPER = 'helper';
const HELPER_PASSWORD = 'the password of the helper';
const GAME_ORIGIN = 'https://game.example.test';

const GAMEPLAY = ADMIN_SETTINGS_PATHS.gameplay;
const VERSIONS = ADMIN_SETTINGS_PATHS.gameplayVersions;
const OTHER = ADMIN_SETTINGS_PATHS.other;
const PHRASES = ADMIN_CONTENT_PATHS.nicknamePhrases;

/** Version 2: version 1 with the living costs of 130 zł (migration `settings_v2_living_costs`). */
const VERSION_2: GameplaySettings = { ...DEFAULT_SETTINGS, livingCosts: 130 };

/** The other settings the seed writes (migration `seed_settings`). */
const SEEDED_OTHER: OtherSettings = {
  supportLink: null,
  thresholdPresets: [
    { id: 'easy', name: 'Łatwy', threshold: 8 },
    { id: 'medium', name: 'Średni', threshold: 12 },
    { id: 'hard', name: 'Trudny', threshold: 16 },
    { id: 'very_hard', name: 'Bardzo trudny', threshold: 19 },
  ],
  rankingSize: 100,
  nicknameMinLength: 3,
  nicknameMaxLength: 20,
  abandonedCareerDays: 30,
};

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
  await sql.query('DELETE FROM nickname_phrases');
  // Versions 1 and 2 are the migrations'; every test starts from them.
  await sql.query('DELETE FROM settings_versions WHERE id > 2');
  for (const [key, value] of Object.entries(SEEDED_OTHER)) {
    await sql.query(
      `UPDATE other_settings SET value = $2::jsonb, updated_by_login = 'system'
       WHERE key = $1`,
      [key, JSON.stringify(value)],
    );
  }
});

// Every call comes from an address of its own, so the limit per address does not end a test.
let addresses = 0;
function nextAddress(): string {
  addresses += 1;
  return `10.${Math.floor(addresses / 250)}.${(addresses % 250) + 1}.2`;
}

interface Call {
  body?: object | string;
  cookie?: string;
  origin?: string;
}

function call(
  method: 'GET' | 'POST' | 'PUT',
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
  post: (url: string, body: object) => call('POST', url, { cookie, body }),
  put: (url: string, body: object) => call('PUT', url, { cookie, body }),
});

const errorOf = (response: Sent): unknown =>
  (response.body as { error?: unknown }).error;
const detailsOf = (response: Sent): string[] =>
  ((response.body as { details?: { path: string }[] }).details ?? []).map(
    (detail) => detail.path,
  );
const versionOf = (response: Sent) => response.body as GameplaySettingsVersion;
const otherOf = (response: Sent) => response.body as AdminOtherSettings;

/** Saves the settings as the owner, based on the version given. */
const save = (settings: object, basedOnVersion = 2) =>
  as(owner).post(GAMEPLAY, { basedOnVersion, settings });

const putOther = (change: Partial<OtherSettings>) =>
  as(owner).put(OTHER, { ...SEEDED_OTHER, ...change });

async function versionRows(): Promise<Record<string, unknown>[]> {
  const { rows } = await sql.query(
    'SELECT * FROM settings_versions ORDER BY id',
  );
  return rows;
}

async function otherRows(): Promise<Record<string, unknown>> {
  const { rows } = await sql.query<{ key: string; login: string }>(
    'SELECT key, updated_by_login AS login FROM other_settings ORDER BY key',
  );
  return Object.fromEntries(rows.map((row) => [row.key, row.login]));
}

describe('who may call the settings API', () => {
  const reads = [GAMEPLAY, VERSIONS, OTHER];

  it('refuses a call without a session with 401', async () => {
    for (const response of [
      ...(await Promise.all(reads.map((path) => call('GET', path)))),
      await call('POST', GAMEPLAY, { body: {} }),
      await call('PUT', OTHER, { body: {} }),
    ]) {
      expect(response.status).toBe(401);
      expect(errorOf(response)).toBe('unauthorized');
    }
  });

  it('refuses a session that still has the first password with 403 password_change_required', async () => {
    const session = cookieOf(await login(OWNER, NEW_PASSWORD));
    await sql.query(
      `UPDATE admins SET must_change_password = true WHERE login = $1`,
      [OWNER],
    );
    try {
      for (const path of reads) {
        const response = await as(session).get(path);
        expect(response.status).toBe(403);
        expect(errorOf(response)).toBe('password_change_required');
      }
    } finally {
      await sql.query(
        `UPDATE admins SET must_change_password = false WHERE login = $1`,
        [OWNER],
      );
    }
  });

  it('refuses an admin who is not the superadmin with 403 forbidden, reads included', async () => {
    for (const response of [
      await as(helper).get(GAMEPLAY),
      await as(helper).get(VERSIONS),
      await as(helper).get(OTHER),
      await as(helper).post(GAMEPLAY, { basedOnVersion: 2, settings: {} }),
      await as(helper).put(OTHER, SEEDED_OTHER),
    ]) {
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('forbidden');
    }
    expect(await versionRows()).toHaveLength(2);
  });

  it('refuses a change from a foreign origin with 403 forbidden, the game included', async () => {
    const changed = { ...VERSION_2, livingCosts: 150 };
    for (const response of [
      await call('POST', GAMEPLAY, {
        cookie: owner,
        origin: GAME_ORIGIN,
        body: { basedOnVersion: 2, settings: changed },
      }),
      await call('PUT', OTHER, {
        cookie: owner,
        origin: GAME_ORIGIN,
        body: { ...SEEDED_OTHER, rankingSize: 50 },
      }),
    ]) {
      expect(response.status).toBe(403);
      expect(errorOf(response)).toBe('forbidden');
    }
    expect(await versionRows()).toHaveLength(2);
    expect(otherOf(await as(owner).get(OTHER)).settings).toEqual(SEEDED_OTHER);
  });

  it('keeps every answer out of the caches, the refusals too', async () => {
    for (const response of [
      await as(owner).get(GAMEPLAY),
      await as(owner).get(VERSIONS),
      await as(owner).get(OTHER),
      await save(VERSION_2),
      await putOther({}),
      await call('GET', GAMEPLAY),
      await as(helper).get(OTHER),
    ]) {
      expect(response.headers['cache-control']).toBe('no-store');
    }
  });
});

describe('the gameplay settings', () => {
  it('reads version 2 as the current one, and every version, the newest first', async () => {
    const current = await as(owner).get(GAMEPLAY);
    expect(current.status).toBe(200);
    expect(current.body).toEqual({
      version: 2,
      settings: VERSION_2,
      createdAt: expect.any(String),
      createdBy: 'system',
    });

    const list = await as(owner).get(VERSIONS);
    expect(list.status).toBe(200);
    const { items } = list.body as GameplaySettingsVersionList;
    expect(items.map((item) => item.version)).toEqual([2, 1]);
    expect(items[1]?.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('saves a change as a new version and leaves versions 1 and 2 as they were', async () => {
    const before = await versionRows();
    const changed = { ...VERSION_2, livingCosts: 150 };

    const response = await save(changed);

    expect(response.status).toBe(201);
    const saved = versionOf(response);
    expect(saved).toMatchObject({ settings: changed, createdBy: OWNER });
    expect(saved.version).toBeGreaterThan(2);

    const rows = await versionRows();
    expect(rows.slice(0, 2)).toEqual(before);
    const { rows: admins } = await sql.query<{ id: string }>(
      'SELECT id FROM admins WHERE login = $1',
      [OWNER],
    );
    expect(rows[2]).toMatchObject({
      id: saved.version,
      settings: changed,
      created_by_admin_id: admins[0]?.id,
      created_by_login: OWNER,
    });

    expect(versionOf(await as(owner).get(GAMEPLAY))).toEqual(saved);
    const list = await as(owner).get(VERSIONS);
    const { items } = list.body as GameplaySettingsVersionList;
    expect(items.map((item) => item.version)).toEqual([saved.version, 2, 1]);
  });

  it('saves nothing when the settings are those of the current version: 200 with it', async () => {
    for (const basedOnVersion of [2, 1]) {
      const response = await save(VERSION_2, basedOnVersion);

      expect(response.status).toBe(200);
      expect(versionOf(response).version).toBe(2);
    }
    expect(await versionRows()).toHaveLength(2);
  });

  it('refuses a save based on a version that is not the current one with 409', async () => {
    const first = await save({ ...VERSION_2, livingCosts: 150 });
    expect(first.status).toBe(201);

    const behind = await save({ ...VERSION_2, livingCosts: 170 });

    expect(behind.status).toBe(409);
    expect(errorOf(behind)).toBe('conflict');
    expect(await versionRows()).toHaveLength(3);
  });

  it('lets only one of two saves at the same moment through', async () => {
    const responses = await Promise.all([
      save({ ...VERSION_2, livingCosts: 150 }),
      save({ ...VERSION_2, livingCosts: 170 }),
    ]);

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await versionRows()).toHaveLength(3);
  });

  it('refuses settings that break a rule with 400 and the path of each problem', async () => {
    const response = await save({
      ...VERSION_2,
      bankruptcyLimit: 100,
      scoreWeights: { ...VERSION_2.scoreWeights, subscription: 1000 },
    });

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
    expect(detailsOf(response)).toEqual([
      'settings.bankruptcyLimit',
      'settings.scoreWeights',
    ]);
    expect(await versionRows()).toHaveLength(2);
  });

  it('refuses a highest level above 5, as the database holds levels 1 to 5 (QA review)', async () => {
    // What the QA review saved and got 201 for: six levels, five prices, six modifiers, and a
    // starting point that begins at level 6. Every one of them is refused now, nothing is stored.
    const response = await save({
      ...VERSION_2,
      equipment: {
        maxLevel: 6,
        upgradePrices: [500, 1500, 4000, 10000, 20000],
        rollModifiers: [0, 1, 2, 3, 4, 5],
      },
      startingPoints: VERSION_2.startingPoints.map((point, index) =>
        index === 2
          ? { ...point, equipment: { ...point.equipment, microphone: 6 } }
          : point,
      ),
    });

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
    expect(detailsOf(response)).toEqual([
      'settings.equipment.maxLevel',
      'settings.equipment.rollModifiers',
      'settings.startingPoints.2.equipment.microphone',
    ]);
    expect(await versionRows()).toHaveLength(2);
  });

  it('still saves the highest level 5, with a start at level 5', async () => {
    const response = await save({
      ...VERSION_2,
      startingPoints: VERSION_2.startingPoints.map((point, index) =>
        index === 2
          ? { ...point, equipment: { ...point.equipment, microphone: 5 } }
          : point,
      ),
    });

    expect(response.status).toBe(201);
    expect(await versionRows()).toHaveLength(3);
  });

  it('lets an admin repair a version saved before the limit, with a sixth level: it is read, and a valid version is saved on it', async () => {
    // The version the QA review saved when the limit was 10. It cannot be undone (careers may
    // point at a version), so the way out is a new valid version, which the panel saves.
    const { rows } = await sql.query<{ id: number }>(
      `INSERT INTO settings_versions (settings, created_by_login)
       SELECT jsonb_set(settings, '{equipment,maxLevel}', '6'), 'owner'
       FROM settings_versions WHERE id = 2 RETURNING id`,
    );
    const broken = rows[0]!.id;
    const current = versionOf(await as(owner).get(GAMEPLAY));
    expect(current).toMatchObject({ version: broken });
    expect(current.settings.equipment.maxLevel).toBe(6);

    const repaired = await save(VERSION_2, broken);

    expect(repaired.status).toBe(201);
    expect(versionOf(repaired).version).toBeGreaterThan(broken);
    const now = versionOf(await as(owner).get(GAMEPLAY));
    expect(now.version).toBe(versionOf(repaired).version);
    expect(now.settings.equipment.maxLevel).toBe(5);
  });

  it('stores a name trimmed and in NFC', async () => {
    const [first, ...others] = VERSION_2.startingPoints;
    const renamed = { ...first, name: ' Laptop u rodziców ' };
    const settings = { ...VERSION_2, startingPoints: [renamed, ...others] };

    const response = await save(settings);

    expect(response.status).toBe(201);
    const stored = versionOf(response).settings.startingPoints[0]?.name;
    expect(stored).toBe('Laptop u rodziców');
  });

  it('keeps a career on the version it started with; the next career plays the new one', async () => {
    await insertSituation(sql);
    const career = {
      nickname: 'Wąsaty_Dzik77',
      gender: 'male',
      startingPointId: 'normal',
    };
    const start = () => call('POST', '/api/careers', { body: career });
    expect((await start()).status).toBe(201);

    const saved = versionOf(await save({ ...VERSION_2, livingCosts: 150 }));
    expect((await start()).status).toBe(201);

    const { rows } = await sql.query<{ version: number }>(
      'SELECT settings_version_id AS version FROM careers ORDER BY created_at',
    );
    expect(rows.map((row) => row.version)).toEqual([2, saved.version]);
    const config = (await call('GET', '/api/config')).body as GameConfig;
    expect(config.settingsVersion).toBe(saved.version);
  });
});

describe('the other settings', () => {
  it('reads them with the latest change', async () => {
    const response = await as(owner).get(OTHER);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      settings: SEEDED_OTHER,
      updatedAt: expect.any(String),
      updatedBy: 'system',
    });
  });

  it('replaces them, and only a value that changes gets the login', async () => {
    const supportLink = 'https://buymeacoffee.com/streamer';

    const response = await putOther({ supportLink, rankingSize: 50 });

    expect(response.status).toBe(200);
    const body = otherOf(response);
    expect(body.settings).toEqual({
      ...SEEDED_OTHER,
      supportLink,
      rankingSize: 50,
    });
    expect(body.updatedBy).toBe(OWNER);
    expect(await otherRows()).toEqual({
      abandonedCareerDays: 'system',
      nicknameMaxLength: 'system',
      nicknameMinLength: 'system',
      rankingSize: OWNER,
      supportLink: OWNER,
      thresholdPresets: 'system',
    });
    const config = (await call('GET', '/api/config')).body as GameConfig;
    expect(config.supportLink).toBe(supportLink);
  });

  it('writes nothing when nothing changes', async () => {
    const before = otherOf(await as(owner).get(OTHER));

    const response = await putOther({});

    expect(response.status).toBe(200);
    expect(otherOf(response)).toEqual(before);
  });

  it('stores a support link taken away as the JSON null', async () => {
    await putOther({ supportLink: 'https://buymeacoffee.com/streamer' });

    const response = await putOther({ supportLink: null });

    expect(otherOf(response).settings.supportLink).toBeNull();
    const { rows } = await sql.query<{ isNull: boolean }>(
      `SELECT value = 'null'::jsonb AS "isNull" FROM other_settings
       WHERE key = 'supportLink'`,
    );
    expect(rows[0]?.isNull).toBe(true);
  });

  it('refuses values that break a rule with 400 and the path of each problem', async () => {
    const response = await putOther({
      supportLink: 'javascript:alert(1)',
      nicknameMinLength: 21,
    });

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
    expect(detailsOf(response)).toEqual(['supportLink', 'nicknameMinLength']);
    expect(otherOf(await as(owner).get(OTHER)).settings).toEqual(SEEDED_OTHER);
  });

  describe('the nickname limits against the nickname phrases', () => {
    // The longest phrase has 8 characters; the shortest nickname is `Zły_Kot`, 7 characters.
    beforeEach(async () => {
      await insertPhrases(sql, ['Wąsaty', 'Zły'], ['Kot', 'Dzik1234']);
    });

    it('refuses a longest nickname a phrase does not fit with 409', async () => {
      const refused = await putOther({ nicknameMaxLength: 9 });
      expect(refused.status).toBe(409);
      expect(errorOf(refused)).toBe('conflict');
      expect((await otherRows()).nicknameMaxLength).toBe('system');

      expect((await putOther({ nicknameMaxLength: 10 })).status).toBe(200);
    });

    it('refuses a shortest nickname the generator cannot reach with 409', async () => {
      const refused = await putOther({ nicknameMinLength: 8 });
      expect(refused.status).toBe(409);
      expect(errorOf(refused)).toBe('conflict');

      expect((await putOther({ nicknameMinLength: 7 })).status).toBe(200);
    });

    it('checks them only when a limit changes', async () => {
      await sql.query(
        `UPDATE other_settings SET value = '9'::jsonb WHERE key = 'nicknameMaxLength'`,
      );

      const response = await putOther({
        nicknameMaxLength: 9,
        rankingSize: 50,
      });

      expect(response.status).toBe(200);
    });

    it('makes the next phrase follow the new longest nickname', async () => {
      expect((await putOther({ nicknameMaxLength: 10 })).status).toBe(200);

      const phrase = await as(owner).post(PHRASES, {
        text: 'Dziewięćx',
        kind: 'ending',
      });

      expect(phrase.status).toBe(400);
      expect(detailsOf(phrase)).toEqual(['text']);
    });

    it('makes the next phrase keep the new shortest nickname', async () => {
      expect((await putOther({ nicknameMinLength: 7 })).status).toBe(200);

      // 2 letters, `_` and the 3 of `Kot` make 6.
      const short = await as(owner).post(PHRASES, {
        text: 'Ab',
        kind: 'beginning',
      });
      expect(short.status).toBe(400);
      expect(detailsOf(short)).toEqual(['text']);
      const enough = await as(owner).post(PHRASES, {
        text: 'Abc',
        kind: 'beginning',
      });
      expect(enough.status).toBe(201);
    });

    it('measures a phrase against the other kind without the phrase itself', async () => {
      expect((await putOther({ nicknameMinLength: 7 })).status).toBe(200);
      const { rows } = await sql.query<{ id: string }>(
        `SELECT id FROM nickname_phrases WHERE text = 'Kot'`,
      );

      // `Kot` becomes the beginning `Kt`: the endings left start at the 8 of `Dzik1234`.
      const moved = await as(owner).put(`${PHRASES}/${rows[0]?.id}`, {
        text: 'Kt',
        kind: 'beginning',
      });

      expect(moved.status).toBe(200);
    });
  });

  it('keeps the nickname limits of one save when two come at the same moment', async () => {
    const responses = await Promise.all([
      putOther({ nicknameMinLength: 3, nicknameMaxLength: 4 }),
      putOther({ nicknameMinLength: 10, nicknameMaxLength: 20 }),
    ]);

    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    const { settings } = otherOf(await as(owner).get(OTHER));
    const limits = [settings.nicknameMinLength, settings.nicknameMaxLength];
    expect([
      [3, 4],
      [10, 20],
    ]).toContainEqual(limits);
  });
});
