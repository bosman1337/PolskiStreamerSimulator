import type { Cast } from '../rules/index.js';
import type { StatusId } from '@pss/shared';
import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import type { Career, Prisma } from '../generated/prisma/client.js';
import { hashCareerToken } from './career-token.js';
import { noCareer, readCareerToken } from './career-token-auth.js';
import type { CareerPosition } from './step-protocol.js';
import { castSchema, readEnvelope } from './step-record.js';

/** A status the career holds, with the names its description uses (`career_statuses.cast_names`). */
export interface HeldStatus {
  statusId: StatusId;
  cast: Cast;
}

/** A career as read for one call: its row, what it holds and where it stands in the protocol. */
export interface LoadedCareer extends CareerPosition {
  row: Career;
  /** In the order the statuses were granted. */
  held: HeldStatus[];
}

const CAREER_WITH_STATUSES = {
  statuses: { orderBy: [{ createdAt: 'asc' }, { statusId: 'asc' }] },
} satisfies Prisma.CareerInclude;

function loaded(
  career: Prisma.CareerGetPayload<{ include: typeof CAREER_WITH_STATUSES }>,
): LoadedCareer {
  const { statuses, ...row } = career;
  return {
    row,
    held: statuses.map((held) => ({
      statusId: held.statusId,
      cast: castSchema.parse(held.castNames),
    })),
    // A career that has no step is a bug of an earlier release (careers of CAR-1 on dev), not
    // something to repair here: it fails loudly and CAR-7 deletes such careers.
    revision: row.revision,
    envelope: readEnvelope(row.pendingStep),
  };
}

/**
 * Finds the career of an `Authorization` header and reads it for the call that follows (the view
 * of `GET /api/careers/current`, and every call that moves the career on). A header that is
 * missing, is not a career token or names no career is 401, all with one answer.
 */
@Injectable()
export class CareerAccess {
  constructor(private readonly database: DatabaseService) {}

  async find(authorization: string | undefined): Promise<LoadedCareer> {
    const token = readCareerToken(authorization);
    if (token === null) throw noCareer();
    const career = await this.database.client.career.findUnique({
      where: { tokenHash: hashCareerToken(token) },
      include: CAREER_WITH_STATUSES,
    });
    if (career === null) throw noCareer();
    return loaded(career);
  }

  /**
   * A career by its id, for the moderation API (docs/23-admin-ranking.md), which reads the career
   * of a ranking entry; null when there is none. Reads only, like `find`.
   */
  async findById(id: string): Promise<LoadedCareer | null> {
    const career = await this.database.client.career.findUnique({
      where: { id },
      include: CAREER_WITH_STATUSES,
    });
    return career === null ? null : loaded(career);
  }
}
