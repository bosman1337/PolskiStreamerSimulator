import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cx } from './cx';

/** The panel that holds the stats of a screen; a description list. */
export function StatList({
  className,
  ...rest
}: ComponentPropsWithoutRef<'dl'>) {
  return <dl className={cx('pss-stats', 'pss-panel', className)} {...rest} />;
}

export type StatProps = {
  label: ReactNode;
  value: ReactNode;
  /** Takes the whole row, for a stat with more to show than a number. */
  wide?: boolean;
};

/** One labelled number. It belongs inside a `StatList`. */
export function Stat({ label, value, wide = false }: StatProps) {
  return (
    <div className={cx('pss-stat', wide && 'pss-stat--wide')}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
