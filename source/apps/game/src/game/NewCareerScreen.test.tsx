import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { careerAt } from '../test/career';
import { api, gameConfig } from '../test/config';
import { bodyOf, callsOf, headersOf, routeFetch } from '../test/fetch';
import { GameProvider } from './GameProvider';
import { useGame } from './useGame';
import { NewCareerScreen } from './NewCareerScreen';
import { CAREER_TOKEN_KEY, STREAMER_MODE_KEY } from './storage';

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Routes = Parameters<typeof routeFetch>[0];

function stubApi(routes: Routes = {}) {
  return routeFetch({
    'GET /api/config': () => api.ok(gameConfig),
    'GET /api/nickname': () => api.ok({ nickname: 'Szalony_Kabanos' }),
    'POST /api/careers': () => api.ok({ token: 'new-token' }),
    'GET /api/careers/current': () => api.ok(careerAt('betweenStreams', 1)),
    ...routes,
  });
}

function setup() {
  const onBack = vi.fn();
  const onStarted = vi.fn();
  const ui = (
    <GameProvider>
      <NewCareerScreen onBack={onBack} onStarted={onStarted} />
    </GameProvider>
  );
  return { ui, onBack, onStarted };
}

async function nicknameField() {
  return (await screen.findByLabelText('Ksywka')) as HTMLInputElement;
}

async function typeNickname(value: string) {
  const user = userEvent.setup({ delay: null });
  const field = await nicknameField();
  await user.clear(field);
  if (value !== '') {
    await user.click(field);
    await user.paste(value);
  }
  return user;
}

describe('NewCareerScreen', () => {
  it('waits for the settings of the game', () => {
    routeFetch({ 'GET /api/config': () => new Promise<Response>(() => {}) });
    render(setup().ui);

    expect(screen.getByRole('status').textContent).toBe(
      'Wczytuję ustawienia gry…',
    );
  });

  it('starts from a drawn nickname and the middle starting point', async () => {
    stubApi();
    render(setup().ui);

    expect((await nicknameField()).value).toBe('Szalony_Kabanos');
    expect(
      screen
        .getByRole('radio', { name: /Odłożone z magazynu/ })
        .getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      screen
        .getByRole('radio', { name: /Streamer$/ })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('describes every starting point', async () => {
    stubApi();
    render(setup().ui);

    expect(
      await screen.findByText(
        '0 zł, sprzęt na poziomie 1, 10 subów. Najtrudniej, wynik × 2.',
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Wynik × 1,4\./)).toBeTruthy();
    expect(screen.getByText(/Najłatwiej, wynik × 1\./)).toBeTruthy();
  });

  it('leaves the nickname empty when none can be drawn at the start', async () => {
    stubApi({
      'GET /api/nickname': () => api.error(503, 'service_unavailable'),
    });
    render(setup().ui);

    expect((await nicknameField()).value).toBe('');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('tells about a connection error and loads again on retry', async () => {
    let fail = true;
    const fetchMock = stubApi({
      'GET /api/config': () => {
        if (fail) throw new TypeError('offline');
        return api.ok(gameConfig);
      },
    });
    render(setup().ui);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nie udało się połączyć z serwerem.',
    );

    fail = false;
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await nicknameField()).toBeTruthy();
    expect(
      callsOf(fetchMock).filter((call) => call === 'GET /api/config'),
    ).toHaveLength(2);
  });

  it('draws another nickname on request', async () => {
    let drawn = 0;
    stubApi({
      'GET /api/nickname': () => api.ok({ nickname: `Ksywka_${++drawn}` }),
    });
    render(setup().ui);
    await waitFor(async () =>
      expect((await nicknameField()).value).toBe('Ksywka_1'),
    );

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Wylosuj ksywkę' }));

    await waitFor(async () =>
      expect((await nicknameField()).value).toBe('Ksywka_2'),
    );
  });

  it('keeps the typed nickname when drawing fails, and says so', async () => {
    let first = true;
    stubApi({
      'GET /api/nickname': () => {
        if (first) {
          first = false;
          return api.ok({ nickname: 'Pierwsza' });
        }
        return api.error(503, 'service_unavailable');
      },
    });
    render(setup().ui);
    const user = await typeNickname('Moja_Ksywka');

    await user.click(screen.getByRole('button', { name: 'Wylosuj ksywkę' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Nie udało się wylosować ksywki. Wpisz własną.',
    );
    expect((await nicknameField()).value).toBe('Moja_Ksywka');
  });

  it('refuses a nickname that breaks the rules, in words by the field', async () => {
    const fetchMock = stubApi();
    render(setup().ui);
    const user = await typeNickname('ab');

    await user.click(screen.getByRole('button', { name: 'Zaczynam karierę' }));

    expect(
      await screen.findByText('Ksywka musi mieć od 3 do 20 znaków.'),
    ).toBeTruthy();
    expect((await nicknameField()).getAttribute('aria-invalid')).toBe('true');
    expect(callsOf(fetchMock)).not.toContain('POST /api/careers');
  });

  it('starts the career: sends the choices, keeps the token and goes on', async () => {
    const fetchMock = stubApi();
    const { ui, onStarted } = setup();
    render(ui);
    const user = await typeNickname('Moja_Ksywka');
    await user.click(screen.getByRole('radio', { name: /Streamerka/ }));
    await user.click(screen.getByRole('radio', { name: /Bogaci starzy/ }));

    await user.click(screen.getByRole('button', { name: 'Zaczynam karierę' }));

    await waitFor(() => expect(onStarted).toHaveBeenCalledTimes(1));
    const post = callsOf(fetchMock).indexOf('POST /api/careers');
    expect(bodyOf(fetchMock, post)).toEqual({
      nickname: 'Moja_Ksywka',
      gender: 'female',
      startingPointId: 'easy',
    });
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('new-token');
    // The career is then loaded with the new token, as after a reload.
    await waitFor(() =>
      expect(callsOf(fetchMock)).toContain('GET /api/careers/current'),
    );
    const load = callsOf(fetchMock).indexOf('GET /api/careers/current');
    expect(headersOf(fetchMock, load)).toEqual({
      Authorization: 'Bearer new-token',
    });
  });

  it('asks for the masked nicknames when streamer-friendly mode is on', async () => {
    window.localStorage.setItem(STREAMER_MODE_KEY, '1');
    const fetchMock = stubApi();
    render(setup().ui);

    await nicknameField();

    const draw = callsOf(fetchMock).indexOf('GET /api/nickname');
    expect(headersOf(fetchMock, draw)['x-streamer-mode']).toBe('1');
  });

  it('asks for the masked starting points when streamer-friendly mode is on', async () => {
    window.localStorage.setItem(STREAMER_MODE_KEY, '1');
    const fetchMock = stubApi({
      'GET /api/config': (init) =>
        api.ok({
          ...gameConfig,
          startingPoints: gameConfig.startingPoints.map((point) => ({
            ...point,
            name:
              (init.headers as Record<string, string> | undefined)?.[
                'x-streamer-mode'
              ] === '1'
                ? 'K****** w domu'
                : 'Kabanos w domu',
          })),
        }),
    });
    render(setup().ui);

    await nicknameField();

    expect(
      headersOf(fetchMock, callsOf(fetchMock).indexOf('GET /api/config'))[
        'x-streamer-mode'
      ],
    ).toBe('1');
    expect(screen.getAllByText(/K\*{6} w domu/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Kabanos w domu/)).toBeNull();
  });

  it('asks for the starting points again when the mode is switched on', async () => {
    const fetchMock = stubApi({
      'GET /api/config': (init) =>
        api.ok({
          ...gameConfig,
          startingPoints: gameConfig.startingPoints.map((point) => ({
            ...point,
            name:
              (init.headers as Record<string, string> | undefined)?.[
                'x-streamer-mode'
              ] === '1'
                ? 'K****** w domu'
                : 'Kabanos w domu',
          })),
        }),
    });
    function Switcher() {
      const { setStreamerMode } = useGame();
      return <button onClick={() => setStreamerMode(true)}>Maskuj</button>;
    }
    render(
      <GameProvider>
        <Switcher />
        <NewCareerScreen onBack={vi.fn()} onStarted={vi.fn()} />
      </GameProvider>,
    );
    await screen.findAllByText(/Kabanos w domu/);

    await userEvent.setup({ delay: null }).click(screen.getByText('Maskuj'));

    expect(
      (await screen.findAllByText(/K\*{6} w domu/)).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/Kabanos w domu/)).toBeNull();
    expect(
      callsOf(fetchMock).filter((call) => call === 'GET /api/config'),
    ).toHaveLength(2);
  });

  it('shows that a career in progress will be replaced', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'old-token');
    stubApi();
    render(setup().ui);

    expect(
      await screen.findByText(
        'Masz rozpoczętą karierę. Nowa kariera ją zastąpi.',
      ),
    ).toBeTruthy();
  });

  it('shows no such warning without a career', async () => {
    stubApi();
    render(setup().ui);
    await nicknameField();

    expect(screen.queryByText(/Nowa kariera ją zastąpi/)).toBeNull();
  });

  it('takes the answer of the server about the nickname', async () => {
    stubApi({
      'POST /api/careers': () =>
        api.error(400, 'validation_failed', [
          { path: 'nickname', message: 'x' },
        ]),
    });
    const { ui, onStarted } = setup();
    render(ui);
    const user = await typeNickname('Moja_Ksywka');

    await user.click(screen.getByRole('button', { name: 'Zaczynam karierę' }));

    expect(
      await screen.findByText(/Serwer nie przyjął tej ksywki/),
    ).toBeTruthy();
    expect(onStarted).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBeNull();
  });

  it.each([
    [
      () => {
        throw new TypeError('offline');
      },
      'Nie udało się połączyć z serwerem. Spróbuj ponownie.',
    ],
    [
      () => api.error(429, 'too_many_requests'),
      'Za dużo prób. Spróbuj za chwilę.',
    ],
    [
      () => api.error(500, 'internal_error'),
      'Nie udało się rozpocząć kariery. Spróbuj ponownie.',
    ],
  ])('tells why the career did not start (%#)', async (route, text) => {
    stubApi({ 'POST /api/careers': route });
    const { ui, onStarted } = setup();
    render(ui);
    await nicknameField();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Zaczynam karierę' }));

    expect((await screen.findByRole('alert')).textContent).toContain(text);
    expect(onStarted).not.toHaveBeenCalled();
    // The button is back for another try.
    expect(
      screen
        .getByRole('button', { name: 'Zaczynam karierę' })
        .hasAttribute('disabled'),
    ).toBe(false);
  });

  it('goes back to the menu', async () => {
    stubApi();
    const { ui, onBack } = setup();
    render(ui);
    await nicknameField();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Wróć do menu' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('has no accessibility violations in any theme', async () => {
    stubApi();
    await expectAccessibleInEveryTheme(setup().ui, nicknameField);
  });
});
