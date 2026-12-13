import { Logger, type INestApplication } from '@nestjs/common';
import type { ApiErrorBody, CreateCareerRequest } from '@pss/shared';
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
import { insertPhrases, insertSituation } from '../../test/content-fixtures.js';
import { call, startGameApp } from '../../test/game-app.js';
import type { Random } from '../rules/index.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import {
  scriptedRandom,
  type ScriptedRandom,
} from '../../test/scripted-random.js';
import { readEnvelope } from './step-record.js';

// The first step of a career (CAR-2): `POST /api/careers` makes it in the same INSERT as the
// career, so a career never exists without its pending step. The chance is scripted, so the
// drawn situation, sponsor and names are known.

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
let random: ScriptedRandom;

beforeEach(async () => {
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM sponsors');
  await sql.query('DELETE FROM nickname_phrases');
  await sql.query('DELETE FROM settings_versions WHERE id > 1');
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const VALID: CreateCareerRequest = {
  nickname: 'Wąsaty_Dzik77',
  gender: 'male',
  startingPointId: 'normal',
};

async function start(...script: number[]) {
  random = scriptedRandom(...script);
  app = await startGameApp(database.url, random);
  return call(app, 'POST', '/api/careers', { body: VALID });
}

async function theCareer() {
  const { rows } = await sql.query('SELECT * FROM careers');
  expect(rows).toHaveLength(1);
  return {
    row: rows[0] as Record<string, unknown>,
    envelope: readEnvelope(rows[0].pending_step),
  };
}

const NORMAL = DEFAULT_SETTINGS.startingPoints.find(
  (point) => point.id === 'normal',
)!;

describe('the first step of a career', () => {
  it('is the situation of week 1, stored with the career', async () => {
    const { id, rolledChoiceId, skipChoiceId } = await insertSituation(sql, {
      text: 'Dzwoni streamer. Co robisz?',
    });

    const response = await start(0);

    expect(response.status).toBe(201);
    random.assertDone();
    // One draw: the situation among the one that is eligible. Week 1 is not a sponsor week.
    expect(random.calls).toEqual([[0, 0]]);
    const { row, envelope } = await theCareer();
    expect(row).toMatchObject({
      week: 1,
      version: 0,
      money: NORMAL.money,
      subscriptions: NORMAL.subscriptions,
    });
    expect(envelope.madeBy).toBeNull();
    expect(envelope.step).toMatchObject({
      kind: 'situation',
      extra: false,
      cast: {},
      situation: { id, text: 'Dzwoni streamer. Co robisz?' },
    });
    if (envelope.step.kind !== 'situation') throw new Error('not a situation');
    // The whole situation as the editor saved it: both choices, the outcomes of every tier.
    const [rolled, skip] = envelope.step.situation.choices;
    expect(rolled).toMatchObject({
      id: rolledChoiceId,
      kind: 'rolled',
      label: 'Odbierasz',
      cost: 0,
      situationType: 'talking',
      threshold: 12,
      requirements: { odklejka: null, statusId: null },
    });
    if (rolled?.kind !== 'rolled') throw new Error('not rolled');
    expect(Object.keys(rolled.outcomes).sort()).toEqual([
      'criticalFailure',
      'criticalSuccess',
      'failure',
      'success',
    ]);
    expect(rolled.outcomes.success).toEqual({
      text: 'Wynik: success',
      effects: [{ kind: 'subscriptions', amount: 10 }],
    });
    expect(skip).toMatchObject({ id: skipChoiceId, kind: 'noRoll' });
  });

  it('numbers the situations in the order they were made, so a draw always means the same one', async () => {
    const first = await insertSituation(sql, { text: 'pierwsza' });
    await insertSituation(sql, { text: 'druga' });
    // The first was made last by the clock: it is number 1, the second number 0.
    await sql.query(
      `UPDATE situations SET created_at = now() + interval '1 hour' WHERE id = $1`,
      [first.id],
    );

    expect((await start(1)).status).toBe(201);

    expect(random.calls).toEqual([[0, 1]]);
    expect((await theCareer()).envelope.step).toMatchObject({
      situation: { id: first.id },
    });
  });

  it('keeps the situation as drawn when it is edited later', async () => {
    const { id } = await insertSituation(sql, {
      text: 'Tekst z chwili startu',
    });
    await start(0);

    await sql.query(
      `UPDATE situations SET text = 'Zmieniony', enabled = false WHERE id = $1`,
      [id],
    );

    const { envelope } = await theCareer();
    expect(envelope.step).toMatchObject({
      situation: { text: 'Tekst z chwili startu' },
    });
  });

  it('draws only situations that are enabled and not hidden, and that fit the odklejka', async () => {
    await insertSituation(sql, { text: 'wyłączona', enabled: false });
    const hidden = await insertSituation(sql, { text: 'ukryta' });
    await sql.query(`UPDATE situations SET deleted_at = now() WHERE id = $1`, [
      hidden.id,
    ]);
    await insertSituation(sql, { text: 'za wysoko', odklejka: [80, 100] });
    await insertSituation(sql, { text: 'od tygodnia 5', weeks: [5, null] });
    const fits = await insertSituation(sql, {
      text: 'pasuje',
      weeks: [null, 3],
    });

    expect((await start(0)).status).toBe(201);

    // Only one situation is eligible, so the only number the draw accepts is 0.
    expect(random.calls).toEqual([[0, 0]]);
    expect((await theCareer()).envelope.step).toMatchObject({
      situation: { id: fits.id, text: 'pasuje' },
    });
  });

  it('draws the names of the side characters once, for the placeholders the texts use', async () => {
    await insertSituation(sql, {
      text: 'Streamer {{nazwa}} wyzywa {{gracz}}.',
      label: 'Przyjmij wyzwanie od {{nazwa2}}',
    });
    await insertPhrases(sql, ['Szalony', 'Wąsaty'], ['Bóbr', 'Dzik']);

    // The situation, then for {{nazwa}}: beginning 1, ending 1, no number (100 > 25); then for
    // {{nazwa2}}: beginning 0, ending 0, no number.
    const response = await start(0, 1, 1, 100, 0, 0, 100);

    expect(response.status).toBe(201);
    random.assertDone();
    const { envelope } = await theCareer();
    expect(envelope.step).toMatchObject({
      kind: 'situation',
      cast: { nazwa: 'Wąsaty_Dzik', nazwa2: 'Szalony_Bóbr' },
    });
  });

  describe('in a sponsor week', () => {
    async function everyWeekIsASponsorWeek(): Promise<void> {
      await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT jsonb_set(settings, '{sponsorIntervalWeeks}', '1'::jsonb), 'owner'
         FROM settings_versions WHERE id = 1`,
      );
    }

    it('is the sponsor offer, stored as its terms were at the start', async () => {
      await everyWeekIsASponsorWeek();
      await insertSituation(sql);
      const { rows } = await sql.query(
        `INSERT INTO sponsors (name, description, odklejka_min, odklejka_max, effects)
         VALUES ('Kabanos Cola', 'Napój dla {{nazwa}}.', 0, 100, $1::jsonb) RETURNING id`,
        [
          JSON.stringify([
            { kind: 'money', amount: 500 },
            { kind: 'growth', percent: 50 },
          ]),
        ],
      );
      await insertPhrases(sql, ['Wąsaty'], ['Dzik']);

      // The chance succeeds (1 <= 75), the only sponsor is picked, and its description gets one
      // name: beginning 0, ending 0, no number.
      const response = await start(1, 0, 0, 0, 100);

      expect(response.status).toBe(201);
      random.assertDone();
      const { envelope } = await theCareer();
      expect(envelope.step).toEqual({
        kind: 'sponsorOffer',
        sponsor: {
          id: rows[0].id,
          name: 'Kabanos Cola',
          description: 'Napój dla {{nazwa}}.',
          effects: [
            { kind: 'money', amount: 500 },
            { kind: 'growth', percent: 50 },
          ],
        },
        cast: { nazwa: 'Wąsaty_Dzik' },
      });
    });

    it('goes on to the situation when the chance fails', async () => {
      await everyWeekIsASponsorWeek();
      await insertSituation(sql);
      await sql.query(
        `INSERT INTO sponsors (name, description) VALUES ('Kabanos Cola', 'x')`,
      );

      // 76 > 75: no offer, and the situation is drawn.
      expect((await start(76, 0)).status).toBe(201);

      random.assertDone();
      expect((await theCareer()).envelope.step.kind).toBe('situation');
    });
  });

  describe('when no situation is eligible', () => {
    it('is the weekly settlement, and the career starts the week settled', async () => {
      const response = await start();

      expect(response.status).toBe(201);
      random.assertDone();
      const { row, envelope } = await theCareer();
      expect(envelope.step.kind).toBe('betweenStreams');
      if (envelope.step.kind !== 'betweenStreams')
        throw new Error('unreachable');
      const { settlement } = envelope.step;
      expect(settlement).toMatchObject({
        week: 1,
        money: { before: NORMAL.money },
      });
      // The columns hold the state after the settlement, the step the settlement itself.
      expect(row).toMatchObject({
        week: 1,
        money: settlement.money.after,
        subscriptions: settlement.subscriptions.after,
        end_reason: null,
        ended_at: null,
      });
    });

    it('is the summary of a bankruptcy when the first settlement leaves the money below the limit', async () => {
      await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT jsonb_set(settings, '{bankruptcyLimit}', '100000'::jsonb), 'owner'
         FROM settings_versions WHERE id = 1`,
      );

      expect((await start()).status).toBe(201);

      const { row, envelope } = await theCareer();
      expect(envelope.step).toMatchObject({
        kind: 'summary',
        endingText: null,
      });
      expect(row).toMatchObject({ end_reason: 'bankruptcy', week: 1 });
      expect(row.ended_at).toBeInstanceOf(Date);
    });

    it('is the summary when the settlement ends the career, which is then ended', async () => {
      // A one-week career is over after its settlement.
      await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT jsonb_set(settings, '{careerLengthWeeks}', '1'::jsonb), 'owner'
         FROM settings_versions WHERE id = 1`,
      );

      expect((await start()).status).toBe(201);

      const { row, envelope } = await theCareer();
      expect(envelope.step).toMatchObject({
        kind: 'summary',
        endingText: null,
        cast: {},
      });
      expect(row).toMatchObject({ end_reason: 'completed' });
      expect(row.ended_at).toBeInstanceOf(Date);
    });
  });

  describe('when the content cannot make a step', () => {
    async function expectNothingStored(response: {
      status: number;
      body: unknown;
    }) {
      expect(response.status).toBe(503);
      expect((response.body as ApiErrorBody).error).toBe('service_unavailable');
      const { rows } = await sql.query(
        'SELECT count(*)::int AS n FROM careers',
      );
      expect(rows[0].n).toBe(0);
    }

    it('answers 503 and stores no career for a text with an unknown placeholder, and logs which situation it was', async () => {
      const { id } = await insertSituation(sql, {
        text: '{{nieznany}} dzwoni',
      });
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => {});
      try {
        await expectNothingStored(await start(0));
        const logged = warn.mock.calls.map((call) => String(call[0]));
        expect(logged).toEqual([
          `a career cannot be started: situation ${id}: unknown placeholder {{nieznany}}`,
        ]);
        // The nickname of the player is never in it.
        expect(logged.join()).not.toContain(VALID.nickname);
      } finally {
        warn.mockRestore();
      }
    });

    it('answers 503 and stores no career when there are too few phrases for the names, and logs it', async () => {
      const { id } = await insertSituation(sql, { text: '{{nazwa}} dzwoni' });
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => {});
      try {
        await expectNothingStored(await start(0));
        expect(String(warn.mock.calls[0]?.[0])).toBe(
          `a career cannot be started: situation ${id}: the phrase list needs a beginning and an ending`,
        );
      } finally {
        warn.mockRestore();
      }
    });

    it('names the sponsor when its description is the fault', async () => {
      await sql.query(
        `INSERT INTO settings_versions (settings, created_by_login)
         SELECT jsonb_set(settings, '{sponsorIntervalWeeks}', '1'::jsonb), 'owner'
         FROM settings_versions WHERE id = 1`,
      );
      await insertSituation(sql);
      const { rows } = await sql.query(
        `INSERT INTO sponsors (name, description) VALUES ('Cola', '{{nieznany}}') RETURNING id`,
      );
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => {});
      try {
        // The chance succeeds, then the only sponsor.
        await expectNothingStored(await start(1, 0));
        expect(String(warn.mock.calls[0]?.[0])).toBe(
          `a career cannot be started: sponsor ${rows[0].id}: unknown placeholder {{nieznany}}`,
        );
      } finally {
        warn.mockRestore();
      }
    });

    it('answers 500, not 503, for an error that is no fault of the content', async () => {
      await insertSituation(sql);
      const failing: Random = {
        int: () => {
          throw new TypeError('a bug');
        },
      };
      app = await startGameApp(database.url, failing);
      const response = await call(app, 'POST', '/api/careers', { body: VALID });
      expect(response.status).toBe(500);
      expect((response.body as ApiErrorBody).error).toBe('internal_error');
      const { rows } = await sql.query(
        'SELECT count(*)::int AS n FROM careers',
      );
      expect(rows[0].n).toBe(0);
    });
    it('answers 500 and stores no career when an effect of a drawable situation is not one', async () => {
      const { rolledChoiceId } = await insertSituation(sql);
      await sql.query(
        `UPDATE outcomes SET effects = '[{"kind":"dance"}]'::jsonb WHERE choice_id = $1 AND tier = 'success'`,
        [rolledChoiceId],
      );
      const response = await start();
      expect(response.status).toBe(500);
      const { rows } = await sql.query(
        'SELECT count(*)::int AS n FROM careers',
      );
      expect(rows[0].n).toBe(0);
    });

    it('answers 500 and stores no career when an outcome of a drawable situation is missing', async () => {
      const { rolledChoiceId } = await insertSituation(sql);
      await sql.query(
        `DELETE FROM outcomes WHERE choice_id = $1 AND tier = 'failure'`,
        [rolledChoiceId],
      );
      const response = await start();
      expect(response.status).toBe(500);
      const { rows } = await sql.query(
        'SELECT count(*)::int AS n FROM careers',
      );
      expect(rows[0].n).toBe(0);
    });
  });
});
