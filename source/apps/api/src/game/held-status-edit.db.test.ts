import { Logger, type INestApplication } from '@nestjs/common';
import type {
  ApiErrorBody,
  CareerView,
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
import {
  insertPhrases,
  insertSituation,
  type InsertedSituation,
} from '../../test/content-fixtures.js';
import { call, startGameApp } from '../../test/game-app.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import type { Random } from '../rules/index.js';

// A status an admin edits after a career got it (QA review of 2026-12-13): the description may
// gain a `{{nazwa}}` the cast stored with the career does not have, and the career must still be
// shown (200, not 503), with the same names on every view. The statuses are granted by the real
// choice call, the edit is the row the admin API writes.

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
/** The situation the last `careerWithStatus` made: the one that grants the status. */
let granting: InsertedSituation;

/** The numbers the next draws give, in order; the lowest number when none is queued. */
const queued: number[] = [];
const random: Random = {
  int(min) {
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

/**
 * A career that got a status through the choice of a situation: the status has `description` at
 * that time. Returns the id of the status.
 */
async function careerWithStatus(
  description: string,
  situationText = 'Dzwoni telefon.',
  nickname = 'Wąsaty_Dzik77',
): Promise<string> {
  const { rows } = await sql.query(
    `INSERT INTO statuses (name, description) VALUES ('Sieć', $1) RETURNING id`,
    [description],
  );
  granting = await insertSituation(sql, {
    text: situationText,
    tierEffects: {
      success: [{ kind: 'grantStatus', statusId: rows[0].id }],
    },
  });
  const started = await call(app!, 'POST', '/api/careers', {
    body: { nickname, gender: 'female', startingPointId: 'normal' },
  });
  expect(started.status).toBe(201);
  token = (started.body as CreateCareerResponse).token;
  queued.push(15);
  const chosen = await call(app!, 'POST', '/api/careers/current/choice', {
    body: { revision: 0, choiceId: granting.rolledChoiceId },
    headers: { authorization: `Bearer ${token}` },
  });
  expect(chosen.status).toBe(200);
  return rows[0].id as string;
}

async function edit(statusId: string, description: string): Promise<void> {
  await sql.query('UPDATE statuses SET description = $2 WHERE id = $1', [
    statusId,
    description,
  ]);
}

function show(headers: Record<string, string> = {}) {
  return call(app!, 'GET', '/api/careers/current', {
    headers: { authorization: `Bearer ${token}`, ...headers },
  });
}

async function descriptionOf(
  headers: Record<string, string> = {},
): Promise<string> {
  const response = await show(headers);
  expect(response.status).toBe(200);
  return (response.body as CareerView).statuses[0]!.description;
}

describe('a status edited after a career got it', () => {
  it('shows the career (200) when the description gained a name, the same on every view', async () => {
    await insertPhrases(
      sql,
      ['Szalony', 'Wąsaty', 'Kudłaty'],
      ['Bóbr', 'Dzik'],
    );
    const statusId = await careerWithStatus('Jesteś w sieci.');
    expect(await descriptionOf()).toBe('Jesteś w sieci.');

    await edit(statusId, '{{nazwa}} Cię wspiera.');

    const first = await descriptionOf();
    expect(first).toMatch(/^[^\s{}]+_[^\s{}]+ Cię wspiera\.$/u);
    expect(first).not.toContain('Wąsaty_Dzik77');
    expect(await descriptionOf()).toBe(first);
    expect(await descriptionOf()).toBe(first);
  });

  it('writes nothing: the cast stored with the career stays as it was', async () => {
    await insertPhrases(sql, ['Szalony', 'Wąsaty'], ['Bóbr', 'Dzik']);
    const statusId = await careerWithStatus('Jesteś w sieci.');
    await edit(statusId, '{{nazwa}} Cię wspiera.');
    const before = await sql.query(
      'SELECT cast_names, acquired_week FROM career_statuses',
    );
    const revision = await sql.query('SELECT version, updated_at FROM careers');

    await descriptionOf();

    expect(
      (await sql.query('SELECT cast_names, acquired_week FROM career_statuses'))
        .rows,
    ).toEqual(before.rows);
    expect(
      (await sql.query('SELECT version, updated_at FROM careers')).rows,
    ).toEqual(revision.rows);
  });

  it('keeps the names the career has and draws only the ones that are new', async () => {
    await insertPhrases(sql, ['Szalony', 'Wąsaty'], ['Bóbr', 'Dzik']);
    const statusId = await careerWithStatus(
      '{{nazwa}} Cię wspiera.',
      '{{nazwa}} dzwoni.',
    );
    const stored = (await sql.query('SELECT cast_names FROM career_statuses'))
      .rows[0].cast_names as { nazwa: string };
    expect(await descriptionOf()).toBe(`${stored.nazwa} Cię wspiera.`);

    await edit(statusId, '{{nazwa}} i {{nazwa2}} Cię wspierają.');

    const view = await descriptionOf();
    const match = /^(\S+) i (\S+) Cię wspierają\.$/u.exec(view);
    expect(match).not.toBeNull();
    expect(match![1]).toBe(stored.nazwa);
    expect(match![2]).not.toBe(stored.nazwa);
    expect(match![2]).not.toBe('Wąsaty_Dzik77');
    expect(await descriptionOf()).toBe(view);
  });

  it('still masks the text in streamer-friendly mode', async () => {
    await insertPhrases(sql, ['Szalony', 'Wąsaty'], ['Bóbr', 'Dzik']);
    await sql.query(
      `INSERT INTO masked_words (word, is_stem) VALUES ('kabanos', false)`,
    );
    const statusId = await careerWithStatus('Jesteś w sieci.');
    await edit(statusId, '{{nazwa}} kupuje kabanos.');

    const masked = await descriptionOf({ 'x-streamer-mode': '1' });

    expect(masked).toMatch(/ kupuje k\*{6}\.$/u);
    expect(masked).not.toContain('kabanos');
  });

  it('shows the career (200) with the status, an empty description and one warning when the content cannot give the name, and the description comes back when it can', async () => {
    const statusId = await careerWithStatus('Jesteś w sieci.');
    await edit(statusId, '{{nazwa}} Cię wspiera.');
    const before = await sql.query(
      'SELECT cast_names, acquired_week FROM career_statuses',
    );
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    try {
      const response = await show();

      expect(response.status).toBe(200);
      expect((response.body as CareerView).statuses).toEqual([
        { id: statusId, name: 'Sieć', description: '', effects: [] },
      ]);
      // One line for the status, with the generator's reason and no name of anyone.
      expect(warn.mock.calls.map((entry) => String(entry[0]))).toEqual([
        `status ${statusId}: description cannot be filled (the phrase list needs a beginning and an ending)`,
      ]);
      // A view writes nothing.
      expect(
        (
          await sql.query(
            'SELECT cast_names, acquired_week FROM career_statuses',
          )
        ).rows,
      ).toEqual(before.rows);

      // The same on the next view, one more warning each time.
      expect(await descriptionOf()).toBe('');
      expect(warn).toHaveBeenCalledTimes(2);

      await insertPhrases(sql, ['Szalony', 'Wąsaty'], ['Bóbr', 'Dzik']);
      expect(await descriptionOf()).toMatch(/^\S+ Cię wspiera\.$/u);
      expect(warn).toHaveBeenCalledTimes(2);
    } finally {
      warn.mockRestore();
    }
  });

  it('shows the career with an empty description when the limits of a nickname leave no name but the one of the player (the settings allow it)', async () => {
    // One beginning and one ending, and a nickname of exactly 3 characters: the only name that
    // fits is the player's own, which the cast may not repeat, and a number would make it longer.
    await insertPhrases(sql, ['A'], ['B']);
    await sql.query(
      `UPDATE other_settings SET value = '3'::jsonb WHERE key IN ('nicknameMinLength', 'nicknameMaxLength')`,
    );
    try {
      const statusId = await careerWithStatus(
        'Jesteś w sieci.',
        'Dzwoni telefon.',
        'A_B',
      );
      expect(await descriptionOf()).toBe('Jesteś w sieci.');

      await edit(statusId, '{{nazwa}} Cię wspiera.');
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      try {
        const response = await show();

        expect(response.status).toBe(200);
        const view = response.body as CareerView;
        expect(view.statuses).toEqual([
          { id: statusId, name: 'Sieć', description: '', effects: [] },
        ]);
        expect(warn.mock.calls.map((entry) => String(entry[0]))).toEqual([
          `status ${statusId}: description cannot be filled (no nickname fits after 20 candidates: the phrase list is too small)`,
        ]);
        expect(JSON.stringify(warn.mock.calls)).not.toContain('A_B');
      } finally {
        warn.mockRestore();
      }
    } finally {
      await sql.query(
        `UPDATE other_settings SET value = '3'::jsonb WHERE key = 'nicknameMinLength'`,
      );
      await sql.query(
        `UPDATE other_settings SET value = '20'::jsonb WHERE key = 'nicknameMaxLength'`,
      );
    }
  });

  it('is still a 503 when another text of the status cannot be filled, not the draw of a name', async () => {
    const statusId = await careerWithStatus('Jesteś w sieci.');
    await edit(statusId, '{{nieznany}} Cię wspiera.');
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    try {
      const response = await show();

      expect(response.status).toBe(503);
      expect((response.body as ApiErrorBody).error).toBe('service_unavailable');
      expect(
        warn.mock.calls.map((entry) => String(entry[0])).join('\n'),
      ).toContain(`a career cannot be shown: `);
    } finally {
      warn.mockRestore();
    }
  });

  it('is still a 503 when a step grants the status and the content cannot give the name', async () => {
    // No phrases: the status is granted by a step, and its description needs a name to fill.
    const { rows } = await sql.query(
      `INSERT INTO statuses (name, description) VALUES ('Sieć', '{{nazwa}} Cię wspiera.') RETURNING id`,
    );
    granting = await insertSituation(sql, {
      text: 'Dzwoni telefon.',
      tierEffects: {
        success: [{ kind: 'grantStatus', statusId: rows[0].id }],
      },
    });
    const started = await call(app!, 'POST', '/api/careers', {
      body: {
        nickname: 'Wąsaty_Dzik77',
        gender: 'female',
        startingPointId: 'normal',
      },
    });
    token = (started.body as CreateCareerResponse).token;
    queued.push(15);

    const chosen = await call(app!, 'POST', '/api/careers/current/choice', {
      body: { revision: 0, choiceId: granting.rolledChoiceId },
      headers: { authorization: `Bearer ${token}` },
    });

    expect(chosen.status).toBe(503);
    expect((chosen.body as ApiErrorBody).error).toBe('service_unavailable');
  });

  it('leaves a description without a new name alone, with no phrases read at all', async () => {
    const statusId = await careerWithStatus('Jesteś w sieci.');
    await edit(statusId, 'Jesteś w sieci, nadal.');

    expect(await descriptionOf()).toBe('Jesteś w sieci, nadal.');
  });
});

describe('the names a status gets after it was edited', () => {
  const BEGINNINGS = Array.from({ length: 20 }, (_, i) => `Pocz${i}`);
  const ENDINGS = Array.from({ length: 20 }, (_, i) => `Kon${i}`);

  async function viewNames(tokens: readonly string[]): Promise<string[]> {
    const names: string[] = [];
    for (const each of tokens) {
      token = each;
      names.push(await descriptionOf());
    }
    return names;
  }

  it('are independent for another career of the same status', async () => {
    await insertPhrases(sql, BEGINNINGS, ENDINGS);
    const statusId = await careerWithStatus('Jesteś w sieci.');
    const tokens = [token];
    for (let again = 0; again < 2; again += 1) {
      const started = await call(app!, 'POST', '/api/careers', {
        body: {
          nickname: `Gracz${again}`,
          gender: 'male',
          startingPointId: 'normal',
        },
      });
      const next = (started.body as CreateCareerResponse).token;
      queued.push(15);
      const chosen = await call(app!, 'POST', '/api/careers/current/choice', {
        body: { revision: 0, choiceId: granting.rolledChoiceId },
        headers: { authorization: `Bearer ${next}` },
      });
      expect(chosen.status).toBe(200);
      tokens.push(next);
    }
    await edit(statusId, '{{nazwa}} Cię wspiera.');

    const names = await viewNames(tokens);

    // 400 names a draw: three careers on one name would be one in 160 000 by chance.
    expect(new Set(names).size).toBeGreaterThan(1);
    expect(await viewNames(tokens)).toEqual(names);
  });

  it('do not depend on the order the phrases were inserted in', async () => {
    await insertPhrases(sql, BEGINNINGS, ENDINGS);
    const statusId = await careerWithStatus('Jesteś w sieci.');
    await edit(statusId, '{{nazwa}} Cię wspiera.');
    const first = await descriptionOf();

    // The same phrases again, in the opposite order: other ids, the same text order.
    await sql.query('DELETE FROM nickname_phrases');
    await insertPhrases(sql, [...BEGINNINGS].reverse(), [...ENDINGS].reverse());

    expect(await descriptionOf()).toBe(first);
  });

  it('are the same people with streamer-friendly mode on, only masked', async () => {
    await insertPhrases(sql, ['Szalony'], ['Bóbr', 'Dzik', 'Lis']);
    const statusId = await careerWithStatus('Jesteś w sieci.');
    await edit(statusId, '{{nazwa}} Cię wspiera.');
    const plain = await descriptionOf();
    await sql.query(
      `INSERT INTO masked_words (word, is_stem) VALUES ('szalony', false)`,
    );

    const masked = await descriptionOf({ 'x-streamer-mode': '1' });

    // The nickname holds a listed word, so it is masked as a whole: a letter and stars, as long
    // as the name was; what is around it is as it was.
    const name = /^(\S+) Cię wspiera\.$/u.exec(plain)![1]!;
    expect(masked).toBe(
      `${name[0]}${'*'.repeat(name.length - 1)} Cię wspiera.`,
    );
    expect(await descriptionOf()).toBe(plain);
  });
});
