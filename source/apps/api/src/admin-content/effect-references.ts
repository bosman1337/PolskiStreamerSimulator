import { ValidationException } from '../errors/api-error.js';
import type { DatabaseService } from '../database/database.service.js';
import { grantedStatusIds } from './effects.schemas.js';

type Effects = readonly { kind: string; statusId?: string }[];

/**
 * The check of `grantStatus` (docs/16-admin-content.md, "Effects"). It is on a set, not on a
 * position: every `statusId` that the stored item did not name yet must be of a status that
 * exists and is not hidden. A `statusId` the stored item names already passes whatever happened
 * to that status since, so moving an effect or saving an item unchanged creates no reference.
 *
 * `stored` is what the item named before (nothing for a new item).
 */
export async function checkGrantedStatuses(
  database: DatabaseService,
  effects: Effects,
  stored: readonly string[],
): Promise<void> {
  const known = new Set(stored.map((id) => id.toLowerCase()));
  const named = grantedStatusIds(effects);
  const fresh = [...new Set(named.filter((id) => !known.has(id)))];
  if (fresh.length === 0) return;
  const rows = await database.client.status.findMany({
    where: { id: { in: fresh } },
    select: { id: true, deletedAt: true },
  });
  const usable = new Set(
    rows.filter((row) => row.deletedAt === null).map((row) => row.id),
  );
  const details = named.flatMap((id, index) =>
    fresh.includes(id) && !usable.has(id)
      ? [
          {
            path: `effects.${effectIndex(effects, index)}.statusId`,
            message: 'The status does not exist or is hidden.',
          },
        ]
      : [],
  );
  if (details.length > 0) throw new ValidationException(details);
}

/** The position in `effects` of the nth `grantStatus` (the path of an error names it). */
function effectIndex(effects: Effects, nth: number): number {
  let seen = -1;
  for (const [index, effect] of effects.entries()) {
    if (effect.kind === 'grantStatus') seen += 1;
    if (seen === nth) return index;
  }
  return nth;
}

/** The ids a stored list of effects names. */
export function storedStatusIds(effects: unknown): string[] {
  return Array.isArray(effects) ? grantedStatusIds(effects as Effects) : [];
}
