import { createHash } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type {
  ApiErrorBody,
  CreateCareerRequest,
  CreateCareerResponse,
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
} from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import {
  call,
  GAME_ORIGIN,
  nextAddress,
  startGameApp,
} from '../../test/game-app.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import { insertSituation } from '../../test/content-fixtures.js';
import type { Random } from '../rules/index.js';
import type { Sent } from '../../test/send.js';
import { hashCareerToken } from './career-token.js';

// Starting a career (`POST /api/careers`) through the whole app on a database of its own: the
// token is sent once and only its hash is stored, the career is tied to the newest settings
// version and starts with what its starting point gives, and a request that breaks a rule
// stores nothing.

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

let app: INestApplication;

/** Always the lowest number: the draws of a test that does not look at them. */
const lowest: Random = { int: (min) => min };

beforeEach(async () => {
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM settings_versions WHERE id > 1');
  for (const [key, value] of [
    ['nicknameMinLength', '3'],
    ['nicknameMaxLength', '20'],
  ]) {
    await sql.query(
      'UPDATE other_settings SET value = $2::jsonb WHERE key = $1',
      [key, value],
    );
  }
  await sql.query('DELETE FROM situations');
  // One situation to open the first week with; its draw is not what these tests are about.
  await insertSituation(sql);
  app = await startGameApp(database.url, lowest);
});

afterEach(async () => {
  await app.close();
});

const VALID: CreateCareerRequest = {
  nickname: 'Wąsaty_Dzik77',
  gender: 'male',
  startingPointId: 'normal',
};

function start(
  body: unknown = VALID,
  extra: { headers?: Record<string, string>; address?: string } = {},
): Promise<Sent> {
  return call(app, 'POST', '/api/careers', {
    body: body as object,
    ...extra,
  });
}

async function careerRows(): Promise<Record<string, unknown>[]> {
  const { rows } = await sql.query('SELECT * FROM careers ORDER BY created_at');
  return rows;
}

describe('POST /api/careers', () => {
  it('answers 201 with a token, once, and not to be cached', async () => {
    const response = await start();

    expect(response.status).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store');
    const body = response.body as CreateCareerResponse;
    expect(Object.keys(body)).toEqual(['token']);
    expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('stores only the hash of the token', async () => {
    const response = await start();
    const { token } = response.body as CreateCareerResponse;

    const rows = await careerRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token_hash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
    expect(rows[0]?.token_hash).toBe(hashCareerToken(token));
    // The token is nowhere in the row, in any column.
    expect(JSON.stringify(rows[0])).not.toContain(token);
    const { rows: found } = await sql.query(
      'SELECT count(*)::int AS n FROM careers c WHERE c::text LIKE $1',
      [`%${token}%`],
    );
    expect(found[0]?.n).toBe(0);
  });

  it('gives every career a token of its own', async () => {
    const first = (await start()).body as CreateCareerResponse;
    const second = (await start()).body as CreateCareerResponse;
    expect(first.token).not.toBe(second.token);
    const hashes = (await careerRows()).map((row) => row.token_hash);
    expect(new Set(hashes).size).toBe(2);
  });

  it.each(DEFAULT_SETTINGS.startingPoints)(
    'starts on the starting point $id with its money, equipment and subscriptions',
    async (point) => {
      const response = await start({ ...VALID, startingPointId: point.id });
      expect(response.status).toBe(201);

      const [row] = await careerRows();
      expect(row).toMatchObject({
        nickname: VALID.nickname,
        gender: 'male',
        starting_point: point.id,
        settings_version_id: 1,
        week: 1,
        money: point.money,
        subscriptions: point.subscriptions,
        microphone_level: point.equipment.microphone,
        camera_level: point.equipment.camera,
        computer_level: point.equipment.computer,
        monitor_level: point.equipment.monitor,
        odklejka: DEFAULT_SETTINGS.startingOdklejka,
        version: 0,
        active_effects: [],
        active_sponsor: null,
        end_reason: null,
        ended_at: null,
      });
    },
  );

  it('stores the gender of the request', async () => {
    await start({ ...VALID, gender: 'female' });
    const [row] = await careerRows();
    expect(row?.gender).toBe('female');
  });

  it('keeps a nickname with letters from any language and an emoji as it is', async () => {
    await start({ ...VALID, nickname: 'Żółw 🐢 Łódź' });
    const [row] = await careerRows();
    expect(row?.nickname).toBe('Żółw 🐢 Łódź');
  });

  describe('a nickname typed with combining marks', () => {
    // Z + dot above, o + acute, ł, c + acute: 'Żółć' in NFD, seven code points.
    const NFD = 'Z\u0307o\u0301\u0142c\u0301';
    const NFC = 'Żółć';

    it('is stored in NFC, and its length is that of the letters seen', async () => {
      expect([...NFD]).toHaveLength(7);
      expect((await start({ ...VALID, nickname: NFD })).status).toBe(201);
      const [row] = await careerRows();
      expect(row?.nickname).toBe(NFC);
      expect([...(row?.nickname as string)]).toHaveLength(4);
    });

    it('is not refused as too long when its letters fit the limit', async () => {
      const twenty = 'o\u0301'.repeat(20);
      expect([...twenty]).toHaveLength(40);
      expect((await start({ ...VALID, nickname: twenty })).status).toBe(201);
      const [row] = await careerRows();
      expect(row?.nickname).toBe('ó'.repeat(20));
    });

    it('is refused as too short when its letters are too few', async () => {
      // Two letters seen, four code points before NFC.
      const response = await start({ ...VALID, nickname: 'o\u0301o\u0301' });
      expect(response.status).toBe(400);
      await sql.query('DELETE FROM careers');
    });
  });

  describe('the settings version', () => {
    async function newerVersion(
      changes: Record<string, string>,
    ): Promise<number> {
      let expression = 'settings';
      for (const [path, value] of Object.entries(changes)) {
        expression = `jsonb_set(${expression}, '{${path}}', '${value}'::jsonb)`;
      }
      const { rows } = await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT ${expression}, 'owner' FROM settings_versions WHERE id = 1
         RETURNING id`,
      );
      return rows[0].id as number;
    }

    it('is the newest one when the career starts, with its starting point', async () => {
      const id = await newerVersion({
        startingOdklejka: '35',
        startingPoints: JSON.stringify([
          {
            id: 'normal',
            name: 'Nowy start',
            money: 777,
            equipment: { microphone: 3, camera: 2, computer: 1, monitor: 4 },
            subscriptions: 99,
            scoreMultiplierPercent: 150,
          },
        ]),
      });

      expect((await start()).status).toBe(201);
      const [row] = await careerRows();
      expect(row).toMatchObject({
        settings_version_id: id,
        money: 777,
        subscriptions: 99,
        microphone_level: 3,
        camera_level: 2,
        computer_level: 1,
        monitor_level: 4,
        odklejka: 35,
      });
    });

    it('does not change for a career that is already playing when a newer one is saved', async () => {
      await start();
      const id = await newerVersion({ startingOdklejka: '10' });
      await start();

      const rows = await careerRows();
      expect(rows.map((row) => row.settings_version_id)).toEqual([1, id]);
      expect(rows.map((row) => row.odklejka)).toEqual([50, 10]);
    });

    it('uses a starting point of the newest version, so one that is gone is refused', async () => {
      await newerVersion({
        startingPoints: JSON.stringify([
          {
            id: 'only',
            name: 'Jedyny',
            money: 1,
            equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
            subscriptions: 1,
            scoreMultiplierPercent: 100,
          },
        ]),
      });

      const gone = await start({ ...VALID, startingPointId: 'normal' });
      expect(gone.status).toBe(400);
      expect((await start({ ...VALID, startingPointId: 'only' })).status).toBe(
        201,
      );
    });
  });

  describe('a request that breaks a rule', () => {
    function expectRefused(response: Sent, ...paths: string[]): void {
      expect(response.status).toBe(400);
      const body = response.body as ApiErrorBody;
      expect(body.error).toBe('validation_failed');
      expect(body.details?.map((detail) => detail.path).sort()).toEqual(
        [...paths].sort(),
      );
    }

    afterEach(async () => {
      // Whatever a refused request was, it stored nothing.
      expect(await careerRows()).toEqual([]);
    });

    it('is refused for a nickname that is too short', async () => {
      expectRefused(await start({ ...VALID, nickname: 'ab' }), 'nickname');
    });

    it('is refused for a nickname that is too long, counted in code points', async () => {
      expectRefused(
        await start({ ...VALID, nickname: 'a'.repeat(21) }),
        'nickname',
      );
      expectRefused(
        await start({ ...VALID, nickname: '😀'.repeat(21) }),
        'nickname',
      );
    });

    it('is refused for a nickname with a character that is not allowed', async () => {
      for (const nickname of [
        'ab\ncd',
        'ab\u200Bcd',
        ' abc',
        'abc ',
        'ab  c',
      ]) {
        expectRefused(await start({ ...VALID, nickname }), 'nickname');
      }
    });

    it('is refused for a nickname beyond any limit, before it is measured', async () => {
      expectRefused(
        await start({ ...VALID, nickname: 'a'.repeat(5000) }),
        'nickname',
      );
    });

    it('follows the limits of the settings, not fixed numbers', async () => {
      await sql.query(
        `UPDATE other_settings SET value = '6'::jsonb WHERE key = 'nicknameMinLength'`,
      );
      await sql.query(
        `UPDATE other_settings SET value = '8'::jsonb WHERE key = 'nicknameMaxLength'`,
      );
      expectRefused(await start({ ...VALID, nickname: 'abcde' }), 'nickname');
      expectRefused(
        await start({ ...VALID, nickname: 'abcdefghi' }),
        'nickname',
      );
      expect((await start({ ...VALID, nickname: 'abcdef' })).status).toBe(201);
      await sql.query('DELETE FROM careers');
    });

    it('is refused for a starting point that does not exist', async () => {
      expectRefused(
        await start({ ...VALID, startingPointId: 'impossible' }),
        'startingPointId',
      );
    });

    it('says everything that is wrong at once', async () => {
      expectRefused(
        await start({ ...VALID, nickname: 'x', startingPointId: 'nope' }),
        'nickname',
        'startingPointId',
      );
    });

    it('is refused for a gender that does not exist', async () => {
      expectRefused(await start({ ...VALID, gender: 'other' }), 'gender');
    });

    it('is refused for a missing field, a field of the wrong type and a key it does not know', async () => {
      expectRefused(
        await start({ gender: 'male', startingPointId: 'normal' }),
        'nickname',
      );
      expectRefused(await start({ ...VALID, nickname: 12345 }), 'nickname');
      expectRefused(
        await start({ ...VALID, startingPointId: '' }),
        'startingPointId',
      );
      expectRefused(await start({ ...VALID, extra: true }), '');
    });

    it('is refused for a body that is not an object', async () => {
      expect((await start('[]')).status).toBe(400);
      expect((await start('null')).status).toBe(400);
    });

    it('never repeats the nickname in the answer', async () => {
      const response = await start({
        ...VALID,
        nickname: 'Zaq\u200Bwsxcde',
        startingPointId: 'secret-point',
      });
      expect(response.status).toBe(400);
      const text = JSON.stringify(response.body);
      expect(text).not.toContain('Zaq');
      expect(text).not.toContain('secret-point');
    });
  });

  it('is limited per address, apart from the general limit', async () => {
    const address = nextAddress();
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 21; attempt++) {
      statuses.push((await start(VALID, { address })).status);
    }
    expect(statuses.slice(0, 20).every((status) => status === 201)).toBe(true);
    expect(statuses[20]).toBe(429);
    // Another address is not affected.
    expect((await start()).status).toBe(201);
  });

  it('can be called from the game, and from no other site', async () => {
    const allowed = await call(app, 'OPTIONS', '/api/careers', {
      headers: {
        origin: GAME_ORIGIN,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type,x-streamer-mode',
      },
    });
    expect(allowed.status).toBe(204);
    expect(allowed.headers['access-control-allow-origin']).toBe(GAME_ORIGIN);

    const refused = await call(app, 'OPTIONS', '/api/careers', {
      headers: {
        origin: 'https://evil.example.test',
        'access-control-request-method': 'POST',
      },
    });
    expect(refused.headers['access-control-allow-origin']).toBeUndefined();
  });
});
