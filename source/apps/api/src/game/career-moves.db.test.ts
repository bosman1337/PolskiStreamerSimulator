import type { INestApplication } from '@nestjs/common';
import type { CareerState } from '@pss/shared';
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
import { insertSituation } from '../../test/content-fixtures.js';
import { call, startGameApp } from '../../test/game-app.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import { DatabaseService } from '../database/database.service.js';
import { ApiException } from '../errors/api-error.js';
import { careerStateOf } from './career-state.js';
import { moveCareer } from './career-moves.js';
import { readEnvelope, type StepCall } from './step-record.js';

// `moveCareer`: how the calls of CAR-3 and CAR-4 will store their result. One update that applies
// only at the revision the call was judged at, in the transaction that also logs the call.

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
let db: DatabaseService;

beforeEach(async () => {
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  app = await startGameApp(database.url, { int: (min) => min });
  db = app.get(DatabaseService);
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const CALL: StepCall = {
  name: 'choice',
  revision: 0,
  args: { choiceId: 'go' },
};
const NOW = new Date('2026-12-12T20:00:00.000Z');

/** A career at revision 0 with a situation step, and its state for the rules. */
async function newCareer(): Promise<{ id: string; state: CareerState }> {
  await insertSituation(sql);
  const started = await call(app!, 'POST', '/api/careers', {
    body: { nickname: 'Gracz', gender: 'male', startingPointId: 'normal' },
  });
  expect(started.status).toBe(201);
  const row = await db.client.career.findFirstOrThrow();
  return { id: row.id, state: careerStateOf(row, []) };
}

const BETWEEN = {
  kind: 'summary',
  endingText: null,
  cast: {},
  lastSettlement: null,
} as const;

describe('moveCareer', () => {
  it('stores the state, the step with the call that made it and the next revision', async () => {
    const { id, state } = await newCareer();
    const moved: CareerState = {
      ...state,
      stats: { ...state.stats, money: state.stats.money - 100 },
    };

    await db.client.$transaction((tx) =>
      moveCareer(tx, {
        careerId: id,
        revision: 0,
        state: moved,
        step: BETWEEN,
        call: CALL,
        now: NOW,
        endedAt: null,
      }),
    );

    const row = await db.client.career.findUniqueOrThrow({ where: { id } });
    expect(row.revision).toBe(1);
    expect(row.money).toBe(state.stats.money - 100);
    expect(row.endReason).toBeNull();
    expect(row.endedAt).toBeNull();
    expect(readEnvelope(row.pendingStep)).toEqual({
      step: BETWEEN,
      madeBy: CALL,
    });
  });

  it('sets the end of a career together with its reason', async () => {
    const { id, state } = await newCareer();

    await db.client.$transaction((tx) =>
      moveCareer(tx, {
        careerId: id,
        revision: 0,
        state: { ...state, endReason: 'bankruptcy' },
        step: BETWEEN,
        call: CALL,
        now: NOW,
        endedAt: null,
      }),
    );

    const row = await db.client.career.findUniqueOrThrow({ where: { id } });
    expect(row.endReason).toBe('bankruptcy');
    expect(row.endedAt).toEqual(NOW);
  });

  it('writes the end time once: a later write of the ended career keeps it', async () => {
    const { id, state } = await newCareer();
    const ended: CareerState = { ...state, endReason: 'bankruptcy' };
    await db.client.$transaction((tx) =>
      moveCareer(tx, {
        careerId: id,
        revision: 0,
        state: ended,
        step: BETWEEN,
        call: CALL,
        now: NOW,
        endedAt: null,
      }),
    );
    const first = await db.client.career.findUniqueOrThrow({ where: { id } });

    // The next call (leaving the outcome, the ranking) reads the row and writes it again.
    const later = new Date(NOW.getTime() + 60_000);
    await db.client.$transaction((tx) =>
      moveCareer(tx, {
        careerId: id,
        revision: 1,
        state: ended,
        step: BETWEEN,
        call: { ...CALL, name: 'continue', revision: 1, args: {} },
        now: later,
        endedAt: first.endedAt,
      }),
    );

    const row = await db.client.career.findUniqueOrThrow({ where: { id } });
    expect(row.revision).toBe(2);
    expect(row.endedAt).toEqual(NOW);
  });

  it('refuses a call made from another revision with 409 and changes nothing', async () => {
    const { id, state } = await newCareer();
    const before = await db.client.career.findUniqueOrThrow({ where: { id } });

    const attempt = db.client.$transaction((tx) =>
      moveCareer(tx, {
        careerId: id,
        revision: 5,
        state: { ...state, stats: { ...state.stats, money: 1 } },
        step: BETWEEN,
        call: { ...CALL, revision: 5 },
        now: NOW,
        endedAt: null,
      }),
    );

    await expect(attempt).rejects.toBeInstanceOf(ApiException);
    await expect(attempt).rejects.toMatchObject({ code: 'conflict' });
    const after = await db.client.career.findUniqueOrThrow({ where: { id } });
    expect(after).toEqual(before);
  });

  it('lets exactly one of two calls made from the same revision win', async () => {
    const { id, state } = await newCareer();
    const move = (money: number) =>
      db.client.$transaction((tx) =>
        moveCareer(tx, {
          careerId: id,
          revision: 0,
          state: { ...state, stats: { ...state.stats, money } },
          step: BETWEEN,
          call: CALL,
          now: NOW,
          endedAt: null,
        }),
      );

    const results = await Promise.allSettled([move(111), move(222)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const lost = results.find((r) => r.status === 'rejected');
    expect(lost).toMatchObject({ reason: { code: 'conflict' } });
    const row = await db.client.career.findUniqueOrThrow({ where: { id } });
    expect(row.revision).toBe(1);
    expect([111, 222]).toContain(row.money);
  });

  it('takes back what the same transaction logged when the call turns out to be late', async () => {
    const { id, state } = await newCareer();
    const situation = await db.client.situation.findFirstOrThrow();

    const attempt = db.client.$transaction(async (tx) => {
      await tx.careerLog.create({
        data: {
          careerId: id,
          stepNumber: 1,
          week: 1,
          situationId: situation.id,
          outcome: {},
        },
      });
      await moveCareer(tx, {
        careerId: id,
        revision: 3,
        state,
        step: BETWEEN,
        call: { ...CALL, revision: 3 },
        now: NOW,
        endedAt: null,
      });
    });

    await expect(attempt).rejects.toMatchObject({ code: 'conflict' });
    expect(await db.client.careerLog.count()).toBe(0);
  });
});
