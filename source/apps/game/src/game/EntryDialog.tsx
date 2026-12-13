import { useRef } from 'react';
import { Button, DialogClose, Dialog, Switch } from '../ui';

export type EntryDialogProps = {
  open: boolean;
  streamerMode: boolean;
  onStreamerModeChange: (on: boolean) => void;
  /** The player read the warning and goes on. */
  onAccept: () => void;
};

/**
 * The 18+ warning, shown before anything else on the first visit. It is a warning,
 * not an age check (docs/07-ui.md), and it carries the streamer-friendly mode switch.
 * It closes only by its button.
 */
export function EntryDialog({
  open,
  streamerMode,
  onStreamerModeChange,
  onAccept,
}: EntryDialogProps) {
  // The warning is read, then answered: the button takes the focus, not the switch.
  const enter = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={() => {}}
      dismissible={false}
      initialFocus={enter}
      decoration={<p className="pss-age">18+</p>}
      title="Gra tylko dla dorosłych"
      description="To satyra na życie polskiego streamera. Są w niej wulgaryzmy, ostre żarty i sytuacje wzorowane na prawdziwych aferach. Ksywki i nazwy są przerobione."
    >
      <Switch
        label="Tryb przyjazny dla streamera"
        description="Zakrywa słowa, za które platforma może dać bana. Zmienisz to później w ustawieniach."
        checked={streamerMode}
        onCheckedChange={onStreamerModeChange}
      />
      <DialogClose asChild>
        <Button ref={enter} block onClick={onAccept}>
          Rozumiem, wchodzę
        </Button>
      </DialogClose>
    </Dialog>
  );
}
