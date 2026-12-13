import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { careerAt, summaryStep } from '../test/career';
import { api } from '../test/config';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { bodyOf, callsOf, routeFetch } from '../test/fetch';
import { GameProvider } from './GameProvider';
import { GameScreen } from './GameScreen';
import { CAREER_TOKEN_KEY } from './storage';

beforeEach(() => window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1'));
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

function setup(
  onNewCareer?: () => void,
  onRanking?: (settingsVersion: number) => void,
) {
  return (
    <GameProvider>
      <GameScreen
        {...(onNewCareer ? { onNewCareer } : {})}
        {...(onRanking ? { onRanking } : {})}
      />
    </GameProvider>
  );
}

const summary = () => screen.findByRole('region', { name: 'Koniec kariery' });

function careerWith(change: Partial<ReturnType<typeof summaryStep>>) {
  const career = careerAt('summary');
  career.step = { ...summaryStep(), ...change };
  return career;
}

describe('SummaryScreen', () => {
  it('shows how the career ended, where the score comes from and the score', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
    });
    render(setup());
    const region = await summary();

    expect(
      within(region).getByText(
        /Dotrwałeś do końca kariery. 52 tygodnie na żywo/,
      ),
    ).toBeTruthy();
    expect(within(region).getByText('Subskrypcje, 600 × 10')).toBeTruthy();
    expect(within(region).getByText('Razem')).toBeTruthy();
    expect(
      within(region).getByText('Punkt startu: Odłożone z magazynu'),
    ).toBeTruthy();
    expect(within(region).getByText('× 1,4')).toBeTruthy();
    expect(within(region).getByText(/^24\s080$/)).toBeTruthy();
    expect(
      within(region).getByRole('heading', { name: 'Ostatnie rozliczenie' }),
    ).toBeTruthy();
  });

  it('counts the weeks of the career, whatever its length', async () => {
    const short = careerAt('summary');
    short.careerLengthWeeks = 30;
    routeFetch({ 'GET /api/careers/current': () => api.ok(short) });
    render(setup());
    const region = await summary();

    expect(
      within(region).getByText(/do końca kariery. 30 tygodni na żywo/),
    ).toBeTruthy();
    expect(within(region).queryByText(/końca roku/)).toBeNull();
  });

  it('says it in words for a bankruptcy and for an outcome, with the text that ended it', async () => {
    const bankrupt = careerWith({
      endReason: 'bankruptcy',
      endingText: 'Komornik zabrał ci kamerę.',
      lastSettlement: null,
    });
    bankrupt.week = 31;
    routeFetch({ 'GET /api/careers/current': () => api.ok(bankrupt) });
    const { unmount } = render(setup());
    let region = await summary();

    expect(within(region).getByText(/Bankructwo w tygodniu 31/)).toBeTruthy();
    expect(within(region).getByText('Komornik zabrał ci kamerę.')).toBeTruthy();
    expect(
      within(region).queryByRole('heading', { name: 'Ostatnie rozliczenie' }),
    ).toBeNull();
    unmount();

    const banned = careerWith({
      endReason: 'endedByOutcome',
      endingText: 'Platforma zablokowała ci konto na stałe.',
    });
    banned.week = 20;
    routeFetch({ 'GET /api/careers/current': () => api.ok(banned) });
    render(setup());
    region = await summary();

    expect(
      within(region).getByText('Kariera skończyła się w tygodniu 20.'),
    ).toBeTruthy();
    expect(
      within(region).getByText('Platforma zablokowała ci konto na stałe.'),
    ).toBeTruthy();
  });

  it('submits the nick with the revision and shows the place, with the focus on it', async () => {
    const submitted = careerWith({
      ranking: {
        submitted: true,
        entryId: 'e1',
        nick: 'Kabanos 77',
        position: 7,
        removed: false,
      },
    });
    submitted.revision = 4;
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
      'POST /api/careers/current/ranking': () => api.ok(submitted),
    });
    render(setup());
    const region = await summary();
    const user = userEvent.setup({ delay: null });
    const field = within(region).getByLabelText('Nick do rankingu');
    expect((field as HTMLInputElement).value).toBe('Szalony_Kabanos');

    await user.clear(field);
    await user.click(field);
    await user.paste('Kabanos 77');
    await user.click(
      within(region).getByRole('button', { name: 'Zapisz w rankingu' }),
    );

    const place = await within(region).findByText(/Zapisano w rankingu jako/);
    expect(place.textContent).toBe(
      'Zapisano w rankingu jako Kabanos 77. Twoje miejsce: 7.',
    );
    await waitFor(() => expect(document.activeElement).toBe(place));
    expect(within(region).queryByLabelText('Nick do rankingu')).toBeNull();
    const index = callsOf(fetchMock).indexOf(
      'POST /api/careers/current/ranking',
    );
    expect(bodyOf(fetchMock, index)).toEqual({
      revision: 3,
      nick: 'Kabanos 77',
    });
  });

  it('shows a career that was submitted already without the field', async () => {
    routeFetch({
      'GET /api/careers/current': () =>
        api.ok(
          careerWith({
            ranking: {
              submitted: true,
              entryId: 'e1',
              nick: 'Szalony_Kabanos',
              position: 1234,
              removed: false,
            },
          }),
        ),
    });
    render(setup());
    const region = await summary();

    expect(within(region).getByText(/Twoje miejsce:/).textContent).toContain(
      '1\u00a0234',
    );
    expect(
      within(region).queryByRole('button', { name: 'Zapisz w rankingu' }),
    ).toBeNull();
    // The place is not moved to: nothing was submitted here.
    expect(document.activeElement).not.toBe(
      within(region).getByText(/Twoje miejsce:/),
    );
  });

  it('offers the ranking table once the career is in it, and not before', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
    });
    const { unmount } = render(setup(undefined, vi.fn()));
    let region = await summary();
    expect(
      within(region).queryByRole('button', { name: 'Zobacz ranking' }),
    ).toBeNull();
    unmount();

    const onRanking = vi.fn();
    routeFetch({
      'GET /api/careers/current': () =>
        api.ok(
          careerWith({
            ranking: {
              submitted: true,
              entryId: 'e1',
              nick: 'Szalony_Kabanos',
              position: 3,
              removed: false,
            },
          }),
        ),
    });
    render(setup(undefined, onRanking));
    region = await summary();

    await userEvent
      .setup({ delay: null })
      .click(within(region).getByRole('button', { name: 'Zobacz ranking' }));

    // The table of the settings the career played on, not necessarily the current one.
    expect(onRanking).toHaveBeenCalledWith(1);
  });

  it('says the entry was removed by moderation instead of the place', async () => {
    routeFetch({
      'GET /api/careers/current': () =>
        api.ok(
          careerWith({
            ranking: {
              submitted: true,
              entryId: 'e1',
              nick: 'Szalony_Kabanos',
              position: 3,
              removed: true,
            },
          }),
        ),
    });
    render(setup());
    const region = await summary();

    const text = within(region).getByText(/Zapisano w rankingu jako/);
    expect(text.textContent).toBe(
      'Zapisano w rankingu jako Szalony_Kabanos. Wpis usunięty przez moderację.',
    );
    expect(within(region).queryByText(/Twoje miejsce/)).toBeNull();
  });

  it('asks for a nick before sending anything', async () => {
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
    });
    render(setup());
    const region = await summary();
    const user = userEvent.setup({ delay: null });

    await user.clear(within(region).getByLabelText('Nick do rankingu'));
    await user.click(
      within(region).getByRole('button', { name: 'Zapisz w rankingu' }),
    );

    expect(
      await within(region).findByText('Wpisz nick do rankingu.'),
    ).toBeTruthy();
    expect(callsOf(fetchMock)).toEqual(['GET /api/careers/current']);
  });

  it('says in words that the server refused the nick, next to the field', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
      'POST /api/careers/current/ranking': () =>
        api.error(400, 'validation_failed', [{ path: 'nick', message: 'x' }]),
    });
    render(setup());
    const region = await summary();

    await userEvent
      .setup({ delay: null })
      .click(within(region).getByRole('button', { name: 'Zapisz w rankingu' }));

    const field = within(region).getByLabelText('Nick do rankingu');
    expect(
      await within(region).findByText(/Serwer nie przyjął tego nicku/),
    ).toBeTruthy();
    expect(field.getAttribute('aria-invalid')).toBe('true');
  });

  it('loads the career again after 409, because it was submitted in another tab', async () => {
    let calls = 0;
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => {
        calls += 1;
        return api.ok(
          calls === 1
            ? careerAt('summary')
            : careerWith({
                ranking: {
                  submitted: true,
                  entryId: 'e1',
                  nick: 'Szalony_Kabanos',
                  position: 3,
                  removed: false,
                },
              }),
        );
      },
      'POST /api/careers/current/ranking': () => api.error(409, 'conflict'),
    });
    render(setup());
    const region = await summary();

    await userEvent
      .setup({ delay: null })
      .click(within(region).getByRole('button', { name: 'Zapisz w rankingu' }));

    expect(await screen.findByText(/Twoje miejsce:/)).toBeTruthy();
    expect(
      callsOf(fetchMock).filter((call) => call.startsWith('GET')),
    ).toHaveLength(2);
  });

  it('says what went wrong when the server cannot be reached', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
      'POST /api/careers/current/ranking': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    render(setup());
    const region = await summary();

    await userEvent
      .setup({ delay: null })
      .click(within(region).getByRole('button', { name: 'Zapisz w rankingu' }));

    expect(await within(region).findByRole('alert')).toBeTruthy();
    expect(within(region).getByRole('alert').textContent).toContain(
      'Nie udało się połączyć',
    );
  });

  it('offers to play again when the screen is given a way to a new career', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
    });
    const onNewCareer = vi.fn();
    render(setup(onNewCareer));
    const region = await summary();

    await userEvent
      .setup({ delay: null })
      .click(
        within(region).getByRole('button', { name: 'Zagraj jeszcze raz' }),
      );

    expect(onNewCareer).toHaveBeenCalledTimes(1);
  });

  it('has no way to play again where the screen has nowhere to go', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
    });
    render(setup());
    const region = await summary();

    expect(
      within(region).queryByRole('button', { name: 'Zagraj jeszcze raz' }),
    ).toBeNull();
  });

  it('is accessible in every theme, with the field and with the place', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('summary')),
    });
    await expectAccessibleInEveryTheme(setup(), summary);
  });

  it('is accessible in every theme when the entry was removed by moderation', async () => {
    routeFetch({
      'GET /api/careers/current': () =>
        api.ok(
          careerWith({
            ranking: {
              submitted: true,
              entryId: 'e1',
              nick: 'Szalony_Kabanos',
              position: 3,
              removed: true,
            },
          }),
        ),
    });
    await expectAccessibleInEveryTheme(setup(), summary);
  });
});
