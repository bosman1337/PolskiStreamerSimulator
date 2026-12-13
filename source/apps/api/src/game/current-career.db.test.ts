import { Logger, type INestApplication } from '@nestjs/common';
import type {
  ApiErrorBody,
  CareerView,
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
  vi,
} from 'vitest';
import { insertPhrases, insertSituation } from '../../test/content-fixtures.js';
import { call, GAME_ORIGIN, startGameApp } from '../../test/game-app.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import {
  scriptedRandom,
  type ScriptedRandom,
} from '../../test/scripted-random.js';
import type { Sent } from '../../test/send.js';
import type { Random } from '../rules/index.js';

// `GET /api/careers/current` through the whole app on a database of its own: the career of a
// token and its pending step as the game draws them. Careers are made with the real
// `POST /api/careers`, so the step shown is the step that was stored with the career.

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

/** Always the lowest number: the draws of a test that does not look at them. */
const lowest: Random = { int: (min) => min };

beforeEach(async () => {
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM nickname_phrases');
  await sql.query('DELETE FROM masked_words');
  await sql.query('DELETE FROM statuses');
  await sql.query('DELETE FROM settings_versions WHERE id > 1');
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const VALID: CreateCareerRequest = {
  nickname: 'Wąsaty_Dzik77',
  gender: 'female',
  startingPointId: 'normal',
};

async function run(random: Random = lowest): Promise<INestApplication> {
  app = await startGameApp(database.url, random);
  return app;
}

/** Starts a career and gives its token. */
async function startCareer(body: CreateCareerRequest = VALID): Promise<string> {
  const response = await call(app!, 'POST', '/api/careers', { body });
  expect(response.status).toBe(201);
  return (response.body as CreateCareerResponse).token;
}

function current(
  token: string | undefined,
  headers: Record<string, string> = {},
): Promise<Sent> {
  return call(app!, 'GET', '/api/careers/current', {
    headers: {
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      ...headers,
    },
  });
}

async function viewOf(token: string, headers: Record<string, string> = {}) {
  const response = await current(token, headers);
  expect(response.status).toBe(200);
  return response.body as CareerView;
}

describe('GET /api/careers/current', () => {
  describe('the token', () => {
    it.each([
      ['no Authorization header', undefined],
      ['a header that is not a token', 'Bearer not-a-token'],
      ['another scheme', `Basic ${'a'.repeat(43)}`],
      ['a token of no career', `Bearer ${'a'.repeat(43)}`],
    ])('is refused with 401 for %s, all alike', async (_name, header) => {
      await run();
      await insertSituation(sql);
      await startCareer();

      const response = await call(app!, 'GET', '/api/careers/current', {
        headers: header === undefined ? {} : { authorization: header },
      });

      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({
        statusCode: 401,
        error: 'unauthorized',
        message: 'A career token is needed.',
      });
      expect(response.headers['www-authenticate']).toBe('Bearer');
    });

    it('belongs to one career: another career has its own view', async () => {
      await run();
      await insertSituation(sql);
      const first = await startCareer({ ...VALID, nickname: 'Pierwszy' });
      const second = await startCareer({ ...VALID, nickname: 'Drugi' });

      expect((await viewOf(first)).nickname).toBe('Pierwszy');
      expect((await viewOf(second)).nickname).toBe('Drugi');
    });

    it('accepts the scheme in any case, and then needs the exact token', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();

      for (const scheme of ['bearer', 'BEARER']) {
        const ok = await call(app!, 'GET', '/api/careers/current', {
          headers: { authorization: `${scheme} ${token}` },
        });
        expect(ok.status).toBe(200);
      }
      const wrongCase = await call(app!, 'GET', '/api/careers/current', {
        headers: { authorization: `Bearer ${token.toUpperCase()}` },
      });
      expect(wrongCase.status).toBe(401);
    });

    it('does not find a career that was deleted', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();
      await sql.query('DELETE FROM careers');

      expect((await current(token)).status).toBe(401);
    });
  });

  describe('a career that has just started', () => {
    it('shows the career, its stats and the situation of week 1, not to be cached', async () => {
      await run();
      await insertSituation(sql, { text: 'Dzwoni streamer. Co robisz?' });
      const token = await startCareer();

      const response = await current(token);

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toMatchObject({
        revision: 0,
        nickname: 'Wąsaty_Dzik77',
        gender: 'female',
        startingPoint: { id: 'normal', name: 'Odłożone z magazynu' },
        settingsVersion: 1,
        careerLengthWeeks: 52,
        week: 1,
        maxEquipmentLevel: 5,
        activeEffects: [],
        statuses: [],
        activeSponsor: null,
        step: {
          kind: 'situation',
          extra: false,
          text: 'Dzwoni streamer. Co robisz?',
          chat: [],
          choices: [
            {
              kind: 'rolled',
              label: 'Odbierasz',
              cost: 0,
              locks: [],
              check: {
                situationType: 'talking',
                item: 'microphone',
                threshold: 12,
              },
            },
            { kind: 'noRoll', label: 'Pomijasz', cost: 0, locks: [] },
          ],
        },
      });
    });

    it('shows every effect of every tier before the choice and no outcome text', async () => {
      await run();
      await insertSituation(sql, { outcomeText: 'Tajny wynik' });
      const token = await startCareer();

      const response = await current(token);

      const { step } = response.body as CareerView;
      if (step.kind !== 'situation') throw new Error('not a situation');
      const rolled = step.choices[0];
      if (rolled?.kind !== 'rolled') throw new Error('not rolled');
      expect(rolled.effects.success).toEqual([
        { kind: 'subscriptions', amount: 10 },
      ]);
      expect(rolled.effects.criticalFailure).toEqual([]);
      expect(JSON.stringify(response.body)).not.toContain('Tajny wynik');
      expect(JSON.stringify(response.body)).not.toContain('Pominięte.');
    });

    it('is the same answer every time and writes nothing', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();
      const before = await sql.query(
        'SELECT version, updated_at, pending_step FROM careers',
      );

      const first = await current(token);
      const second = await current(token);

      expect(second.body).toEqual(first.body);
      const after = await sql.query(
        'SELECT version, updated_at, pending_step FROM careers',
      );
      expect(after.rows).toEqual(before.rows);
    });

    it('keeps the names of the side characters it was started with', async () => {
      await insertSituation(sql, {
        text: 'Streamer {{nazwa}} wyzywa {{gracz}}.',
      });
      await insertPhrases(sql, ['Szalony', 'Wąsaty'], ['Bóbr', 'Dzik']);
      const random: ScriptedRandom = scriptedRandom(0, 1, 1, 100);
      await run(random);
      const token = await startCareer();

      const first = (await viewOf(token)).step;
      const second = (await viewOf(token)).step;

      expect(first).toMatchObject({
        text: 'Streamer Wąsaty_Dzik wyzywa Wąsaty_Dzik77.',
      });
      expect(second).toEqual(first);
      random.assertDone();
    });

    it('shows the situation as it was when the career started, not as it is now', async () => {
      await run();
      const { id } = await insertSituation(sql, {
        text: 'Tekst z chwili startu',
      });
      const token = await startCareer();

      await sql.query(
        `UPDATE situations SET text = 'Zmieniony', deleted_at = now() WHERE id = $1`,
        [id],
      );
      await sql.query(`UPDATE choices SET label = 'Inna etykieta'`);

      const { step } = await viewOf(token);
      expect(step).toMatchObject({
        text: 'Tekst z chwili startu',
        choices: [{ label: 'Odbierasz' }, { label: 'Pomijasz' }],
      });
    });
  });

  describe('the settings of the career', () => {
    it('are the ones it started on, also after a newer version is saved', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();
      await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT jsonb_set(jsonb_set(settings, '{careerLengthWeeks}', '10'::jsonb), '{startingPoints,1,name}', '"Zmieniona nazwa"'::jsonb), 'owner'
         FROM settings_versions WHERE id = 1`,
      );

      const view = await viewOf(token);

      expect(view.settingsVersion).toBe(1);
      expect(view.careerLengthWeeks).toBe(52);
      expect(view.startingPoint.name).toBe('Odłożone z magazynu');
    });
  });

  describe('what a choice costs and needs', () => {
    it('locks a choice that costs more than the money, and names a status the career lacks', async () => {
      await run();
      const { rolledChoiceId } = await insertSituation(sql, { cost: 999999 });
      const { rows } = await sql.query(
        `INSERT INTO statuses (name) VALUES ('Sieć Partnerów Streamu') RETURNING id`,
      );
      await sql.query(
        `UPDATE choices SET required_status_id = $1 WHERE id = $2`,
        [rows[0].id, rolledChoiceId],
      );
      const token = await startCareer();

      const { step } = await viewOf(token);

      if (step.kind !== 'situation') throw new Error('not a situation');
      expect(step.choices[0]?.locks).toEqual([
        {
          reason: 'status',
          statusId: rows[0].id,
          statusName: 'Sieć Partnerów Streamu',
        },
        { reason: 'money', cost: 999999 },
      ]);
      expect(step.choices[1]?.locks).toEqual([]);
    });
  });

  describe('held statuses', () => {
    it('are shown with their names, descriptions and effects without an end', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();
      const { rows } = await sql.query(
        `INSERT INTO statuses (name, description, effects)
         VALUES ('Sieć Partnerów Streamu', 'Jesteś w sieci.', $1::jsonb) RETURNING id`,
        [JSON.stringify([{ kind: 'weeklyPayment', amount: 150 }])],
      );
      await sql.query(
        `INSERT INTO career_statuses (career_id, status_id, acquired_week)
         SELECT id, $1, 1 FROM careers`,
        [rows[0].id],
      );

      expect((await viewOf(token)).statuses).toEqual([
        {
          id: rows[0].id,
          name: 'Sieć Partnerów Streamu',
          description: 'Jesteś w sieci.',
          effects: [{ kind: 'weeklyPayment', amount: 150, weeks: null }],
        },
      ]);
    });

    it('is shown without its description, with a log line, for a held status that names a character when the content has no phrases to name it', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();
      const { rows } = await sql.query(
        `INSERT INTO statuses (name, description) VALUES ('Sieć', '{{nazwa}} Cię wspiera.') RETURNING id`,
      );
      await sql.query(
        `INSERT INTO career_statuses (career_id, status_id, acquired_week)
         SELECT id, $1, 1 FROM careers`,
        [rows[0].id],
      );
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      try {
        const response = await current(token);

        expect(response.status).toBe(200);
        expect((response.body as CareerView).statuses).toMatchObject([
          { id: rows[0].id, name: 'Sieć', description: '' },
        ]);
        expect(warn.mock.calls.map((entry) => String(entry[0]))).toEqual([
          `status ${rows[0].id}: description cannot be filled (the phrase list needs a beginning and an ending)`,
        ]);
      } finally {
        warn.mockRestore();
      }
    });

    it('are still named when the status was hidden from the content since', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();
      const { rows } = await sql.query(
        `INSERT INTO statuses (name, deleted_at) VALUES ('Ukryty', now()) RETURNING id`,
      );
      await sql.query(
        `INSERT INTO career_statuses (career_id, status_id, acquired_week)
         SELECT id, $1, 1 FROM careers`,
        [rows[0].id],
      );

      expect((await viewOf(token)).statuses).toMatchObject([
        { name: 'Ukryty' },
      ]);
    });
  });

  describe('a career that has ended', () => {
    it('shows its summary, the score and a ranking entry that was not made yet', async () => {
      await run();
      await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT jsonb_set(settings, '{careerLengthWeeks}', '1'::jsonb), 'owner'
         FROM settings_versions WHERE id = 1`,
      );
      const token = await startCareer();

      const view = await viewOf(token);

      expect(view.step).toMatchObject({
        kind: 'summary',
        endReason: 'completed',
        endingText: null,
        weeksSurvived: 1,
        ranking: { submitted: false, suggestedNick: 'Wąsaty_Dzik77' },
        score: { weeks: { value: 1, weight: 100, points: 100 } },
      });
      if (view.step.kind !== 'summary') throw new Error('not a summary');
      expect(view.step.lastSettlement).toMatchObject({ week: 1 });
      expect(view.step.score.total).toBe(
        Math.floor((view.step.score.sum * 140) / 100),
      );
    });
  });

  describe('streamer-friendly mode', () => {
    beforeEach(async () => {
      for (const [word, stem] of [
        ['kabanos', false],
        ['dzik', true],
        ['żubr', false],
      ] as const) {
        await sql.query(
          'INSERT INTO masked_words (word, is_stem) VALUES ($1, $2)',
          [word, stem],
        );
      }
    });

    it('masks every text of the view when the header asks for it', async () => {
      await run();
      await insertSituation(sql, {
        text: 'Streamer kupuje kabanos od {{gracz}}.',
        label: 'Kup kabanos',
      });
      const token = await startCareer({ ...VALID, nickname: 'Superkabanos' });

      const view = await viewOf(token, { 'x-streamer-mode': '1' });

      expect(view.nickname).toBe('S***********');
      expect(view.step).toMatchObject({
        text: 'Streamer kupuje k****** od S***********.',
        choices: [{ label: 'Kup k******' }, {}],
      });
    });

    it('is off without the header, and with any value but 1', async () => {
      await run();
      await insertSituation(sql, { text: 'Streamer kupuje kabanos.' });
      const token = await startCareer({ ...VALID, nickname: 'Superkabanos' });

      const modes: Record<string, string>[] = [
        {},
        { 'x-streamer-mode': '0' },
        { 'x-streamer-mode': 'true' },
      ];
      for (const headers of modes) {
        const view = await viewOf(token, headers);
        expect(view.nickname).toBe('Superkabanos');
        expect(view.step).toMatchObject({ text: 'Streamer kupuje kabanos.' });
      }
    });

    it('masks a nickname that was typed with combining marks, because it is stored as one letter each', async () => {
      await run();
      await insertSituation(sql);
      // "Z" and a combining dot above, then "ubr": the listed word "żubr" in decomposed form.
      const token = await startCareer({
        ...VALID,
        nickname: 'Z\u0307ubr_Bo\u0301br',
      });

      const masked = await viewOf(token, { 'x-streamer-mode': '1' });
      const plain = await viewOf(token);

      expect(plain.nickname).toBe('Żubr_Bóbr');
      expect(masked.nickname).toBe('Ż********');
    });

    it('masks the starting point and the suggested nick of the ranking too', async () => {
      await run();
      await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT jsonb_set(jsonb_set(settings, '{careerLengthWeeks}', '1'::jsonb), '{startingPoints,1,name}', '"Dzik na start"'::jsonb), 'owner'
         FROM settings_versions WHERE id = 1`,
      );
      const token = await startCareer({ ...VALID, nickname: 'Superkabanos' });

      const view = await viewOf(token, { 'x-streamer-mode': '1' });

      expect(view.startingPoint.name).toBe('D*** na start');
      expect(view.step).toMatchObject({
        ranking: { submitted: false, suggestedNick: 'S***********' },
      });
    });
  });

  describe('a career that cannot be shown', () => {
    it('is a 500 with nothing about the career in it, when it has no pending step', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();
      await sql.query('UPDATE careers SET pending_step = NULL');

      const response = await current(token);

      expect(response.status).toBe(500);
      expect((response.body as ApiErrorBody).error).toBe('internal_error');
      expect(JSON.stringify(response.body)).not.toContain('Wąsaty');
    });

    it('is a 500 when the stored step is damaged', async () => {
      await run();
      await insertSituation(sql);
      const token = await startCareer();
      await sql.query(
        `UPDATE careers SET pending_step = '{"step":{"kind":"situation"}}'::jsonb`,
      );

      expect((await current(token)).status).toBe(500);
    });
  });

  describe('from the game', () => {
    it('can be called from the game with the token and the mode, and from no other site', async () => {
      await run();
      const allowed = await call(app!, 'OPTIONS', '/api/careers/current', {
        headers: {
          origin: GAME_ORIGIN,
          'access-control-request-method': 'GET',
          'access-control-request-headers': 'authorization,x-streamer-mode',
        },
      });
      expect(allowed.status).toBe(204);
      expect(allowed.headers['access-control-allow-origin']).toBe(GAME_ORIGIN);
      expect(String(allowed.headers['access-control-allow-headers'])).toMatch(
        /authorization/i,
      );
      // The mode header is what masks the view: an allow-list added later must keep it.
      expect(String(allowed.headers['access-control-allow-headers'])).toMatch(
        /x-streamer-mode/i,
      );

      const refused = await call(app!, 'OPTIONS', '/api/careers/current', {
        headers: {
          origin: 'https://evil.example.test',
          'access-control-request-method': 'GET',
        },
      });
      expect(refused.headers['access-control-allow-origin']).toBeUndefined();
    });
  });
});
