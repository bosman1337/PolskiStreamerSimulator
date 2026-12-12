import { useEffect, useRef, type ReactNode } from 'react';

export type ScreenTitleProps = {
  children: ReactNode;
  /** The id the section names itself by (aria-labelledby). */
  id: string;
  /**
   * Moves the focus to the title when the screen appears. A screen the player
   * reached by a button needs it: the button is gone, and the keyboard and the
   * screen reader would otherwise start again from the top of the page. A new `id`
   * (the next step of a career) takes the focus again.
   */
  focus?: boolean;
};

/** The heading of a screen; it can take the focus without being a tab stop. */
export function ScreenTitle({ children, id, focus }: ScreenTitleProps) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus, id]);

  return (
    <h2 ref={ref} id={id} tabIndex={-1} className="pss-screen-title">
      {children}
    </h2>
  );
}
