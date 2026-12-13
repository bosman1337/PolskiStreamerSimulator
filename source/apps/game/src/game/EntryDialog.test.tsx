import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { EntryDialog } from './EntryDialog';

afterEach(cleanup);

function setup(props: Partial<Parameters<typeof EntryDialog>[0]> = {}) {
  const onAccept = vi.fn();
  const onStreamerModeChange = vi.fn();
  const ui = (
    <EntryDialog
      open
      streamerMode={false}
      onStreamerModeChange={onStreamerModeChange}
      onAccept={onAccept}
      {...props}
    />
  );
  return { ui, onAccept, onStreamerModeChange };
}

describe('EntryDialog', () => {
  it('warns about the 18+ content and offers the streamer-friendly mode', () => {
    render(setup().ui);

    const dialog = screen.getByRole('dialog', {
      name: 'Gra tylko dla dorosłych',
    });
    expect(dialog.textContent).toContain(
      'To satyra na życie polskiego streamera',
    );
    expect(
      screen
        .getByRole('switch', { name: 'Tryb przyjazny dla streamera' })
        .getAttribute('aria-checked'),
    ).toBe('false');
  });

  it('focuses the button that answers the warning, not the switch', () => {
    render(setup().ui);

    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Rozumiem, wchodzę' }),
    );
  });

  it('shows the 18+ mark above the title, for the eye only', () => {
    render(setup().ui);

    const mark = screen.getByText('18+');
    const title = screen.getByRole('heading', {
      name: 'Gra tylko dla dorosłych',
    });
    expect(mark.parentElement?.getAttribute('aria-hidden')).toBe('true');
    expect(
      mark.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('reports the choice of the switch', async () => {
    const { ui, onStreamerModeChange } = setup();
    render(ui);

    await userEvent
      .setup({ delay: null })
      .click(
        screen.getByRole('switch', { name: 'Tryb przyjazny dla streamera' }),
      );

    expect(onStreamerModeChange).toHaveBeenCalledWith(true);
  });

  it('shows the mode that is on', () => {
    render(setup({ streamerMode: true }).ui);

    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('goes on with its button', async () => {
    const { ui, onAccept } = setup();
    render(ui);

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Rozumiem, wchodzę' }));

    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it('cannot be dismissed with Escape', async () => {
    const { ui, onAccept } = setup();
    render(ui);

    await userEvent.setup({ delay: null }).keyboard('{Escape}');

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('is not there when closed', () => {
    render(setup({ open: false }).ui);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(setup().ui);
  });
});
