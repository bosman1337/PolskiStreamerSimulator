import * as RadixSwitch from '@radix-ui/react-switch';
import { useId } from 'react';

export type SwitchProps = {
  label: string;
  /** What the switch does, written out under the label. */
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

/** An on/off switch with a visible label; it is a real `role="switch"`. */
export function Switch({
  label,
  description,
  checked,
  onCheckedChange,
}: SwitchProps) {
  const id = useId();
  const descriptionId = `${id}-description`;

  return (
    <div className="pss-switch">
      <label htmlFor={id}>{label}</label>
      {description && (
        <small id={descriptionId} className="pss-hint">
          {description}
        </small>
      )}
      <RadixSwitch.Root
        id={id}
        className="pss-switch-control"
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-describedby={description ? descriptionId : undefined}
      >
        <RadixSwitch.Thumb className="pss-switch-thumb" />
      </RadixSwitch.Root>
    </div>
  );
}
