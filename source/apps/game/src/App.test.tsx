import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { StepKind } from '@pss/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import {
  CAREER_TOKEN_KEY,
  ENTRY_ACCEPTED_KEY,
  STREAMER_MODE_KEY,
} from './game/storage';
import { expectAccessibleInEveryTheme } from './test/a11y';
import { careerAt, summaryStep } from './test/career';
import { api, gameConfig } from './test/config';
import { callsOf, headersOf, routeFetch, stubFetch } from './test/fetch';

const unreachable = () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The player has been through the warning before. */
function returningPlayer(token?: string) {
  window.localStorage.setItem(ENTRY_ACCEPTED_KEY, '1');
  if (token) window.localStorage.setItem(CAREER_TOKEN_KEY, token);
}

/** The way back into the career; a career that has ended leads back to its summary. */
function continueButton(week = 14, ended = false) {
  return screen.findByRole('button', {
    name: ended
      ? 'Wróć do podsumowania kariery'
      : `Kontynuuj karierę, tydzień ${week}`,
  });
}

describe('App: the entry warning', () => {
  it('shows the warning before anything else on the first visit', () => {
    stubFetch(unreachable);
    render(<App />);

    expect(
      screen.getByRole('dialog', { name: 'Gra tylko dla dorosłych' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        name: 'Polski Streamer Simulator',
        hidden: true,
      }),
    ).toBeTruthy();
  });

  it('remembers the answer: the menu is there at once on the next visit', async () => {
    stubFetch(unreachable);
    const { unmount } = render(<App />);

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Rozumiem, wchodzę' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.localStorage.getItem(ENTRY_ACCEPTED_KEY)).toBe('1');
    expect(screen.getByRole('button', { name: 'Nowa kariera' })).toBeTruthy();
    // The warning was the first screen: the focus goes to the menu behind it.
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Menu główne' }),
      ),
    );

    unmount();
    render(<App />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('turns the streamer-friendly mode on from the warning', async () => {
    stubFetch(unreachable);
    render(<App />);

    await userEvent
      .setup({ delay: null })
      .click(
        screen.getByRole('switch', { name: 'Tryb przyjazny dla streamera' }),
      );

    expect(window.localStorage.getItem(STREAMER_MODE_KEY)).toBe('1');
  });

  it('has no accessibility violations in any theme', async () => {
    stubFetch(unreachable);
    await expectAccessibleInEveryTheme(<App />);
  });
});

describe('App: the menu', () => {
  it('asks the API for nothing when there is no career token', () => {
    returningPlayer();
    const fetchMock = stubFetch(unreachable);
    render(<App />);

    expect(screen.getByRole('button', { name: 'Nowa kariera' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Kontynuuj/ })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('offers to continue the career in progress', async () => {
    returningPlayer('tok-1');
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
    });
    render(<App />);

    expect(screen.getByRole('status').textContent).toContain('Wczytuję');
    expect(await continueButton()).toBeTruthy();
    expect(headersOf(fetchMock)).toEqual({ Authorization: 'Bearer tok-1' });
  });

  // The situation and the outcome head their screen with the week.
  it.each<[StepKind, string, string]>([
    ['sponsorOffer', 'Oferta sponsora', 'Tydzień 14 z 52'],
    ['situation', 'Sytuacja', 'Tydzień 14 z 52'],
    ['outcome', 'Wynik rzutu', 'Tydzień 14 z 52'],
    ['betweenStreams', 'Między streamami', 'Koniec tygodnia 14'],
    ['summary', 'Koniec kariery', 'Koniec kariery'],
  ])('continues to the screen of the %s step', async (kind, name, title) => {
    returningPlayer('tok-1');
    routeFetch({ 'GET /api/careers/current': () => api.ok(careerAt(kind)) });
    render(<App />);

    await userEvent
      .setup({ delay: null })
      .click(await continueButton(14, kind === 'summary'));

    expect(screen.getByRole('region', { name })).toBeTruthy();
    const heading = screen.getByRole('heading', { name: title, level: 2 });
    // The button that was pressed is gone: the focus moves to the step.
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it('asks the API to mask words when streamer-friendly mode is on', async () => {
    returningPlayer('tok-1');
    window.localStorage.setItem(STREAMER_MODE_KEY, '1');
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
    });
    render(<App />);

    await continueButton();

    expect(headersOf(fetchMock)).toEqual({
      Authorization: 'Bearer tok-1',
      'x-streamer-mode': '1',
    });
  });

  it.each([
    [401, 'unauthorized'],
    [404, 'not_found'],
  ])('forgets a token the server does not know (%i)', async (status, code) => {
    returningPlayer('old');
    routeFetch({ 'GET /api/careers/current': () => api.error(status, code) });
    render(<App />);

    await waitFor(() =>
      expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBeNull(),
    );
    expect(screen.queryByRole('button', { name: /Kontynuuj/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nowa kariera' })).toBeTruthy();
  });

  it('treats a server error as a connection error and keeps the token', async () => {
    returningPlayer('tok-1');
    routeFetch({
      'GET /api/careers/current': () => api.error(500, 'internal_error'),
    });
    render(<App />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('tok-1');
  });

  it('returns to the menu from a step', async () => {
    returningPlayer('tok-1');
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });
    await user.click(await continueButton());

    await user.click(screen.getByRole('button', { name: 'Menu' }));

    expect(await continueButton()).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Menu główne' }),
      ),
    );
  });

  it('has no accessibility violations in any theme', async () => {
    returningPlayer();
    stubFetch(unreachable);
    await expectAccessibleInEveryTheme(<App />);
  });
});

describe('App: ranking', () => {
  it('opens from the menu, moves the focus there and goes back', async () => {
    returningPlayer();
    routeFetch({
      'GET /api/ranking': () =>
        api.ok({
          settingsVersion: 2,
          current: true,
          rows: [],
          ownEntryId: null,
          versions: [2],
        }),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Ranking' }));

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Ranking', level: 2 }),
      ),
    );
    expect(await screen.findByText(/Nikt jeszcze nie zapisał/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Wróć do menu' }));

    expect(screen.getByRole('button', { name: 'Nowa kariera' })).toBeTruthy();
  });
});

describe('App: a table of the ranking that is gone', () => {
  it('says so and keeps the career, so the menu still leads back to its summary', async () => {
    returningPlayer('tok-1');
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary', 52)),
      'GET /api/ranking': () =>
        api.ok({
          settingsVersion: 3,
          current: true,
          rows: [],
          ownEntryId: null,
          versions: [3, 2],
        }),
      'GET /api/ranking?settingsVersion=2': () => api.error(404, 'not_found'),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });

    await user.click(await screen.findByRole('button', { name: 'Ranking' }));
    await user.selectOptions(
      await screen.findByLabelText('Tabela'),
      'Archiwum, wersja ustawień 2',
    );
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Tej tabeli nie ma w rankingu',
    );
    await user.click(screen.getByRole('button', { name: 'Wróć do menu' }));

    expect(
      await screen.findByRole('button', {
        name: 'Wróć do podsumowania kariery',
      }),
    ).toBeTruthy();
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('tok-1');
  });
});

describe('App: the summary after a moderation', () => {
  /** The summary of a career already in the ranking, as the API reports the entry now. */
  function submitted(removed: boolean) {
    const career = careerAt('summary', 52);
    career.step = {
      ...summaryStep(),
      ranking: {
        submitted: true,
        entryId: 'e1',
        nick: 'Szalony_Kabanos',
        position: 3,
        removed,
      },
    };
    return career;
  }

  it('shows what the moderator did while the menu was open, and what was undone, without a reload', async () => {
    returningPlayer('tok-1');
    let removed = false;
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(submitted(removed)),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });
    await user.click(await continueButton(52, true));
    expect(await screen.findByText(/Twoje miejsce/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await continueButton(52, true);

    // Meanwhile a moderator removes the entry.
    removed = true;
    await user.click(await continueButton(52, true));

    expect(
      await screen.findByText(/Wpis usunięty przez moderację/),
    ).toBeTruthy();
    expect(screen.queryByText(/Twoje miejsce/)).toBeNull();
    // The title kept the focus all along, and nothing was emptied while the answer came.
    expect(screen.queryByText('Wczytuję karierę…')).toBeNull();
    expect(
      callsOf(fetchMock).filter((call) => call === 'GET /api/careers/current'),
    ).toHaveLength(3);

    // And the moderator undoes it.
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    removed = false;
    await user.click(await continueButton(52, true));

    expect(await screen.findByText(/Twoje miejsce/)).toBeTruthy();
    expect(screen.queryByText(/usunięty przez moderację/)).toBeNull();
  });

  it('keeps the summary it has when the refresh fails', async () => {
    returningPlayer('tok-1');
    let answers = 0;
    routeFetch({
      'GET /api/careers/current': () =>
        ++answers < 3
          ? api.ok(submitted(false))
          : api.error(503, 'service_unavailable'),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });
    await user.click(await continueButton(52, true));
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await continueButton(52, true);
    await user.click(await continueButton(52, true));

    expect(await screen.findByText(/Twoje miejsce/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('App: ranking after a submission', () => {
  it('opens the table of the settings version the career played on', async () => {
    returningPlayer('tok-1');
    const career = careerAt('summary');
    career.settingsVersion = 2;
    career.step = {
      ...summaryStep(),
      ranking: {
        submitted: true,
        entryId: 'e1',
        nick: 'Szalony_Kabanos',
        position: 3,
        removed: false,
      },
    };
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(career),
      'GET /api/ranking?settingsVersion=2': () =>
        api.ok({
          settingsVersion: 2,
          current: false,
          rows: [],
          ownEntryId: null,
          versions: [3, 2],
        }),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });
    await user.click(await continueButton(14, true));

    await user.click(screen.getByRole('button', { name: 'Zobacz ranking' }));

    expect(await screen.findByText(/Nikt jeszcze nie zapisał/)).toBeTruthy();
    expect(callsOf(fetchMock)).toContain('GET /api/ranking?settingsVersion=2');
  });
});

describe('App: settings', () => {
  it('opens from the menu, moves the focus there and goes back', async () => {
    returningPlayer();
    stubFetch(unreachable);
    render(<App />);
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Ustawienia' }),
      ),
    );
    expect(screen.queryByRole('button', { name: 'Nowa kariera' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Wróć do menu' }));

    expect(screen.getByRole('button', { name: 'Nowa kariera' })).toBeTruthy();
  });

  it('asks for the career again with the new mode', async () => {
    returningPlayer('tok-1');
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });
    await continueButton();

    await user.click(screen.getByRole('button', { name: 'Ustawienia' }));
    await user.click(screen.getByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Wróć do menu' }));

    await continueButton();
    expect(callsOf(fetchMock)).toHaveLength(2);
    expect(headersOf(fetchMock, 1)['x-streamer-mode']).toBe('1');
  });

  it('has no accessibility violations in any theme', async () => {
    returningPlayer();
    stubFetch(unreachable);
    const open = async () =>
      userEvent
        .setup({ delay: null })
        .click(screen.getByRole('button', { name: 'Ustawienia' }));
    await expectAccessibleInEveryTheme(<App />, open);
  });
});

describe('App: a new career', () => {
  it('goes from the menu through the form to the first step', async () => {
    returningPlayer();
    const fetchMock = routeFetch({
      'GET /api/config': () => api.ok(gameConfig),
      'GET /api/nickname': () => api.ok({ nickname: 'Szalony_Kabanos' }),
      'POST /api/careers': () => api.ok({ token: 'new-token' }),
      'GET /api/careers/current': () => api.ok(careerAt('betweenStreams', 1)),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Nowa kariera' }));
    expect(await screen.findByDisplayValue('Szalony_Kabanos')).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Nowa kariera' }),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Zaczynam karierę' }));

    expect(
      await screen.findByRole('region', { name: 'Między streamami' }),
    ).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Koniec tygodnia 1' }),
      ),
    );
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('new-token');
    expect(callsOf(fetchMock)).toEqual([
      'GET /api/config',
      'GET /api/nickname',
      'POST /api/careers',
      'GET /api/careers/current',
    ]);
  });

  it('returns to the menu without starting anything', async () => {
    returningPlayer();
    routeFetch({
      'GET /api/config': () => api.ok(gameConfig),
      'GET /api/nickname': () => api.ok({ nickname: 'Szalony_Kabanos' }),
    });
    render(<App />);
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Nowa kariera' }));
    await screen.findByDisplayValue('Szalony_Kabanos');

    await user.click(screen.getByRole('button', { name: 'Wróć do menu' }));

    expect(screen.getByRole('button', { name: 'Nowa kariera' })).toBeTruthy();
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBeNull();
  });
});
