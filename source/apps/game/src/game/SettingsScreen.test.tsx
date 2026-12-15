import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { THEME_STORAGE_KEY } from '../theme/themes';
import { GameProvider } from './GameProvider';
import { SettingsScreen } from './SettingsScreen';
import { STREAMER_MODE_KEY } from './storage';

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(focusTitle = false) {
  const onBack = vi.fn();
  const ui = (
    <GameProvider>
      <SettingsScreen onBack={onBack} focusTitle={focusTitle} />
    </GameProvider>
  );
  return { ui, onBack };
}

describe('SettingsScreen', () => {
  it('shows the streamer-friendly mode and the three themes', () => {
    render(setup().ui);

    expect(
      screen
        .getByRole('switch', { name: 'Tryb przyjazny dla streamera' })
        .getAttribute('aria-checked'),
    ).toBe('false');
    const themes = screen.getByRole('radiogroup', { name: 'Motyw' });
    expect(
      Array.from(themes.querySelectorAll('[role=radio]')).map((radio) =>
        radio.getAttribute('aria-checked'),
      ),
    ).toEqual(['false', 'false', 'true']);
    expect(screen.getByText('Dopieszczone studio zawodowca.')).toBeTruthy();
  });

  it('keeps the streamer-friendly mode in the browser', async () => {
    render(setup().ui);
    const user = userEvent.setup({ delay: null });
    const toggle = screen.getByRole('switch');

    await user.click(toggle);
    expect(window.localStorage.getItem(STREAMER_MODE_KEY)).toBe('1');
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    await user.click(toggle);
    expect(window.localStorage.getItem(STREAMER_MODE_KEY)).toBeNull();
  });

  it.each(['Ciemny', 'Jasny'])(
    'switches from the default Win98 to %s and keeps it in the browser',
    async (name) => {
      render(setup().ui);

      await userEvent
        .setup({ delay: null })
        .click(screen.getByRole('radio', { name: new RegExp(name) }));

      const id = name.toLowerCase();
      await waitFor(() =>
        expect(document.documentElement.dataset.theme).toBe(id),
      );
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(id);
    },
  );

  it('goes back to the menu', async () => {
    const { ui, onBack } = setup();
    render(ui);

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Wróć do menu' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('takes the focus when it was reached from another screen', () => {
    render(setup(true).ui);

    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Ustawienia' }),
    );
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(setup().ui);
  });
});
