import { Logger, type INestApplication } from '@nestjs/common';
import type {
  ApiErrorBody,
  BetweenStreamsStep,
  CareerView,
  CreateCareerResponse,
  PendingStep,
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

// The calls after the choice, through the whole app on a database of their own: the sponsor
// answer, `continue`, the purchase and `next-week`, the three ways a career ends, and the protocol
// of a call that races or is repeated. Careers are made with the real `POST /api/careers`.

let database: IsolatedDatabase;
let sql: pg.Client;
let baseVersion: number;

beforeAll(async () => {
  database = await createIsolatedDatabase();
  sql = new pg.Client({ connectionString: database.url });
  await sql.connect();
  const { rows } = await sql.query(
    'SELECT max(id)::int AS id FROM settings_versions',
  );
  baseVersion = rows[0].id as number;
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

// The d20 that makes the rolled choice (threshold 12) a success, and a d100 above the 25% chance
// of an extra situation.
const SUCCESS = 15;
const NO_EXTRA = 100;

beforeEach(async () => {
  queued.length = 0;
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM nickname_phrases');
  await sql.query('DELETE FROM sponsors');
  await sql.query('DELETE FROM statuses');
  await sql.query('DELETE FROM settings_versions WHERE id > $1', [baseVersion]);
  app = await startGameApp(database.url, random);
});

afterEach(async () => {
  await app?.close();
  app = undefined;
  vi.restoreAllMocks();
});

/** A new version of the settings with these values replaced: careers started now play on it. */
async function setSettings(patch: Record<string, unknown>): Promise<void> {
  await sql.query(
    `INSERT INTO settings_versions (settings, created_by_login)
     SELECT settings || $1::jsonb, 'owner' FROM settings_versions ORDER BY id DESC LIMIT 1`,
    [JSON.stringify(patch)],
  );
}

async function livingCosts(): Promise<number> {
  const { rows } = await sql.query(
    `SELECT (settings->>'livingCosts')::int AS costs FROM settings_versions ORDER BY id DESC LIMIT 1`,
  );
  return rows[0].costs as number;
}

async function insertSponsor(
  effects: unknown[],
  description = 'Sponsor.',
): Promise<string> {
  const { rows } = await sql.query(
    `INSERT INTO sponsors (name, description, odklejka_min, odklejka_max, effects)
     VALUES ('Kabanos Cola', $1, 0, 100, $2::jsonb) RETURNING id`,
    [description, JSON.stringify(effects)],
  );
  return rows[0].id as string;
}

async function startCareer(startingPointId = 'normal'): Promise<void> {
  const response = await call(app!, 'POST', '/api/careers', {
    body: { nickname: 'Wąsaty_Dzik77', gender: 'female', startingPointId },
  });
  expect(response.status).toBe(201);
  token = (response.body as CreateCareerResponse).token;
  drawn.length = 0;
}

function post(
  path: string,
  body: unknown,
  bearer: string | null = token,
): Promise<Sent> {
  return call(app!, 'POST', `/api/careers/current/${path}`, {
    body: body as object,
    headers: bearer === null ? {} : { authorization: `Bearer ${bearer}` },
  });
}

async function show(): Promise<CareerView> {
  const response = await call(app!, 'GET', '/api/careers/current', {
    headers: { authorization: `Bearer ${token}` },
  });
  expect(response.status).toBe(200);
  return response.body as CareerView;
}

/** The view of a successful call. */
function viewOf(response: Sent): CareerView {
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return response.body as CareerView;
}

function stepOf<K extends PendingStep['kind']>(
  view: CareerView,
  kind: K,
): Extract<PendingStep, { kind: K }> {
  expect(view.step.kind).toBe(kind);
  return view.step as Extract<PendingStep, { kind: K }>;
}

const errorOf = (response: Sent) => (response.body as ApiErrorBody).error;

async function careerRow(): Promise<Record<string, unknown>> {
  const { rows } = await sql.query(
    `SELECT version AS revision, end_reason, ended_at, money, subscriptions,
            microphone_level, camera_level, week, active_sponsor
     FROM careers`,
  );
  return rows[0];
}

async function countOf(table: string): Promise<number> {
  const { rows } = await sql.query(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0].n as number;
}

/** Takes the rolled choice of the pending situation with a success: the outcome is shown. */
async function chooseRolled(
  view: CareerView,
  rolledChoiceId: string,
): Promise<CareerView> {
  queued.push(SUCCESS);
  return viewOf(
    await post('choice', { revision: view.revision, choiceId: rolledChoiceId }),
  );
}

/** Leaves the outcome with no extra situation: the settlement and the shop. */
async function leaveToShop(view: CareerView): Promise<CareerView> {
  queued.push(NO_EXTRA);
  return viewOf(await post('continue', { revision: view.revision }));
}

/** From the situation of week 1 to the shop of week 1. */
async function playToShop(rolledChoiceId: string): Promise<CareerView> {
  const outcome = await chooseRolled(await show(), rolledChoiceId);
  return leaveToShop(outcome);
}

describe('POST /api/careers/current/sponsor', () => {
  async function offerWith(
    effects: unknown[],
    description?: string,
  ): Promise<void> {
    await setSettings({ sponsorIntervalWeeks: 1 });
    await insertSituation(sql);
    await insertSponsor(effects, description);
    await startCareer();
  }

  it('accepts the terms: the sponsor is active for its duration and the week goes on', async () => {
    await offerWith([
      { kind: 'money', amount: 500 },
      { kind: 'weeklyPayment', amount: 300 },
    ]);
    expect((await show()).step.kind).toBe('sponsorOffer');

    const response = await post('sponsor', { revision: 0, accept: true });

    expect(response.headers['cache-control']).toBe('no-store');
    const view = viewOf(response);
    expect(view.revision).toBe(1);
    expect(view.stats.money).toBe(2000);
    expect(view.activeSponsor).toMatchObject({
      name: 'Kabanos Cola',
      weeksLeft: 4,
    });
    expect(view.activeEffects).toEqual([
      {
        effect: { kind: 'weeklyPayment', amount: 300 },
        weeksLeft: 4,
        source: expect.objectContaining({
          kind: 'sponsor',
          name: 'Kabanos Cola',
        }),
      },
    ]);
    expect(stepOf(view, 'situation')).toMatchObject({ extra: false });
    // No roll: the only draw is the situation of the week.
    expect(drawn).toEqual([[0, 0]]);
    expect(await show()).toEqual(view);
  });

  it('declines the offer: nothing changes and the week goes on', async () => {
    await offerWith([{ kind: 'money', amount: 500 }]);

    const view = viewOf(await post('sponsor', { revision: 0, accept: false }));

    expect(view.stats.money).toBe(1500);
    expect(view.activeSponsor).toBeNull();
    expect(view.activeEffects).toEqual([]);
    expect(stepOf(view, 'situation')).toMatchObject({ extra: false });
  });

  it('ends the career at once when the terms take money below the bankruptcy limit', async () => {
    await offerWith([{ kind: 'money', amount: -3000 }]);

    const view = viewOf(await post('sponsor', { revision: 0, accept: true }));

    expect(view.stats.money).toBe(-1500);
    expect(stepOf(view, 'summary')).toMatchObject({
      endReason: 'bankruptcy',
      endingText: null,
      lastSettlement: null,
      weeksSurvived: 0,
    });
    const row = await careerRow();
    expect(row.end_reason).not.toBeNull();
    expect(row.ended_at).not.toBeNull();
    expect(await show()).toEqual(view);
  });

  it('lets the terms take money below 0 when the career can bear it', async () => {
    await offerWith([{ kind: 'money', amount: -2000 }]);

    const view = viewOf(await post('sponsor', { revision: 0, accept: true }));

    expect(view.stats.money).toBe(-500);
    expect(view.step.kind).toBe('situation');
    expect((await careerRow()).end_reason).toBeNull();
  });

  it('keeps the names a status granted by the terms needs, and draws them before the situation', async () => {
    const { rows } = await sql.query(
      `INSERT INTO statuses (name, description) VALUES ('Sieć', '{{nazwa}} Cię wspiera.') RETURNING id`,
    );
    await insertPhrases(sql, ['Wąsaty'], ['Dzik']);
    await offerWith([{ kind: 'grantStatus', statusId: rows[0].id }]);
    // The beginning, the ending and no number; then the situation.
    queued.push(0, 0, 100, 0);

    const view = viewOf(await post('sponsor', { revision: 0, accept: true }));

    expect(view.statuses).toEqual([
      expect.objectContaining({
        name: 'Sieć',
        description: 'Wąsaty_Dzik Cię wspiera.',
      }),
    ]);
    const { rows: held } = await sql.query(
      'SELECT acquired_week, cast_names FROM career_statuses',
    );
    expect(held).toEqual([
      { acquired_week: 1, cast_names: { nazwa: 'Wąsaty_Dzik' } },
    ]);
  });

  it('gives the same answer to a repeat, and to two identical calls that race', async () => {
    await offerWith([{ kind: 'money', amount: 500 }]);
    const body = { revision: 0, accept: true };

    const [a, b] = await Promise.all([
      post('sponsor', body),
      post('sponsor', body),
    ]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.body).toEqual(a.body);
    const again = viewOf(await post('sponsor', body));
    expect(again).toEqual(a.body);
    const row = await careerRow();
    expect(row.revision).toBe(1);
    expect(row.money).toBe(2000);
  });

  it('is one 200 and one 409 when accepting and declining race', async () => {
    await offerWith([{ kind: 'money', amount: 500 }]);

    const answers = await Promise.all([
      post('sponsor', { revision: 0, accept: true }),
      post('sponsor', { revision: 0, accept: false }),
    ]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect((await careerRow()).revision).toBe(1);
  });

  it('is a 409 for the other answer after one was given, and for a stale revision', async () => {
    await offerWith([{ kind: 'money', amount: 500 }]);
    viewOf(await post('sponsor', { revision: 0, accept: true }));

    const other = await post('sponsor', { revision: 0, accept: false });
    const stale = await post('sponsor', { revision: 7, accept: true });

    for (const answer of [other, stale]) {
      expect(answer.status).toBe(409);
      expect(errorOf(answer)).toBe('conflict');
    }
    expect((await careerRow()).revision).toBe(1);
  });

  it('is a 409 when the pending step is not an offer', async () => {
    await insertSituation(sql);
    await startCareer();

    const response = await post('sponsor', { revision: 0, accept: true });

    expect(response.status).toBe(409);
    expect((await careerRow()).revision).toBe(0);
  });

  it.each([
    ['no body', undefined],
    ['no answer', { revision: 0 }],
    ['an answer that is not a boolean', { revision: 0, accept: 'yes' }],
    ['no revision', { accept: true }],
    ['a field that is not known', { revision: 0, accept: true, cheat: 1 }],
  ])('is a 400 with %s', async (_name, body) => {
    await offerWith([{ kind: 'money', amount: 500 }]);

    const response = await post('sponsor', body ?? {});

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
    expect((await careerRow()).revision).toBe(0);
  });

  it.each([
    ['no token', null],
    ['a token of no career', 'A'.repeat(43)],
  ])('is a 401 with %s', async (_name, bearer) => {
    await offerWith([{ kind: 'money', amount: 500 }]);

    const response = await post(
      'sponsor',
      { revision: 0, accept: true },
      bearer,
    );

    expect(response.status).toBe(401);
    expect(errorOf(response)).toBe('unauthorized');
  });

  it('is a 503 and stores nothing when a text of the terms cannot be filled', async () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});
    const { rows } = await sql.query(
      `INSERT INTO statuses (name, description) VALUES ('Sieć', '{{nieznany}}') RETURNING id`,
    );
    await offerWith([{ kind: 'grantStatus', statusId: rows[0].id }]);

    const response = await post('sponsor', { revision: 0, accept: true });

    expect(response.status).toBe(503);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('a sponsor offer cannot be answered'),
    );
    expect((await careerRow()).revision).toBe(0);
    expect(await countOf('career_statuses')).toBe(0);
  });
});

describe('POST /api/careers/current/continue', () => {
  it('settles the week and shows the shop when no extra situation comes up', async () => {
    const situation = await insertSituation(sql);
    await startCareer();
    const outcome = await chooseRolled(await show(), situation.rolledChoiceId);
    queued.push(NO_EXTRA);

    const response = await post('continue', { revision: outcome.revision });

    expect(response.headers['cache-control']).toBe('no-store');
    const view = viewOf(response);
    expect(view.revision).toBe(outcome.revision + 1);
    const step = stepOf(view, 'betweenStreams');
    // 25 subscriptions + 10 from the outcome; the growth is the minimum of 2.
    expect(step.settlement).toMatchObject({
      week: 1,
      subscriptions: { before: 35, growth: 2, after: 37 },
      subscriptionIncome: 74,
      payments: [],
      money: { before: 1500, after: 1500 + 74 - (await livingCosts()) },
    });
    expect(step.shop.map((item) => item.item)).toEqual([
      'microphone',
      'camera',
      'computer',
      'monitor',
    ]);
    expect(view.stats.subscriptions).toBe(37);
    expect(view.week).toBe(1);
    expect(await show()).toEqual(view);
  });

  it('gives the extra situation when the chance comes up, and settles after it', async () => {
    await insertSituation(sql, { label: 'Pierwsza' });
    await insertSituation(sql, { label: 'Druga' });
    await startCareer();
    const first = await show();
    const firstSituation = stepOf(first, 'situation');
    const rolled = firstSituation.choices.find(
      (choice) => choice.kind === 'rolled',
    )!;
    const outcome = await chooseRolled(first, rolled.id);
    // 25 <= 25: the extra situation; the one situation left is drawn.
    queued.push(25, 0);

    const view = viewOf(await post('continue', { revision: outcome.revision }));

    const extra = stepOf(view, 'situation');
    expect(extra.extra).toBe(true);
    expect(extra.choices.map((choice) => choice.label)).not.toEqual(
      firstSituation.choices.map((choice) => choice.label),
    );
    expect(view.week).toBe(1);

    const secondRolled = extra.choices.find(
      (choice) => choice.kind === 'rolled',
    )!;
    const secondOutcome = await chooseRolled(view, secondRolled.id);
    expect(stepOf(secondOutcome, 'outcome')).toBeDefined();
    // After the extra situation there is no chance to roll: the settlement follows.
    drawn.length = 0;
    const shop = viewOf(
      await post('continue', { revision: secondOutcome.revision }),
    );
    expect(drawn).toEqual([]);
    expect(stepOf(shop, 'betweenStreams').settlement.week).toBe(1);
  });

  it('settles the week when the chance comes up but no other situation is eligible', async () => {
    const situation = await insertSituation(sql);
    await startCareer();
    const outcome = await chooseRolled(await show(), situation.rolledChoiceId);
    queued.push(1);

    const view = viewOf(await post('continue', { revision: outcome.revision }));

    expect(view.step.kind).toBe('betweenStreams');
  });

  it('ends the career at the outcome that ended it: the summary, without a settlement', async () => {
    const situation = await insertSituation(sql, {
      outcomeText: 'To był koniec kariery.',
      tierEffects: { success: [{ kind: 'endCareer' }] },
    });
    await startCareer();
    const outcome = await chooseRolled(await show(), situation.rolledChoiceId);
    expect(stepOf(outcome, 'outcome').ending).toBe('endedByOutcome');
    const ended = await careerRow();
    expect(ended.ended_at).not.toBeNull();
    drawn.length = 0;

    const view = viewOf(await post('continue', { revision: outcome.revision }));

    expect(drawn).toEqual([]);
    const summary = stepOf(view, 'summary');
    expect(summary).toMatchObject({
      endReason: 'endedByOutcome',
      endingText: 'To był koniec kariery.',
      lastSettlement: null,
      weeksSurvived: 0,
    });
    expect(summary.score.total).toBeGreaterThan(0);
    // The end time was written by the call that ended the career, and only by it.
    const after = await careerRow();
    expect(after.revision).toBe(2);
    expect(after.ended_at).toEqual(ended.ended_at);
    expect(await countOf('career_log')).toBe(1);
  });

  it('ends the career in the settlement when money falls below the bankruptcy limit', async () => {
    await setSettings({ livingCosts: 5000 });
    const situation = await insertSituation(sql);
    await startCareer();

    const view = await playToShop(situation.rolledChoiceId);

    const summary = stepOf(view, 'summary');
    expect(summary).toMatchObject({
      endReason: 'bankruptcy',
      endingText: null,
      weeksSurvived: 1,
      lastSettlement: { week: 1, livingCosts: 5000 },
    });
    expect(view.stats.money).toBe(1500 + 74 - 5000);
    expect((await careerRow()).ended_at).not.toBeNull();
  });

  it('completes the career in the settlement of the last week', async () => {
    await setSettings({ careerLengthWeeks: 1 });
    const situation = await insertSituation(sql);
    await startCareer();

    const view = await playToShop(situation.rolledChoiceId);

    expect(stepOf(view, 'summary')).toMatchObject({
      endReason: 'completed',
      endingText: null,
      weeksSurvived: 1,
      lastSettlement: { week: 1 },
    });
    expect((await careerRow()).ended_at).not.toBeNull();
    // The summary is the end: no call moves the career on.
    const nextWeek = await post('next-week', { revision: view.revision });
    expect(nextWeek.status).toBe(409);
  });

  it('passes a week with no situation with its settlement alone, from the start of a career', async () => {
    await startCareer();

    const view = await show();

    expect(stepOf(view, 'betweenStreams').settlement.week).toBe(1);
  });

  it('gives the same answer to a repeat and to two identical calls that race', async () => {
    const situation = await insertSituation(sql);
    await startCareer();
    const outcome = await chooseRolled(await show(), situation.rolledChoiceId);
    queued.push(NO_EXTRA, NO_EXTRA);
    const body = { revision: outcome.revision };

    const [a, b] = await Promise.all([
      post('continue', body),
      post('continue', body),
    ]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect(viewOf(await post('continue', body))).toEqual(a.body);
    expect((await careerRow()).revision).toBe(outcome.revision + 1);
  });

  it('is a 409 when the pending step is not an outcome, and for a stale revision', async () => {
    const situation = await insertSituation(sql);
    await startCareer();

    const onSituation = await post('continue', { revision: 0 });
    const outcome = await chooseRolled(await show(), situation.rolledChoiceId);
    const stale = await post('continue', { revision: outcome.revision + 3 });

    for (const answer of [onSituation, stale]) {
      expect(answer.status).toBe(409);
      expect(errorOf(answer)).toBe('conflict');
    }
    expect((await careerRow()).revision).toBe(outcome.revision);
  });

  it.each([
    ['no body', undefined],
    ['no revision', {}],
    ['a revision with a fraction', { revision: 0.5 }],
    ['a field that is not known', { revision: 0, cheat: 1 }],
  ])('is a 400 with %s', async (_name, body) => {
    await insertSituation(sql);
    await startCareer();

    const response = await post('continue', body ?? {});

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
  });

  it('is a 401 without a token', async () => {
    await insertSituation(sql);
    await startCareer();
    expect((await post('continue', { revision: 0 }, null)).status).toBe(401);
  });
});

describe('POST /api/careers/current/purchase', () => {
  /** The shop of week 1 on the normal starting point: 1500 zł and four items at level 1. */
  async function shop(): Promise<CareerView> {
    const situation = await insertSituation(sql);
    await startCareer();
    return playToShop(situation.rolledChoiceId);
  }

  const itemOf = (step: BetweenStreamsStep, name: string) =>
    step.shop.find((item) => item.item === name)!;

  it('buys the next level of one item and shows the shop again', async () => {
    const before = await shop();
    const moneyBefore = before.stats.money;

    const response = await post('purchase', {
      revision: before.revision,
      item: 'microphone',
    });

    expect(response.headers['cache-control']).toBe('no-store');
    const view = viewOf(response);
    expect(view.revision).toBe(before.revision + 1);
    expect(view.stats.money).toBe(moneyBefore - 500);
    expect(view.stats.equipment).toEqual({
      microphone: 2,
      camera: 1,
      computer: 1,
      monitor: 1,
    });
    const step = stepOf(view, 'betweenStreams');
    expect(step.settlement).toEqual(
      stepOf(before, 'betweenStreams').settlement,
    );
    expect(itemOf(step, 'microphone')).toMatchObject({
      level: 2,
      rollModifier: 1,
      upgrade: { level: 3, price: 1500 },
    });
    expect(await show()).toEqual(view);
  });

  it('buys again at the next revision, as long as the money lasts', async () => {
    const before = await shop();
    const first = viewOf(
      await post('purchase', { revision: before.revision, item: 'camera' }),
    );
    const second = viewOf(
      await post('purchase', { revision: first.revision, item: 'monitor' }),
    );

    expect(second.stats.equipment).toMatchObject({ camera: 2, monitor: 2 });
    expect(second.stats.money).toBe(before.stats.money - 1000);
    expect(second.stats.money).toBeGreaterThanOrEqual(0);
    // What is left no longer covers the next level (500).
    expect(itemOf(stepOf(second, 'betweenStreams'), 'computer')).toMatchObject({
      upgrade: { price: 500, affordable: false },
    });
  });

  it('is a 422 for money that is short, and never takes money below 0', async () => {
    const before = await shop();
    const first = viewOf(
      await post('purchase', { revision: before.revision, item: 'camera' }),
    );
    // Level 3 costs 1500; the money left is less than that.
    const response = await post('purchase', {
      revision: first.revision,
      item: 'camera',
    });

    expect(response.status).toBe(422);
    expect(errorOf(response)).toBe('unprocessable');
    const row = await careerRow();
    expect(row.money).toBe(first.stats.money);
    expect(row.revision).toBe(first.revision);
  });

  it('is a 422 for an item at the maximum level', async () => {
    const before = await shop();
    await sql.query('UPDATE careers SET microphone_level = 5');

    const response = await post('purchase', {
      revision: before.revision,
      item: 'microphone',
    });

    expect(response.status).toBe(422);
    expect((await careerRow()).revision).toBe(before.revision);
  });

  it('does not buy twice for a repeat, or for two identical calls that race', async () => {
    const before = await shop();
    const body = { revision: before.revision, item: 'camera' };

    const [a, b] = await Promise.all([
      post('purchase', body),
      post('purchase', body),
    ]);
    const again = await post('purchase', body);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect(again.body).toEqual(a.body);
    const row = await careerRow();
    expect(row.camera_level).toBe(2);
    expect(row.money).toBe(before.stats.money - 500);
    expect(row.revision).toBe(before.revision + 1);
  });

  it('is one 200 and one 409 when two different purchases race', async () => {
    const before = await shop();

    const answers = await Promise.all([
      post('purchase', { revision: before.revision, item: 'camera' }),
      post('purchase', { revision: before.revision, item: 'monitor' }),
    ]);

    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect((await careerRow()).revision).toBe(before.revision + 1);
  });

  it('is a 409 when the pending step is not the shop', async () => {
    await insertSituation(sql);
    await startCareer();

    const response = await post('purchase', { revision: 0, item: 'camera' });

    expect(response.status).toBe(409);
  });

  it.each([
    ['no body', undefined],
    ['no item', { revision: 0 }],
    ['an item that does not exist', { revision: 0, item: 'speaker' }],
    ['a field that is not known', { revision: 0, item: 'camera', price: 0 }],
  ])('is a 400 with %s', async (_name, body) => {
    await insertSituation(sql);
    await startCareer();

    const response = await post('purchase', body ?? {});

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
  });

  it('is a 401 without a token', async () => {
    await insertSituation(sql);
    await startCareer();
    const response = await post(
      'purchase',
      { revision: 0, item: 'camera' },
      null,
    );
    expect(response.status).toBe(401);
  });
});

describe('POST /api/careers/current/next-week', () => {
  it('opens the next week with its situation, keeping the state of the settlement', async () => {
    const situation = await insertSituation(sql);
    await startCareer();
    const shop = await playToShop(situation.rolledChoiceId);

    const response = await post('next-week', { revision: shop.revision });

    expect(response.headers['cache-control']).toBe('no-store');
    const view = viewOf(response);
    expect(view.revision).toBe(shop.revision + 1);
    expect(view.week).toBe(2);
    expect(view.stats).toEqual(shop.stats);
    expect(stepOf(view, 'situation')).toMatchObject({ extra: false });
    expect(await show()).toEqual(view);
    expect((await careerRow()).week).toBe(2);
  });

  it('makes the sponsor check of the week that starts', async () => {
    await setSettings({ sponsorIntervalWeeks: 2 });
    const situation = await insertSituation(sql);
    await insertSponsor([{ kind: 'money', amount: 500 }]);
    await startCareer();
    const shop = await playToShop(situation.rolledChoiceId);
    drawn.length = 0;

    const view = viewOf(await post('next-week', { revision: shop.revision }));

    expect(view.week).toBe(2);
    expect(stepOf(view, 'sponsorOffer')).toMatchObject({ durationWeeks: 4 });
    // The chance of the offer, then the only sponsor.
    expect(drawn).toEqual([
      [1, 100],
      [0, 0],
    ]);
  });

  it('takes a situation of an earlier week again only when none is left', async () => {
    const situation = await insertSituation(sql);
    await startCareer();
    const shop = await playToShop(situation.rolledChoiceId);

    const view = viewOf(await post('next-week', { revision: shop.revision }));

    // The only situation was used in week 1, so week 2 takes it again as the fallback.
    expect(stepOf(view, 'situation').choices).toHaveLength(2);
  });

  it('gives the same answer to a repeat and to two identical calls that race', async () => {
    const situation = await insertSituation(sql);
    await startCareer();
    const shop = await playToShop(situation.rolledChoiceId);
    const body = { revision: shop.revision };

    const [a, b] = await Promise.all([
      post('next-week', body),
      post('next-week', body),
    ]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect((await post('next-week', body)).body).toEqual(a.body);
    const row = await careerRow();
    expect(row.week).toBe(2);
    expect(row.revision).toBe(shop.revision + 1);
  });

  it('is a 409 for a stale revision, and when the pending step is not the shop', async () => {
    const situation = await insertSituation(sql);
    await startCareer();
    const onSituation = await post('next-week', { revision: 0 });
    const shop = await playToShop(situation.rolledChoiceId);
    const stale = await post('next-week', { revision: shop.revision - 1 });

    for (const answer of [onSituation, stale]) {
      expect(answer.status).toBe(409);
      expect(errorOf(answer)).toBe('conflict');
    }
    expect((await careerRow()).week).toBe(1);
  });

  it.each([
    ['no body', undefined],
    ['no revision', {}],
    ['a field that is not known', { revision: 0, week: 9 }],
  ])('is a 400 with %s', async (_name, body) => {
    await insertSituation(sql);
    await startCareer();

    const response = await post('next-week', body ?? {});

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
  });

  it('is a 401 without a token', async () => {
    await insertSituation(sql);
    await startCareer();
    expect((await post('next-week', { revision: 0 }, null)).status).toBe(401);
  });
});

describe('a week from the sponsor to the next week', () => {
  it('carries the sponsor through the settlement, the shop and into the next week', async () => {
    await setSettings({ sponsorIntervalWeeks: 1 });
    const situation = await insertSituation(sql);
    await insertSponsor([
      { kind: 'money', amount: 500 },
      { kind: 'weeklyPayment', amount: 300 },
    ]);
    await startCareer();

    const accepted = viewOf(
      await post('sponsor', { revision: 0, accept: true }),
    );
    const outcome = await chooseRolled(accepted, situation.rolledChoiceId);
    const shop = await leaveToShop(outcome);

    const step = stepOf(shop, 'betweenStreams');
    expect(step.settlement.payments).toEqual([
      {
        source: expect.objectContaining({
          kind: 'sponsor',
          name: 'Kabanos Cola',
        }),
        amount: 300,
      },
    ]);
    expect(step.settlement.money.after).toBe(
      2000 + 74 + 300 - (await livingCosts()),
    );
    expect(shop.activeSponsor).toMatchObject({ weeksLeft: 3 });

    const bought = viewOf(
      await post('purchase', { revision: shop.revision, item: 'computer' }),
    );
    const next = viewOf(await post('next-week', { revision: bought.revision }));

    expect(next.week).toBe(2);
    // The sponsor is still active, so week 2 makes no offer: its situation comes straight away.
    expect(stepOf(next, 'situation')).toBeDefined();
    expect(next.activeSponsor).toMatchObject({ weeksLeft: 3 });
    expect(next.stats.equipment.computer).toBe(2);
    expect(next.revision).toBe(5);
    expect(await countOf('career_log')).toBe(1);
    // The journal: the answer at the revision it made, the purchase at the one it made.
    expect(await events()).toEqual([
      expect.objectContaining({
        kind: 'sponsor_accepted',
        revision: 1,
        sponsor_name: 'Kabanos Cola',
      }),
      expect.objectContaining({
        kind: 'purchase',
        revision: 4,
        item: 'computer',
        level: 2,
        cost: 500,
      }),
    ]);
  });
});

/** The journal of the career (docs/20-career-journal.md), oldest first. */
async function events(): Promise<Record<string, unknown>[]> {
  const { rows } = await sql.query(
    `SELECT kind, revision, week, sponsor_id, sponsor_name, item, level, cost
       FROM career_events ORDER BY revision`,
  );
  return rows;
}

describe('the journal of the career', () => {
  async function offered(): Promise<string> {
    await setSettings({ sponsorIntervalWeeks: 1 });
    await insertSituation(sql);
    const sponsorId = await insertSponsor([{ kind: 'money', amount: 500 }]);
    await startCareer();
    return sponsorId;
  }

  async function shop(): Promise<CareerView> {
    const situation = await insertSituation(sql);
    await startCareer();
    return playToShop(situation.rolledChoiceId);
  }

  it('records the acceptance of an offer with the sponsor, at the revision the call gave the career', async () => {
    const sponsorId = await offered();

    viewOf(await post('sponsor', { revision: 0, accept: true }));

    expect(await events()).toEqual([
      {
        kind: 'sponsor_accepted',
        revision: 1,
        week: 1,
        sponsor_id: sponsorId,
        sponsor_name: 'Kabanos Cola',
        item: null,
        level: null,
        cost: null,
      },
    ]);
  });

  it('records a declined offer, which the career log never shows', async () => {
    const sponsorId = await offered();

    viewOf(await post('sponsor', { revision: 0, accept: false }));

    expect(await events()).toEqual([
      expect.objectContaining({
        kind: 'sponsor_declined',
        revision: 1,
        sponsor_id: sponsorId,
      }),
    ]);
    expect(await countOf('career_log')).toBe(0);
  });

  it('keeps the name the offer showed when the sponsor is renamed before the answer', async () => {
    await offered();
    await sql.query(`UPDATE sponsors SET name = 'Inna nazwa'`);

    viewOf(await post('sponsor', { revision: 0, accept: true }));

    expect(await events()).toEqual([
      expect.objectContaining({ sponsor_name: 'Kabanos Cola' }),
    ]);
  });

  it('writes one row for a repeat of the answer, and for two identical calls that race', async () => {
    await offered();
    const body = { revision: 0, accept: true };

    await Promise.all([post('sponsor', body), post('sponsor', body)]);
    await post('sponsor', body);

    expect(await events()).toHaveLength(1);
  });

  it('writes one row when accepting and declining race, and none for a call that is refused', async () => {
    await offered();

    await Promise.all([
      post('sponsor', { revision: 0, accept: true }),
      post('sponsor', { revision: 0, accept: false }),
    ]);
    await post('sponsor', { revision: 7, accept: true });
    await post('sponsor', { revision: 1, accept: 'yes' });
    await post('sponsor', { revision: 1, accept: true }, 'A'.repeat(43));

    expect(await events()).toHaveLength(1);
  });

  it('writes nothing when a text of the terms cannot be filled (a 503)', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const { rows } = await sql.query(
      `INSERT INTO statuses (name, description) VALUES ('Sieć', '{{nieznany}}') RETURNING id`,
    );
    await setSettings({ sponsorIntervalWeeks: 1 });
    await insertSituation(sql);
    await insertSponsor([{ kind: 'grantStatus', statusId: rows[0].id }]);
    await startCareer();

    const response = await post('sponsor', { revision: 0, accept: true });

    expect(response.status).toBe(503);
    expect(await events()).toEqual([]);
  });

  it('records a purchase with the item, the level it reached and the price', async () => {
    const before = await shop();

    viewOf(
      await post('purchase', { revision: before.revision, item: 'microphone' }),
    );

    expect(await events()).toEqual([
      {
        kind: 'purchase',
        revision: before.revision + 1,
        week: 1,
        sponsor_id: null,
        sponsor_name: null,
        item: 'microphone',
        level: 2,
        cost: 500,
      },
    ]);
  });

  it('records every purchase, and the price of the next level is the price of that level', async () => {
    const before = await shop();
    const first = viewOf(
      await post('purchase', { revision: before.revision, item: 'camera' }),
    );
    viewOf(
      await post('purchase', { revision: first.revision, item: 'monitor' }),
    );

    expect(await events()).toEqual([
      expect.objectContaining({ item: 'camera', level: 2, cost: 500 }),
      expect.objectContaining({ item: 'monitor', level: 2, cost: 500 }),
    ]);
  });

  it('writes one row for a repeat of a purchase and for two identical calls that race', async () => {
    const before = await shop();
    const body = { revision: before.revision, item: 'camera' };

    await Promise.all([post('purchase', body), post('purchase', body)]);
    await post('purchase', body);

    expect(await events()).toHaveLength(1);
  });

  it('writes nothing for a purchase that is refused: money short, the maximum level, a race that is lost', async () => {
    const before = await shop();
    await sql.query('UPDATE careers SET microphone_level = 5');
    await post('purchase', { revision: before.revision, item: 'microphone' });
    await sql.query('UPDATE careers SET money = 100');
    await post('purchase', { revision: before.revision, item: 'camera' });
    await post('purchase', { revision: before.revision + 9, item: 'camera' });

    expect(await events()).toEqual([]);
  });

  it('is written by the sponsor answer and the purchase only: not by the choice, continue or next-week', async () => {
    const before = await shop();
    expect(await events()).toEqual([]);

    viewOf(await post('next-week', { revision: before.revision }));

    expect(await events()).toEqual([]);
  });

  it('goes with the career', async () => {
    await offered();
    viewOf(await post('sponsor', { revision: 0, accept: true }));

    await sql.query('DELETE FROM careers');

    expect(await events()).toEqual([]);
  });
});
