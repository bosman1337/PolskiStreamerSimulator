import { useId } from 'react';
import { Button } from './Button';
import { cx } from './cx';
import { TierList, type TierRow } from './TierList';

export type ChoiceCardProps = {
  title: string;
  /** Every fact the player needs before choosing: modifier, threshold, chance, cost. */
  facts?: readonly string[];
  /** What the choice does on each result tier. */
  tiers?: readonly TierRow[];
  actionLabel: string;
  onChoose: () => void;
  /** A choice without a roll is a quieter button. */
  quiet?: boolean;
  /** Why the choice cannot be taken; the card is then locked and has no button. */
  lockedReason?: string;
};

/** A choice of a situation: its facts, its outcomes and the button to take it. */
export function ChoiceCard({
  title,
  facts = [],
  tiers = [],
  actionLabel,
  onChoose,
  quiet = false,
  lockedReason,
}: ChoiceCardProps) {
  const headingId = useId();
  const locked = lockedReason !== undefined;

  return (
    <article
      className={cx('pss-panel', 'pss-choice', locked && 'pss-choice--locked')}
      aria-labelledby={headingId}
    >
      <h3 id={headingId} className="pss-choice-title">
        {title}
      </h3>
      {locked ? (
        <p className="pss-lock">
          <strong>Zablokowane.</strong> {lockedReason}
        </p>
      ) : (
        <>
          {facts.length > 0 && (
            <ul className="pss-facts">
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          )}
          {tiers.length > 0 && <TierList rows={tiers} />}
          <Button
            variant={quiet ? 'quiet' : 'primary'}
            block
            onClick={onChoose}
          >
            {actionLabel}
          </Button>
        </>
      )}
    </article>
  );
}
