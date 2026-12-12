import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '../ui/cx';

export type ScreenTitleProps = {
  children: ReactNode;
  /** The id the section names itself by (aria-labelledby). */
  id: string;
  /**
   * Moves the focus to the title when the screen appears. A screen the player
   * reached by a button needs it: the button is gone, and the keyboard and the
   * screen reader would otherwise start again from the top of the page.
   */
  focus?: boolean;
  /** Keeps the title for screen readers only, when the screen draws its own. */
  hidden?: boolean;
};

/** The heading of a screen; it can take the focus without being a tab stop. */
export function ScreenTitle({ children, id, focus, hidden }: ScreenTitleProps) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);

  return (
    <h2
      ref={ref}
      id={id}
      tabIndex={-1}
      className={cx('pss-screen-title', hidden && 'pss-sr-only')}
    >
      {children}
    </h2>
  );
}
