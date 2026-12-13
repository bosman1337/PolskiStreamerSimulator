import { Injectable } from '@nestjs/common';
import type {
  AdminContentList,
  AdminStatus,
  AdminStatusInput,
  StatusEffect,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  conflict,
  notFound,
  rethrowTaken,
  sortedByText,
} from './content-http.js';

const NAME_TAKEN = 'There is a status of this name already.';

/** One lock for the writes of statuses: the name check reads the whole list first. */
const STATUSES_LOCK =
  'SELECT 1 FROM (SELECT pg_advisory_xact_lock(7302)) AS locked';

const SELECT = {
  id: true,
  name: true,
  description: true,
  effects: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  updatedByLogin: true,
} as const;

interface StatusRow {
  id: string;
  name: string;
  description: string;
  effects: unknown;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  updatedByLogin: string | null;
}

function view(row: StatusRow): AdminStatus {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    effects: row.effects as StatusEffect[],
    hidden: row.deletedAt !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    updatedByLogin: row.updatedByLogin,
  };
}

function columns(input: AdminStatusInput, author: string) {
  return {
    updatedByLogin: author,
    name: input.name,
    description: input.description,
    effects: input.effects as unknown as Prisma.InputJsonValue,
  };
}

type Transaction = Parameters<
  Parameters<DatabaseService['client']['$transaction']>[0]
>[0];

/** Statuses of the content API (docs/16-admin-content.md): hidden, never removed. */
@Injectable()
export class StatusesService {
  constructor(private readonly database: DatabaseService) {}

  async list(): Promise<AdminContentList<AdminStatus>> {
    const rows = await this.database.client.status.findMany({ select: SELECT });
    return { items: sortedByText(rows, (row) => row.name).map(view) };
  }

  async get(id: string): Promise<AdminStatus> {
    const row = await this.database.client.status.findUnique({
      where: { id },
      select: SELECT,
    });
    if (row === null) throw notFound();
    return view(row);
  }

  async create(input: AdminStatusInput, author: string): Promise<AdminStatus> {
    return this.database.client
      .$transaction(async (tx) => {
        await tx.$queryRawUnsafe(STATUSES_LOCK);
        await requireFreeName(tx, input.name);
        return view(
          await tx.status.create({
            data: columns(input, author),
            select: SELECT,
          }),
        );
      })
      .catch(rethrowTaken(NAME_TAKEN));
  }

  async update(
    id: string,
    input: AdminStatusInput,
    author: string,
  ): Promise<AdminStatus> {
    return this.database.client
      .$transaction(async (tx) => {
        await tx.$queryRawUnsafe(STATUSES_LOCK);
        const stored = await tx.status.findUnique({
          where: { id },
          select: { deletedAt: true },
        });
        if (stored === null) throw notFound();
        if (stored.deletedAt === null)
          await requireFreeName(tx, input.name, id);
        return view(
          await tx.status.update({
            where: { id },
            data: columns(input, author),
            select: SELECT,
          }),
        );
      })
      .catch(rethrowTaken(NAME_TAKEN));
  }

  /** Hides the status. A hidden one stays hidden: the second call is 204 as well. */
  async hide(id: string, author: string): Promise<void> {
    const { count } = await this.database.client.status.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date(), updatedByLogin: author },
    });
    if (count > 0) return;
    const exists = await this.database.client.status.findUnique({
      where: { id },
      select: { id: true },
    });
    if (exists === null) throw notFound();
  }

  /** Shows a hidden status again; one that is not hidden is answered as it is. */
  async restore(id: string, author: string): Promise<AdminStatus> {
    return this.database.client
      .$transaction(async (tx) => {
        await tx.$queryRawUnsafe(STATUSES_LOCK);
        const stored = await tx.status.findUnique({
          where: { id },
          select: SELECT,
        });
        if (stored === null) throw notFound();
        if (stored.deletedAt === null) return view(stored);
        await requireFreeName(tx, stored.name, id);
        return view(
          await tx.status.update({
            where: { id },
            data: { deletedAt: null, updatedByLogin: author },
            select: SELECT,
          }),
        );
      })
      .catch(rethrowTaken(NAME_TAKEN));
  }
}

/** A name is unique among the statuses that are not hidden, whatever the case. */
async function requireFreeName(
  tx: Transaction,
  name: string,
  ownId?: string,
): Promise<void> {
  const shown = await tx.status.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true },
  });
  const wanted = name.toLowerCase();
  if (
    shown.some((row) => row.id !== ownId && row.name.toLowerCase() === wanted)
  ) {
    throw conflict('There is a status of this name already.');
  }
}
