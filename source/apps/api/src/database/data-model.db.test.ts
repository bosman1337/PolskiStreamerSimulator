import { readFileSync } from 'node:fs';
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
import { testDatabaseUrl } from '../../test/test-database.js';

// The data model of docs/08-tech.md as the database enforces it: the tables, the rules the
// migration adds by hand (CHECK constraints, partial unique indexes) and the way rows
// reference one another. Every test runs inside a transaction that is rolled back, so the
// tests leave nothing behind and do not disturb each other.

const client = new pg.Client({ connectionString: testDatabaseUrl() });

beforeAll(async () => {
  await client.connect();
});
afterAll(async () => {
  await client.end();
});
beforeEach(async () => {
  await client.query('BEGIN');
});
afterEach(async () => {
  await client.query('ROLLBACK');
});

type Row = Record<string, unknown>;

async function rows(sql: string, params: unknown[] = []): Promise<Row[]> {
  return (await client.query(sql, params)).rows as Row[];
}

async function one(sql: string, params: unknown[] = []): Promise<Row> {
  const found = await rows(sql, params);
  expect(found).toHaveLength(1);
  return found[0] as Row;
}

/** Runs a statement that must be refused by the named constraint or index. */
async function refused(
  constraint: string,
  sql: string,
  params: unknown[] = [],
): Promise<void> {
  await client.query('SAVEPOINT attempt');
  try {
    await expect(client.query(sql, params)).rejects.toMatchObject({
      constraint,
    });
  } finally {
    await client.query('ROLLBACK TO SAVEPOINT attempt');
  }
}

/** Runs a statement that must be refused by a foreign key (SQLSTATE 23503). */
async function refusedByForeignKey(
  sql: string,
  params: unknown[] = [],
): Promise<void> {
  await client.query('SAVEPOINT attempt');
  try {
    await expect(client.query(sql, params)).rejects.toMatchObject({
      code: '23503',
    });
  } finally {
    await client.query('ROLLBACK TO SAVEPOINT attempt');
  }
}

let counter = 0;
const unique = (prefix: string) => `${prefix}-${++counter}`;

async function admin(role = 'admin', login = unique('admin')): Promise<string> {
  const row = await one(
    `INSERT INTO admins (login, password_hash, role) VALUES ($1, 'hash', $2::admin_role) RETURNING id`,
    [login, role],
  );
  return row.id as string;
}

async function status(): Promise<string> {
  const row = await one(
    `INSERT INTO statuses (name) VALUES ($1) RETURNING id`,
    [unique('status')],
  );
  return row.id as string;
}

async function situation(): Promise<string> {
  const row = await one(
    `INSERT INTO situations (internal_title, text) VALUES ($1, 'Tekst') RETURNING id`,
    [unique('situation')],
  );
  return row.id as string;
}

async function choice(situationId: string, position = 1): Promise<string> {
  const row = await one(
    `INSERT INTO choices (situation_id, position, label, situation_type, threshold)
     VALUES ($1, $2, 'Etykieta', 'talking', 12) RETURNING id`,
    [situationId, position],
  );
  return row.id as string;
}

async function currentVersion(): Promise<number> {
  const row = await one(`SELECT max(id) AS id FROM settings_versions`);
  return row.id as number;
}

async function career(overrides: Row = {}): Promise<string> {
  const values: Row = {
    token_hash: unique('token'),
    nickname: 'Tester',
    gender: 'male',
    starting_point: 'normal',
    settings_version_id: await currentVersion(),
    money: 1500,
    subscriptions: 25,
    microphone_level: 1,
    camera_level: 1,
    computer_level: 1,
    monitor_level: 1,
    odklejka: 50,
    ...overrides,
  };
  const columns = Object.keys(values);
  const row = await one(
    `INSERT INTO careers (${columns.join(', ')})
     VALUES (${columns.map((_c, i) => `$${i + 1}${columns[i] === 'gender' ? '::gender' : ''}`).join(', ')})
     RETURNING id`,
    Object.values(values),
  );
  return row.id as string;
}

async function logStep(
  careerId: string,
  situationId: string,
  overrides: Row = {},
): Promise<void> {
  const values: Row = {
    career_id: careerId,
    step_number: 1,
    week: 1,
    situation_id: situationId,
    outcome: '{}',
    ...overrides,
  };
  const columns = Object.keys(values);
  await client.query(
    `INSERT INTO career_log (${columns.join(', ')})
     VALUES (${columns.map((c, i) => `$${i + 1}${c === 'result_tier' ? '::result_tier' : ''}`).join(', ')})`,
    Object.values(values),
  );
}

async function ranking(careerId: string, overrides: Row = {}): Promise<void> {
  const values: Row = {
    career_id: careerId,
    nick: 'Tester',
    score: 24080,
    points_subscriptions: 6000,
    points_money: 3000,
    points_equipment: 3000,
    points_weeks: 5200,
    multiplier_percent: 140,
    starting_point: 'normal',
    final_money: 3000,
    final_subscriptions: 600,
    final_microphone: 3,
    final_camera: 3,
    final_computer: 2,
    final_monitor: 2,
    final_odklejka: 50,
    end_reason: 'completed',
    weeks_survived: 52,
    settings_version_id: await currentVersion(),
    ...overrides,
  };
  const columns = Object.keys(values);
  await client.query(
    `INSERT INTO ranking_entries (${columns.join(', ')})
     VALUES (${columns.map((c, i) => `$${i + 1}${c === 'end_reason' ? '::end_reason' : ''}`).join(', ')})`,
    Object.values(values),
  );
}

describe('the tables of the data model', () => {
  it('has every table of docs/08-tech.md', async () => {
    const found = await rows(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'
        ORDER BY table_name`,
    );

    expect(found.map((row) => row.table_name)).toEqual([
      'admin_sessions',
      'admins',
      'career_events',
      'career_log',
      'career_statuses',
      'careers',
      'chat_messages',
      'choices',
      'masked_words',
      'nickname_phrases',
      'other_settings',
      'outcomes',
      'ranking_entries',
      'settings_versions',
      'situations',
      'sponsors',
      'statuses',
    ]);
  });
});

describe('the seed', () => {
  it('has gameplay settings version 1 with the defaults of docs/03-stats-and-dice.md', async () => {
    const { settings } = await one(
      `SELECT settings FROM settings_versions WHERE id = 1`,
    );

    expect(settings).toMatchObject({
      careerLengthWeeks: 52,
      bankruptcyLimit: -1000,
      extraSituationChancePercent: 25,
      incomePerSubscription: 2,
      livingCosts: 200,
      baseGrowthPercent: 2,
      baseGrowthMinimum: 2,
      startingOdklejka: 50,
      sponsorChancePercent: 75,
      sponsorIntervalWeeks: 4,
      sponsorDurationWeeks: 4,
      statusOfferRetryWeeks: 8,
      equipment: {
        maxLevel: 5,
        upgradePrices: [500, 1500, 4000, 10000],
        rollModifiers: [0, 1, 2, 3, 4],
      },
      scoreWeights: {
        subscription: 10,
        money: 1,
        equipmentLevel: 500,
        week: 100,
      },
    });
  });

  it('has the three starting points', async () => {
    const { settings } = await one(
      `SELECT settings FROM settings_versions WHERE id = 1`,
    );
    const { startingPoints } = settings as { startingPoints: Row[] };

    expect(startingPoints).toEqual([
      {
        id: 'hard',
        name: 'Laptop w pokoju u rodziców',
        money: 0,
        equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
        subscriptions: 10,
        scoreMultiplierPercent: 200,
      },
      {
        id: 'normal',
        name: 'Odłożone z magazynu',
        money: 1500,
        equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
        subscriptions: 25,
        scoreMultiplierPercent: 140,
      },
      {
        id: 'easy',
        name: 'Bogaci starzy',
        money: 6000,
        equipment: { microphone: 2, camera: 2, computer: 2, monitor: 2 },
        subscriptions: 50,
        scoreMultiplierPercent: 100,
      },
    ]);
  });

  it('gives the documented example score of 24 080 with these weights', async () => {
    const { settings } = await one(
      `SELECT settings FROM settings_versions WHERE id = 1`,
    );
    const { scoreWeights, startingPoints } = settings as {
      scoreWeights: Record<string, number>;
      startingPoints: { id: string; scoreMultiplierPercent: number }[];
    };
    const multiplier = startingPoints.find(
      (point) => point.id === 'normal',
    )?.scoreMultiplierPercent;

    // 600 subscriptions, 3 000 zł, equipment 3/3/2/2 (6 levels above 1), 52 weeks.
    const base =
      600 * (scoreWeights.subscription as number) +
      3000 * (scoreWeights.money as number) +
      6 * (scoreWeights.equipmentLevel as number) +
      52 * (scoreWeights.week as number);

    expect(base).toBe(17200);
    expect(Math.floor((base * (multiplier as number)) / 100)).toBe(24080);
  });

  it('has the settings that are not versioned', async () => {
    const found = await rows(`SELECT key, value FROM other_settings`);
    const byKey = Object.fromEntries(found.map((row) => [row.key, row.value]));

    expect(byKey).toMatchObject({
      supportLink: null,
      rankingSize: 100,
      nicknameMinLength: 3,
      nicknameMaxLength: 20,
      abandonedCareerDays: 30,
      thresholdPresets: [
        { id: 'easy', name: 'Łatwy', threshold: 8 },
        { id: 'medium', name: 'Średni', threshold: 12 },
        { id: 'hard', name: 'Trudny', threshold: 16 },
        { id: 'very_hard', name: 'Bardzo trudny', threshold: 19 },
      ],
    });
  });

  it('adds nothing when it runs again on a database that has settings', async () => {
    const seed = readFileSync(
      new URL(
        '../../prisma/migrations/20261212020000_seed_settings/migration.sql',
        import.meta.url,
      ),
      'utf8',
    )
      // The file is its own transaction; inside this test's transaction it must not commit.
      .replace(/^BEGIN;$/m, '')
      .replace(/^COMMIT;$/m, '');
    await client.query(
      `UPDATE other_settings SET value = '7'::jsonb WHERE key = 'rankingSize'`,
    );
    const before = await one(
      `SELECT (SELECT count(*) FROM settings_versions)::int AS versions,
              (SELECT count(*) FROM other_settings)::int AS others`,
    );

    await client.query(seed);

    expect(
      await one(
        `SELECT (SELECT count(*) FROM settings_versions)::int AS versions,
                (SELECT count(*) FROM other_settings)::int AS others`,
      ),
    ).toEqual(before);
    // A value changed by the superadmin is not overwritten.
    expect(
      (await one(`SELECT value FROM other_settings WHERE key = 'rankingSize'`))
        .value,
    ).toBe(7);
  });
});

describe('settings version 2', () => {
  const v2 = (): string =>
    readFileSync(
      new URL(
        '../../prisma/migrations/20261212180000_settings_v2_living_costs/migration.sql',
        import.meta.url,
      ),
      'utf8',
    )
      // The file is its own transaction; inside this test's transaction it must not commit.
      .replace(/^BEGIN;$/m, '')
      .replace(/^COMMIT;$/m, '');

  it('is version 1 with living costs of 130 zł, written by the system', async () => {
    const versions = await rows(
      `SELECT id, settings, created_by_admin_id, created_by_login
       FROM settings_versions WHERE id IN (1, 2) ORDER BY id`,
    );
    expect(versions).toHaveLength(2);
    const [first, second] = versions as [Row, Row];

    expect(second).toMatchObject({
      id: 2,
      created_by_admin_id: null,
      created_by_login: 'system',
    });
    expect(second.settings).toEqual({
      ...(first.settings as Row),
      livingCosts: 130,
    });
    expect((first.settings as Row).livingCosts).toBe(200);
  });

  it('keeps the score multipliers of the starting points', async () => {
    const { settings } = await one(
      `SELECT settings FROM settings_versions WHERE id = 2`,
    );
    const { startingPoints } = settings as {
      startingPoints: { id: string; scoreMultiplierPercent: number }[];
    };

    expect(
      startingPoints.map(({ id, scoreMultiplierPercent }) => [
        id,
        scoreMultiplierPercent,
      ]),
    ).toEqual([
      ['hard', 200],
      ['normal', 140],
      ['easy', 100],
    ]);
  });

  it('changes only the living costs of the newest version, as the panel would', async () => {
    const { id } = await one(
      `INSERT INTO settings_versions (settings, created_by_login)
       SELECT jsonb_set(jsonb_set(settings, '{careerLengthWeeks}', '30'), '{livingCosts}', '250'),
              'owner'
       FROM settings_versions WHERE id = 1
       RETURNING id`,
    );

    await client.query(v2());

    const newest = await one(
      `SELECT id, settings, created_by_login FROM settings_versions
       ORDER BY id DESC LIMIT 1`,
    );
    expect(newest.id).toBeGreaterThan(id as number);
    expect(newest.created_by_login).toBe('system');
    expect(newest.settings).toMatchObject({
      careerLengthWeeks: 30,
      livingCosts: 130,
    });
  });
});

describe('admins and their sessions', () => {
  it('keeps logins in lower case, so "Admin" and "admin" are one login', async () => {
    await refused(
      'admins_login_lowercase',
      `INSERT INTO admins (login, password_hash, role) VALUES ('Admin', 'hash', 'admin')`,
    );
    await refused(
      'admins_login_lowercase',
      `INSERT INTO admins (login, password_hash, role) VALUES ('', 'hash', 'admin')`,
    );
  });

  it('refuses a second admin with the same login', async () => {
    await admin('admin', 'anna');

    await refused(
      'admins_login_key',
      `INSERT INTO admins (login, password_hash, role) VALUES ('anna', 'hash', 'admin')`,
    );
  });

  it('allows at most one superadmin and any number of admins', async () => {
    await admin('superadmin');
    await admin('admin');
    await admin('admin');

    await refused(
      'admins_one_superadmin',
      `INSERT INTO admins (login, password_hash, role) VALUES ('second', 'hash', 'superadmin')`,
    );
  });

  it('makes a new admin change the first password', async () => {
    const id = await admin();

    expect(
      await one(
        `SELECT must_change_password, failed_logins, locked_until FROM admins WHERE id = $1`,
        [id],
      ),
    ).toEqual({
      must_change_password: true,
      failed_logins: 0,
      locked_until: null,
    });
  });

  it('removes the sessions of a removed admin', async () => {
    const id = await admin();
    await client.query(
      `INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1, 'h1', now() + interval '1 day')`,
      [id],
    );

    await client.query(`DELETE FROM admins WHERE id = $1`, [id]);

    expect(await rows(`SELECT 1 FROM admin_sessions`)).toEqual([]);
  });

  it('refuses a session that expires before it was created and a repeated token hash', async () => {
    const id = await admin();

    await refused(
      'admin_sessions_expires_after_creation',
      `INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1, 'h2', now() - interval '1 day')`,
      [id],
    );
    await client.query(
      `INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1, 'h3', now() + interval '1 day')`,
      [id],
    );
    await refused(
      'admin_sessions_token_hash_key',
      `INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1, 'h3', now() + interval '1 day')`,
      [id],
    );
  });
});

describe('settings', () => {
  it('stores a version as an object and numbers the versions', async () => {
    await refused(
      'settings_versions_settings_is_object',
      `INSERT INTO settings_versions (settings, created_by_login) VALUES ('[]'::jsonb, 'x')`,
    );

    const first = await currentVersion();
    await client.query(
      `INSERT INTO settings_versions (settings, created_by_login) VALUES ('{}'::jsonb, 'x')`,
    );

    expect(await currentVersion()).toBeGreaterThan(first);
  });

  it('keeps the history readable after the admin who made a version is removed', async () => {
    const id = await admin();
    const created = await one(
      `INSERT INTO settings_versions (settings, created_by_admin_id, created_by_login)
       VALUES ('{}'::jsonb, $1, 'anna') RETURNING id`,
      [id],
    );

    await client.query(`DELETE FROM admins WHERE id = $1`, [id]);

    expect(
      await one(
        `SELECT created_by_admin_id, created_by_login FROM settings_versions WHERE id = $1`,
        [created.id],
      ),
    ).toEqual({ created_by_admin_id: null, created_by_login: 'anna' });
  });

  it('refuses an empty key of the other settings', async () => {
    await refused(
      'other_settings_key_not_empty',
      `INSERT INTO other_settings (key, value) VALUES ('', '1'::jsonb)`,
    );
  });
});

describe('content: statuses, sponsors, phrases, chat messages, masked words', () => {
  it('needs a name and a list of effects on statuses and sponsors', async () => {
    await refused(
      'statuses_name_not_empty',
      `INSERT INTO statuses (name) VALUES ('')`,
    );
    await refused(
      'statuses_effects_is_list',
      `INSERT INTO statuses (name, effects) VALUES ('s', '{}'::jsonb)`,
    );
    await refused(
      'sponsors_name_not_empty',
      `INSERT INTO sponsors (name) VALUES ('')`,
    );
    await refused(
      'sponsors_effects_is_list',
      `INSERT INTO sponsors (name, effects) VALUES ('s', '{}'::jsonb)`,
    );
  });

  it('keeps the odklejka range of a sponsor and of a chat message within 0-100, from <= to', async () => {
    for (const range of [
      [60, 40],
      [-1, 50],
      [0, 101],
    ]) {
      await refused(
        'sponsors_odklejka_range',
        `INSERT INTO sponsors (name, odklejka_min, odklejka_max) VALUES ('s', $1, $2)`,
        range,
      );
      await refused(
        'chat_messages_odklejka_range',
        `INSERT INTO chat_messages (text, odklejka_min, odklejka_max) VALUES ('t', $1, $2)`,
        range,
      );
    }
    await client.query(
      `INSERT INTO sponsors (name, odklejka_min, odklejka_max) VALUES ('ok', 0, 100)`,
    );
  });

  it('defaults a chat message to any odklejka and any moment', async () => {
    await client.query(`INSERT INTO chat_messages (text) VALUES ('hej')`);

    expect(
      await one(`SELECT odklejka_min, odklejka_max, moment FROM chat_messages`),
    ).toEqual({ odklejka_min: 0, odklejka_max: 100, moment: 'any' });
  });

  it('allows a phrase text as a beginning and as an ending, but not twice as the same kind', async () => {
    await client.query(
      `INSERT INTO nickname_phrases (text, kind) VALUES ('Mega', 'beginning')`,
    );
    await client.query(
      `INSERT INTO nickname_phrases (text, kind) VALUES ('Mega', 'ending')`,
    );

    await refused(
      'nickname_phrases_kind_text_key',
      `INSERT INTO nickname_phrases (text, kind) VALUES ('Mega', 'beginning')`,
    );
    await refused(
      'nickname_phrases_text_not_empty',
      `INSERT INTO nickname_phrases (text, kind) VALUES ('', 'beginning')`,
    );
  });

  it('keeps masked words in lower case and unique', async () => {
    await client.query(`INSERT INTO masked_words (word) VALUES ('słowo')`);

    await refused(
      'masked_words_word_key',
      `INSERT INTO masked_words (word) VALUES ('słowo')`,
    );
    await refused(
      'masked_words_word_lowercase',
      `INSERT INTO masked_words (word) VALUES ('Słowo')`,
    );
  });
});

describe('content: who made the last change, and the names that cannot repeat', () => {
  const AUTHORED = [
    ['statuses', "(name) VALUES ('s')"],
    ['sponsors', "(name) VALUES ('s')"],
    ['nickname_phrases', "(text, kind) VALUES ('Mega', 'beginning')"],
    ['chat_messages', "(text) VALUES ('hej')"],
    ['masked_words', "(word) VALUES ('słowo')"],
  ] as const;

  it.each(AUTHORED)(
    'keeps no author on a %s row until the API writes one',
    async (table, values) => {
      await client.query(`INSERT INTO ${table} ${values}`);

      expect(await one(`SELECT updated_by_login FROM ${table}`)).toEqual({
        updated_by_login: null,
      });
    },
  );

  it('allows a phrase text in one case as a beginning and as an ending, but not the same text in another case twice', async () => {
    await client.query(
      `INSERT INTO nickname_phrases (text, kind) VALUES ('Żubr', 'beginning'), ('żubr', 'ending')`,
    );

    await refused(
      'nickname_phrases_kind_lower_text_key',
      `INSERT INTO nickname_phrases (text, kind) VALUES ('ŻUBR', 'ending')`,
    );
  });

  it.each(['statuses', 'sponsors'])(
    'gives one %s name to one shown row, whatever the case',
    async (table) => {
      await client.query(`INSERT INTO ${table} (name) VALUES ('Żabka')`);

      await refused(
        `${table}_shown_name_key`,
        `INSERT INTO ${table} (name) VALUES ('ŻABKA')`,
      );
    },
  );

  it.each(['statuses', 'sponsors'])(
    'lets a hidden %s row keep a name that is taken, and refuses to show it again while it is',
    async (table) => {
      await client.query(`INSERT INTO ${table} (name) VALUES ('Żabka')`);
      await client.query(
        `INSERT INTO ${table} (name, deleted_at) VALUES ('żabka', now()), ('Żabka', now())`,
      );

      await refused(
        `${table}_shown_name_key`,
        `UPDATE ${table} SET deleted_at = NULL WHERE name = 'żabka'`,
      );
      await client.query(
        `UPDATE ${table} SET deleted_at = now() WHERE deleted_at IS NULL`,
      );
      await client.query(
        `UPDATE ${table} SET deleted_at = NULL WHERE name = 'żabka'`,
      );
    },
  );
});

describe('situations, choices and outcomes', () => {
  it('defaults a situation to enabled, any odklejka, any week, not a priority', async () => {
    const id = await situation();

    expect(
      await one(
        `SELECT enabled, odklejka_min, odklejka_max, week_min, week_max, priority, deleted_at
           FROM situations WHERE id = $1`,
        [id],
      ),
    ).toEqual({
      enabled: true,
      odklejka_min: 0,
      odklejka_max: 100,
      week_min: null,
      week_max: null,
      priority: false,
      deleted_at: null,
    });
  });

  it('refuses a situation with a bad odklejka range, week range or empty text', async () => {
    for (const range of [
      [60, 40],
      [-1, 50],
      [0, 101],
    ]) {
      await refused(
        'situations_odklejka_range',
        `INSERT INTO situations (internal_title, text, odklejka_min, odklejka_max) VALUES ('t', 'x', $1, $2)`,
        range,
      );
    }
    for (const weeks of [
      [10, 5],
      [0, 5],
      [1, 0],
    ]) {
      await refused(
        'situations_week_range',
        `INSERT INTO situations (internal_title, text, week_min, week_max) VALUES ('t', 'x', $1, $2)`,
        weeks,
      );
    }
    await client.query(
      `INSERT INTO situations (internal_title, text, week_min) VALUES ('t', 'x', 40)`,
    );
    await client.query(
      `INSERT INTO situations (internal_title, text, week_max) VALUES ('t', 'x', 10)`,
    );
    await refused(
      'situations_text_not_empty',
      `INSERT INTO situations (internal_title, text) VALUES ('', 'x')`,
    );
    await refused(
      'situations_text_not_empty',
      `INSERT INTO situations (internal_title, text) VALUES ('t', '')`,
    );
  });

  it('needs a threshold and a situation type on a rolled choice, and neither without a roll', async () => {
    const id = await situation();

    await refused(
      'choices_roll_fields',
      `INSERT INTO choices (situation_id, position, label) VALUES ($1, 1, 'a')`,
      [id],
    );
    await refused(
      'choices_roll_fields',
      `INSERT INTO choices (situation_id, position, label, threshold) VALUES ($1, 1, 'a', 12)`,
      [id],
    );
    await refused(
      'choices_roll_fields',
      `INSERT INTO choices (situation_id, position, label, situation_type) VALUES ($1, 1, 'a', 'gaming')`,
      [id],
    );
    await refused(
      'choices_roll_fields',
      `INSERT INTO choices (situation_id, position, label, situation_type, threshold) VALUES ($1, 1, 'a', 'gaming', 0)`,
      [id],
    );
    await refused(
      'choices_roll_fields',
      `INSERT INTO choices (situation_id, position, label, no_roll, threshold) VALUES ($1, 1, 'a', true, 12)`,
      [id],
    );
    await client.query(
      `INSERT INTO choices (situation_id, position, label, no_roll) VALUES ($1, 1, 'a', true)`,
      [id],
    );
    await client.query(
      `INSERT INTO choices (situation_id, position, label, situation_type, threshold) VALUES ($1, 2, 'b', 'gaming', 19)`,
      [id],
    );
  });

  it('refuses a negative cost, an empty label, a repeated or zero position and half a requirement range', async () => {
    const id = await situation();
    await choice(id, 1);

    await refused(
      'choices_cost_not_negative',
      `INSERT INTO choices (situation_id, position, label, no_roll, cost) VALUES ($1, 2, 'a', true, -1)`,
      [id],
    );
    await refused(
      'choices_label_not_empty',
      `INSERT INTO choices (situation_id, position, label, no_roll) VALUES ($1, 2, '', true)`,
      [id],
    );
    await refused(
      'choices_situation_id_position_key',
      `INSERT INTO choices (situation_id, position, label, no_roll) VALUES ($1, 1, 'a', true)`,
      [id],
    );
    await refused(
      'choices_position_positive',
      `INSERT INTO choices (situation_id, position, label, no_roll) VALUES ($1, 0, 'a', true)`,
      [id],
    );
    await refused(
      'choices_odklejka_range',
      `INSERT INTO choices (situation_id, position, label, no_roll, odklejka_min) VALUES ($1, 3, 'a', true, 10)`,
      [id],
    );
    await refused(
      'choices_odklejka_range',
      `INSERT INTO choices (situation_id, position, label, no_roll, odklejka_min, odklejka_max) VALUES ($1, 3, 'a', true, 80, 20)`,
      [id],
    );
    await client.query(
      `INSERT INTO choices (situation_id, position, label, no_roll, odklejka_min, odklejka_max) VALUES ($1, 3, 'a', true, 70, 100)`,
      [id],
    );
  });

  it('has one outcome per result tier of a choice, and one without a tier', async () => {
    const choiceId = await choice(await situation());
    const insert = (tier: string | null) =>
      client.query(
        `INSERT INTO outcomes (choice_id, tier, text) VALUES ($1, $2::result_tier, 'tekst')`,
        [choiceId, tier],
      );

    for (const tier of [
      'critical_failure',
      'failure',
      'success',
      'critical_success',
    ]) {
      await insert(tier);
    }
    await refused(
      'outcomes_choice_id_tier_key',
      `INSERT INTO outcomes (choice_id, tier, text) VALUES ('${choiceId}', 'failure', 'x')`,
    );

    // The one outcome of a choice without a roll.
    const other = (
      await one(
        `INSERT INTO choices (situation_id, position, label, no_roll)
         VALUES ($1, 1, 'bez rzutu', true) RETURNING id`,
        [await situation()],
      )
    ).id as string;
    await client.query(
      `INSERT INTO outcomes (choice_id, tier, text) VALUES ($1, NULL, 'jedyny')`,
      [other],
    );
    await refused(
      'outcomes_one_untiered',
      `INSERT INTO outcomes (choice_id, tier, text) VALUES ('${other}', NULL, 'drugi')`,
    );
  });

  it('needs text and a list of effects on an outcome', async () => {
    const choiceId = await choice(await situation());

    await refused(
      'outcomes_text_not_empty',
      `INSERT INTO outcomes (choice_id, tier, text) VALUES ($1, 'success', '')`,
      [choiceId],
    );
    await refused(
      'outcomes_effects_is_list',
      `INSERT INTO outcomes (choice_id, tier, text, effects) VALUES ($1, 'success', 'x', '{"type":"money"}'::jsonb)`,
      [choiceId],
    );
    await client.query(
      `INSERT INTO outcomes (choice_id, tier, text, effects) VALUES ($1, 'success', 'x', '[{"type":"money","amount":500}]'::jsonb)`,
      [choiceId],
    );
  });

  it('deletes the choices and outcomes of a deleted situation', async () => {
    const situationId = await situation();
    const choiceId = await choice(situationId);
    await client.query(
      `INSERT INTO outcomes (choice_id, tier, text) VALUES ($1, 'success', 'x')`,
      [choiceId],
    );

    await client.query(`DELETE FROM situations WHERE id = $1`, [situationId]);

    expect(
      await rows(`SELECT 1 FROM choices WHERE id = $1`, [choiceId]),
    ).toEqual([]);
    expect(
      await rows(`SELECT 1 FROM outcomes WHERE choice_id = $1`, [choiceId]),
    ).toEqual([]);
  });

  it('does not let a status in use be physically removed', async () => {
    const statusId = await status();
    const situationId = await situation();
    await client.query(
      `UPDATE situations SET required_status_id = $1 WHERE id = $2`,
      [statusId, situationId],
    );

    await refusedByForeignKey(`DELETE FROM statuses WHERE id = $1`, [statusId]);
  });
});

describe('careers', () => {
  it('starts a career at week 1, version 0, with no effects, no statuses, not ended', async () => {
    const id = await career();

    expect(
      await one(
        `SELECT week, version, active_effects, active_sponsor, pending_step, end_reason, ended_at FROM careers WHERE id = $1`,
        [id],
      ),
    ).toEqual({
      week: 1,
      version: 0,
      active_effects: [],
      active_sponsor: null,
      pending_step: null,
      end_reason: null,
      ended_at: null,
    });
  });

  it('plays on the settings version it started with, which cannot be removed while a career uses it', async () => {
    await career();

    await refusedByForeignKey(`DELETE FROM settings_versions WHERE id = $1`, [
      await currentVersion(),
    ]);
  });

  it('refuses a repeated token hash and an unknown settings version', async () => {
    await career({ token_hash: 'same' });

    await refused(
      'careers_token_hash_key',
      `INSERT INTO careers (token_hash, nickname, gender, starting_point, settings_version_id, money, subscriptions, microphone_level, camera_level, computer_level, monitor_level, odklejka)
       VALUES ('same', 'N', 'male', 'normal', ${await currentVersion()}, 0, 0, 1, 1, 1, 1, 0)`,
    );
    await client.query('SAVEPOINT unknown_version');
    await expect(career({ settings_version_id: 999999 })).rejects.toMatchObject(
      { code: '23503' },
    );
    await client.query('ROLLBACK TO SAVEPOINT unknown_version');
  });

  it.each([
    ['equipment below 1', { microphone_level: 0 }, 'careers_equipment_levels'],
    ['equipment above 5', { monitor_level: 6 }, 'careers_equipment_levels'],
    ['odklejka below 0', { odklejka: -1 }, 'careers_odklejka_range'],
    ['odklejka above 100', { odklejka: 101 }, 'careers_odklejka_range'],
    [
      'negative subscriptions',
      { subscriptions: -1 },
      'careers_subscriptions_not_negative',
    ],
    ['week 0', { week: 0 }, 'careers_week_positive'],
    [
      'an active sponsor that is not an object',
      { active_sponsor: JSON.stringify('Sponsor') },
      'careers_active_sponsor_is_object',
    ],
    ['an empty nickname', { nickname: '' }, 'careers_nickname_not_empty'],
    [
      'a reason without an end time',
      { end_reason: 'bankruptcy' },
      'careers_end_fields_together',
    ],
    [
      'an end time without a reason',
      { ended_at: new Date() },
      'careers_end_fields_together',
    ],
  ])('refuses %s', async (_name, overrides, constraint) => {
    await client.query('SAVEPOINT attempt');
    await expect(career(overrides)).rejects.toMatchObject({ constraint });
    await client.query('ROLLBACK TO SAVEPOINT attempt');
  });

  it('accepts a career that ended with both the reason and the time, and money below zero', async () => {
    await career({
      end_reason: 'bankruptcy',
      ended_at: new Date(),
      money: -1200,
    });
  });

  it('holds a status once and refuses a status that does not exist', async () => {
    const careerId = await career();
    const statusId = await status();
    await client.query(
      `INSERT INTO career_statuses (career_id, status_id, acquired_week) VALUES ($1, $2, 8)`,
      [careerId, statusId],
    );

    await refused(
      'career_statuses_pkey',
      `INSERT INTO career_statuses (career_id, status_id, acquired_week) VALUES ($1, $2, 9)`,
      [careerId, statusId],
    );
    await refusedByForeignKey(`DELETE FROM statuses WHERE id = $1`, [statusId]);
  });

  it('keeps the cast of a status as an object, empty when it names nobody', async () => {
    const careerId = await career();
    const statusId = await status();
    await client.query(
      `INSERT INTO career_statuses (career_id, status_id, acquired_week) VALUES ($1, $2, 8)`,
      [careerId, statusId],
    );
    expect(
      (await one(`SELECT cast_names FROM career_statuses`)).cast_names,
    ).toEqual({});

    const other = await status();
    await client.query(
      `INSERT INTO career_statuses (career_id, status_id, acquired_week, cast_names) VALUES ($1, $2, 9, $3)`,
      [careerId, other, JSON.stringify({ nazwa: 'Wąsaty_Dzik' })],
    );
    expect(
      (
        await one(
          `SELECT cast_names FROM career_statuses WHERE status_id = $1`,
          [other],
        )
      ).cast_names,
    ).toEqual({ nazwa: 'Wąsaty_Dzik' });
  });

  it.each([
    ['a list', '[]'],
    ['a string', '"nazwa"'],
    ['a number', '3'],
    ['null', 'null'],
  ])('refuses a cast that is %s', async (_name, value) => {
    const careerId = await career();
    const statusId = await status();
    await refused(
      'career_statuses_cast_names_is_object',
      `INSERT INTO career_statuses (career_id, status_id, acquired_week, cast_names) VALUES ($1, $2, 8, $3::jsonb)`,
      [careerId, statusId, value],
    );
  });

  it('deletes the log and the statuses of a deleted career', async () => {
    const careerId = await career();
    const situationId = await situation();
    await logStep(careerId, situationId);
    await client.query(
      `INSERT INTO career_statuses (career_id, status_id, acquired_week) VALUES ($1, $2, 8)`,
      [careerId, await status()],
    );

    await client.query(`DELETE FROM careers WHERE id = $1`, [careerId]);

    expect(await rows(`SELECT 1 FROM career_log`)).toEqual([]);
    expect(await rows(`SELECT 1 FROM career_statuses`)).toEqual([]);
  });
});

describe('the career log', () => {
  it('has one row per step number of a career', async () => {
    const careerId = await career();
    const situationId = await situation();
    await logStep(careerId, situationId, { step_number: 1 });
    await logStep(careerId, situationId, { step_number: 2 });

    await refused(
      'career_log_career_id_step_number_key',
      `INSERT INTO career_log (career_id, step_number, week, situation_id, outcome) VALUES ($1, 2, 1, $2, '{}')`,
      [careerId, situationId],
    );
  });

  it('keeps a roll, its threshold and its result tier together, and the roll within 1-20', async () => {
    const careerId = await career();
    const situationId = await situation();
    const attempt = async (overrides: Row) => {
      await client.query('SAVEPOINT attempt');
      await expect(
        logStep(careerId, situationId, overrides),
      ).rejects.toMatchObject({
        constraint: 'career_log_roll_fields',
      });
      await client.query('ROLLBACK TO SAVEPOINT attempt');
    };

    await attempt({ roll: 12 });
    await attempt({ roll: 12, threshold: 12 });
    await attempt({ threshold: 12, result_tier: 'success' });
    await attempt({ roll: 0, threshold: 12, result_tier: 'failure' });
    await attempt({ roll: 21, threshold: 12, result_tier: 'success' });
    await attempt({ result_tier: 'success' });
    await logStep(careerId, situationId, { step_number: 1 });
    await logStep(careerId, situationId, {
      step_number: 2,
      roll: 20,
      threshold: 19,
      modifier: 4,
      result_tier: 'critical_success',
    });
  });

  it('keeps the log of a situation that was hidden, and does not let the situation be removed', async () => {
    const careerId = await career();
    const situationId = await situation();
    await logStep(careerId, situationId);

    await client.query(
      `UPDATE situations SET deleted_at = now() WHERE id = $1`,
      [situationId],
    );
    await refusedByForeignKey(`DELETE FROM situations WHERE id = $1`, [
      situationId,
    ]);
  });

  it('keeps the log row when the choice is deleted, without the reference', async () => {
    const careerId = await career();
    const situationId = await situation();
    const choiceId = await choice(situationId);
    await logStep(careerId, situationId, { choice_id: choiceId });

    await client.query(`DELETE FROM choices WHERE id = $1`, [choiceId]);

    expect(await one(`SELECT choice_id FROM career_log`)).toEqual({
      choice_id: null,
    });
  });
});

async function sponsor(): Promise<string> {
  const row = await one(
    `INSERT INTO sponsors (name) VALUES ($1) RETURNING id`,
    [unique('sponsor')],
  );
  return row.id as string;
}

const SPONSOR_ANSWER = `INSERT INTO career_events (career_id, revision, kind, week, sponsor_id, sponsor_name)
  VALUES ($1, $2, $3::career_event_kind, 1, $4, $5)`;
const PURCHASE = `INSERT INTO career_events (career_id, revision, kind, week, item, level, cost)
  VALUES ($1, $2, 'purchase', 1, $3::equipment_item, $4, $5)`;

describe('the career events', () => {
  it('records a sponsor answer with the name the offer showed, and a purchase with its item, level and price', async () => {
    const careerId = await career();
    const sponsorId = await sponsor();
    await client.query(SPONSOR_ANSWER, [
      careerId,
      3,
      'sponsor_accepted',
      sponsorId,
      'Orlen',
    ]);
    await client.query(SPONSOR_ANSWER, [
      careerId,
      5,
      'sponsor_declined',
      sponsorId,
      'Orlen',
    ]);
    await client.query(PURCHASE, [careerId, 7, 'monitor', 2, 400]);

    expect(
      await rows(
        `SELECT kind, revision, sponsor_name, item, level, cost FROM career_events ORDER BY revision`,
      ),
    ).toEqual([
      {
        kind: 'sponsor_accepted',
        revision: 3,
        sponsor_name: 'Orlen',
        item: null,
        level: null,
        cost: null,
      },
      {
        kind: 'sponsor_declined',
        revision: 5,
        sponsor_name: 'Orlen',
        item: null,
        level: null,
        cost: null,
      },
      {
        kind: 'purchase',
        revision: 7,
        sponsor_name: null,
        item: 'monitor',
        level: 2,
        cost: 400,
      },
    ]);
  });

  it('has one row per revision of a career: the call that moved it', async () => {
    const careerId = await career();
    const sponsorId = await sponsor();
    await client.query(SPONSOR_ANSWER, [
      careerId,
      3,
      'sponsor_accepted',
      sponsorId,
      'Orlen',
    ]);

    await refused('career_events_career_id_revision_key', PURCHASE, [
      careerId,
      3,
      'camera',
      2,
      100,
    ]);
    await client.query(PURCHASE, [await career(), 3, 'camera', 2, 100]);
  });

  it('refuses a sponsor answer without a sponsor or a name, and a purchase that is not complete', async () => {
    const careerId = await career();
    const sponsorId = await sponsor();
    const refusedFields = (sql: string, params: unknown[]) =>
      refused('career_events_fields', sql, params);

    await refusedFields(SPONSOR_ANSWER, [
      careerId,
      1,
      'sponsor_accepted',
      null,
      'Orlen',
    ]);
    await refusedFields(SPONSOR_ANSWER, [
      careerId,
      1,
      'sponsor_accepted',
      sponsorId,
      null,
    ]);
    await refusedFields(SPONSOR_ANSWER, [
      careerId,
      1,
      'sponsor_declined',
      sponsorId,
      '',
    ]);
    await refusedFields(PURCHASE, [careerId, 1, null, 2, 100]);
    await refusedFields(PURCHASE, [careerId, 1, 'camera', null, 100]);
    await refusedFields(PURCHASE, [careerId, 1, 'camera', 1, 100]);
    await refusedFields(PURCHASE, [careerId, 1, 'camera', 2, null]);
    await refusedFields(PURCHASE, [careerId, 1, 'camera', 2, -1]);
  });

  it('refuses a row that mixes a sponsor answer and a purchase', async () => {
    const careerId = await career();
    const sponsorId = await sponsor();

    await refused(
      'career_events_fields',
      `INSERT INTO career_events (career_id, revision, kind, week, sponsor_id, sponsor_name, item, level, cost)
       VALUES ($1, 1, 'sponsor_accepted', 1, $2, 'Orlen', 'camera', 2, 100)`,
      [careerId, sponsorId],
    );
    await refused(
      'career_events_fields',
      `INSERT INTO career_events (career_id, revision, kind, week, sponsor_id, sponsor_name, item, level, cost)
       VALUES ($1, 1, 'purchase', 1, $2, 'Orlen', 'camera', 2, 100)`,
      [careerId, sponsorId],
    );
  });

  it('refuses a revision or a week below 1', async () => {
    const careerId = await career();

    await refused('career_events_positions', PURCHASE, [
      careerId,
      0,
      'camera',
      2,
      100,
    ]);
    await refused(
      'career_events_positions',
      `INSERT INTO career_events (career_id, revision, kind, week, item, level, cost)
       VALUES ($1, 1, 'purchase', 0, 'camera', 2, 100)`,
      [careerId],
    );
  });

  it('is deleted with its career, and does not let a sponsor in it be physically removed', async () => {
    const careerId = await career();
    const sponsorId = await sponsor();
    await client.query(SPONSOR_ANSWER, [
      careerId,
      3,
      'sponsor_accepted',
      sponsorId,
      'Orlen',
    ]);

    await refusedByForeignKey(`DELETE FROM sponsors WHERE id = $1`, [
      sponsorId,
    ]);
    await client.query(`DELETE FROM careers WHERE id = $1`, [careerId]);

    expect(await rows(`SELECT 1 FROM career_events`)).toHaveLength(0);
  });
});

describe('the ranking', () => {
  it('has one entry per career, and a career with an entry cannot be deleted', async () => {
    const careerId = await career({
      end_reason: 'completed',
      ended_at: new Date(),
    });
    await ranking(careerId);

    await refused(
      'ranking_entries_career_id_key',
      `INSERT INTO ranking_entries (career_id, nick, score, points_subscriptions, points_money, points_equipment, points_weeks,
         multiplier_percent, starting_point, final_money, final_subscriptions, final_microphone, final_camera, final_computer,
         final_monitor, final_odklejka, end_reason, weeks_survived, settings_version_id)
       VALUES ($1, 'x', 1, 1, 1, 1, 1, 100, 'easy', 1, 1, 1, 1, 1, 1, 1, 'completed', 1, ${await currentVersion()})`,
      [careerId],
    );
    await refusedByForeignKey(`DELETE FROM careers WHERE id = $1`, [careerId]);
  });

  it.each([
    ['an empty nick', { nick: '' }, 'ranking_entries_nick_not_empty'],
    ['a negative score', { score: -1 }, 'ranking_entries_points_not_negative'],
    [
      'a multiplier of 0',
      { multiplier_percent: 0 },
      'ranking_entries_multiplier_positive',
    ],
    ['equipment above 5', { final_camera: 6 }, 'ranking_entries_final_state'],
    [
      'odklejka above 100',
      { final_odklejka: 101 },
      'ranking_entries_final_state',
    ],
    [
      'a removal without the admin',
      { removed_at: new Date() },
      'ranking_entries_removal_together',
    ],
  ])('refuses %s', async (_name, overrides, constraint) => {
    const careerId = await career({
      end_reason: 'completed',
      ended_at: new Date(),
    });

    await client.query('SAVEPOINT attempt');
    await expect(ranking(careerId, overrides)).rejects.toMatchObject({
      constraint,
    });
    await client.query('ROLLBACK TO SAVEPOINT attempt');
  });

  it('records who removed an entry and when, and keeps the entry', async () => {
    const careerId = await career({
      end_reason: 'completed',
      ended_at: new Date(),
    });
    await ranking(careerId, {
      removed_at: new Date(),
      removed_by_login: 'anna',
    });

    expect(
      await one(
        `SELECT removed_by_login, removed_at IS NOT NULL AS removed FROM ranking_entries`,
      ),
    ).toEqual({ removed_by_login: 'anna', removed: true });
  });

  it('orders a table by score, the earlier entry first on a tie', async () => {
    const version = await currentVersion();
    const add = async (nick: string, score: number, minutesAgo: number) => {
      const careerId = await career({
        end_reason: 'completed',
        ended_at: new Date(),
      });
      await ranking(careerId, {
        nick,
        score,
        created_at: new Date(Date.now() - minutesAgo * 60_000),
      });
    };
    await add('low', 100, 30);
    await add('tie-late', 500, 10);
    await add('top', 900, 5);
    await add('tie-early', 500, 20);

    const table = await rows(
      `SELECT nick FROM ranking_entries WHERE settings_version_id = $1 AND removed_at IS NULL
        ORDER BY score DESC, created_at ASC`,
      [version],
    );

    expect(table.map((row) => row.nick)).toEqual([
      'top',
      'tie-early',
      'tie-late',
      'low',
    ]);
  });
});
