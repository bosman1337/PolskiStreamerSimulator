import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { Button } from './Button';
import { Dialog, DialogClose } from './Dialog';

afterEach(cleanup);

function Harness({
  dismissible,
  description = 'Gra zawiera treści tylko dla dorosłych.',
}: {
  dismissible?: boolean;
  description?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button onClick={() => setOpen(true)}>Otwórz</Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Treści 18+"
        description={description || undefined}
        dismissible={dismissible}
      >
        <DialogClose asChild>
          <Button>Rozumiem</Button>
        </DialogClose>
      </Dialog>
    </div>
  );
}

describe('Dialog', () => {
  it('is not on the page while closed', () => {
    render(<Harness />);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens as a named, described dialog and keeps the focus inside', async () => {
    render(<Harness />);
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Otwórz' }));

    const dialog = screen.getByRole('dialog', { name: 'Treści 18+' });
    expect(dialog.textContent).toContain(
      'Gra zawiera treści tylko dla dorosłych.',
    );
    expect(
      screen.getByRole('dialog').getAttribute('aria-describedby'),
    ).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.tab();
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('closes by its button and gives the focus back to what opened it', async () => {
    render(<Harness />);
    const user = userEvent.setup({ delay: null });
    const opener = screen.getByRole('button', { name: 'Otwórz' });

    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Rozumiem' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    // Radix hands the focus back on the next tick.
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('closes with Escape unless it has to be answered', async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Otwórz' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();

    cleanup();
    render(<Harness dismissible={false} />);
    await user.click(screen.getByRole('button', { name: 'Otwórz' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('needs no description', async () => {
    render(<Harness description="" />);

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Otwórz' }));

    expect(screen.getByRole('dialog').hasAttribute('aria-describedby')).toBe(
      false,
    );
  });

  it('draws a decoration above the title, hidden from assistive technology', () => {
    render(
      <Dialog
        open
        onOpenChange={() => {}}
        title="Treści 18+"
        decoration={<p>18+</p>}
      >
        <p>Treść.</p>
      </Dialog>,
    );

    const mark = screen.getByText('18+', { selector: 'p' });
    const title = screen.getByRole('heading', { name: 'Treści 18+' });
    expect(mark.parentElement?.getAttribute('aria-hidden')).toBe('true');
    expect(
      mark.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('puts the focus where the caller wants it when it opens', () => {
    function Focused() {
      const answer = useRef<HTMLButtonElement>(null);
      return (
        <Dialog
          open
          onOpenChange={() => {}}
          title="Treści 18+"
          initialFocus={answer}
        >
          <button type="button">Pierwszy</button>
          <button type="button" ref={answer}>
            Odpowiedź
          </button>
        </Dialog>
      );
    }
    render(<Focused />);

    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Odpowiedź' }),
    );
  });

  it('has no accessibility violations in any theme while open', async () => {
    await expectAccessibleInEveryTheme(
      <Dialog
        open
        onOpenChange={() => {}}
        title="Treści 18+"
        description="Opis."
      >
        <DialogClose asChild>
          <Button>Rozumiem</Button>
        </DialogClose>
      </Dialog>,
    );
  });
});
