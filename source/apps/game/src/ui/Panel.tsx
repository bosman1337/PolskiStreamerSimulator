import type { ComponentPropsWithoutRef } from 'react';
import { cx } from './cx';

export type PanelProps = ComponentPropsWithoutRef<'div'> & {
  /** The element to render; a `section` or `aside` needs an accessible name. */
  as?: 'div' | 'section' | 'article' | 'aside';
};

/** A framed block of content. In Win98 it is a sunken field of the window. */
export function Panel({ as: Tag = 'div', className, ...rest }: PanelProps) {
  return <Tag className={cx('pss-panel', className)} {...rest} />;
}
