import { Injectable } from '@nestjs/common';
import type {
  AdminContentList,
  AdminSponsor,
  AdminSponsorInput,
  SponsorEffect,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  conflict,
  notFound,
  rethrowTaken,
  sortedByText,
} from './content-http.js';
import { checkGrantedStatuses, storedStatusIds } from './effect-references.js';

const NAME_TAKEN = 'There is a sponsor of this name already.';

/** One lock for the writes of sponsors: the name check reads the whole list first. */
const SPONSORS_LOCK =
  'SELECT 1 FROM (SELECT pg_advisory_xact_lock(7303)) AS locked';

const SELECT = {
  id: true,
  name: true,
  description: true,
  odklejkaMin: true,
  odklejkaMax: true,
  effects: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  updatedByLogin: true,
} as const;

interface SponsorRow {
  id: string;
  name: string;
  description: string;
  odklejkaMin: number;
  odklejkaMax: number;
  effects: unknown;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  updatedByLogin: string | null;
}

function view(row: SponsorRow): AdminSponsor {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    odklejka: { from: row.odklejkaMin, to: row.odklejkaMax },
    effects: row.effects as SponsorEffect[],
    hidden: row.deletedAt !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    updatedByLogin: row.updatedByLogin,
  };
}

function columns(input: AdminSponsorInput, author: string) {
  return {
    updatedByLogin: author,
    name: input.name,
    description: input.description,
    odklejkaMin: input.odklejka.from,
    odklejkaMax: input.odklejka.to,
    effects: input.effects as unknown as Prisma.InputJsonValue,
  };
}

type Transaction = Parameters<
  Parameters<DatabaseService['client']['$transaction']>[0]
>[0];

/** Sponsors of the content API (docs/16-admin-content.md): hidden, never removed. */
@Injectable()
export class SponsorsService {
  constructor(private readonly database: DatabaseService) {}

  async list(): Promise<AdminContentList<AdminSponsor>> {
    const rows = await this.database.client.sponsor.findMany({
      select: SELECT,
    });
    return { items: sortedByText(rows, (row) => row.name).map(view) };
  }

  async get(id: string): Promise<AdminSponsor> {
    const row = await this.database.client.sponsor.findUnique({
      where: { id },
      select: SELECT,
    });
    if (row === null) throw notFound();
    return view(row);
  }

  async create(
    input: AdminSponsorInput,
    author: string,
  ): Promise<AdminSponsor> {
    await checkGrantedStatuses(this.database, input.effects, []);
    return this.database.client
      .$transaction(async (tx) => {
        await tx.$queryRawUnsafe(SPONSORS_LOCK);
        await requireFreeName(tx, input.name);
        return view(
          await tx.sponsor.create({
            data: columns(input, author),
            select: SELECT,
          }),
        );
      })
      .catch(rethrowTaken(NAME_TAKEN));
  }

  async update(
    id: string,
    input: AdminSponsorInput,
    author: string,
  ): Promise<AdminSponsor> {
    return this.database.client
      .$transaction(async (tx) => {
        await tx.$queryRawUnsafe(SPONSORS_LOCK);
        const stored = await tx.sponsor.findUnique({
          where: { id },
          select: { deletedAt: true, effects: true },
        });
        if (stored === null) throw notFound();
        await checkGrantedStatuses(
          this.database,
          input.effects,
          storedStatusIds(stored.effects),
        );
        if (stored.deletedAt === null)
          await requireFreeName(tx, input.name, id);
        return view(
          await tx.sponsor.update({
            where: { id },
            data: columns(input, author),
            select: SELECT,
          }),
        );
      })
      .catch(rethrowTaken(NAME_TAKEN));
  }

  /** Hides the sponsor. A hidden one stays hidden: the second call is 204 as well. */
  async hide(id: string, author: string): Promise<void> {
    const { count } = await this.database.client.sponsor.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date(), updatedByLogin: author },
    });
    if (count > 0) return;
    const exists = await this.database.client.sponsor.findUnique({
      where: { id },
      select: { id: true },
    });
    if (exists === null) throw notFound();
  }

  /** Shows a hidden sponsor again; one that is not hidden is answered as it is. */
  async restore(id: string, author: string): Promise<AdminSponsor> {
    return this.database.client
      .$transaction(async (tx) => {
        await tx.$queryRawUnsafe(SPONSORS_LOCK);
        const stored = await tx.sponsor.findUnique({
          where: { id },
          select: SELECT,
        });
        if (stored === null) throw notFound();
        if (stored.deletedAt === null) return view(stored);
        await requireFreeName(tx, stored.name, id);
        return view(
          await tx.sponsor.update({
            where: { id },
            data: { deletedAt: null, updatedByLogin: author },
            select: SELECT,
          }),
        );
      })
      .catch(rethrowTaken(NAME_TAKEN));
  }
}

/** A name is unique among the sponsors that are not hidden, whatever the case. */
async function requireFreeName(
  tx: Transaction,
  name: string,
  ownId?: string,
): Promise<void> {
  const shown = await tx.sponsor.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true },
  });
  const wanted = name.toLowerCase();
  if (
    shown.some((row) => row.id !== ownId && row.name.toLowerCase() === wanted)
  ) {
    throw conflict('There is a sponsor of this name already.');
  }
}
