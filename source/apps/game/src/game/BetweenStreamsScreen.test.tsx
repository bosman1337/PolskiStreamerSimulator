import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { betweenStreamsStep, careerAt } from '../test/career';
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

function setup() {
  return (
    <GameProvider>
      <GameScreen />
    </GameProvider>
  );
}

async function pause() {
  return screen.findByRole('region', { name: 'Między streamami' });
}

describe('BetweenStreamsScreen', () => {
  it('shows the settlement and the shop', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('betweenStreams')),
    });
    render(setup());
    const region = await pause();

    expect(
      within(region).getByRole('heading', { name: 'Koniec tygodnia 14' }),
    ).toBeTruthy();
    expect(within(region).getByText('OFFLINE')).toBeTruthy();
    expect(
      within(region).getByRole('heading', { name: 'Rozliczenie tygodnia' }),
    ).toBeTruthy();
    expect(within(region).getByText('364 → 371')).toBeTruthy();
    expect(within(region).getByText('Sponsor: Energetyk Byk')).toBeTruthy();
    expect(within(region).getByText(/^1\s850 → 2\s692 zł$/)).toBeTruthy();
    expect(
      within(region).getByRole('heading', { name: 'Sklep ze sprzętem' }),
    ).toBeTruthy();
    expect(
      within(region).getByText('Gadanie: +2 do rzutu zamiast +1'),
    ).toBeTruthy();
    expect(
      within(region).getByRole('button', {
        name: /Kup mikrofon, poziom 3, za 1\s500 zł/,
      }),
    ).toBeTruthy();
    expect(
      within(region).getByRole('button', {
        name: /Kup kamera, poziom 2, za 500 zł/,
      }),
    ).toBeTruthy();
    expect(
      within(region).getByRole('button', { name: 'Następny tydzień' }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Koniec tygodnia 14');
    });
  });

  it('says why an item cannot be bought, and what is already at the top', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('betweenStreams')),
    });
    render(setup());
    await pause();

    expect(
      screen.getByText(/Kosztuje 10\s000 zł, brakuje ci 8\s150 zł\./),
    ).toBeTruthy();
    expect(screen.getByText(/Najwyższy poziom/)).toBeTruthy();
    // Only the two items that can be bought have a buy button.
    expect(screen.getAllByRole('button', { name: /^Kup / })).toHaveLength(2);
  });

  it('lists the effects that ended', async () => {
    const career = careerAt('betweenStreams');
    const step = betweenStreamsStep();
    career.step = {
      ...step,
      settlement: {
        ...step.settlement,
        expiredEffects: [
          {
            effect: { kind: 'weeklyPayment', amount: 300 },
            weeksLeft: 0,
            source: {
              kind: 'sponsor',
              sponsorId: 'byk',
              name: 'Energetyk Byk',
            },
          },
        ],
      },
    };
    routeFetch({ 'GET /api/careers/current': () => api.ok(career) });
    render(setup());
    await pause();

    expect(
      within(screen.getByRole('list', { name: 'Co się skończyło' })).getByText(
        'Skończyło się: Sponsor: Energetyk Byk, +300 zł co tydzień.',
      ),
    ).toBeTruthy();
  });

  it('buys an item with the revision, says so, and keeps the step', async () => {
    const bought = careerAt('betweenStreams');
    bought.revision = 4;
    bought.stats = { ...bought.stats, money: 350 };
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('betweenStreams')),
      'POST /api/careers/current/purchase': () => api.ok(bought),
    });
    render(setup());
    await pause();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: /Kup mikrofon/ }));

    expect(
      await screen.findByText('Kupione: Mikrofon, poziom 3.'),
    ).toBeTruthy();
    expect(bodyOf(fetchMock, 1)).toEqual({ revision: 3, item: 'microphone' });
    expect(screen.getByText('Masz 350 zł.')).toBeTruthy();
    expect(
      screen.getByRole('region', { name: 'Między streamami' }),
    ).toBeTruthy();
  });

  it('keeps the focus in the shop when the button that had it is gone', async () => {
    const step = betweenStreamsStep();
    const bought = careerAt('betweenStreams');
    bought.revision = 4;
    bought.step = {
      ...step,
      shop: step.shop.map((item) =>
        item.item === 'camera' ? { ...item, level: 2, upgrade: null } : item,
      ),
    };
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('betweenStreams')),
      'POST /api/careers/current/purchase': () => api.ok(bought),
    });
    render(setup());
    await pause();
    // The screen takes the focus to its title in an effect, which may run after the
    // region is found. Clicking before that would let it steal the focus from the
    // button, and the shop would find the focus on the title, not on the page.
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Koniec tygodnia 14');
    });

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: /Kup kamera/ }));

    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Sklep ze sprzętem');
    });
  });

  it('says in words that the purchase was not possible (422)', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('betweenStreams')),
      'POST /api/careers/current/purchase': () =>
        api.error(422, 'unprocessable'),
    });
    render(setup());
    await pause();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: /Kup mikrofon/ }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Błąd: Tego nie da się kupić: masz za mało kasy albo sprzęt ma już najwyższy poziom.',
    );
  });

  it('starts the next week with the revision and follows the answer', async () => {
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('betweenStreams')),
      'POST /api/careers/current/next-week': () =>
        api.ok(careerAt('situation', 15)),
    });
    render(setup());
    await pause();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Następny tydzień' }));

    expect(
      await screen.findByRole('region', { name: 'Sytuacja' }),
    ).toBeTruthy();
    expect(bodyOf(fetchMock, 1)).toEqual({ revision: 3 });
    expect(callsOf(fetchMock)[1]).toBe('POST /api/careers/current/next-week');
  });

  it('leads to the summary after the last week', async () => {
    const career = careerAt('betweenStreams', 52);
    routeFetch({ 'GET /api/careers/current': () => api.ok(career) });
    render(setup());
    await pause();

    expect(
      screen.getByRole('button', { name: 'Zobacz podsumowanie' }),
    ).toBeTruthy();
  });

  it('does not send a second call while the first one runs, and refreshes on a conflict', async () => {
    let current = careerAt('betweenStreams');
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(current),
      'POST /api/careers/current/next-week': () => {
        current = careerAt('situation');
        return api.error(409, 'conflict');
      },
    });
    render(setup());
    await pause();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Następny tydzień' }));

    expect(
      await screen.findByRole('region', { name: 'Sytuacja' }),
    ).toBeTruthy();
    expect(callsOf(fetchMock)).toEqual([
      'GET /api/careers/current',
      'POST /api/careers/current/next-week',
      'GET /api/careers/current',
    ]);
  });

  it('is accessible in every theme', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('betweenStreams')),
    });
    await expectAccessibleInEveryTheme(setup(), pause);
  });
});
