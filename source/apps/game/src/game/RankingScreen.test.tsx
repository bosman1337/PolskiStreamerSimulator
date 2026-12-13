import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RankingTable } from '@pss/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../test/config';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { callsOf, headersOf, routeFetch } from '../test/fetch';
import { GameProvider } from './GameProvider';
import { RankingScreen } from './RankingScreen';
import { CAREER_TOKEN_KEY, STREAMER_MODE_KEY } from './storage';

beforeEach(() => window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1'));
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

const ROWS: RankingTable['rows'] = [
  {
    entryId: 'e1',
    position: 1,
    nick: 'KrólKebaba_PL',
    score: 61420,
    startingPoint: { id: 'hard', name: 'Laptop w pokoju u rodziców' },
  },
  {
    entryId: 'e2',
    position: 2,
    nick: 'Szalony_Kabanos',
    score: 24080,
    startingPoint: { id: 'normal', name: 'Odłożone z magazynu' },
  },
];

function table(change: Partial<RankingTable> = {}): RankingTable {
  return {
    settingsVersion: 3,
    current: true,
    rows: ROWS,
    ownEntryId: null,
    versions: [3],
    ...change,
  };
}

function setup(onBack = vi.fn(), settingsVersion?: number) {
  return (
    <GameProvider>
      <RankingScreen
        onBack={onBack}
        {...(settingsVersion === undefined ? {} : { settingsVersion })}
      />
    </GameProvider>
  );
}

/** The calls to the ranking: the provider also loads the career in the background. */
function rankingCalls(fetchMock: ReturnType<typeof routeFetch>) {
  return callsOf(fetchMock).filter((call) => call.includes('/api/ranking'));
}

const ranking = () => screen.findByRole('table', { name: /^Ranking/ });

describe('RankingScreen', () => {
  it('lists the best careers with the starting point and the score', async () => {
    const fetchMock = routeFetch({ 'GET /api/ranking': () => api.ok(table()) });
    render(setup());
    const list = await ranking();

    expect(within(list).getByText('KrólKebaba_PL')).toBeTruthy();
    expect(within(list).getByText('Laptop w pokoju u rodziców')).toBeTruthy();
    expect(within(list).getByText(/^61\s420$/)).toBeTruthy();
    const positions = within(list)
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0]?.textContent);
    expect(positions).toEqual(['1', '2']);
    expect(rankingCalls(fetchMock)).toEqual(['GET /api/ranking']);
    expect(headersOf(fetchMock)).toEqual({ Authorization: 'Bearer tok-1' });
    expect(screen.queryByLabelText('Tabela')).toBeNull();
  });

  it('marks the own entry in words, not only by its frame', async () => {
    routeFetch({
      'GET /api/ranking': () => api.ok(table({ ownEntryId: 'e2' })),
    });
    render(setup());
    const list = await ranking();

    const own = within(list)
      .getByText(/Szalony_Kabanos \(to ty\)/)
      .closest('tr');
    expect(own?.getAttribute('aria-current')).toBe('true');
    expect(within(own as HTMLElement).getByText(/Twój wynik/)).toBeTruthy();
  });

  it('says that the own entry lies past the list', async () => {
    routeFetch({
      'GET /api/ranking': () => api.ok(table({ ownEntryId: 'e150' })),
    });
    render(setup());
    await ranking();

    expect(
      screen.getByText(/Twój wpis jest dalej, poza tą listą/),
    ).toBeTruthy();
  });

  it('says that nobody is in the ranking yet', async () => {
    routeFetch({ 'GET /api/ranking': () => api.ok(table({ rows: [] })) });
    render(setup());

    expect(await screen.findByText(/Nikt jeszcze nie zapisał/)).toBeTruthy();
  });

  it('masks nothing itself but asks the API to in streamer-friendly mode', async () => {
    window.localStorage.setItem(STREAMER_MODE_KEY, '1');
    const fetchMock = routeFetch({ 'GET /api/ranking': () => api.ok(table()) });
    render(setup());
    await ranking();

    expect(headersOf(fetchMock)['x-streamer-mode']).toBe('1');
  });

  it('opens an archive of an earlier version and goes back to the current one', async () => {
    const fetchMock = routeFetch({
      'GET /api/ranking': () => api.ok(table({ versions: [3, 2] })),
      'GET /api/ranking?settingsVersion=2': () =>
        api.ok(
          table({
            settingsVersion: 2,
            current: false,
            versions: [3, 2],
            rows: [{ ...ROWS[0]!, nick: 'StaryMistrz' }],
          }),
        ),
    });
    render(setup());
    await ranking();
    const user = userEvent.setup({ delay: null });
    const choice = screen.getByLabelText('Tabela');

    await user.selectOptions(choice, 'Archiwum, wersja ustawień 2');

    expect(await screen.findByText('StaryMistrz')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Archiwum, wersja ustawień 2' }),
    ).toBeTruthy();

    await user.selectOptions(
      screen.getByLabelText('Tabela'),
      'Aktualna, wersja ustawień 3',
    );

    expect(await screen.findByText('KrólKebaba_PL')).toBeTruthy();
    expect(rankingCalls(fetchMock)).toEqual([
      'GET /api/ranking',
      'GET /api/ranking?settingsVersion=2',
      'GET /api/ranking',
    ]);
  });

  it('keeps the keyboard focus on the choice of the table after a table loads', async () => {
    routeFetch({
      'GET /api/ranking': () => api.ok(table({ versions: [3, 2] })),
      'GET /api/ranking?settingsVersion=2': () =>
        api.ok(table({ settingsVersion: 2, current: false, versions: [3, 2] })),
    });
    render(setup());
    await ranking();
    const user = userEvent.setup({ delay: null });

    await user.selectOptions(
      screen.getByLabelText('Tabela'),
      'Archiwum, wersja ustawień 2',
    );

    await screen.findByRole('heading', { name: 'Archiwum, wersja ustawień 2' });
    expect(document.activeElement).toBe(screen.getByLabelText('Tabela'));
  });

  it('opens the table of the version it was asked for', async () => {
    const fetchMock = routeFetch({
      'GET /api/ranking?settingsVersion=2': () =>
        api.ok(
          table({
            settingsVersion: 2,
            current: false,
            versions: [3, 2],
            ownEntryId: 'e2',
          }),
        ),
    });
    render(setup(vi.fn(), 2));
    await ranking();

    expect(rankingCalls(fetchMock)).toEqual([
      'GET /api/ranking?settingsVersion=2',
    ]);
    expect(screen.getByText(/Szalony_Kabanos \(to ty\)/)).toBeTruthy();
    expect((screen.getByLabelText('Tabela') as HTMLSelectElement).value).toBe(
      '2',
    );
  });

  it('says that a table is gone (404) and shows the current one on request', async () => {
    let missing = false;
    routeFetch({
      'GET /api/ranking': () => api.ok(table({ versions: [3, 2] })),
      'GET /api/ranking?settingsVersion=2': () => {
        missing = true;
        return api.error(404, 'not_found');
      },
    });
    render(setup());
    await ranking();
    const user = userEvent.setup({ delay: null });

    await user.selectOptions(
      screen.getByLabelText('Tabela'),
      'Archiwum, wersja ustawień 2',
    );

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(missing).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain(
      'Tej tabeli nie ma',
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Pokaż aktualny ranking' }),
    );

    await user.click(
      screen.getByRole('button', { name: 'Pokaż aktualny ranking' }),
    );

    expect(await ranking()).toBeTruthy();
  });

  it('tells about a connection error and loads again on retry', async () => {
    let fail = true;
    routeFetch({
      'GET /api/ranking': () => {
        if (fail) throw new TypeError('Failed to fetch');
        return api.ok(table());
      },
    });
    render(setup());

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain(
      'Nie udało się wczytać rankingu',
    );

    fail = false;
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await ranking()).toBeTruthy();
  });

  it('goes back to the menu', async () => {
    routeFetch({ 'GET /api/ranking': () => api.ok(table()) });
    const onBack = vi.fn();
    render(setup(onBack));
    await ranking();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Wróć do menu' }));

    expect(onBack).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onBack).toHaveBeenCalled());
  });

  it('is accessible in every theme, with an archive to choose from and the own row', async () => {
    routeFetch({
      'GET /api/ranking': () =>
        api.ok(table({ versions: [3, 2], ownEntryId: 'e2' })),
    });
    await expectAccessibleInEveryTheme(setup(), ranking);
  });
});
