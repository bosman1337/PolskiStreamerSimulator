import type { ResultTier } from '@pss/shared';
import { CERTAIN_LABEL, TIER_VIEWS, tierMark, type Direction } from './tiers';

export type TierRow =
  | { kind: ResultTier; effect: string }
  /** A choice without a roll: one sure effect, which goes up, down or neither. */
  | { kind: 'certain'; direction: Direction; effect: string };

export type TierListProps = {
  rows: readonly TierRow[];
};

function describe(row: TierRow) {
  if (row.kind === 'certain') {
    return {
      label: CERTAIN_LABEL,
      direction: row.direction,
      critical: false,
    };
  }
  return {
    label: TIER_VIEWS[row.kind].label,
    direction: TIER_VIEWS[row.kind].direction,
    critical: row.kind.startsWith('critical'),
  };
}

/** What a choice does on each result tier, as a description list. */
export function TierList({ rows }: TierListProps) {
  return (
    <dl className="pss-tiers">
      {rows.map((row) => {
        const { label, direction, critical } = describe(row);
        return (
          <div key={`${row.kind}-${row.effect}`} className="pss-tier">
            <dt className={`pss-tier--${direction}`}>
              <span aria-hidden="true">{tierMark(direction, critical)} </span>
              {label}
            </dt>
            <dd>{row.effect}</dd>
          </div>
        );
      })}
    </dl>
  );
}
