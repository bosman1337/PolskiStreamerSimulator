import { useId, type ComponentPropsWithoutRef } from 'react';
import { cx } from './cx';

export type TextFieldProps = Omit<
  ComponentPropsWithoutRef<'input'>,
  'onChange' | 'value' | 'id'
> & {
  /** Always visible (docs/07-ui.md: every field has a visible label). */
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** A line of help under the field. */
  hint?: string;
  /** What is wrong, written next to the field; it also marks the field invalid. */
  error?: string;
};

/** A labelled text input; a problem is told in words under it, not by colour. */
export function TextField({
  label,
  value,
  onValueChange,
  hint,
  error,
  className,
  ...rest
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy =
    [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="pss-field">
      <label htmlFor={id}>{label}</label>
      <input
        {...rest}
        id={id}
        type={rest.type ?? 'text'}
        className={cx(
          'pss-text-input',
          error && 'pss-text-input--error',
          className,
        )}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {hint && (
        <p id={hintId} className="pss-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="pss-error">
          <strong>Błąd:</strong> {error}
        </p>
      )}
    </div>
  );
}
