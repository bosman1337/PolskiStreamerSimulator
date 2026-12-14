import type { INestApplication } from '@nestjs/common';
import type {
  ApiErrorBody,
  CareerView,
  CreateCareerResponse,
  RankingTable,
  SummaryStep,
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
import { call, startGameApp } from '../../test/game-app.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import type { Sent } from '../../test/send.js';
import type { Random } from '../rules/index.js';
import { GameSettingsService } from './game-settings.service.js';

// The ranking through the whole app on a database of its own (docs/18-ranking.md): submitting an
// ended career, the place, and the table. Careers are made with the real `POST /api/careers`; with
// a career of one week and no situations the first settlement ends it, so it starts on its summary.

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
}, 60_000);

afterAll(async () => {
  await sql.end();
  await database.drop();
});

let app: INestApplication | undefined;

const random: Random = { int: (min) => min };

/** A new version of the settings with these values replaced: careers started now play on it. */
async function setSettings(patch: Record<string, unknown>): Promise<number> {
  const { rows } = await sql.query(
    `INSERT INTO settings_versions (settings, created_by_login)
     SELECT settings || $1::jsonb, 'owner' FROM settings_versions ORDER BY id DESC LIMIT 1
     RETURNING id`,
    [JSON.stringify(patch)],
  );
  return rows[0].id as number;
}

beforeEach(async () => {
  await sql.query('DELETE FROM ranking_entries');
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM masked_words');
  await sql.query(
    `UPDATE other_settings SET value = '100'::jsonb WHERE key = 'rankingSize'`,
  );
  await sql.query('DELETE FROM settings_versions WHERE id > $1', [baseVersion]);
  await setSettings({ careerLengthWeeks: 1 });
  app = await startGameApp(database.url, random);
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
const errorOf = (response: Sent) => (response.body as ApiErrorBody).error;

/** Starts a career of one week: it has ended, so it is on its summary. Returns its token. */
async function endedCareer(
  startingPointId = 'normal',
  nickname = 'Wąsaty_Dzik77',
): Promise<string> {
  const response = await call(app!, 'POST', '/api/careers', {
    body: { nickname, gender: 'female', startingPointId },
  });
  expect(response.status).toBe(201);
  return (response.body as CreateCareerResponse).token;
}

async function show(
  token: string,
  headers: Record<string, string> = {},
): Promise<CareerView> {
  const response = await call(app!, 'GET', '/api/careers/current', {
    headers: { ...bearer(token), ...headers },
  });
  expect(response.status).toBe(200);
  return response.body as CareerView;
}

function submit(
  token: string | null,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Sent> {
  return call(app!, 'POST', '/api/careers/current/ranking', {
    body: body as object,
    headers: { ...(token === null ? {} : bearer(token)), ...headers },
  });
}

/** Submits the career with its current revision and answers with its summary. */
async function enter(token: string, nick: string): Promise<SummaryStep> {
  const view = await show(token);
  const response = await submit(token, { revision: view.revision, nick });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return (response.body as CareerView).step as SummaryStep;
}

async function table(
  query = '',
  headers: Record<string, string> = {},
): Promise<Sent> {
  return call(app!, 'GET', `/api/ranking${query}`, { headers });
}

const rankingOf = (sent: Sent) => sent.body as RankingTable;

async function entries(): Promise<Record<string, unknown>[]> {
  const { rows } = await sql.query(
    'SELECT * FROM ranking_entries ORDER BY created_at, id',
  );
  return rows;
}

describe('POST /api/careers/current/ranking', () => {
  it('puts an ended career into the table: the score as the summary shows it, the place, the stats', async () => {
    const token = await endedCareer('normal');
    const before = await show(token);
    const summary = before.step as SummaryStep;
    expect(summary.ranking).toEqual({
      submitted: false,
      suggestedNick: 'Wąsaty_Dzik77',
    });
    const endedAt = (await sql.query('SELECT ended_at FROM careers')).rows[0]
      .ended_at as Date;

    const response = await submit(token, {
      revision: before.revision,
      nick: 'Kabanos_Pro',
    });

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const view = response.body as CareerView;
    expect(view.revision).toBe(before.revision + 1);
    const after = view.step as SummaryStep;
    expect(after.ranking).toEqual({
      submitted: true,
      entryId: expect.any(String),
      nick: 'Kabanos_Pro',
      position: 1,
      removed: false,
    });
    expect(after.score).toEqual(summary.score);
    const rows = await entries();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: (after.ranking as { entryId: string }).entryId,
      nick: 'Kabanos_Pro',
      score: summary.score.total,
      points_subscriptions: summary.score.subscriptions.points,
      points_money: summary.score.money.points,
      points_equipment: summary.score.equipment.points,
      points_weeks: summary.score.weeks.points,
      multiplier_percent: 140,
      starting_point: 'normal',
      final_money: view.stats.money,
      final_subscriptions: view.stats.subscriptions,
      final_microphone: view.stats.equipment.microphone,
      final_camera: view.stats.equipment.camera,
      final_computer: view.stats.equipment.computer,
      final_monitor: view.stats.equipment.monitor,
      final_odklejka: view.stats.odklejka,
      end_reason: 'completed',
      weeks_survived: 1,
      settings_version_id: view.settingsVersion,
      removed_at: null,
    });
    expect(
      (await sql.query('SELECT ended_at FROM careers')).rows[0].ended_at,
    ).toEqual(endedAt);
    expect(((await show(token)).step as SummaryStep).ranking).toEqual(
      after.ranking,
    );
  });

  it('keeps the nick as NFC', async () => {
    const token = await endedCareer();
    // An o and a combining acute accent: two code points that are one letter in NFC.
    const decomposed = 'Zo\u0301ła_Kabanos';

    const summary = await enter(token, decomposed);

    expect((summary.ranking as { nick: string }).nick).toBe(
      'Z\u00f3ła_Kabanos',
    );
    expect((await entries())[0]!.nick).toBe('Z\u00f3ła_Kabanos');
  });

  it('a repeat of the call gets the same answer and no second entry', async () => {
    const token = await endedCareer();
    const view = await show(token);
    const body = { revision: view.revision, nick: 'Kabanos_Pro' };

    const first = await submit(token, body);
    const repeat = await submit(token, body);

    expect(first.status).toBe(200);
    expect(repeat.status).toBe(200);
    expect(repeat.body).toEqual(first.body);
    expect(await entries()).toHaveLength(1);
  });

  it('the same revision with another nick, or a second submission, is 409', async () => {
    const token = await endedCareer();
    const view = await show(token);
    await submit(token, { revision: view.revision, nick: 'Kabanos_Pro' });

    const other = await submit(token, {
      revision: view.revision,
      nick: 'Inny_Nick',
    });
    const second = await submit(token, {
      revision: view.revision + 1,
      nick: 'Inny_Nick',
    });

    expect(other.status).toBe(409);
    expect(errorOf(other)).toBe('conflict');
    expect(second.status).toBe(409);
    expect(errorOf(second)).toBe('conflict');
    expect((await entries()).map((row) => row.nick)).toEqual(['Kabanos_Pro']);
  });

  it('a stale revision is 409 and stores nothing', async () => {
    const token = await endedCareer();
    const view = await show(token);

    const response = await submit(token, {
      revision: view.revision + 5,
      nick: 'Kabanos_Pro',
    });

    expect(response.status).toBe(409);
    expect(await entries()).toHaveLength(0);
  });

  it('a career that has not ended is 409', async () => {
    await setSettings({ careerLengthWeeks: 3 });
    const token = await endedCareer();
    const view = await show(token);
    expect(view.step.kind).not.toBe('summary');

    const response = await submit(token, {
      revision: view.revision,
      nick: 'Kabanos_Pro',
    });

    expect(response.status).toBe(409);
    expect(errorOf(response)).toBe('conflict');
    expect(await entries()).toHaveLength(0);
  });

  it('is 401 without a career token, with the same answer for a bad one', async () => {
    const missing = await submit(null, { revision: 0, nick: 'Kabanos_Pro' });
    const unknown = await submit('a'.repeat(43), {
      revision: 0,
      nick: 'Kabanos_Pro',
    });

    expect(missing.status).toBe(401);
    expect(unknown.status).toBe(401);
    // The same answer, but for the id of the request.
    expect({ ...(missing.body as object), requestId: undefined }).toEqual({
      ...(unknown.body as object),
      requestId: undefined,
    });
  });

  it('reads the body before the token, as the other career calls do: 400, then 401', async () => {
    const badBody = await submit(null, { revision: 0, nick: 7 });
    const goodBody = await submit(null, { revision: 0, nick: 'Kabanos_Pro' });

    expect(badBody.status).toBe(400);
    expect(goodBody.status).toBe(401);
  });

  it.each([
    ['too short', 'ab'],
    ['too long', 'a'.repeat(21)],
    ['a space at the end', 'Kabanos '],
    ['two spaces in a row', 'Kaba  nos'],
    ['a control character', 'Kaba\u0007nos'],
    ['an invisible character', 'Kaba​nos'],
  ])('refuses a nick that is %s with a 400 at "nick"', async (_name, nick) => {
    const token = await endedCareer();
    const view = await show(token);

    const response = await submit(token, { revision: view.revision, nick });

    expect(response.status).toBe(400);
    const body = response.body as ApiErrorBody;
    expect(body.error).toBe('validation_failed');
    expect(body.details).toEqual([
      { path: 'nick', message: expect.any(String) },
    ]);
    // The text of the answer, not its request id: that is a random UUID, and a short nick such as
    // "ab" is in one now and then.
    expect(JSON.stringify([body.message, body.details])).not.toContain(nick);
    expect(await entries()).toHaveLength(0);
  });

  it('counts the length in code points, as the nickname of a career does', async () => {
    const token = await endedCareer();

    const summary = await enter(token, '😀'.repeat(20));

    expect((summary.ranking as { nick: string }).nick).toBe('😀'.repeat(20));
  });

  it.each([
    ['an unknown field', { revision: 0, nick: 'Kabanos_Pro', score: 999999 }],
    ['a nick that is not text', { revision: 0, nick: 7 }],
    ['a nick far past any limit', { revision: 0, nick: 'a'.repeat(201) }],
    ['no nick', { revision: 0 }],
    ['a negative revision', { revision: -1, nick: 'Kabanos_Pro' }],
    ['a revision that is not whole', { revision: 1.5, nick: 'Kabanos_Pro' }],
  ])('refuses %s with a 400', async (_name, body) => {
    const token = await endedCareer();

    const response = await submit(token, body);

    expect(response.status).toBe(400);
    expect(errorOf(response)).toBe('validation_failed');
    expect(await entries()).toHaveLength(0);
  });

  it('keeps a nick with a listed word as it is typed, and masks it for the one who asks', async () => {
    await sql.query(`INSERT INTO masked_words (word) VALUES ('kabanos')`);
    const token = await endedCareer();
    const view = await show(token);

    const response = await submit(
      token,
      { revision: view.revision, nick: 'Super_Kabanos' },
      { 'x-streamer-mode': '1' },
    );

    expect(response.status).toBe(200);
    expect(
      ((response.body as CareerView).step as SummaryStep).ranking,
    ).toMatchObject({ nick: 'S************' });
    expect((await entries())[0]!.nick).toBe('Super_Kabanos');
    expect(((await show(token)).step as SummaryStep).ranking).toMatchObject({
      nick: 'Super_Kabanos',
    });
    expect(
      ((await show(token, { 'x-streamer-mode': '1' })).step as SummaryStep)
        .ranking,
    ).toMatchObject({ nick: 'S************' });
  });

  it('two identical calls at once give two answers and one entry', async () => {
    const token = await endedCareer();
    const view = await show(token);
    const body = { revision: view.revision, nick: 'Kabanos_Pro' };

    const [a, b] = await Promise.all([
      submit(token, body),
      submit(token, body),
    ]);

    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body).toEqual(b.body);
    expect(await entries()).toHaveLength(1);
  });

  it('answers a repeat that read the career before the other call put it in, as the repeat it is', async () => {
    const token = await endedCareer();
    const view = await show(token);
    const body = { revision: view.revision, nick: 'Kabanos_Pro' };
    // The first call has read the career and judged it; before it looks for an entry, the same call
    // from the second tab goes through completely: the case a double click makes now and then.
    const real = GameSettingsService.prototype.other;
    let winner: Sent | undefined;
    const spy = vi
      .spyOn(GameSettingsService.prototype, 'other')
      .mockImplementationOnce(async function (this: GameSettingsService) {
        winner = await submit(token, body);
        return real.call(this);
      });

    const loser = await submit(token, body);
    spy.mockRestore();

    expect(winner?.status).toBe(200);
    expect(loser.status).toBe(200);
    expect(loser.body).toEqual(winner?.body);
    expect(await entries()).toHaveLength(1);
  });

  it('is a 409 that says so for another nick on the current revision after the career is in', async () => {
    const token = await endedCareer();
    const entered = await enter(token, 'Kabanos_Pro');
    expect(entered.ranking).toMatchObject({ submitted: true });
    const view = await show(token);

    const response = await submit(token, {
      revision: view.revision,
      nick: 'Inny_Nick',
    });

    expect(response.status).toBe(409);
    expect(errorOf(response)).toBe('conflict');
    expect((response.body as ApiErrorBody).message).toBe(
      'This career is in the ranking already.',
    );
  });

  it('two different nicks at once give one entry and one 409', async () => {
    const token = await endedCareer();
    const view = await show(token);

    const [a, b] = await Promise.all([
      submit(token, { revision: view.revision, nick: 'Pierwszy' }),
      submit(token, { revision: view.revision, nick: 'Drugi_Nick' }),
    ]);

    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await entries()).toHaveLength(1);
  });
});

describe('the place', () => {
  it('orders by score, then by the earlier entry', async () => {
    const hard = await endedCareer('hard', 'Hard_One');
    const normalA = await endedCareer('normal', 'Normal_A');
    const normalB = await endedCareer('normal', 'Normal_B');
    const easy = await endedCareer('easy', 'Easy_One');
    await enter(easy, 'Easy_One');
    await enter(normalB, 'Normal_B');
    await enter(normalA, 'Normal_A');
    await enter(hard, 'Hard_One');
    // The two equal scores are told apart by the time.
    await sql.query(
      `UPDATE ranking_entries SET created_at = '2026-01-02T10:00:00Z' WHERE nick = 'Normal_A'`,
    );
    await sql.query(
      `UPDATE ranking_entries SET created_at = '2026-01-01T10:00:00Z' WHERE nick = 'Normal_B'`,
    );
    const { rows } = await sql.query(
      'SELECT nick, score FROM ranking_entries ORDER BY score DESC, created_at ASC',
    );

    const response = await table();

    expect(response.status).toBe(200);
    const result = rankingOf(response);
    expect(result.rows.map((row) => row.nick)).toEqual(
      rows.map((row) => row.nick as string),
    );
    expect(result.rows.map((row) => row.position)).toEqual([1, 2, 3, 4]);
    const normal = result.rows.filter((row) => row.nick.startsWith('Normal'));
    expect(normal.map((row) => row.nick)).toEqual(['Normal_B', 'Normal_A']);
    expect(normal[0]!.score).toBe(normal[1]!.score);
  });

  it('breaks a tie of score and time by the id', async () => {
    const a = await endedCareer('normal', 'Tie_A');
    const b = await endedCareer('normal', 'Tie_B');
    await enter(a, 'Tie_A');
    await enter(b, 'Tie_B');
    await sql.query(
      `UPDATE ranking_entries SET created_at = '2026-01-01T10:00:00Z'`,
    );
    const { rows } = await sql.query(
      'SELECT nick FROM ranking_entries ORDER BY id',
    );

    const result = rankingOf(await table());

    expect(result.rows.map((row) => row.nick)).toEqual(
      rows.map((row) => row.nick as string),
    );
    expect(((await show(a)).step as SummaryStep).ranking).toMatchObject({
      position: rows[0]!.nick === 'Tie_A' ? 1 : 2,
    });
  });

  it('moves as others submit and as an admin removes an entry', async () => {
    const first = await endedCareer('normal', 'First_One');
    const second = await endedCareer('easy', 'Second_One');
    await enter(first, 'First_One');
    const ranking = (token: Promise<CareerView>) =>
      token.then((view) => (view.step as SummaryStep).ranking);
    expect(await ranking(show(first))).toMatchObject({ position: 1 });

    await enter(second, 'Second_One');

    const easyWins =
      ((await show(second)).step as SummaryStep).score.total >
      ((await show(first)).step as SummaryStep).score.total;
    expect(easyWins).toBe(true);
    expect(await ranking(show(first))).toMatchObject({ position: 2 });
    await sql.query(
      `UPDATE ranking_entries SET removed_at = now(), removed_by_login = 'owner' WHERE nick = 'Second_One'`,
    );
    expect(await ranking(show(first))).toMatchObject({ position: 1 });
  });

  it('keeps an entry past the size of the table, with its place', async () => {
    await sql.query(
      `UPDATE other_settings SET value = '2'::jsonb WHERE key = 'rankingSize'`,
    );
    const tokens = [
      await endedCareer('easy', 'Place_One'),
      await endedCareer('easy', 'Place_Two'),
      await endedCareer('hard', 'Place_Three'),
    ];
    for (const [index, token] of tokens.entries()) {
      await enter(token, ['Place_One', 'Place_Two', 'Place_Three'][index]!);
    }

    const third = (await show(tokens[2]!)).step as SummaryStep;
    const result = rankingOf(await table('', bearer(tokens[2]!)));

    expect(third.ranking).toMatchObject({ submitted: true, position: 3 });
    expect(result.rows.map((row) => row.nick)).toEqual([
      'Place_One',
      'Place_Two',
    ]);
    expect(await entries()).toHaveLength(3);
    expect(result.ownEntryId).toBe(
      (third.ranking as { entryId: string }).entryId,
    );
  });
});

describe('GET /api/ranking', () => {
  it('answers without a token: an empty current table is a table', async () => {
    const response = await table();

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const { rows } = await sql.query(
      'SELECT max(id)::int AS id FROM settings_versions',
    );
    expect(response.body).toEqual({
      settingsVersion: rows[0].id,
      current: true,
      rows: [],
      ownEntryId: null,
      versions: [rows[0].id],
    });
  });

  it('shows the rows with the starting point of the version, and the own entry with a token', async () => {
    const mine = await endedCareer('easy', 'Moja_Kariera');
    const other = await endedCareer('hard', 'Cudza_Kariera');
    const summary = await enter(mine, 'Moja_Kariera');
    await enter(other, 'Cudza_Kariera');
    const entryId = (summary.ranking as { entryId: string }).entryId;

    const withToken = rankingOf(await table('', bearer(mine)));
    const without = rankingOf(await table());

    expect(withToken.rows[0]).toEqual({
      entryId,
      position: 1,
      nick: 'Moja_Kariera',
      score: summary.score.total,
      startingPoint: { id: 'easy', name: 'Bogaci starzy' },
    });
    expect(withToken.ownEntryId).toBe(entryId);
    expect(without.ownEntryId).toBeNull();
    expect(without.rows).toEqual(withToken.rows);
  });

  it('ignores a token that is bad, and one of a career that was not submitted', async () => {
    const entered = await endedCareer('normal', 'Zgłoszona');
    const notEntered = await endedCareer('normal', 'Niezgłoszona');
    await enter(entered, 'Zgłoszona');

    const bad = await table('', { authorization: 'Bearer nonsense' });
    const unknown = await table('', bearer('a'.repeat(43)));
    const silent = await table('', bearer(notEntered));

    for (const response of [bad, unknown, silent]) {
      expect(response.status).toBe(200);
      expect(rankingOf(response).ownEntryId).toBeNull();
      expect(rankingOf(response).rows).toHaveLength(1);
    }
  });

  it('keeps the table of an earlier version as an archive and starts a new one', async () => {
    const token = await endedCareer('normal', 'Stary_Wpis');
    const summary = await enter(token, 'Stary_Wpis');
    const old = (await show(token)).settingsVersion;
    const newer = await setSettings({ livingCosts: 150 });

    const current = rankingOf(await table('', bearer(token)));
    const archive = rankingOf(
      await table(`?settingsVersion=${old}`, bearer(token)),
    );

    expect(current).toMatchObject({
      settingsVersion: newer,
      current: true,
      rows: [],
      ownEntryId: null,
      versions: [newer, old],
    });
    expect(archive).toMatchObject({
      settingsVersion: old,
      current: false,
      versions: [newer, old],
      ownEntryId: (summary.ranking as { entryId: string }).entryId,
    });
    expect(archive.rows.map((row) => row.nick)).toEqual(['Stary_Wpis']);
  });

  it('does not list a version whose entries were all removed', async () => {
    const token = await endedCareer('normal', 'Usunięty');
    await enter(token, 'Usunięty');
    const old = (await show(token)).settingsVersion;
    const newer = await setSettings({ livingCosts: 150 });
    await sql.query(
      `UPDATE ranking_entries SET removed_at = now(), removed_by_login = 'owner'`,
    );

    const response = await table(`?settingsVersion=${old}`);
    const current = rankingOf(await table());

    expect(response.status).toBe(404);
    expect(errorOf(response)).toBe('not_found');
    expect(current.versions).toEqual([newer]);
  });

  it('hides a removed entry, and the own entry of its player', async () => {
    const mine = await endedCareer('normal', 'Do_Usunięcia');
    await enter(mine, 'Do_Usunięcia');
    await sql.query(
      `UPDATE ranking_entries SET removed_at = now(), removed_by_login = 'owner'`,
    );

    const result = rankingOf(await table('', bearer(mine)));

    expect(result.rows).toEqual([]);
    expect(result.ownEntryId).toBeNull();
    expect(((await show(mine)).step as SummaryStep).ranking).toMatchObject({
      submitted: true,
      position: 1,
    });
  });

  it('a removed entry still holds the career: no second submission, no new row', async () => {
    const token = await endedCareer('normal', 'Do_Usunięcia');
    await enter(token, 'Do_Usunięcia');
    await sql.query(
      `UPDATE ranking_entries SET removed_at = now(), removed_by_login = 'owner'`,
    );
    const view = await show(token);

    const again = await submit(token, {
      revision: view.revision,
      nick: 'Inny_Nick',
    });

    expect(again.status).toBe(409);
    expect(errorOf(again)).toBe('conflict');
    expect((await entries()).map((row) => row.nick)).toEqual(['Do_Usunięcia']);
    expect((await entries())[0]!.removed_at).not.toBeNull();
  });

  it.each(['0', '-1', 'abc', '1.5', '99999999999', '2147483648', ''])(
    'refuses the version "%s" with a 400',
    async (version) => {
      const response = await table(`?settingsVersion=${version}`);

      expect(response.status).toBe(400);
      expect(errorOf(response)).toBe('validation_failed');
    },
  );

  it('is 404 for a version that has no table', async () => {
    const response = await table('?settingsVersion=987654');

    expect(response.status).toBe(404);
    expect(errorOf(response)).toBe('not_found');
  });

  it('masks the nicks and the starting point names in streamer mode only', async () => {
    await sql.query(
      `INSERT INTO masked_words (word) VALUES ('kabanos'), ('laptop')`,
    );
    const token = await endedCareer('hard', 'Super_Kabanos');
    await enter(token, 'Super_Kabanos');

    const plain = rankingOf(await table());
    const masked = rankingOf(await table('', { 'x-streamer-mode': '1' }));

    expect(plain.rows[0]).toMatchObject({
      nick: 'Super_Kabanos',
      startingPoint: { name: 'Laptop w pokoju u rodziców' },
    });
    expect(masked.rows[0]).toMatchObject({
      nick: 'S************',
      startingPoint: { id: 'hard', name: 'L***** w pokoju u rodziców' },
    });
  });
});
