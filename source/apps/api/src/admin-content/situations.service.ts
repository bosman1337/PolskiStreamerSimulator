import { Injectable } from '@nestjs/common';
import {
  RESULT_TIERS,
  type AdminContentList,
  type AdminSituation,
  type AdminSituationInput,
  type AdminSituationSummary,
  type ApiErrorDetail,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { ValidationException } from '../errors/api-error.js';
import {
  situationOf,
  situationWithChoices,
  type SituationRow,
} from '../game/content.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { notFound, sortedByText } from './content-http.js';
import { grantedStatusIds } from './effects.schemas.js';

/** One lock for the writes of situations (docs/21): two saves of one situation never mix. */
const SITUATIONS_LOCK =
  'SELECT 1 FROM (SELECT pg_advisory_xact_lock(7305)) AS locked';

/** Where the kept choices wait while the others take their final positions. */
const PARKING = 100;

type Transaction = Parameters<
  Parameters<DatabaseService['client']['$transaction']>[0]
>[0];
type ChoiceInput = AdminSituationInput['choices'][number];

const SUMMARY = {
  id: true,
  internalTitle: true,
  enabled: true,
  odklejkaMin: true,
  odklejkaMax: true,
  weekMin: true,
  weekMax: true,
  requiredStatusId: true,
  priority: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  updatedByLogin: true,
} as const;

type SummaryRow = Prisma.SituationGetPayload<{ select: typeof SUMMARY }>;

function summaryOf(row: SummaryRow): AdminSituationSummary {
  return {
    id: row.id,
    title: row.internalTitle,
    enabled: row.enabled,
    odklejka: { from: row.odklejkaMin, to: row.odklejkaMax },
    weeks:
      row.weekMin === null || row.weekMax === null
        ? null
        : { from: row.weekMin, to: row.weekMax },
    requiredStatusId: row.requiredStatusId,
    priority: row.priority,
    hidden: row.deletedAt !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    updatedByLogin: row.updatedByLogin,
  };
}

/** The answer of every call: built by the function the draw uses, so the game reads the same. */
function view(row: SituationRow): AdminSituation {
  return {
    ...situationOf(row),
    hidden: row.deletedAt !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    updatedByLogin: row.updatedByLogin,
  };
}

function situationColumns(input: AdminSituationInput, author: string) {
  return {
    updatedByLogin: author,
    internalTitle: input.title,
    text: input.text,
    enabled: input.enabled,
    odklejkaMin: input.odklejka.from,
    odklejkaMax: input.odklejka.to,
    weekMin: input.weeks?.from ?? null,
    weekMax: input.weeks?.to ?? null,
    requiredStatusId: input.requiredStatusId,
    priority: input.priority,
    sourceNote: input.sourceNote,
  };
}

function choiceColumns(choice: ChoiceInput, position: number) {
  return {
    position,
    label: choice.label,
    cost: choice.cost,
    noRoll: choice.kind === 'noRoll',
    situationType: choice.kind === 'rolled' ? choice.situationType : null,
    threshold: choice.kind === 'rolled' ? choice.threshold : null,
    odklejkaMin: choice.requirements.odklejka?.from ?? null,
    odklejkaMax: choice.requirements.odklejka?.to ?? null,
    requiredStatusId: choice.requirements.statusId,
  };
}

/** The outcome rows of a choice: one for each tier of a rolled one, one without a tier otherwise. */
function outcomeRows(choice: ChoiceInput) {
  const row = (
    tier: (typeof RESULT_TIERS)[number] | null,
    outcome: { text: string; effects: unknown },
  ) => ({
    tier,
    text: outcome.text,
    effects: outcome.effects as Prisma.InputJsonValue,
  });
  return choice.kind === 'rolled'
    ? RESULT_TIERS.map((tier) => row(tier, choice.outcomes[tier]))
    : [row(null, choice.outcome)];
}

/** A status the body names, with the path of the field that names it. */
interface StatusReference {
  path: string;
  id: string;
}

function statusReferences(input: AdminSituationInput): StatusReference[] {
  const named: StatusReference[] = [];
  if (input.requiredStatusId !== null) {
    named.push({ path: 'requiredStatusId', id: input.requiredStatusId });
  }
  for (const [index, choice] of input.choices.entries()) {
    const at = `choices.${index}`;
    if (choice.requirements.statusId !== null) {
      named.push({
        path: `${at}.requirements.statusId`,
        id: choice.requirements.statusId,
      });
    }
    const outcomes =
      choice.kind === 'rolled'
        ? RESULT_TIERS.map(
            (tier) =>
              [`${at}.outcomes.${tier}`, choice.outcomes[tier]] as const,
          )
        : ([[`${at}.outcome`, choice.outcome]] as const);
    for (const [where, outcome] of outcomes) {
      for (const [position, effect] of outcome.effects.entries()) {
        if (effect.kind === 'grantStatus') {
          named.push({
            path: `${where}.effects.${position}.statusId`,
            id: effect.statusId,
          });
        }
      }
    }
  }
  return named;
}

/** The ids of statuses a stored situation names, in any of the three places. */
function storedStatusIds(row: SituationRow): Set<string> {
  const ids = new Set<string>();
  const add = (id: string | null) => {
    if (id !== null) ids.add(id.toLowerCase());
  };
  add(row.requiredStatusId);
  for (const choice of row.choices) {
    add(choice.requiredStatusId);
    for (const outcome of choice.outcomes) {
      const effects = Array.isArray(outcome.effects) ? outcome.effects : [];
      for (const id of grantedStatusIds(
        effects as { kind: string; statusId?: string }[],
      )) {
        add(id);
      }
    }
  }
  return ids;
}

/**
 * The statuses rule of docs/21: every status id of the body that the stored situation does not
 * name yet must be of a status that exists and is not hidden. On a new situation nothing is
 * stored, so every id must be.
 */
async function statusProblems(
  tx: Transaction,
  input: AdminSituationInput,
  stored: ReadonlySet<string>,
): Promise<ApiErrorDetail[]> {
  const fresh = statusReferences(input).filter(({ id }) => !stored.has(id));
  if (fresh.length === 0) return [];
  const rows = await tx.status.findMany({
    where: { id: { in: [...new Set(fresh.map(({ id }) => id))] } },
    select: { id: true, deletedAt: true },
  });
  const usable = new Set(
    rows.filter((row) => row.deletedAt === null).map((row) => row.id),
  );
  return fresh
    .filter(({ id }) => !usable.has(id))
    .map(({ path }) => ({
      path,
      message: 'The status does not exist or is hidden.',
    }));
}

/** An `id` of a choice must be one the stored situation has; a new situation has none. */
function choiceIdProblems(
  input: AdminSituationInput,
  stored: ReadonlySet<string> | null,
): ApiErrorDetail[] {
  return input.choices.flatMap((choice, index) => {
    if (choice.id === undefined) return [];
    if (stored === null) {
      return [
        {
          path: `choices.${index}.id`,
          message: 'A new situation has no choice ids.',
        },
      ];
    }
    return stored.has(choice.id)
      ? []
      : [
          {
            path: `choices.${index}.id`,
            message: 'The situation has no such choice.',
          },
        ];
  });
}

/** Situations of the admin API (docs/21-admin-situations.md): hidden, never removed. */
@Injectable()
export class SituationsService {
  constructor(private readonly database: DatabaseService) {}

  async list(): Promise<AdminContentList<AdminSituationSummary>> {
    const rows = await this.database.client.situation.findMany({
      select: SUMMARY,
    });
    return {
      items: sortedByText(rows, (row) => row.internalTitle).map(summaryOf),
    };
  }

  async get(id: string): Promise<AdminSituation> {
    const row = await this.database.client.situation.findUnique({
      where: { id },
      ...situationWithChoices,
    });
    if (row === null) throw notFound();
    return view(row);
  }

  async create(
    input: AdminSituationInput,
    author: string,
  ): Promise<AdminSituation> {
    return this.inTransaction(async (tx) => {
      const details = [
        ...choiceIdProblems(input, null),
        ...(await statusProblems(tx, input, new Set())),
      ];
      if (details.length > 0) throw new ValidationException(details);
      const created = await tx.situation.create({
        data: {
          ...situationColumns(input, author),
          choices: {
            create: input.choices.map((choice, index) => ({
              ...choiceColumns(choice, index + 1),
              outcomes: { create: outcomeRows(choice) },
            })),
          },
        },
        select: { id: true },
      });
      return this.read(tx, created.id);
    });
  }

  /** Replaces the situation, its choices and outcomes. Choices that come with their id are kept. */
  async update(
    id: string,
    input: AdminSituationInput,
    author: string,
  ): Promise<AdminSituation> {
    return this.inTransaction(async (tx) => {
      const stored = await tx.situation.findUnique({
        where: { id },
        ...situationWithChoices,
      });
      if (stored === null) throw notFound();
      const details = [
        ...choiceIdProblems(input, new Set(stored.choices.map((c) => c.id))),
        ...(await statusProblems(tx, input, storedStatusIds(stored))),
      ];
      if (details.length > 0) throw new ValidationException(details);

      await tx.situation.update({
        where: { id },
        data: situationColumns(input, author),
      });
      const kept = input.choices.flatMap((choice) => choice.id ?? []);
      // A choice that is left out goes, and the career log keeps its own record of the step.
      await tx.choice.deleteMany({
        where: { situationId: id, id: { notIn: kept } },
      });
      // The positions are unique, and kept choices may swap places: they wait out of the way.
      for (const [index, keptId] of kept.entries()) {
        await tx.choice.update({
          where: { id: keptId },
          data: { position: PARKING + index + 1 },
        });
      }
      for (const [index, choice] of input.choices.entries()) {
        const columns = choiceColumns(choice, index + 1);
        if (choice.id === undefined) {
          await tx.choice.create({
            data: {
              situationId: id,
              ...columns,
              outcomes: { create: outcomeRows(choice) },
            },
          });
          continue;
        }
        await tx.choice.update({ where: { id: choice.id }, data: columns });
        // Nothing refers to an outcome row, so the outcomes are written again.
        await tx.outcome.deleteMany({ where: { choiceId: choice.id } });
        await tx.outcome.createMany({
          data: outcomeRows(choice).map((row) => ({
            choiceId: choice.id!,
            ...row,
          })),
        });
      }
      return this.read(tx, id);
    });
  }

  /** Switches the situation on or off and changes nothing else. */
  async setEnabled(
    id: string,
    enabled: boolean,
    author: string,
  ): Promise<AdminSituation> {
    return this.inTransaction(async (tx) => {
      const { count } = await tx.situation.updateMany({
        where: { id },
        data: { enabled, updatedByLogin: author },
      });
      if (count === 0) throw notFound();
      return this.read(tx, id);
    });
  }

  /** Hides the situation. A hidden one stays hidden: the second call is 204 as well. */
  async hide(id: string, author: string): Promise<void> {
    await this.inTransaction(async (tx) => {
      const { count } = await tx.situation.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt: new Date(), updatedByLogin: author },
      });
      if (count > 0) return;
      const exists = await tx.situation.findUnique({
        where: { id },
        select: { id: true },
      });
      if (exists === null) throw notFound();
    });
  }

  /** Shows a hidden situation again; one that is not hidden is answered as it is. */
  async restore(id: string, author: string): Promise<AdminSituation> {
    return this.inTransaction(async (tx) => {
      const { count } = await tx.situation.updateMany({
        where: { id, deletedAt: { not: null } },
        data: { deletedAt: null, updatedByLogin: author },
      });
      if (count === 0) {
        const exists = await tx.situation.findUnique({
          where: { id },
          select: { id: true },
        });
        if (exists === null) throw notFound();
      }
      return this.read(tx, id);
    });
  }

  private inTransaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.database.client.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(SITUATIONS_LOCK);
      return work(tx);
    });
  }

  private async read(tx: Transaction, id: string): Promise<AdminSituation> {
    return view(
      await tx.situation.findUniqueOrThrow({
        where: { id },
        ...situationWithChoices,
      }),
    );
  }
}
