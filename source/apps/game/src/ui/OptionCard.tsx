import * as RadioGroup from '@radix-ui/react-radio-group';
import { useId, type ReactNode } from 'react';
import { cx } from './cx';

export type OptionGroupProps = {
  /** The visible name of the group, like a legend. */
  legend: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Two options side by side, as the gender choice is. */
  inline?: boolean;
  children: ReactNode;
};

/** A group of option cards, of which exactly one is chosen. */
export function OptionGroup({
  legend,
  value,
  onValueChange,
  inline = false,
  children,
}: OptionGroupProps) {
  const legendId = useId();

  return (
    <div className="pss-group">
      <span id={legendId} className="pss-group-legend">
        {legend}
      </span>
      <RadioGroup.Root
        className={cx(
          'pss-group-options',
          inline && 'pss-group-options--inline',
        )}
        aria-labelledby={legendId}
        value={value}
        onValueChange={onValueChange}
      >
        {children}
      </RadioGroup.Root>
    </div>
  );
}

export type OptionCardProps = {
  value: string;
  title: string;
  /** What the option means, e.g. what a starting point gives. */
  description?: string;
};

/** One option of an `OptionGroup`; the whole card can be clicked. */
export function OptionCard({ value, title, description }: OptionCardProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  return (
    <label className="pss-option" htmlFor={id}>
      <RadioGroup.Item
        id={id}
        value={value}
        className="pss-option-radio"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <RadioGroup.Indicator className="pss-option-dot" />
      </RadioGroup.Item>
      <b id={titleId}>{title}</b>
      {description && <small id={descriptionId}>{description}</small>}
    </label>
  );
}
