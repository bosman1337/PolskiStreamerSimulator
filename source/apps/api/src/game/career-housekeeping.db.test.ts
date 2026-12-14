import type { INestApplication } from '@nestjs/common';
import type { CreateCareerResponse } from '@pss/shared';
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
import { CareerHousekeepingScheduler } from './career-housekeeping.scheduler.js';
import {
  CareerHousekeepingService,
  SWEEP_BATCH,
} from './career-housekeeping.service.js';

// The sweep of abandoned careers (CAR-7): unfinished careers that nobody changed for
// `abandonedCareerDays` go, with everything that hangs on them, and nothing else does.

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-13T12:00:00.000Z');
const ago = (days: number, extraMs = 0) =>
  new Date(NOW.getTime() - days * DAY_MS - extraMs).toISOString();

let database: IsolatedDatabase;
let sql: pg.Client;
let baseVersion: number;

beforeAll(async () => {
  database = await createIsolatedDatabase();
  sql = new pg.Client({ connectionString: database.url });
  await sql.connect();
  const { rows } = await sql.query(
    'SELECT id FROM settings_versions ORDER BY id DESC LIMIT 1',
  );
  baseVersion = rows[0].id as number;
});

afterAll(async () => {
  await sql.end();
  await database.drop();
});

let app: INestApplication | undefined;
let housekeeping: CareerHousekeepingService;
let tokens = 0;

beforeEach(async () => {
  await sql.query('DELETE FROM ranking_entries');
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM statuses');
  await sql.query('DELETE FROM sponsors');
  await setDays(30);
  app = await startGameApp(database.url, { int: (min) => min });
  housekeeping = app.get(CareerHousekeepingService);
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function setDays(days: number): Promise<void> {
  await sql.query(
    `UPDATE other_settings SET value = $1::jsonb WHERE key = 'abandonedCareerDays'`,
    [JSON.stringify(days)],
  );
}

interface CareerRow {
  updatedAt: string;
  /** An ended career, with the reason it ended. */
  ended?: boolean;
  nickname?: string;
}

/** A career as the game would have left it, last changed at `updatedAt`. */
async function insertCareer({
  updatedAt,
  ended = false,
  nickname = 'Gracz',
}: CareerRow): Promise<string> {
  tokens += 1;
  const { rows } = await sql.query(
    `INSERT INTO careers (token_hash, nickname, gender, starting_point, settings_version_id,
                          money, subscriptions, microphone_level, camera_level, computer_level,
                          monitor_level, odklejka, end_reason, ended_at, updated_at)
     VALUES ($1, $2, 'male', 'normal', $3, 1000, 100, 1, 1, 1, 1, 10,
             $4::end_reason, $5, $6)
     RETURNING id`,
    [
      `hash-${tokens}`,
      nickname,
      baseVersion,
      ended ? 'completed' : null,
      ended ? updatedAt : null,
      updatedAt,
    ],
  );
  return rows[0].id as string;
}

/** A ranking entry of the career, as a submission would have written it. */
async function enterRanking(careerId: string): Promise<void> {
  await sql.query(
    `INSERT INTO ranking_entries (career_id, nick, score, points_subscriptions, points_money,
                                  points_equipment, points_weeks, multiplier_percent,
                                  starting_point, final_money, final_subscriptions,
                                  final_microphone, final_camera, final_computer, final_monitor,
                                  final_odklejka, end_reason, weeks_survived, settings_version_id)
     VALUES ($1, 'Wąsaty_Dzik77', 10, 1, 1, 1, 1, 100, 'normal', 1000, 100, 1, 1, 1, 1, 10,
             'completed', 52, $2)`,
    [careerId, baseVersion],
  );
}

const careerIds = async (): Promise<string[]> =>
  (await sql.query('SELECT id FROM careers ORDER BY id')).rows.map(
    (row) => row.id as string,
  );

const count = async (table: string): Promise<number> =>
  (await sql.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

describe('the timer', () => {
  it('is in the app for main.ts to start, and a test app does not start it', async () => {
    const scheduler = app!.get(CareerHousekeepingScheduler);
    await insertCareer({ updatedAt: ago(400) });

    expect(scheduler).toBeInstanceOf(CareerHousekeepingScheduler);
    // Nothing sweeps behind a test: the old career is still there.
    expect(await count('careers')).toBe(1);

    // A run of the timer does what a sweep does, with the clock of the machine.
    await scheduler.run();
    expect(await count('careers')).toBe(0);
  });
});

describe('which careers the sweep deletes', () => {
  it('deletes an unfinished career that was untouched for the days of the setting, and keeps a younger one', async () => {
    await insertCareer({ updatedAt: ago(31) });
    const young = await insertCareer({ updatedAt: ago(29) });

    const result = await housekeeping.sweep(NOW);

    expect(result).toEqual({ deleted: 1, abandonedCareerDays: 30 });
    expect(await careerIds()).toEqual([young]);
  });

  it('keeps a career that was changed exactly the days ago, and deletes it a moment later', async () => {
    const edge = await insertCareer({ updatedAt: ago(30) });

    expect((await housekeeping.sweep(NOW)).deleted).toBe(0);
    expect(await careerIds()).toEqual([edge]);

    const later = new Date(NOW.getTime() + 1);
    expect((await housekeeping.sweep(later)).deleted).toBe(1);
    expect(await careerIds()).toEqual([]);
  });

  it('follows the setting: a shorter one deletes careers the longer one kept', async () => {
    await insertCareer({ updatedAt: ago(5) });
    expect((await housekeeping.sweep(NOW)).deleted).toBe(0);

    await setDays(3);
    const result = await housekeeping.sweep(NOW);

    expect(result).toEqual({ deleted: 1, abandonedCareerDays: 3 });
    expect(await count('careers')).toBe(0);
  });

  it('deletes a career that ended and was never submitted, and keeps the one in the ranking', async () => {
    await insertCareer({ updatedAt: ago(400), ended: true });
    const submitted = await insertCareer({ updatedAt: ago(400), ended: true });
    await enterRanking(submitted);

    expect((await housekeeping.sweep(NOW)).deleted).toBe(1);

    expect(await careerIds()).toEqual([submitted]);
    expect(await count('ranking_entries')).toBe(1);
  });

  it('keeps a career that ended recently, as it keeps one that is still going', async () => {
    const recent = await insertCareer({ updatedAt: ago(5), ended: true });
    const going = await insertCareer({ updatedAt: ago(5) });

    expect((await housekeeping.sweep(NOW)).deleted).toBe(0);

    expect(await careerIds()).toEqual([recent, going].sort());
  });

  it('answers a submission that comes after the days with 401, as for any career that is gone', async () => {
    await insertSituation(sql);
    const started = await call(app!, 'POST', '/api/careers', {
      body: { nickname: 'Gracz', gender: 'male', startingPointId: 'normal' },
    });
    const { token } = started.body as CreateCareerResponse;
    await sql.query(
      `UPDATE careers SET end_reason = 'completed', ended_at = $1, updated_at = $1`,
      [ago(31)],
    );

    expect((await housekeeping.sweep(NOW)).deleted).toBe(1);

    const late = await call(app!, 'POST', '/api/careers/current/ranking', {
      headers: { authorization: `Bearer ${token}` },
      body: { revision: 1, nick: 'Za_Pozno' },
    });
    expect(late.status).toBe(401);
    expect(late.body).toMatchObject({ error: 'unauthorized' });
    expect(await count('ranking_entries')).toBe(0);
  });

  it('leaves a career that has a ranking entry, without the database having to refuse it', async () => {
    const entered = await insertCareer({ updatedAt: ago(400) });
    await enterRanking(entered);
    await insertCareer({ updatedAt: ago(400) });

    const result = await housekeeping.sweep(NOW);

    expect(result.deleted).toBe(1);
    expect(await careerIds()).toEqual([entered]);
    expect(await count('ranking_entries')).toBe(1);
  });

  it('keeps the career and its journal when a moderator has removed its ranking entry', async () => {
    const career = await insertCareer({ updatedAt: ago(400), ended: true });
    await enterRanking(career);
    await sql.query(
      "UPDATE ranking_entries SET removed_at = $1, removed_by_login = 'moderator' WHERE career_id = $2",
      [ago(399), career],
    );
    await sql.query(
      `INSERT INTO career_events (career_id, revision, kind, week, item, level, cost)
       VALUES ($1, 1, 'purchase', 1, 'microphone', 2, 100)`,
      [career],
    );
    await insertCareer({ updatedAt: ago(400), ended: true });

    expect((await housekeeping.sweep(NOW)).deleted).toBe(1);
    expect(await careerIds()).toEqual([career]);
    expect(await count('ranking_entries')).toBe(1);
    expect(await count('career_events')).toBe(1);
  });

  it('does nothing on a database without careers', async () => {
    expect(await housekeeping.sweep(NOW)).toEqual({
      deleted: 0,
      abandonedCareerDays: 30,
    });
  });
});

describe('what goes with a career', () => {
  it('deletes its statuses, its log and its journal, and nothing of the content or the settings', async () => {
    const { id: situationId, rolledChoiceId } = await insertSituation(sql);
    const status = (
      await sql.query(
        `INSERT INTO statuses (name) VALUES ('Znany') RETURNING id`,
      )
    ).rows[0].id as string;
    const sponsor = (
      await sql.query(
        `INSERT INTO sponsors (name) VALUES ('Orlen') RETURNING id`,
      )
    ).rows[0].id as string;
    const abandoned = await insertCareer({ updatedAt: ago(60) });
    const kept = await insertCareer({ updatedAt: ago(1) });
    for (const careerId of [abandoned, kept]) {
      await sql.query(
        `INSERT INTO career_statuses (career_id, status_id, acquired_week) VALUES ($1, $2, 1)`,
        [careerId, status],
      );
      await sql.query(
        `INSERT INTO career_log (career_id, step_number, week, situation_id, choice_id, outcome)
         VALUES ($1, 1, 1, $2, $3, '{}'::jsonb)`,
        [careerId, situationId, rolledChoiceId],
      );
      await sql.query(
        `INSERT INTO career_events (career_id, revision, kind, week, sponsor_id, sponsor_name)
         VALUES ($1, 2, 'sponsor_accepted', 1, $2, 'Orlen')`,
        [careerId, sponsor],
      );
    }

    expect((await housekeeping.sweep(NOW)).deleted).toBe(1);

    expect(await careerIds()).toEqual([kept]);
    for (const table of ['career_statuses', 'career_log', 'career_events']) {
      const { rows } = await sql.query(`SELECT career_id FROM ${table}`);
      expect(
        rows.map((row) => row.career_id),
        table,
      ).toEqual([kept]);
    }
    for (const table of [
      'situations',
      'choices',
      'outcomes',
      'statuses',
      'sponsors',
    ]) {
      expect(await count(table), table).toBeGreaterThan(0);
    }
    expect(await count('settings_versions')).toBeGreaterThan(0);
  });
});

describe('a sweep and the calls of a game that is going on', () => {
  it('skips a career a call holds, which was not abandoned, and deletes it once it is free', async () => {
    const held = await insertCareer({ updatedAt: ago(60) });
    await insertCareer({ updatedAt: ago(60) });
    const player = new pg.Client({ connectionString: database.url });
    await player.connect();
    try {
      await player.query('BEGIN');
      await player.query('SELECT id FROM careers WHERE id = $1 FOR UPDATE', [
        held,
      ]);

      const first = await housekeeping.sweep(NOW);

      expect(first.deleted).toBe(1);
      expect(await careerIds()).toEqual([held]);
      await player.query(`UPDATE careers SET updated_at = $1 WHERE id = $2`, [
        NOW.toISOString(),
        held,
      ]);
      await player.query('COMMIT');
    } finally {
      await player.end();
    }

    // The call changed the career while the sweep passed it by: it is not abandoned any more.
    expect((await housekeeping.sweep(NOW)).deleted).toBe(0);
    expect(await careerIds()).toEqual([held]);
  });

  it('skips a career that a submission to the ranking holds, and keeps it once the entry is in', async () => {
    const ended = await insertCareer({ updatedAt: ago(60), ended: true });
    const player = new pg.Client({ connectionString: database.url });
    await player.connect();
    try {
      // What a submission does in one transaction: moves the career and writes the entry.
      await player.query('BEGIN');
      await player.query(
        `UPDATE careers SET version = version + 1, updated_at = $1 WHERE id = $2`,
        [NOW.toISOString(), ended],
      );
      await player.query(
        `INSERT INTO ranking_entries (career_id, nick, score, points_subscriptions, points_money,
                                      points_equipment, points_weeks, multiplier_percent,
                                      starting_point, final_money, final_subscriptions,
                                      final_microphone, final_camera, final_computer,
                                      final_monitor, final_odklejka, end_reason, weeks_survived,
                                      settings_version_id)
         VALUES ($1, 'Na_Liscie', 10, 1, 1, 1, 1, 100, 'normal', 1000, 100, 1, 1, 1, 1, 10,
                 'completed', 52, $2)`,
        [ended, baseVersion],
      );

      expect((await housekeeping.sweep(NOW)).deleted).toBe(0);
      await player.query('COMMIT');
    } finally {
      await player.end();
    }

    expect((await housekeeping.sweep(NOW)).deleted).toBe(0);
    expect(await careerIds()).toEqual([ended]);
    expect(await count('ranking_entries')).toBe(1);
  });

  it('deletes a career that nobody touched after the lock is released', async () => {
    const held = await insertCareer({ updatedAt: ago(60) });
    const player = new pg.Client({ connectionString: database.url });
    await player.connect();
    try {
      await player.query('BEGIN');
      await player.query('SELECT id FROM careers WHERE id = $1 FOR UPDATE', [
        held,
      ]);
      expect((await housekeeping.sweep(NOW)).deleted).toBe(0);
      await player.query('ROLLBACK');
    } finally {
      await player.end();
    }

    expect((await housekeeping.sweep(NOW)).deleted).toBe(1);
    expect(await count('careers')).toBe(0);
  });

  it('leaves the work to a sweep that holds the lock, and takes it up when that one is done', async () => {
    await insertCareer({ updatedAt: ago(60) });
    const other = new pg.Client({ connectionString: database.url });
    await other.connect();
    try {
      await other.query('BEGIN');
      await other.query('SELECT pg_advisory_xact_lock(7306)');

      const result = await housekeeping.sweep(NOW);

      expect(result.deleted).toBe(0);
      expect(await count('careers')).toBe(1);
      await other.query('COMMIT');
    } finally {
      await other.end();
    }

    expect((await housekeeping.sweep(NOW)).deleted).toBe(1);
  });

  it('answers a player of a deleted career as it answers a token of no career, and lets them start again', async () => {
    await insertSituation(sql);
    const started = await call(app!, 'POST', '/api/careers', {
      body: { nickname: 'Gracz', gender: 'male', startingPointId: 'normal' },
    });
    expect(started.status).toBe(201);
    const { token } = started.body as CreateCareerResponse;
    await sql.query(`UPDATE careers SET updated_at = $1`, [ago(31)]);

    expect((await housekeeping.sweep(NOW)).deleted).toBe(1);

    const authorization = { authorization: `Bearer ${token}` };
    const gone = await call(app!, 'GET', '/api/careers/current', {
      headers: authorization,
    });
    expect(gone.status).toBe(401);
    expect(gone.body).toMatchObject({ error: 'unauthorized' });
    const again = await call(app!, 'POST', '/api/careers', {
      body: { nickname: 'Gracz', gender: 'male', startingPointId: 'normal' },
    });
    expect(again.status).toBe(201);
  });

  it('is a career a call changed that the sweep keeps: playing moves it out of reach', async () => {
    await insertSituation(sql);
    const started = await call(app!, 'POST', '/api/careers', {
      body: { nickname: 'Gracz', gender: 'male', startingPointId: 'normal' },
    });
    const { token } = started.body as CreateCareerResponse;
    await sql.query(`UPDATE careers SET updated_at = $1`, [ago(31)]);
    const shown = await call(app!, 'GET', '/api/careers/current', {
      headers: { authorization: `Bearer ${token}` },
    });
    const { revision, step } = shown.body as {
      revision: number;
      step: { kind: string; choices: { id: string }[] };
    };
    expect(step.kind).toBe('situation');
    const choose = await call(app!, 'POST', '/api/careers/current/choice', {
      headers: { authorization: `Bearer ${token}` },
      body: { revision, choiceId: step.choices[0]!.id },
    });
    expect(choose.status).toBe(200);

    expect((await housekeeping.sweep(NOW)).deleted).toBe(0);
    expect(await count('careers')).toBe(1);
  });
});

describe('a big sweep', () => {
  it('deletes more careers than one batch holds, all of them, and only the abandoned', async () => {
    const total = SWEEP_BATCH * 2 + 37;
    await sql.query(
      `INSERT INTO careers (token_hash, nickname, gender, starting_point, settings_version_id,
                            money, subscriptions, microphone_level, camera_level, computer_level,
                            monitor_level, odklejka, updated_at)
       SELECT 'bulk-' || n, 'Gracz', 'male', 'normal', $1, 1000, 100, 1, 1, 1, 1, 10, $2::timestamptz
         FROM generate_series(1, $3::int) AS n`,
      [baseVersion, ago(90), total],
    );
    const young = await insertCareer({ updatedAt: ago(2) });

    const result = await housekeeping.sweep(NOW);

    expect(result.deleted).toBe(total);
    expect(await careerIds()).toEqual([young]);
  });
});
