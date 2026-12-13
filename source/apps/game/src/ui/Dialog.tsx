import * as RadixDialog from '@radix-ui/react-dialog';
import { useRef, type ReactNode, type RefObject } from 'react';

export type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** What the dialog is about; read out when it opens. */
  description?: string;
  /**
   * With `false` the dialog closes only by its own buttons, not by Escape or a
   * click outside: the 18+ warning must be answered.
   */
  dismissible?: boolean;
  /**
   * A picture above the title (the 18+ mark). It carries no information that the
   * title and the text do not, so it is hidden from assistive technology.
   */
  decoration?: ReactNode;
  /**
   * What takes the focus when the dialog opens. Without it Radix picks the first
   * control, which can be a switch the player has no reason to touch first.
   */
  initialFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
};

/**
 * A modal dialog. Radix keeps the focus inside until it is closed and hides the
 * rest of the page from assistive technology; this component hands the focus back
 * to what had it before, because Radix does that only for its own trigger.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  dismissible = true,
  decoration,
  initialFocus,
  children,
}: DialogProps) {
  // Without a trigger of its own, the dialog hands the focus back to what had it.
  const opener = useRef<HTMLElement | null>(null);
  const keepOpen = (event: Event) => {
    if (!dismissible) event.preventDefault();
  };

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="pss-backdrop" />
        <RadixDialog.Content
          className="pss-panel pss-dialog"
          onOpenAutoFocus={(event) => {
            opener.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
            if (initialFocus?.current) {
              event.preventDefault();
              initialFocus.current.focus();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
          onEscapeKeyDown={keepOpen}
          onPointerDownOutside={keepOpen}
          onInteractOutside={keepOpen}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          {decoration && <div aria-hidden="true">{decoration}</div>}
          <RadixDialog.Title className="pss-dialog-title">
            {title}
          </RadixDialog.Title>
          {description ? (
            <RadixDialog.Description className="pss-dialog-description">
              {description}
            </RadixDialog.Description>
          ) : null}
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** Closes the dialog it is in; use it as the wrapper of a button. */
export const DialogClose = RadixDialog.Close;
