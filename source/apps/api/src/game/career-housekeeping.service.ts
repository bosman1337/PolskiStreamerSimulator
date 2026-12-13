import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { GameSettingsService } from './game-settings.service.js';

/**
 * One sweep deletes at most this many careers at a time, each batch in a transaction of its own,
 * so no lock on the table lasts longer than a batch (docs/08-tech.md, "Big data change").
 */
export const SWEEP_BATCH = 500;

/** A sweep stops after this many batches; what is left is deleted by the next one. */
export const SWEEP_MAX_BATCHES = 200;

/** The lock of the sweep: another instance that holds it is sweeping, so this one leaves. */
const SWEEP_LOCK = 'SELECT pg_try_advisory_xact_lock(7306) AS locked';

const DAY_MS = 24 * 60 * 60 * 1000;

/** What a sweep did. */
export interface SweepResult {
  /** The careers it deleted. */
  deleted: number;
  /** The setting it used: days without a change after which a career goes. */
  abandonedCareerDays: number;
}

/**
 * Housekeeping of abandoned careers (CAR-7, docs/08-tech.md, docs/20-career-journal.md): a career
 * that nobody changed for `abandonedCareerDays` is deleted with everything that hangs on it
 * (statuses, the log of the steps, the journal; the foreign keys cascade). The owner decided on
 * 2026-12-13 that this holds for a career that ended and was never submitted as well: the days
 * are also the time left to put it in the ranking, and a late submission is a 401.
 *
 * What it never touches:
 * - a career with a ranking entry, however old (the key is `RESTRICT`, and the sweep leaves it
 *   out itself, so the database never has to refuse it): the entry is the only protection;
 * - a career a call holds at this moment (`SKIP LOCKED`): it was not abandoned. A submission to
 *   the ranking is such a call: it changes the career (`updated_at`) in the transaction that
 *   writes the entry, so it either wins the row or finds the career deleted (401).
 */
@Injectable()
export class CareerHousekeepingService {
  private readonly logger = new Logger(CareerHousekeepingService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly settings: GameSettingsService,
  ) {}

  /** Deletes the abandoned careers as of `now`, in batches, and says how many it deleted. */
  async sweep(now: Date = new Date()): Promise<SweepResult> {
    const { abandonedCareerDays } = await this.settings.other();
    const cutoff = new Date(now.getTime() - abandonedCareerDays * DAY_MS);
    let deleted = 0;
    for (let batch = 0; batch < SWEEP_MAX_BATCHES; batch += 1) {
      const count = await this.deleteBatch(cutoff);
      if (count === null) break;
      deleted += count;
      if (count < SWEEP_BATCH) break;
    }
    if (deleted > 0) {
      this.logger.log(
        `Deleted ${deleted} abandoned career${deleted === 1 ? '' : 's'} (untouched for ${abandonedCareerDays} days or more).`,
      );
    }
    return { deleted, abandonedCareerDays };
  }

  /**
   * One batch, or `null` when another sweep holds the lock. The candidates are chosen and locked
   * in the statement that deletes them: a career that changed after the cutoff was read is
   * judged again on its new `updated_at` and stays.
   */
  private async deleteBatch(cutoff: Date): Promise<number | null> {
    return this.database.client.$transaction(async (tx) => {
      const [lock] =
        await tx.$queryRawUnsafe<{ locked: boolean }[]>(SWEEP_LOCK);
      if (lock?.locked !== true) return null;
      const rows = await tx.$queryRaw<{ id: string }[]>`
        WITH abandoned AS (
          SELECT c.id FROM careers c
          WHERE c.updated_at < ${cutoff}
            AND NOT EXISTS (SELECT 1 FROM ranking_entries r WHERE r.career_id = c.id)
          ORDER BY c.updated_at, c.id
          LIMIT ${SWEEP_BATCH}
          FOR UPDATE OF c SKIP LOCKED
        )
        DELETE FROM careers WHERE id IN (SELECT id FROM abandoned) RETURNING id`;
      return rows.length;
    });
  }
}
