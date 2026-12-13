import type { INestApplication } from '@nestjs/common';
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
import { careerStateOf } from './career-state.js';
import { runCareerCall } from './career-call.js';
import { moveCareer } from './career-moves.js';
import type { CareerPosition } from './step-protocol.js';
import { readEnvelope, type StepCall } from './step-record.js';

// `runCareerCall` on a real database, with the two requests of a double click racing for one
// career: exactly one runs, the other gets the state, and what the work logged is not doubled.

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
let careerId: string;

beforeEach(async () => {
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  app = await startGameApp(database.url, { int: (min) => min });
  db = app.get(DatabaseService);
  await insertSituation(sql);
  const started = await call(app, 'POST', '/api/careers', {
    body: { nickname: 'Gracz', gender: 'male', startingPointId: 'normal' },
  });
  expect(started.status).toBe(201);
  careerId = (await db.client.career.findFirstOrThrow()).id;
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const CHOICE = (choiceId: string): StepCall => ({
  name: 'choice',
  revision: 0,
  args: { choiceId },
});

const BETWEEN = {
  kind: 'summary',
  endingText: null,
  cast: {},
  lastSettlement: null,
} as const;

async function readCareer(): Promise<CareerPosition & { money: number }> {
  const row = await db.client.career.findUniqueOrThrow({
    where: { id: careerId },
  });
  return {
    revision: row.revision,
    envelope: readEnvelope(row.pendingStep),
    money: row.money,
  };
}

/** Two reads that wait for each other: both requests are judged before either one writes. */
function bothReadFirst() {
  let reached = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  return async () => {
    const position = await readCareer();
    if (reached < 2) {
      reached += 1;
      if (reached === 2) release();
      await gate;
    }
    return position;
  };
}

/** The work of a call: log the step and move the career, in one transaction. */
function work(thisCall: StepCall) {
  return async (career: { money: number }) => {
    const state = careerStateOf(
      await db.client.career.findUniqueOrThrow({ where: { id: careerId } }),
      [],
    );
    const situation = await db.client.situation.findFirstOrThrow();
    await db.client.$transaction(async (tx) => {
      await moveCareer(tx, {
        careerId,
        revision: thisCall.revision,
        state: { ...state, stats: { ...state.stats, money: career.money + 1 } },
        step: BETWEEN,
        call: thisCall,
        now: new Date(),
        endedAt: null,
      });
      // After the move: the update is what a racing call waits on and loses at, before it can
      // reach the unique key of the log (career_id, step_number).
      await tx.careerLog.create({
        data: {
          careerId,
          stepNumber: 1,
          week: 1,
          situationId: situation.id,
          outcome: {},
        },
      });
    });
  };
}

function take(thisCall: StepCall, read = readCareer) {
  return runCareerCall({
    call: thisCall,
    fits: ['situation'],
    read,
    run: work(thisCall),
  });
}

describe('runCareerCall on a database', () => {
  it('runs a call once and gives the state to a repeat of it that comes later', async () => {
    const first = await take(CHOICE('go'));
    const again = await take(CHOICE('go'));

    expect(first.ran).toBe(true);
    expect(again.ran).toBe(false);
    expect(await db.client.careerLog.count()).toBe(1);
    expect((await readCareer()).revision).toBe(1);
  });

  it('gives both requests of a double click a state, and logs the call once', async () => {
    const read = bothReadFirst();

    const [a, b] = await Promise.all([
      take(CHOICE('go'), read),
      take(CHOICE('go'), read),
    ]);

    expect([a.ran, b.ran].sort()).toEqual([false, true]);
    const loser = a.ran ? b : a;
    if (loser.ran) throw new Error('both ran');
    expect(loser.career.revision).toBe(1);
    expect(loser.career.envelope.madeBy).toEqual(CHOICE('go'));
    expect(await db.client.careerLog.count()).toBe(1);
    expect((await readCareer()).revision).toBe(1);
  });

  it('gives one 200 and one 409 to two different calls made at once', async () => {
    const read = bothReadFirst();

    const results = await Promise.allSettled([
      take(CHOICE('go'), read),
      take(CHOICE('stay'), read),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const lost = results.find((r) => r.status === 'rejected');
    expect(lost).toMatchObject({
      reason: { code: 'conflict', status: 409 },
    });
    expect(await db.client.careerLog.count()).toBe(1);
    expect((await readCareer()).revision).toBe(1);
  });
});
