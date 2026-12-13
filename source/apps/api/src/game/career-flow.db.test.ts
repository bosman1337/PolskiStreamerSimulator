import type { INestApplication } from '@nestjs/common';
import type {
  CareerView,
  CreateCareerResponse,
  PendingStep,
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
} from 'vitest';
import { insertSituation } from '../../test/content-fixtures.js';
import { call, startGameApp } from '../../test/game-app.js';
import {
  createIsolatedDatabase,
  type IsolatedDatabase,
} from '../../test/isolated-database.js';
import type { Sent } from '../../test/send.js';
import type { Random } from '../rules/index.js';

// CAR-8: whole careers through the API, as the game plays them: from the start to the summary and
// the ranking, with the real rules and a database of its own. The content is the test's own
// (nothing here depends on what the owner writes in the panel). The endpoints have tests of their
// own (`career-turns`, `take-choice`, `ranking`...); these follow a career across all of them.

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

/** The numbers the next draws give, in order; the lowest number when none is queued. */
const queued: number[] = [];
const queueRandom: Random = { int: (min) => queued.shift() ?? min };
/** The same answer to the same question, whoever asks first: for calls that race. */
const stillRandom: Random = {
  int: (min, max) =>
    min === 1 && max === 20
      ? SUCCESS
      : min === 1 && max === 100
        ? NO_EXTRA
        : min,
};
let random: Random = queueRandom;

// The d20 that makes the rolled choice (threshold 12) a success, and a d100 above the 25% chance
// of an extra situation.
const SUCCESS = 15;
const NO_EXTRA = 100;

beforeEach(async () => {
  queued.length = 0;
  random = queueRandom;
  await sql.query('DELETE FROM ranking_entries');
  await sql.query('DELETE FROM careers');
  await sql.query('DELETE FROM situations');
  await sql.query('DELETE FROM sponsors');
  await sql.query('DELETE FROM statuses');
  await sql.query('DELETE FROM masked_words');
  await sql.query('DELETE FROM settings_versions WHERE id > $1', [baseVersion]);
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function start(settings: Record<string, unknown> = {}): Promise<void> {
  await sql.query(
    `INSERT INTO settings_versions (settings, created_by_login)
     SELECT settings || $1::jsonb, 'owner' FROM settings_versions ORDER BY id DESC LIMIT 1`,
    [JSON.stringify(settings)],
  );
  app = await startGameApp(database.url, { int: (a, b) => random.int(a, b) });
}

async function insertSponsor(effects: unknown[]): Promise<void> {
  await sql.query(
    `INSERT INTO sponsors (name, description, odklejka_min, odklejka_max, effects)
     VALUES ('Kabanos Cola', 'Sponsor.', 0, 100, $1::jsonb)`,
    [JSON.stringify(effects)],
  );
}

/** One player: a career token, and the calls the game makes with it. */
class Player {
  constructor(
    readonly token: string,
    private readonly headers: Record<string, string> = {},
  ) {}

  static async begin(nickname = 'Wąsaty_Dzik77'): Promise<Player> {
    const response = await call(app!, 'POST', '/api/careers', {
      body: { nickname, gender: 'female', startingPointId: 'normal' },
    });
    expect(response.status).toBe(201);
    return new Player((response.body as CreateCareerResponse).token);
  }

  /** The same career as another browser tab, or with the streamer mode on. */
  as(headers: Record<string, string> = {}): Player {
    return new Player(this.token, headers);
  }

  private auth() {
    return { authorization: `Bearer ${this.token}`, ...this.headers };
  }

  show(): Promise<Sent> {
    return call(app!, 'GET', '/api/careers/current', {
      headers: this.auth(),
    });
  }

  post(path: string, body: unknown): Promise<Sent> {
    return call(app!, 'POST', `/api/careers/current/${path}`, {
      body: body as object,
      headers: this.auth(),
    });
  }

  async view(): Promise<CareerView> {
    const response = await this.show();
    expect(response.status).toBe(200);
    return response.body as CareerView;
  }

  /**
   * The next call of a player who plays on: accepts a sponsor, takes the rolled choice, leaves the
   * outcome, buys a computer when the shop is open and money is enough, then goes to the next week.
   * Answers the call, so a test can look at every one.
   */
  async next(view: CareerView, buy = false): Promise<Sent> {
    queued.length = 0;
    const step = view.step;
    const revision = view.revision;
    switch (step.kind) {
      case 'sponsorOffer':
        return this.post('sponsor', { revision, accept: true });
      case 'situation': {
        queued.push(SUCCESS);
        const rolled = step.choices.find((choice) => choice.kind === 'rolled');
        return this.post('choice', { revision, choiceId: rolled!.id });
      }
      case 'outcome':
        queued.push(NO_EXTRA);
        return this.post('continue', { revision });
      case 'betweenStreams':
        return buy && view.stats.equipment.computer === 1
          ? this.post('purchase', { revision, item: 'computer' })
          : this.post('next-week', { revision });
      default:
        throw new Error(`a ${step.kind} step has no next call`);
    }
  }

  /** Plays to the summary; every view is returned in order, the first being the current one. */
  async playOut(buy = false, limit = 100): Promise<CareerView[]> {
    const views = [await this.view()];
    while (views.at(-1)!.step.kind !== 'summary') {
      expect(views.length, 'the career does not end').toBeLessThan(limit);
      const response = await this.next(views.at(-1)!, buy);
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      views.push(response.body as CareerView);
    }
    return views;
  }
}

const kinds = (views: CareerView[]): PendingStep['kind'][] =>
  views.map((view) => view.step.kind);

async function countOf(table: string): Promise<number> {
  const { rows } = await sql.query(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0].n as number;
}

const summaryOf = (view: CareerView) => view.step as SummaryStep;

describe('a whole career, from the start to the ranking', () => {
  it('goes through the sponsor, the choices, the shop and the weeks, one revision at a time', async () => {
    await start({ careerLengthWeeks: 3, sponsorIntervalWeeks: 1 });
    await insertSituation(sql);
    await insertSponsor([
      { kind: 'money', amount: 500 },
      { kind: 'weeklyPayment', amount: 300 },
    ]);
    const player = await Player.begin();

    const views = await player.playOut(true);

    expect(kinds(views)).toEqual([
      'sponsorOffer',
      'situation',
      'outcome',
      'betweenStreams',
      'betweenStreams',
      'situation',
      'outcome',
      'betweenStreams',
      'situation',
      'outcome',
      'summary',
    ]);
    // A call moves the career one revision on, and the week only at next-week.
    expect(views.map((view) => view.revision)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(views.map((view) => view.week)).toEqual([
      1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3,
    ]);
    // The sponsor accepted in week 1 pays on, so it is not offered again.
    expect(views[1]!.activeSponsor).toMatchObject({ name: 'Kabanos Cola' });
    expect(views[4]!.stats.equipment.computer).toBe(2);
    // The view of every step is what a reload of the page shows.
    for (const view of views) {
      if (view.revision === 10) expect(await player.view()).toEqual(view);
    }
    expect(await player.view()).toEqual(views.at(-1));

    const summary = summaryOf(views.at(-1)!);
    expect(summary).toMatchObject({
      endReason: 'completed',
      weeksSurvived: 3,
      endingText: null,
    });
    expect(summary.score.total).toBeGreaterThan(0);
    expect(summary.ranking).toEqual({
      submitted: false,
      suggestedNick: 'Wąsaty_Dzik77',
    });
    expect(await countOf('career_log')).toBe(3);
    const { rows: events } = await sql.query(
      'SELECT kind, revision FROM career_events ORDER BY revision',
    );
    expect(events).toEqual([
      { kind: 'sponsor_accepted', revision: 1 },
      { kind: 'purchase', revision: 4 },
    ]);

    // The ranking: once, with a nick of the player's own; a repeat is the same answer.
    const nick = 'Kabanos_Pro';
    const entered = await player.post('ranking', { revision: 10, nick });
    expect(entered.status).toBe(200);
    const after = entered.body as CareerView;
    expect(summaryOf(after).ranking).toEqual({
      submitted: true,
      entryId: expect.any(String),
      nick,
      position: 1,
      removed: false,
    });
    const repeated = await player.post('ranking', { revision: 10, nick });
    expect(repeated.status).toBe(200);
    expect(repeated.body).toEqual(after);
    expect(await countOf('ranking_entries')).toBe(1);

    const table = await call(app!, 'GET', '/api/ranking', {
      headers: { authorization: `Bearer ${player.token}` },
    });
    expect(table.status).toBe(200);
    const ranking = table.body as RankingTable;
    expect(ranking.rows).toEqual([
      expect.objectContaining({
        position: 1,
        nick,
        score: summary.score.total,
      }),
    ]);
    expect(ranking.ownEntryId).toBe(ranking.rows[0]!.entryId);
  });

  it('declines the first offer, is offered again the next week and answers that one too', async () => {
    await start({ careerLengthWeeks: 2, sponsorIntervalWeeks: 1 });
    await insertSituation(sql);
    await insertSponsor([{ kind: 'money', amount: 500 }]);
    const player = await Player.begin();

    const first = await player.view();
    expect(first.step.kind).toBe('sponsorOffer');
    const declined = await player.post('sponsor', {
      revision: first.revision,
      accept: false,
    });
    expect(declined.status).toBe(200);
    const views = await player.playOut();

    expect(views.at(-1)!.step.kind).toBe('summary');
    expect(summaryOf(views.at(-1)!).endReason).toBe('completed');
    // The playing accepts every offer: the declined one and the next are in the journal, in order.
    const { rows } = await sql.query(
      'SELECT kind FROM career_events ORDER BY revision',
    );
    expect(rows).toEqual([
      { kind: 'sponsor_declined' },
      { kind: 'sponsor_accepted' },
    ]);
  });
});

describe('the ways a career ends', () => {
  const ENDINGS = [
    {
      name: 'completed: the last week is settled',
      settings: { careerLengthWeeks: 2 },
      situation: {},
      reason: 'completed',
      weeks: 2,
    },
    {
      name: 'bankruptcy: money falls below the limit in a settlement',
      settings: { livingCosts: 5000 },
      situation: {},
      reason: 'bankruptcy',
      weeks: 1,
    },
    {
      name: 'endedByOutcome: an outcome ends the career',
      settings: {},
      situation: {
        outcomeText: 'To był koniec kariery.',
        tierEffects: { success: [{ kind: 'endCareer' }] },
      },
      reason: 'endedByOutcome',
      weeks: 0,
    },
  ];

  it.each(ENDINGS)(
    '$name, and then no call moves it on but the ranking takes it',
    async ({ settings, situation, reason, weeks }) => {
      await start(settings);
      await insertSituation(sql, situation);
      const player = await Player.begin();

      const views = await player.playOut();

      const summary = summaryOf(views.at(-1)!);
      expect(summary.endReason).toBe(reason);
      expect(summary.weeksSurvived).toBe(weeks);
      const { rows } = await sql.query(
        'SELECT end_reason, ended_at FROM careers',
      );
      expect(rows[0].ended_at).not.toBeNull();
      const finalRevision = views.at(-1)!.revision;

      // The calls of a game that is going on are all refused on the summary.
      const refused = await Promise.all([
        player.post('choice', {
          revision: finalRevision,
          choiceId: '00000000-0000-4000-8000-000000000000',
        }),
        player.post('sponsor', { revision: finalRevision, accept: true }),
        player.post('continue', { revision: finalRevision }),
        player.post('purchase', { revision: finalRevision, item: 'camera' }),
        player.post('next-week', { revision: finalRevision }),
      ]);
      expect(refused.map((response) => response.status)).toEqual([
        409, 409, 409, 409, 409,
      ]);
      expect(await player.view()).toEqual(views.at(-1));

      const entered = await player.post('ranking', {
        revision: finalRevision,
        nick: 'Koniec_Gry',
      });
      expect(entered.status).toBe(200);
      expect(summaryOf(entered.body as CareerView).ranking).toMatchObject({
        submitted: true,
        position: 1,
      });
      expect(await countOf('ranking_entries')).toBe(1);
    },
  );

  it('does not put a career that is still going into the ranking', async () => {
    await start();
    await insertSituation(sql);
    const player = await Player.begin();
    const view = await player.view();

    const response = await player.post('ranking', {
      revision: view.revision,
      nick: 'Za_Wczesnie',
    });

    expect(response.status).toBe(409);
    expect(await countOf('ranking_entries')).toBe(0);
  });
});

describe('the streamer mode through a whole career', () => {
  it('masks the listed words in every step it shows and stores the words as they are', async () => {
    await start({ careerLengthWeeks: 2 });
    await sql.query(
      `INSERT INTO masked_words (word, is_stem) VALUES ('kabanos', false)`,
    );
    await insertSituation(sql, {
      text: 'Kabanos wpada na stream.',
      outcomeText: 'Kabanos wygrywa.',
    });
    const player = await Player.begin();
    const streamer = player.as({ 'x-streamer-mode': '1' });

    const views = await player.playOut();

    const sawTheWord = new Set<string>();
    for (const view of views) {
      const raw = JSON.stringify(view);
      if (/kabanos/i.test(raw)) sawTheWord.add(view.step.kind);
    }
    expect([...sawTheWord].sort()).toEqual(['outcome', 'situation']);
    // The same career at the same revision, asked for by the streamer: the word is gone from
    // every text, and nothing else differs (the ids, the numbers, the step).
    const masked = await streamer.view();
    expect(JSON.stringify(masked)).not.toMatch(/kabanos/i);
    expect(masked.revision).toBe(views.at(-1)!.revision);
    expect(masked.step.kind).toBe('summary');

    // Played with the mode on from the start, the career is the same one, step by step.
    const second = await Player.begin('Drugi_Gracz');
    const secondStreamer = second.as({ 'x-streamer-mode': '1' });
    const shown = await secondStreamer.view();
    expect(JSON.stringify(shown)).not.toMatch(/kabanos/i);
    expect(shown.step.kind).toBe('situation');
    const choice = (shown.step as Extract<PendingStep, { kind: 'situation' }>)
      .choices[0]!;
    queued.length = 0;
    queued.push(SUCCESS);
    const chosen = await secondStreamer.post('choice', {
      revision: shown.revision,
      choiceId: choice.id,
    });
    expect(chosen.status).toBe(200);
    expect(JSON.stringify(chosen.body)).not.toMatch(/kabanos/i);
    expect((chosen.body as CareerView).step.kind).toBe('outcome');
    expect(JSON.stringify(await second.view())).toMatch(/kabanos/i);

    const { rows } = await sql.query(
      `SELECT outcome::text AS outcome FROM career_log`,
    );
    expect(rows.every((row) => /kabanos/i.test(row.outcome as string))).toBe(
      true,
    );
  });
});

describe('two tabs of one career', () => {
  it('play it out together: every call is done once and both tabs get the same answer', async () => {
    random = stillRandom;
    await start({ careerLengthWeeks: 3 });
    await insertSituation(sql);
    const player = await Player.begin();
    const tabA = player.as();
    const tabB = player.as();

    let view = await player.view();
    const revisions = [view.revision];
    for (let calls = 0; view.step.kind !== 'summary'; calls += 1) {
      expect(calls, 'the career does not end').toBeLessThan(40);
      const [a, b] = await Promise.all([
        tabA.next(view, true),
        tabB.next(view, true),
      ]);
      expect([a.status, b.status], JSON.stringify([a.body, b.body])).toEqual([
        200, 200,
      ]);
      expect(b.body).toEqual(a.body);
      view = a.body as CareerView;
      revisions.push(view.revision);
      expect(await player.view()).toEqual(view);
    }

    // One revision per call, none twice, none skipped.
    expect(revisions).toEqual(revisions.map((_revision, index) => index));
    expect(summaryOf(view).endReason).toBe('completed');
    expect(await countOf('career_log')).toBe(3);
    expect(await countOf('career_events')).toBe(1);
  });

  it('refuses the tab that is behind, which then catches up by reading and goes on', async () => {
    await start({ careerLengthWeeks: 2 });
    const { rolledChoiceId, skipChoiceId } = await insertSituation(sql);
    const player = await Player.begin();
    const tabA = player.as();
    const tabB = player.as();
    const opening = await tabB.view();

    // Tab A takes the rolled choice; tab B, still on the situation, takes the other one.
    queued.push(SUCCESS);
    const chosen = await tabA.post('choice', {
      revision: opening.revision,
      choiceId: rolledChoiceId,
    });
    expect(chosen.status).toBe(200);
    const late = await tabB.post('choice', {
      revision: opening.revision,
      choiceId: skipChoiceId,
    });
    expect(late.status).toBe(409);
    // The same choice again is the answer tab A got, not an error.
    queued.push(SUCCESS);
    const repeat = await tabB.post('choice', {
      revision: opening.revision,
      choiceId: rolledChoiceId,
    });
    expect(repeat.status).toBe(200);
    expect(repeat.body).toEqual(chosen.body);
    // A call for a step the career has left is refused, too.
    const stale = await tabB.post('continue', { revision: opening.revision });
    expect(stale.status).toBe(409);

    const caughtUp = await tabB.view();
    expect(caughtUp).toEqual(chosen.body);
    const rest = await tabB.playOut();
    expect(rest.at(-1)!.step.kind).toBe('summary');
    expect(await countOf('career_log')).toBe(2);
  });
});
