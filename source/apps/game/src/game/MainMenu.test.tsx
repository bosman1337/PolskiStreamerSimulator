import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { careerAt } from '../test/career';
import { api } from '../test/config';
import { callsOf, routeFetch, stubFetch } from '../test/fetch';
import { GameProvider } from './GameProvider';
import { MainMenu } from './MainMenu';
import { CAREER_TOKEN_KEY } from './storage';

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  const handlers = {
    onContinue: vi.fn(),
    onNewCareer: vi.fn(),
    onSettings: vi.fn(),
    onRanking: vi.fn(),
  };
  const ui = (
    <GameProvider>
      <MainMenu {...handlers} />
    </GameProvider>
  );
  return { ui, ...handlers };
}

describe('MainMenu', () => {
  it('offers a new career and the settings, and no continue without a career', () => {
    const fetchMock = stubFetch(() => Promise.reject(new TypeError('x')));
    render(setup().ui);

    expect(screen.getByRole('button', { name: 'Nowa kariera' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ustawienia' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Kontynuuj/ })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('names the screen for screen readers and draws the offline stream', () => {
    stubFetch(() => Promise.reject(new TypeError('x')));
    render(setup().ui);

    expect(screen.getByRole('heading', { name: 'Menu główne' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Menu' })).toBeTruthy();
    expect(screen.getByText(/Streamer śpi do 14:00/)).toBeTruthy();
  });

  it('says that the career is loading, without a continue yet', () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    stubFetch(() => new Promise(() => {}));
    render(setup().ui);

    expect(screen.getByRole('status').textContent).toBe('Wczytuję karierę…');
    expect(screen.queryByRole('button', { name: /Kontynuuj/ })).toBeNull();
  });

  it('continues a career in progress, with its week', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation', 14)),
    });
    const { ui, onContinue } = setup();
    render(ui);

    await userEvent.setup({ delay: null }).click(
      await screen.findByRole('button', {
        name: 'Kontynuuj karierę, tydzień 14',
      }),
    );

    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('goes back to the summary of a career that has ended, which the server still keeps', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary', 52)),
    });
    const { ui, onContinue } = setup();
    render(ui);

    await userEvent.setup({ delay: null }).click(
      await screen.findByRole('button', {
        name: 'Wróć do podsumowania kariery',
      }),
    );

    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Kontynuuj/ })).toBeNull();
  });

  it('opens the ranking', async () => {
    stubFetch(() => Promise.reject(new TypeError('x')));
    const { ui, onRanking } = setup();
    render(ui);

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Ranking' }));

    expect(onRanking).toHaveBeenCalledTimes(1);
  });

  it('opens a new career and the settings', async () => {
    stubFetch(() => Promise.reject(new TypeError('x')));
    const { ui, onNewCareer, onSettings } = setup();
    render(ui);
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Nowa kariera' }));
    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));

    expect(onNewCareer).toHaveBeenCalledTimes(1);
    expect(onSettings).toHaveBeenCalledTimes(1);
  });

  it('tells about a connection error and loads the career again on retry', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    let fail = true;
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => {
        if (fail) throw new TypeError('offline');
        return api.ok(careerAt('situation', 3));
      },
    });
    render(setup().ui);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nie udało się połączyć z serwerem.',
    );
    // A new career can still be started.
    expect(screen.getByRole('button', { name: 'Nowa kariera' })).toBeTruthy();

    fail = false;
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(
      await screen.findByRole('button', {
        name: 'Kontynuuj karierę, tydzień 3',
      }),
    ).toBeTruthy();
    expect(callsOf(fetchMock)).toHaveLength(2);
  });

  it('has no accessibility violations in any theme', async () => {
    stubFetch(() => Promise.reject(new TypeError('x')));
    await expectAccessibleInEveryTheme(setup().ui);
  });
});
