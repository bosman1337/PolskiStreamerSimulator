import { Logger, type INestApplication } from '@nestjs/common';
import type { ApiErrorBody, GameConfig, NicknameResponse } from '@pss/shared';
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
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { call, startGameApp } from '../../test/game-app.js';
import type { Random } from '../rules/index.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import { scriptedRandom } from '../../test/scripted-random.js';

// The start of the game API through the whole app on a database of its own (careers are
// committed here, and the other DB tests count rows): `GET /api/config`, `GET /api/nickname`.
// The chance is scripted, so the nicknames are known.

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

let app: INestApplication | undefined;

async function start(random: Random): Promise<INestApplication> {
  app = await startGameApp(database.url, random);
  return app;
}

const get = (
  application: INestApplication,
  url: string,
  headers: Record<string, string> = {},
) => call(application, 'GET', url, { headers });

const SEEDED_OTHER_SETTINGS = [
  ['nicknameMinLength', '3'],
  ['nicknameMaxLength', '20'],
  ['supportLink', 'null'],
] as const;

beforeEach(async () => {
  await sql.query('DELETE FROM settings_versions WHERE id > 1');
  await sql.query('DELETE FROM nickname_phrases');
  await sql.query('DELETE FROM masked_words');
  for (const [key, value] of SEEDED_OTHER_SETTINGS) {
    await sql.query(
      'UPDATE other_settings SET value = $2::jsonb WHERE key = $1',
      [key, value],
    );
  }
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function addPhrases(
  phrases: readonly (readonly ['beginning' | 'ending', string])[],
): Promise<void> {
  for (const [kind, text] of phrases) {
    await sql.query(
      'INSERT INTO nickname_phrases (kind, text) VALUES ($1::phrase_kind, $2)',
      [kind, text],
    );
  }
}

describe('GET /api/config', () => {
  it('gives the start screens what version 1 of the settings holds', async () => {
    const application = await start(scriptedRandom());
    const response = await get(application, '/api/config');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      settingsVersion: 1,
      careerLengthWeeks: 52,
      startingOdklejka: 50,
      startingPoints: DEFAULT_SETTINGS.startingPoints,
      nicknameMinLength: 3,
      nicknameMaxLength: 20,
      supportLink: null,
    } satisfies GameConfig);
  });

  it('follows the newest version of the settings and the other settings', async () => {
    const { rows } = await sql.query(
      `INSERT INTO settings_versions (settings, created_by_login)
       SELECT jsonb_set(jsonb_set(settings, '{careerLengthWeeks}', '30'), '{startingOdklejka}', '40'),
              'owner'
       FROM settings_versions WHERE id = 1
       RETURNING id`,
    );
    await sql.query(
      `UPDATE other_settings SET value = '"https://buycoffee.to/x"'::jsonb WHERE key = 'supportLink'`,
    );
    await sql.query(
      `UPDATE other_settings SET value = '25'::jsonb WHERE key = 'nicknameMaxLength'`,
    );
    const application = await start(scriptedRandom());

    const response = await get(application, '/api/config');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      // The number the database gave it: the versions above 1 are deleted before each test,
      // the one the migrations write among them, but a number is never given twice.
      settingsVersion: rows[0].id as number,
      careerLengthWeeks: 30,
      startingOdklejka: 40,
      nicknameMaxLength: 25,
      supportLink: 'https://buycoffee.to/x',
    });
  });

  it('is public: no token and no cookie are needed', async () => {
    const application = await start(scriptedRandom());
    expect((await get(application, '/api/config')).status).toBe(200);
  });

  describe('with a masked word in the name of a starting point', () => {
    beforeEach(async () => {
      await sql.query(`INSERT INTO masked_words (word) VALUES ('kabanos')`);
      await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT jsonb_set(settings, '{startingPoints,0,name}', '"Kabanos w domu"'), 'owner'
         FROM settings_versions WHERE id = 1`,
      );
    });

    const namesOf = (body: unknown): string[] =>
      (body as GameConfig).startingPoints.map((point) => point.name);

    it('masks the name in streamer-friendly mode, the same as the view of a career does', async () => {
      const application = await start(scriptedRandom());

      const response = await get(application, '/api/config', {
        'x-streamer-mode': '1',
      });

      expect(response.status).toBe(200);
      expect(namesOf(response.body)).toEqual([
        'K****** w domu',
        'Odłożone z magazynu',
        expect.any(String),
      ]);
    });

    it('changes nothing but the names in streamer-friendly mode', async () => {
      const application = await start(scriptedRandom());
      const plain = (await get(application, '/api/config')).body as GameConfig;

      const masked = (
        await get(application, '/api/config', { 'x-streamer-mode': '1' })
      ).body as GameConfig;

      const withoutNames = (config: GameConfig) => ({
        ...config,
        startingPoints: config.startingPoints.map((point) => ({
          ...point,
          name: '',
        })),
      });
      expect(withoutNames(masked)).toEqual(withoutNames(plain));
    });

    it('does not mask without the header, or with a value other than 1', async () => {
      const application = await start(scriptedRandom());

      const variants: Record<string, string>[] = [
        {},
        { 'x-streamer-mode': '0' },
      ];
      for (const headers of variants) {
        const response = await get(application, '/api/config', headers);
        expect(namesOf(response.body)[0]).toBe('Kabanos w domu');
      }
    });
  });
});

describe('GET /api/nickname', () => {
  it('makes a nickname from the phrase list with scripted draws', async () => {
    await addPhrases([
      ['beginning', 'Szalony'],
      ['beginning', 'Wąsaty'],
      ['ending', 'Kabanos'],
      ['ending', 'Dzik'],
    ]);
    // Phrases come in text order: the beginning with index 1 (Wąsaty), the ending with index 0
    // (Dzik), and the chance of a number misses (50 > 25).
    const random = scriptedRandom(1, 0, 50);
    const application = await start(random);

    const response = await get(application, '/api/nickname');
    expect(response.status).toBe(200);
    expect((response.body as NicknameResponse).nickname).toBe('Wąsaty_Dzik');
    random.assertDone();
  });

  it('adds the number when the chance of one hits', async () => {
    await addPhrases([
      ['beginning', 'Szalony'],
      ['ending', 'Kabanos'],
    ]);
    const random = scriptedRandom(0, 0, 25, 77);
    const application = await start(random);

    const response = await get(application, '/api/nickname');
    expect(response.body).toEqual({ nickname: 'Szalony_Kabanos77' });
    random.assertDone();
  });

  it('stays within the length limits of the settings', async () => {
    await sql.query(
      `UPDATE other_settings SET value = '12'::jsonb WHERE key = 'nicknameMaxLength'`,
    );
    await addPhrases([
      ['beginning', 'Przeogromny'],
      ['beginning', 'Mały'],
      ['ending', 'Kabanos'],
    ]);
    // The first candidate, Przeogromny_Kabanos, is 19 characters, so it is drawn again.
    const random = scriptedRandom(1, 0, 50, 0, 0, 50);
    const application = await start(random);

    const response = await get(application, '/api/nickname');
    expect(response.body).toEqual({ nickname: 'Mały_Kabanos' });
    random.assertDone();
  });

  it('does not avoid masked words without streamer-friendly mode', async () => {
    await addPhrases([
      ['beginning', 'Szalony'],
      ['ending', 'Kabanos'],
    ]);
    await sql.query(`INSERT INTO masked_words (word) VALUES ('kabanos')`);
    const random = scriptedRandom(0, 0, 50);
    const application = await start(random);

    const response = await get(application, '/api/nickname', {
      'x-streamer-mode': '0',
    });
    expect(response.body).toEqual({ nickname: 'Szalony_Kabanos' });
    random.assertDone();
  });

  it('never makes a nickname the mode would mask when the mode is on', async () => {
    await addPhrases([
      ['beginning', 'Szalony'],
      ['ending', 'Kabanos'],
      ['ending', 'Dzik'],
    ]);
    await sql.query(`INSERT INTO masked_words (word) VALUES ('kabanos')`);
    // Endings in text order are Dzik, Kabanos. The first candidate holds the listed word, so it
    // is drawn again.
    const random = scriptedRandom(0, 1, 50, 0, 0, 50);
    const application = await start(random);

    const response = await get(application, '/api/nickname', {
      'x-streamer-mode': '1',
    });
    expect(response.body).toEqual({ nickname: 'Szalony_Dzik' });
    random.assertDone();
  });

  it('answers 503 when the phrase list cannot make a nickname', async () => {
    const application = await start(scriptedRandom());
    const empty = await get(application, '/api/nickname');
    expect(empty.status).toBe(503);
    expect((empty.body as ApiErrorBody).error).toBe('service_unavailable');
  });

  it('answers 503 when a list holds only one kind of phrase', async () => {
    await addPhrases([['beginning', 'Szalony']]);
    const application = await start(scriptedRandom());
    const response = await get(application, '/api/nickname');
    expect(response.status).toBe(503);
  });

  it('logs what is missing when the list cannot make a nickname', async () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    try {
      const application = await start(scriptedRandom());
      await get(application, '/api/nickname');
      expect(warn.mock.calls.map((entry) => String(entry[0]))).toEqual([
        'no nickname can be generated: the phrase list needs a beginning and an ending',
      ]);
    } finally {
      warn.mockRestore();
    }
  });

  it('answers 500, not 503, for an error that is no fault of the content', async () => {
    await addPhrases([
      ['beginning', 'Szalony'],
      ['ending', 'Kabanos'],
    ]);
    const application = await start({
      int: () => {
        throw new TypeError('a bug');
      },
    });
    const response = await get(application, '/api/nickname');
    expect(response.status).toBe(500);
    expect((response.body as ApiErrorBody).error).toBe('internal_error');
  });

  it('answers 503 when every candidate is outside the limits', async () => {
    await sql.query(
      `UPDATE other_settings SET value = '5'::jsonb WHERE key = 'nicknameMaxLength'`,
    );
    await addPhrases([
      ['beginning', 'Przeogromny'],
      ['ending', 'Kabanos'],
    ]);
    // Twenty candidates, each three draws, none of them a number.
    const random = scriptedRandom(
      ...Array.from({ length: 20 }, () => [0, 0, 50]).flat(),
    );
    const application = await start(random);

    const response = await get(application, '/api/nickname');
    expect(response.status).toBe(503);
    expect(JSON.stringify(response.body)).not.toContain('Przeogromny');
    random.assertDone();
  });
});
