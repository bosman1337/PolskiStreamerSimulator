import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { LiveBadge, StreamWindow } from './StreamWindow';

afterEach(cleanup);

describe('StreamWindow', () => {
  it('shows the event text and the hidden camera picture', () => {
    const { container } = render(
      <StreamWindow>
        Streamer <b>Wąsaty_Dzik77</b> wbija na twój czat.
      </StreamWindow>,
    );

    expect(screen.getByText(/wbija na twój czat/).textContent).toBe(
      'Streamer Wąsaty_Dzik77 wbija na twój czat.',
    );
    expect(
      container.querySelector('.pss-cam')?.getAttribute('aria-hidden'),
    ).toBe('true');
    expect(container.querySelector('.pss-stage--offline')).toBeNull();
  });

  it('has an offline look without the camera', () => {
    const { container } = render(
      <StreamWindow offline>Dotrwałeś do końca roku.</StreamWindow>,
    );

    expect(container.querySelector('.pss-stage--offline')).not.toBeNull();
    expect(container.querySelector('.pss-cam')).toBeNull();
  });

  it('hides theme decoration from assistive technology', () => {
    render(
      <StreamWindow decoration={<span>nowy streamer!!</span>}>
        Tekst
      </StreamWindow>,
    );

    expect(
      screen
        .getByText('nowy streamer!!')
        .parentElement?.getAttribute('aria-hidden'),
    ).toBe('true');
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(
      <div>
        <LiveBadge />
        <StreamWindow decoration={<span>nowy streamer!!</span>}>
          Tekst
        </StreamWindow>
        <LiveBadge offline />
        <StreamWindow offline>Koniec</StreamWindow>
      </div>,
    );
  });
});

describe('LiveBadge', () => {
  it('says NA ŻYWO during a stream and OFFLINE between streams', () => {
    const { rerender } = render(<LiveBadge />);
    expect(screen.getByText('NA ŻYWO').className).toBe('pss-live');

    rerender(<LiveBadge offline />);
    expect(screen.getByText('OFFLINE').className).toBe(
      'pss-live pss-live--off',
    );
  });
});
