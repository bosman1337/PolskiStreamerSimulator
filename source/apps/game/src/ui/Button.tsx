import type { ComponentPropsWithoutRef } from 'react';
import { cx } from './cx';

export type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  /** `primary` is the main action of a screen, `quiet` a secondary one. */
  variant?: 'primary' | 'quiet';
  /** Fills the width of its container, as the buttons of the phone layout do. */
  block?: boolean;
};

/** A real `<button>`; `type` is "button" unless the caller says otherwise. */
export function Button({
  variant = 'primary',
  block = false,
  type = 'button',
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'pss-btn',
        variant === 'quiet' && 'pss-btn--quiet',
        block && 'pss-btn--block',
        className,
      )}
      {...rest}
    />
  );
}
