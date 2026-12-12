import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { careerAt } from '../test/career';
import { api } from '../test/config';
import { routeFetch, stubFetch } from '../test/fetch';
import { GameProvider } from './GameProvider';
import { GameScreen } from './GameScreen';
import { CAREER_TOKEN_KEY } from './storage';

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  return (
    <GameProvider>
      <GameScreen />
    </GameProvider>
  );
}

describe('GameScreen', () => {
  it('says that there is no career when none was started', () => {
    stubFetch(() => Promise.reject(new TypeError('x')));
    render(setup());

    expect(screen.getByText('Nie masz rozpoczętej kariery.')).toBeTruthy();
  });

  it('waits for the career, then shows the screen of its step', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('outcome')),
    });
    render(setup());

    expect(screen.getByRole('status').textContent).toBe('Wczytuję karierę…');
    expect(
      await screen.findByRole('region', { name: 'Wynik rzutu' }),
    ).toBeTruthy();
  });

  it('tells about a connection error and tries again on request', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    let fail = true;
    routeFetch({
      'GET /api/careers/current': () => {
        if (fail) throw new TypeError('offline');
        return api.ok(careerAt('situation'));
      },
    });
    render(setup());

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nie udało się połączyć z serwerem.',
    );

    fail = false;
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(
      await screen.findByRole('region', { name: 'Sytuacja' }),
    ).toBeTruthy();
  });
});
