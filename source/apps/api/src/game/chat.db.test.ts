import { Logger, type INestApplication } from '@nestjs/common';
import type { CareerView, ChatLine, CreateCareerResponse } from '@pss/shared';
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

// The chat of the stream through the whole app on a database of its own (docs/19-chat.md): the
// lines of a situation and of an outcome, kept with the step as text, masked on request, and the
// end of the chat of a step when its content has a fault.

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

/**
 * The numbers the next draws give, in order. When none is queued the draws walk through their
 * range, so the names of several lines of a chat differ.
 */
const queued: number[] = [];
let walk = 0;
const random: Random = {
  int(min, max) {
    return queued.shift() ?? min + (walk++ % (max - min + 1));
  },
};

const SUCCESS = 15;
const FAILURE = 5;

beforeEach(async () => {
  queued.length = 0;
  walk = 0;
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM nickname_phrases');
  await sql.query('DELETE FROM chat_messages');
  await sql.query('DELETE FROM masked_words');
  await sql.query('DELETE FROM settings_versions WHERE id > $1', [baseVersion]);
  await insertPhrases(
    sql,
    ['Szalony', 'Wąsaty', 'Zgryźliwy', 'Leniwy'],
    ['Kabanos', 'Dzik', 'Bóbr', 'Orzeł'],
  );
  app = await startGameApp(database.url, random);
});

afterEach(async () => {
  await app?.close();
  app = undefined;
  vi.restoreAllMocks();
});

// The pool is drawn in the order of `created_at`, then the id. Two inserts that land in the same
// millisecond would be ordered by a random id, so each message gets a time of its own: the order of
// the calls is the order of the pool.
let inserted = 0;

async function insertChat(
  text: string,
  options: { from?: number; to?: number; moment?: string } = {},
): Promise<void> {
  inserted += 1;
  await sql.query(
    `INSERT INTO chat_messages (text, odklejka_min, odklejka_max, moment, created_at)
     VALUES ($1, $2, $3, $4::chat_moment, now() - ($5 * interval '1 second'))`,
    [
      text,
      options.from ?? 0,
      options.to ?? 100,
      options.moment ?? 'any',
      1_000_000 - inserted,
    ],
  );
}

async function startCareer(): Promise<Sent> {
  const response = await call(app!, 'POST', '/api/careers', {
    body: {
      nickname: 'Wąsaty_Dzik77',
      gender: 'female',
      startingPointId: 'normal',
    },
  });
  if (response.status === 201) {
    token = (response.body as CreateCareerResponse).token;
  }
  return response;
}

async function post(path: string, body: object): Promise<Sent> {
  return call(app!, 'POST', `/api/careers/current/${path}`, {
    body,
    headers: { authorization: `Bearer ${token}` },
  });
}

async function show(headers: Record<string, string> = {}): Promise<CareerView> {
  const response = await call(app!, 'GET', '/api/careers/current', {
    headers: { authorization: `Bearer ${token}`, ...headers },
  });
  expect(response.status).toBe(200);
  return response.body as CareerView;
}

const chatOf = (view: CareerView): ChatLine[] =>
  (view.step as { chat: ChatLine[] }).chat;

async function count(table: string): Promise<number> {
  const { rows } = await sql.query(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0].n as number;
}

async function revision(): Promise<number> {
  const { rows } = await sql.query('SELECT version AS n FROM careers');
  return rows[0].n as number;
}

async function chooseRolled(
  revision: number,
  choiceId: string,
  roll = SUCCESS,
): Promise<Sent> {
  queued.push(roll);
  return post('choice', { revision, choiceId });
}

describe('the chat of a situation', () => {
  it('shows up to three lines, each message once, with viewers that differ from the player', async () => {
    for (const text of ['jeden', 'dwa', 'trzy', 'cztery', 'pięć']) {
      await insertChat(text);
    }
    await insertSituation(sql);

    expect((await startCareer()).status).toBe(201);

    const chat = chatOf(await show());
    expect(chat).toHaveLength(3);
    expect(new Set(chat.map((line) => line.text)).size).toBe(3);
    expect(new Set(chat.map((line) => line.author)).size).toBe(3);
    for (const line of chat) {
      expect(['jeden', 'dwa', 'trzy', 'cztery', 'pięć']).toContain(line.text);
      expect(line.author).toMatch(/^[^_\s]+_[^_\s]+$/);
      expect(line.author).not.toBe('Wąsaty_Dzik77');
    }
  });

  it('shows what fits when fewer than three messages do, and an empty chat when none does', async () => {
    await insertChat('pasuje');
    await insertChat('za późno', { from: 80, to: 100 });
    await insertChat('po sukcesie', { moment: 'success' });
    await insertSituation(sql);

    await startCareer();

    expect(chatOf(await show()).map((line) => line.text)).toEqual(['pasuje']);

    await sql.query('DELETE FROM chat_messages');
    await sql.query('DELETE FROM careers');
    await startCareer();
    expect(chatOf(await show())).toEqual([]);
  });

  it('fills the nickname of the player and its forms into the text', async () => {
    await insertChat('Dasz radę, {{gracz}}! {{gracz:Poszedł|Poszła}}.');
    await insertSituation(sql);

    await startCareer();

    expect(chatOf(await show())[0]!.text).toBe(
      'Dasz radę, Wąsaty_Dzik77! Poszła.',
    );
  });

  it('keeps the lines with the step, as text: the same on every read, and after the message is gone', async () => {
    await insertChat('jeden');
    await insertChat('dwa');
    await insertSituation(sql);
    await startCareer();

    const first = chatOf(await show());
    expect(chatOf(await show())).toEqual(first);
    const { rows } = await sql.query(
      `SELECT pending_step->'step'->'chat' AS chat FROM careers`,
    );
    expect(rows[0].chat).toEqual(first);
    for (const line of rows[0].chat as Record<string, unknown>[]) {
      expect(Object.keys(line).sort()).toEqual(['author', 'text']);
    }

    await sql.query('DELETE FROM chat_messages');

    expect(chatOf(await show())).toEqual(first);
  });

  it('reads a step stored before the chat existed as having none', async () => {
    await insertChat('jeden');
    await insertSituation(sql);
    await startCareer();
    expect(chatOf(await show())).toHaveLength(1);

    await sql.query(
      `UPDATE careers SET pending_step = pending_step #- '{step,chat}'`,
    );

    expect(chatOf(await show())).toEqual([]);
  });
});

describe('the chat of an outcome', () => {
  it.each([
    ['a success', SUCCESS, 'po sukcesie'],
    ['a failure', FAILURE, 'po porażce'],
  ])(
    'reacts to %s with its own messages and the ones for any time',
    async (_name, roll, own) => {
      await insertChat('zawsze');
      await insertChat('po sukcesie', { moment: 'success' });
      await insertChat('po porażce', { moment: 'failure' });
      await insertChat('po krytyku', { moment: 'critical' });
      const situation = await insertSituation(sql);
      await startCareer();

      const response = await chooseRolled(0, situation.rolledChoiceId, roll);

      expect(response.status).toBe(200);
      const texts = chatOf(response.body as CareerView).map(
        (line) => line.text,
      );
      expect(texts.sort()).toEqual(['zawsze', own].sort());
    },
  );

  it.each([
    ['a critical success', 20, 'po sukcesie'],
    ['a critical failure', 1, 'po porażce'],
  ])(
    'reacts to %s with the critical messages and those of its kind',
    async (_name, roll, own) => {
      await insertChat('zawsze');
      await insertChat('po sukcesie', { moment: 'success' });
      await insertChat('po porażce', { moment: 'failure' });
      await insertChat('po krytyku', { moment: 'critical' });
      const situation = await insertSituation(sql);
      await startCareer();

      const response = await chooseRolled(0, situation.rolledChoiceId, roll);

      const texts = chatOf(response.body as CareerView).map(
        (line) => line.text,
      );
      expect(texts.sort()).toEqual(['po krytyku', 'zawsze', own].sort());
    },
  );

  it('reacts to a choice without a roll with the messages of any time only', async () => {
    await insertChat('zawsze');
    await insertChat('po sukcesie', { moment: 'success' });
    const situation = await insertSituation(sql);
    await startCareer();

    const response = await post('choice', {
      revision: (await show()).revision,
      choiceId: situation.skipChoiceId,
    });

    expect(
      chatOf(response.body as CareerView).map((line) => line.text),
    ).toEqual(['zawsze']);
  });

  it('is kept with the step and the career log, and read the same later', async () => {
    await insertChat('zawsze');
    const situation = await insertSituation(sql);
    await startCareer();
    const response = await chooseRolled(0, situation.rolledChoiceId);
    const chat = chatOf(response.body as CareerView);
    expect(chat).toHaveLength(1);

    await sql.query('DELETE FROM chat_messages');

    expect(chatOf(await show())).toEqual(chat);
    const { rows } = await sql.query(
      "SELECT outcome->'chat' AS chat FROM career_log",
    );
    expect(rows[0].chat).toEqual(chat);
  });
});

describe('the chat of the steps after an outcome', () => {
  type Situation = Extract<CareerView['step'], { kind: 'situation' }>;
  const rolledOf = (view: CareerView): string =>
    (view.step as Situation).choices.find((choice) => choice.kind === 'rolled')!
      .id;

  it('gives the extra situation and the situation of the next week their own lines', async () => {
    await insertChat('zawsze');
    await insertSituation(sql, { label: 'Pierwsza' });
    await insertSituation(sql, { label: 'Druga' });
    await startCareer();
    const first = await show();
    const outcome = await chooseRolled(first.revision, rolledOf(first));

    // 1 <= 25: the extra situation; the one situation left is drawn.
    queued.push(1, 0);
    const extra = await post('continue', {
      revision: (outcome.body as CareerView).revision,
    });
    expect(extra.status).toBe(200);
    expect((extra.body as CareerView).step).toMatchObject({
      kind: 'situation',
      extra: true,
    });
    expect(chatOf(extra.body as CareerView)).toHaveLength(1);

    const second = await chooseRolled(
      (extra.body as CareerView).revision,
      rolledOf(extra.body as CareerView),
    );
    const shop = await post('continue', {
      revision: (second.body as CareerView).revision,
    });
    expect((shop.body as CareerView).step.kind).toBe('betweenStreams');
    const next = await post('next-week', {
      revision: (shop.body as CareerView).revision,
    });
    expect((next.body as CareerView).step.kind).toBe('situation');
    expect(chatOf(next.body as CareerView)).toHaveLength(1);
  });
});

describe('streamer-friendly mode', () => {
  it('masks the lines of the request that asks for it, and the stored step stays as it was', async () => {
    await sql.query(
      `INSERT INTO masked_words (word, is_stem) VALUES ('kabanos', false), ('dzik', true)`,
    );
    // One viewer, and every name that can be made holds a listed word.
    await sql.query('DELETE FROM nickname_phrases');
    await insertPhrases(sql, ['Szalony'], ['Kabanos']);
    await insertChat('Kabanos dla {{gracz}}');
    await insertSituation(sql);
    await startCareer();

    const plain = chatOf(await show());
    const masked = chatOf(await show({ 'x-streamer-mode': '1' }));

    expect(plain[0]!.text).toBe('Kabanos dla Wąsaty_Dzik77');
    expect(masked[0]!.text).toBe('K****** dla W' + '*'.repeat(12));
    expect(plain[0]!.author).toMatch(/^Szalony_Kabanos\d*$/);
    expect(masked[0]!.author).toMatch(/^S\*+$/);
    expect(masked[0]!.author).toHaveLength(plain[0]!.author.length);
    const { rows } = await sql.query(
      `SELECT pending_step->'step'->'chat'->0->>'text' AS text FROM careers`,
    );
    expect(rows[0].text).toBe('Kabanos dla {{gracz}}');
    expect(chatOf(await show())).toEqual(plain);
  });

  it('masks the lines of an outcome too', async () => {
    await sql.query(
      `INSERT INTO masked_words (word, is_stem) VALUES ('kabanos', false)`,
    );
    await insertChat('kabanos!');
    const situation = await insertSituation(sql);
    await startCareer();
    queued.push(SUCCESS);

    const response = await call(app!, 'POST', '/api/careers/current/choice', {
      body: { revision: 0, choiceId: situation.rolledChoiceId },
      headers: { authorization: `Bearer ${token}`, 'x-streamer-mode': '1' },
    });

    expect(chatOf(response.body as CareerView)[0]!.text).toBe('k******!');
  });
});

describe('a fault of the chat content', () => {
  async function logged<T>(action: () => Promise<T>): Promise<[T, string]> {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    try {
      const result = await action();
      return [
        result,
        warn.mock.calls.map((entry) => String(entry[0])).join('\n'),
      ];
    } finally {
      warn.mockRestore();
    }
  }

  it('ends the chat of the first situation and starts the career all the same', async () => {
    await insertChat('Patrz na {{nazwa}}');
    await insertSituation(sql);

    const [response, log] = await logged(startCareer);

    expect(response.status).toBe(201);
    expect(log).toContain('the chat of a first step ends: chat message ');
    expect(log).not.toContain('Wąsaty_Dzik77');
    expect(chatOf(await show())).toEqual([]);
    expect(await count('careers')).toBe(1);
  });

  it('ends the chat of an outcome and stores the outcome all the same', async () => {
    // Only a success draws it: the situation has no chat.
    await insertChat('Patrz na {{nazwa}}', { moment: 'success' });
    const situation = await insertSituation(sql);
    await startCareer();
    expect(chatOf(await show())).toEqual([]);

    const [response, log] = await logged(() =>
      chooseRolled(0, situation.rolledChoiceId),
    );

    expect(response.status).toBe(200);
    expect((response.body as CareerView).step.kind).toBe('outcome');
    expect(chatOf(response.body as CareerView)).toEqual([]);
    expect(log).toContain('the chat of an outcome ends: chat message ');
    expect(log).not.toContain('Wąsaty_Dzik77');
    expect(await revision()).toBe(1);
    expect(await count('career_log')).toBe(1);
  });

  it('keeps the lines drawn before the fault', async () => {
    await insertChat('dobra');
    await insertChat('zła {{nazwa}}');
    await insertSituation(sql);
    // The situation, then the chat: the first message and its viewer, the second message.
    queued.push(0, 0, 0, 0, 26, 0);

    const [response, log] = await logged(startCareer);

    expect(response.status).toBe(201);
    expect(log).toContain('chat message ');
    expect(chatOf(await show())).toEqual([
      { author: 'Leniwy_Bóbr', text: 'dobra' },
    ]);
  });

  it('ends the chat when no viewer name fits the limits, and the step is made', async () => {
    await sql.query('DELETE FROM nickname_phrases');
    await insertPhrases(sql, ['Superdługipoczątek'], ['Superdługiekoniec']);
    await insertChat('jeden');
    await insertSituation(sql);

    const [response, log] = await logged(startCareer);

    expect(response.status).toBe(201);
    expect(log).toContain('chat viewer names: ');
    expect(chatOf(await show())).toEqual([]);
  });
});
