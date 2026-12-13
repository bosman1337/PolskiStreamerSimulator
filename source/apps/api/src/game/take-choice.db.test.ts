import { Logger, type INestApplication } from '@nestjs/common';
import type {
  ApiErrorBody,
  CareerView,
  CreateCareerResponse,
  OutcomeStep,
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
import { call, startGameApp } from '../../test/game-app.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import type { Sent } from '../../test/send.js';
import type { Random } from '../rules/index.js';

// `POST /api/careers/current/choice` through the whole app on a database of its own: the cost,
// the roll, the effects, the log, the statuses and the protocol of a call that races or is
// repeated. Careers are made with the real `POST /api/careers`.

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
let token: string;

/** The numbers the next draws give, in order; the lowest number when none is queued. */
const queued: number[] = [];
const drawn: [number, number][] = [];
const random: Random = {
  int(min, max) {
    drawn.push([min, max]);
    return queued.shift() ?? min;
  },
};

beforeEach(async () => {
  queued.length = 0;
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM nickname_phrases');
  await sql.query('DELETE FROM masked_words');
  await sql.query('DELETE FROM statuses');
  app = await startGameApp(database.url, random);
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function startCareer(): Promise<void> {
  const response = await call(app!, 'POST', '/api/careers', {
    body: {
      nickname: 'Wąsaty_Dzik77',
      gender: 'female',
      startingPointId: 'normal',
    },
  });
  expect(response.status).toBe(201);
  token = (response.body as CreateCareerResponse).token;
  drawn.length = 0;
}

function choose(
  body: unknown,
  headers: Record<string, string> = {},
  bearer: string | null = token,
): Promise<Sent> {
  return call(app!, 'POST', '/api/careers/current/choice', {
    body: body as object,
    headers: {
      ...(bearer === null ? {} : { authorization: `Bearer ${bearer}` }),
      ...headers,
    },
  });
}

async function show(headers: Record<string, string> = {}): Promise<CareerView> {
  const response = await call(app!, 'GET', '/api/careers/current', {
    headers: { authorization: `Bearer ${token}`, ...headers },
  });
  expect(response.status).toBe(200);
  return response.body as CareerView;
}

function outcomeOf(view: CareerView): OutcomeStep {
  if (view.step.kind !== 'outcome') throw new Error('not an outcome');
  return view.step;
}

const errorOf = (response: Sent) => (response.body as ApiErrorBody).error;

async function countOf(table: string): Promise<number> {
  const { rows } = await sql.query(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0].n as number;
}

async function revision(): Promise<number> {
  const { rows } = await sql.query('SELECT version AS revision FROM careers');
  return rows[0].revision as number;
}

describe('POST /api/careers/current/choice', () => {
  describe('a choice with a roll', () => {
    it('rolls once, applies the outcome of the tier and answers with the outcome step', async () => {
      const situation = await insertSituation(sql, {
        outcomeText: 'Rozmowa poszła świetnie.',
      });
      await startCareer();
      queued.push(15);

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      const view = response.body as CareerView;
      expect(view.revision).toBe(1);
      expect(outcomeOf(view)).toMatchObject({
        kind: 'outcome',
        choice: { label: 'Odbierasz' },
        check: {
          situationType: 'talking',
          item: 'microphone',
          threshold: 12,
          modifier: 0,
          roll: 15,
          total: 15,
          tier: 'success',
        },
        text: 'Rozmowa poszła świetnie.',
        cost: 0,
        effects: [{ kind: 'subscriptions', amount: 10 }],
        before: { subscriptions: 25, money: 1500 },
        after: { subscriptions: 35, money: 1500 },
        ending: null,
      });
      expect(view.stats).toMatchObject({ subscriptions: 35 });
      expect(drawn).toEqual([[1, 20]]);
    });

    it('is shown again by GET: the stored outcome, the same every time', async () => {
      const situation = await insertSituation(sql);
      await startCareer();
      queued.push(15);
      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(await show()).toEqual(response.body);
      expect(await show()).toEqual(response.body);
      expect(drawn).toHaveLength(1);
    });

    it.each([
      [1, 'criticalFailure'],
      [3, 'failure'],
      [20, 'criticalSuccess'],
    ])('a roll of %i is a %s', async (roll, tier) => {
      const situation = await insertSituation(sql, {
        tierEffects: { critical_failure: [{ kind: 'odklejka', amount: 5 }] },
      });
      await startCareer();
      queued.push(roll);

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(response.status).toBe(200);
      expect(outcomeOf(response.body as CareerView).check?.tier).toBe(tier);
    });

    it('uses the threshold and the equipment of the career', async () => {
      const situation = await insertSituation(sql, { threshold: 18 });
      await startCareer();
      queued.push(15);

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(outcomeOf(response.body as CareerView).check).toMatchObject({
        threshold: 18,
        roll: 15,
        tier: 'failure',
      });
    });

    it('writes the log of the step in the stored-step form', async () => {
      const situation = await insertSituation(sql);
      await startCareer();
      queued.push(15);
      await choose({ revision: 0, choiceId: situation.rolledChoiceId });

      const { rows } = await sql.query(
        `SELECT step_number, week, situation_id, choice_id, roll, modifier, threshold,
                result_tier, cost, outcome FROM career_log`,
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        step_number: 1,
        week: 1,
        situation_id: situation.id,
        choice_id: situation.rolledChoiceId,
        roll: 15,
        modifier: 0,
        threshold: 12,
        result_tier: 'success',
        cost: 0,
        outcome: {
          kind: 'outcome',
          choice: { id: situation.rolledChoiceId, label: 'Odbierasz' },
          ending: null,
        },
      });
      const { rows: pending } = await sql.query(
        'SELECT pending_step FROM careers',
      );
      expect(pending[0].pending_step.step).toEqual(rows[0].outcome);
    });
  });

  describe('a choice without a roll', () => {
    it('draws nothing, shows no check and logs no roll', async () => {
      const situation = await insertSituation(sql);
      await startCareer();

      const response = await choose({
        revision: 0,
        choiceId: situation.skipChoiceId,
      });

      expect(response.status).toBe(200);
      expect(outcomeOf(response.body as CareerView)).toMatchObject({
        choice: { label: 'Pomijasz' },
        check: null,
        text: 'Pominięte.',
        before: { subscriptions: 25 },
        after: { subscriptions: 24 },
      });
      expect(drawn).toEqual([]);
      const { rows } = await sql.query(
        'SELECT roll, modifier, threshold, result_tier FROM career_log',
      );
      expect(rows).toEqual([
        { roll: null, modifier: 0, threshold: null, result_tier: null },
      ]);
    });
  });

  describe('the cost', () => {
    it('is paid whatever the result', async () => {
      const situation = await insertSituation(sql, { cost: 200 });
      await startCareer();
      queued.push(2);

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(outcomeOf(response.body as CareerView)).toMatchObject({
        cost: 200,
        check: { tier: 'failure' },
        before: { money: 1500 },
        after: { money: 1300 },
      });
      const { rows } = await sql.query('SELECT money FROM careers');
      expect(rows[0].money).toBe(1300);
      const { rows: log } = await sql.query('SELECT cost FROM career_log');
      expect(log[0].cost).toBe(200);
    });

    it('can take all the money, not more: a choice that costs more is locked', async () => {
      const situation = await insertSituation(sql, { cost: 1501 });
      await startCareer();

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(response.status).toBe(422);
      expect(errorOf(response)).toBe('unprocessable');
      expect(await revision()).toBe(0);
      expect(await countOf('career_log')).toBe(0);
      expect(drawn).toEqual([]);
    });

    it('is exactly the money in hand: payable', async () => {
      const situation = await insertSituation(sql, { cost: 1500 });
      await startCareer();

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(response.status).toBe(200);
      expect(outcomeOf(response.body as CareerView).after.money).toBe(0);
    });

    it('is never a lock for a free choice, whatever the money: it can be taken below 0', async () => {
      const situation = await insertSituation(sql);
      await startCareer();
      await sql.query('UPDATE careers SET money = -400');

      const response = await choose({
        revision: 0,
        choiceId: situation.skipChoiceId,
      });

      expect(response.status).toBe(200);
      expect(outcomeOf(response.body as CareerView)).toMatchObject({
        cost: 0,
        before: { money: -400 },
        after: { money: -400 },
      });
    });
  });

  describe('a choice that is locked', () => {
    it('by the odklejka range is a 422 and nothing is written', async () => {
      const situation = await insertSituation(sql, {
        requiredOdklejka: [60, 100],
      });
      await startCareer();

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(response.status).toBe(422);
      expect(errorOf(response)).toBe('unprocessable');
      expect(await revision()).toBe(0);
      expect(await countOf('career_log')).toBe(0);
    });

    it('by a status the career lacks is a 422, and with the status it can be taken', async () => {
      const { rows } = await sql.query(
        `INSERT INTO statuses (name) VALUES ('Sieć') RETURNING id`,
      );
      const situation = await insertSituation(sql, {
        requiredStatusId: rows[0].id,
      });
      await startCareer();

      const locked = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });
      expect(locked.status).toBe(422);

      await sql.query(
        `INSERT INTO career_statuses (career_id, status_id, acquired_week)
         SELECT id, $1, 1 FROM careers`,
        [rows[0].id],
      );
      queued.push(15);
      const taken = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });
      expect(taken.status).toBe(200);
    });
  });

  describe('the request', () => {
    it.each([
      ['no token', null],
      ['a token that is not one', 'not-a-token'],
      ['a token of no career', 'A'.repeat(43)],
    ])('is a 401 with %s', async (_name, bearer) => {
      const situation = await insertSituation(sql);
      await startCareer();

      const response = await choose(
        { revision: 0, choiceId: situation.skipChoiceId },
        {},
        bearer,
      );

      expect(response.status).toBe(401);
      expect(errorOf(response)).toBe('unauthorized');
      expect(response.headers['www-authenticate']).toBe('Bearer');
    });

    it.each([
      ['no body', undefined],
      ['no revision', { choiceId: 'x' }],
      ['no choice', { revision: 0 }],
      ['a revision with a fraction', { revision: 0.5, choiceId: 'x' }],
      ['a negative revision', { revision: -1, choiceId: 'x' }],
      ['a revision that is text', { revision: '0', choiceId: 'x' }],
      ['an empty choice', { revision: 0, choiceId: '' }],
      ['a choice that is not text', { revision: 0, choiceId: 5 }],
      ['a field that is not known', { revision: 0, choiceId: 'x', cheat: 1 }],
    ])('is a 400 with %s', async (_name, body) => {
      await insertSituation(sql);
      await startCareer();

      const response = await choose(body ?? {});

      expect(response.status).toBe(400);
      expect(errorOf(response)).toBe('validation_failed');
      expect(await revision()).toBe(0);
    });

    it('is a 400 naming the field for a choice that is not of the situation', async () => {
      const first = await insertSituation(sql);
      const second = await insertSituation(sql);
      await startCareer();
      const { rows } = await sql.query(
        `SELECT pending_step->'step'->'situation'->>'id' AS id FROM careers`,
      );
      const foreign =
        rows[0].id === first.id ? second.skipChoiceId : first.skipChoiceId;

      for (const choiceId of [
        foreign,
        '00000000-0000-0000-0000-000000000000',
      ]) {
        const response = await choose({ revision: 0, choiceId });

        expect(response.status).toBe(400);
        expect(response.body).toMatchObject({
          error: 'validation_failed',
          details: [{ path: 'choiceId' }],
        });
      }
      expect(await revision()).toBe(0);
    });

    it('is a 409 for another revision, and a choice the career has already made', async () => {
      const situation = await insertSituation(sql);
      await startCareer();

      const stale = await choose({
        revision: 5,
        choiceId: situation.skipChoiceId,
      });
      expect(stale.status).toBe(409);
      expect(errorOf(stale)).toBe('conflict');

      await choose({ revision: 0, choiceId: situation.skipChoiceId });
      // The step is now the outcome: another choice of the old situation does not fit it.
      const late = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });
      expect(late.status).toBe(409);
      const next = await choose({
        revision: 1,
        choiceId: situation.rolledChoiceId,
      });
      expect(next.status).toBe(409);
      expect(await countOf('career_log')).toBe(1);
    });
  });

  describe('a call that is repeated', () => {
    it('answers with the same outcome and rolls and logs once', async () => {
      const situation = await insertSituation(sql, { cost: 100 });
      await startCareer();
      queued.push(15, 2);
      const body = { revision: 0, choiceId: situation.rolledChoiceId };

      const first = await choose(body);
      const second = await choose(body);

      expect(second.status).toBe(200);
      expect(second.body).toEqual(first.body);
      expect(await countOf('career_log')).toBe(1);
      expect(await revision()).toBe(1);
      expect(drawn).toHaveLength(1);
      const { rows } = await sql.query('SELECT money FROM careers');
      expect(rows[0].money).toBe(1400);
    });

    it('is also one outcome when two identical calls race', async () => {
      const situation = await insertSituation(sql, { cost: 100 });
      await startCareer();
      queued.push(15, 2);
      const body = { revision: 0, choiceId: situation.rolledChoiceId };

      const [a, b] = await Promise.all([choose(body), choose(body)]);

      expect([a.status, b.status]).toEqual([200, 200]);
      expect(a.body).toEqual(b.body);
      expect(await countOf('career_log')).toBe(1);
      const { rows } = await sql.query(
        'SELECT money, version AS revision FROM careers',
      );
      expect(rows[0]).toEqual({ money: 1400, revision: 1 });
    });

    it('is one 200 and one 409 when two different choices race', async () => {
      const situation = await insertSituation(sql);
      await startCareer();
      queued.push(15);

      const answers = await Promise.all([
        choose({ revision: 0, choiceId: situation.rolledChoiceId }),
        choose({ revision: 0, choiceId: situation.skipChoiceId }),
      ]);

      expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
      expect(await countOf('career_log')).toBe(1);
      expect(await revision()).toBe(1);
    });
  });

  describe('the effects of the outcome', () => {
    it('grant a status with the names of the step and the names its description needs', async () => {
      await insertPhrases(sql, ['Szalony', 'Wąsaty'], ['Bóbr', 'Dzik']);
      const { rows } = await sql.query(
        `INSERT INTO statuses (name, description)
         VALUES ('Sieć', '{{nazwa}} i {{nazwa2}} Cię wspierają.') RETURNING id`,
      );
      const situation = await insertSituation(sql, {
        text: '{{nazwa}} dzwoni.',
        tierEffects: {
          success: [{ kind: 'grantStatus', statusId: rows[0].id }],
        },
      });
      await startCareer();
      const { rows: step } = await sql.query(
        `SELECT pending_step->'step'->'cast' AS cast FROM careers`,
      );
      const cast = step[0].cast as { nazwa: string };
      // The d20, then the beginning, the ending and "no number" of the name of the status.
      queued.push(15, 1, 1, 100);

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(response.status).toBe(200);
      const view = response.body as CareerView;
      expect(outcomeOf(view).effects).toEqual([
        { kind: 'grantStatus', statusId: rows[0].id, statusName: 'Sieć' },
      ]);
      const held = await sql.query(
        'SELECT acquired_week, cast_names FROM career_statuses',
      );
      expect(held.rows).toEqual([
        {
          acquired_week: 1,
          cast_names: { nazwa: cast.nazwa, nazwa2: 'Wąsaty_Dzik' },
        },
      ]);
      expect(view.statuses).toEqual([
        {
          id: rows[0].id,
          name: 'Sieć',
          description: `${cast.nazwa} i Wąsaty_Dzik Cię wspierają.`,
          effects: [],
        },
      ]);
      // The status is shown the same way after the choice, by GET.
      expect((await show()).statuses).toEqual(view.statuses);
    });

    it('end the career at once when an effect says so', async () => {
      const situation = await insertSituation(sql, {
        skipEffects: [{ kind: 'endCareer' }],
      });
      await startCareer();

      const response = await choose({
        revision: 0,
        choiceId: situation.skipChoiceId,
      });

      expect(response.status).toBe(200);
      expect(outcomeOf(response.body as CareerView).ending).toBe(
        'endedByOutcome',
      );
      const { rows } = await sql.query(
        'SELECT end_reason, ended_at FROM careers',
      );
      expect(rows[0].end_reason).toBe('career_ending_outcome');
      expect(rows[0].ended_at).toBeInstanceOf(Date);
    });

    it('end the career in bankruptcy when money falls below the limit', async () => {
      const situation = await insertSituation(sql, {
        skipEffects: [{ kind: 'money', amount: -3000 }],
      });
      await startCareer();

      const response = await choose({
        revision: 0,
        choiceId: situation.skipChoiceId,
      });

      expect(outcomeOf(response.body as CareerView)).toMatchObject({
        ending: 'bankruptcy',
        before: { money: 1500 },
        after: { money: -1500 },
      });
    });
  });

  describe('a choice that an admin deletes meanwhile', () => {
    const logged = async () => {
      const { rows } = await sql.query('SELECT choice_id FROM career_log');
      return rows;
    };

    it('is taken, and the log keeps the step without the reference, when the delete came first', async () => {
      const situation = await insertSituation(sql);
      await startCareer();
      queued.push(15);
      await sql.query('DELETE FROM choices WHERE id = $1', [
        situation.rolledChoiceId,
      ]);

      const response = await choose({
        revision: 0,
        choiceId: situation.rolledChoiceId,
      });

      expect(response.status).toBe(200);
      expect(await logged()).toEqual([{ choice_id: null }]);
    });

    it('is taken as well when the delete is still open: the call waits for it, no 500', async () => {
      const situation = await insertSituation(sql);
      await startCareer();
      queued.push(15);
      const admin = new pg.Client({ connectionString: database.url });
      await admin.connect();
      try {
        await admin.query('BEGIN');
        await admin.query('DELETE FROM choices WHERE id = $1', [
          situation.rolledChoiceId,
        ]);
        const pending = choose({
          revision: 0,
          choiceId: situation.rolledChoiceId,
        });
        // The call stops at the row the admin has locked; only then does the admin commit.
        for (let waited = 0; waited < 100; waited += 1) {
          const { rows } = await sql.query(
            `SELECT count(*)::int AS n FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
          if ((rows[0].n as number) > 0) break;
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        await admin.query('COMMIT');

        const response = await pending;
        expect(response.status).toBe(200);
        expect(await logged()).toEqual([{ choice_id: null }]);
      } finally {
        await admin.end();
      }
    });
  });

  describe('the content', () => {
    it('can lose the choice after the situation was drawn: the log then keeps no reference to it', async () => {
      const situation = await insertSituation(sql);
      await startCareer();
      await sql.query('DELETE FROM choices WHERE id = $1', [
        situation.skipChoiceId,
      ]);

      const response = await choose({
        revision: 0,
        choiceId: situation.skipChoiceId,
      });

      expect(response.status).toBe(200);
      const { rows } = await sql.query(
        'SELECT choice_id, outcome FROM career_log',
      );
      expect(rows[0].choice_id).toBeNull();
      expect(rows[0].outcome.choice.id).toBe(situation.skipChoiceId);
    });

    it('is a 503 and a log line, with nothing stored, when a status cannot be given its names', async () => {
      await insertPhrases(sql, ['Szalony'], ['Bóbr']);
      const { rows } = await sql.query(
        `INSERT INTO statuses (name, description)
         VALUES ('Sieć', '{{nazwa}} i {{nazwa2}}.') RETURNING id`,
      );
      const situation = await insertSituation(sql, {
        text: '{{nazwa}} dzwoni.',
        tierEffects: {
          success: [{ kind: 'grantStatus', statusId: rows[0].id }],
        },
      });
      await startCareer();
      queued.push(15);
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      try {
        const response = await choose({
          revision: 0,
          choiceId: situation.rolledChoiceId,
        });

        expect(response.status).toBe(503);
        expect(errorOf(response)).toBe('service_unavailable');
        expect(
          warn.mock.calls.map((entry) => String(entry[0])).join('\n'),
        ).toContain(`a choice cannot be taken: status ${rows[0].id}:`);
      } finally {
        warn.mockRestore();
      }
      expect(await revision()).toBe(0);
      expect(await countOf('career_log')).toBe(0);
      expect(await countOf('career_statuses')).toBe(0);
    });
  });

  describe('streamer-friendly mode', () => {
    it('masks the whole answer and what is stored stays as it was', async () => {
      await sql.query(
        `INSERT INTO masked_words (word, is_stem) VALUES ('kabanos', false)`,
      );
      const situation = await insertSituation(sql, {
        label: 'Kup kabanos',
        outcomeText: 'Kabanos był dobry.',
      });
      await startCareer();
      queued.push(15);

      const response = await choose(
        { revision: 0, choiceId: situation.rolledChoiceId },
        { 'x-streamer-mode': '1' },
      );

      expect(outcomeOf(response.body as CareerView)).toMatchObject({
        choice: { label: 'Kup k******' },
        text: 'K****** był dobry.',
      });
      const { rows } = await sql.query('SELECT outcome FROM career_log');
      expect(rows[0].outcome.text).toBe('Kabanos był dobry.');
      expect(outcomeOf(await show()).text).toBe('Kabanos był dobry.');
      expect(outcomeOf(await show({ 'x-streamer-mode': '1' })).text).toBe(
        'K****** był dobry.',
      );
    });
  });
});
