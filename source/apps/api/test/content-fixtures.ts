import type pg from 'pg';

// Content rows for the tests that run through the whole app on a database of their own, written
// the way the admin panel will write them: situations with their choices and outcomes, and the
// nickname phrases. The ids are the ones the database made.

export interface InsertedSituation {
  id: string;
  /** The rolled choice (threshold 12, talking) and the choice without a roll. */
  rolledChoiceId: string;
  skipChoiceId: string;
}

export interface SituationOptions {
  text?: string;
  /** The odklejka range the situation is drawn in. */
  odklejka?: [number, number];
  /** The weeks it is drawn in, one end or both. */
  weeks?: [number | null, number | null];
  priority?: boolean;
  enabled?: boolean;
  /** Money the rolled choice costs. */
  cost?: number;
  /** The label of the rolled choice. */
  label?: string;
  /** The text of every outcome of the rolled choice. */
  outcomeText?: string;
  /** The number to reach with d20 + modifier (12 by default). */
  threshold?: number;
  /** The effects of a result tier of the rolled choice; the rest has none (success: +10 subscriptions). */
  tierEffects?: Partial<
    Record<
      'critical_failure' | 'failure' | 'success' | 'critical_success',
      unknown[]
    >
  >;
  /** The effects of the choice without a roll (-2% subscriptions by default). */
  skipEffects?: unknown[];
  /** The status the rolled choice needs, and the odklejka range it needs. */
  requiredStatusId?: string;
  requiredOdklejka?: [number, number];
}

const SUCCESS_EFFECTS = JSON.stringify([{ kind: 'subscriptions', amount: 10 }]);
const SKIP_EFFECTS = JSON.stringify([
  { kind: 'subscriptionsPercent', percent: -2, minimum: null },
]);

/** A situation with a rolled choice and a choice without a roll, as the editor would save it. */
export async function insertSituation(
  sql: pg.Client,
  options: SituationOptions = {},
): Promise<InsertedSituation> {
  const [odklejkaMin, odklejkaMax] = options.odklejka ?? [0, 100];
  const [weekMin, weekMax] = options.weeks ?? [null, null];
  const { rows: situationRows } = await sql.query(
    `INSERT INTO situations (internal_title, text, odklejka_min, odklejka_max, week_min, week_max, priority, enabled)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [
      `title ${Math.random()}`,
      options.text ?? 'Dzwoni streamer. Co robisz?',
      odklejkaMin,
      odklejkaMax,
      weekMin,
      weekMax,
      options.priority ?? false,
      options.enabled ?? true,
    ],
  );
  const id = situationRows[0].id as string;

  const { rows: rolled } = await sql.query(
    `INSERT INTO choices (situation_id, position, label, situation_type, threshold, cost, required_status_id, odklejka_min, odklejka_max)
     VALUES ($1, 1, $2, 'talking', $4, $3, $5, $6, $7) RETURNING id`,
    [
      id,
      options.label ?? 'Odbierasz',
      options.cost ?? 0,
      options.threshold ?? 12,
      options.requiredStatusId ?? null,
      options.requiredOdklejka?.[0] ?? null,
      options.requiredOdklejka?.[1] ?? null,
    ],
  );
  const rolledChoiceId = rolled[0].id as string;
  for (const tier of [
    'critical_failure',
    'failure',
    'success',
    'critical_success',
  ] as const) {
    await sql.query(
      `INSERT INTO outcomes (choice_id, tier, text, effects) VALUES ($1, $2::result_tier, $3, $4::jsonb)`,
      [
        rolledChoiceId,
        tier,
        options.outcomeText ?? `Wynik: ${tier}`,
        JSON.stringify(
          options.tierEffects?.[tier] ??
            (tier === 'success' ? JSON.parse(SUCCESS_EFFECTS) : []),
        ),
      ],
    );
  }

  const { rows: skip } = await sql.query(
    `INSERT INTO choices (situation_id, position, label, no_roll)
     VALUES ($1, 2, 'Pomijasz', true) RETURNING id`,
    [id],
  );
  const skipChoiceId = skip[0].id as string;
  await sql.query(
    `INSERT INTO outcomes (choice_id, tier, text, effects) VALUES ($1, NULL, 'Pominięte.', $2::jsonb)`,
    [
      skipChoiceId,
      JSON.stringify(options.skipEffects ?? JSON.parse(SKIP_EFFECTS)),
    ],
  );
  return { id, rolledChoiceId, skipChoiceId };
}

/** Nickname phrases: with `['A', 'B']` and `['x', 'y']` the generator can make `A_x`, `B_y`… */
export async function insertPhrases(
  sql: pg.Client,
  beginnings: readonly string[],
  endings: readonly string[],
): Promise<void> {
  for (const [kind, texts] of [
    ['beginning', beginnings],
    ['ending', endings],
  ] as const) {
    for (const text of texts) {
      await sql.query(
        `INSERT INTO nickname_phrases (kind, text) VALUES ($1::phrase_kind, $2)`,
        [kind, text],
      );
    }
  }
}
