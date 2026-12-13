import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { careerAt, outcomeStep } from '../test/career';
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

async function outcome() {
  return screen.findByRole('region', { name: 'Wynik rzutu' });
}

function careerWith(change: Partial<ReturnType<typeof outcomeStep>>) {
  const career = careerAt('outcome');
  career.step = { ...outcomeStep(), ...change };
  return career;
}

describe('OutcomeScreen', () => {
  it('shows the roll, the verdict in words, the text and what changed', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('outcome')),
    });
    render(setup());
    const region = await outcome();

    expect(
      within(region).getByText('Twój wybór: Przyjmuję pojedynek'),
    ).toBeTruthy();
    expect(
      within(region).getByRole('img', {
        name: 'Kość dwudziestościenna, wypadło 15',
      }),
    ).toBeTruthy();
    expect(
      within(region).getByText('15 na kości + 3 za komputer = 18, próg 16'),
    ).toBeTruthy();
    expect(within(region).getByText('Sukces')).toBeTruthy();
    expect(within(region).getByText(/Wygrywasz po dogrywce/)).toBeTruthy();
    expect(within(region).getByText('320 → 364')).toBeTruthy();
    expect(within(region).getAllByText('bez zmian')).toHaveLength(2);
    expect(within(region).getByText('GG', { exact: false })).toBeTruthy();
    // The focus moves in an effect after the screen is drawn.
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Tydzień 14 z 52');
    });
  });

  it.each([
    ['criticalSuccess', 'Krytyczny sukces', '▲▲'],
    ['failure', 'Porażka', '▼'],
    ['criticalFailure', 'Krytyczna porażka', '▼▼'],
  ] as const)(
    'writes the tier %s in words and with a mark',
    async (tier, label, mark) => {
      const step = outcomeStep();
      routeFetch({
        'GET /api/careers/current': () =>
          api.ok(careerWith({ check: { ...step.check!, tier } })),
      });
      render(setup());
      await outcome();

      expect(screen.getByText(label).parentElement?.textContent).toContain(
        mark,
      );
    },
  );

  it('shows no die for a choice without a roll', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerWith({ check: null })),
    });
    render(setup());
    await outcome();

    expect(screen.queryByRole('img')).toBeNull();
  });

  it('shows the cost, what lasts, and where the career ends', async () => {
    routeFetch({
      'GET /api/careers/current': () =>
        api.ok(
          careerWith({
            cost: 200,
            effects: [
              { kind: 'grantStatus', statusId: 's', statusName: 'Celebryta' },
              { kind: 'endCareer' },
            ],
            ending: 'endedByOutcome',
          }),
        ),
    });
    render(setup());
    await outcome();

    expect(screen.getByText('\u2212200 zł')).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: 'Skutki na dłużej' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['status „Celebryta”', 'koniec kariery']);
    expect(screen.getByText('Tu kończy się twoja kariera.')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Zobacz podsumowanie' }),
    ).toBeTruthy();
  });

  it('continues with the revision and follows the step the API answers with', async () => {
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('outcome')),
      'POST /api/careers/current/continue': () =>
        api.ok(careerAt('situation', 15)),
    });
    render(setup());
    await outcome();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Dalej' }));

    expect(
      await screen.findByRole('region', { name: 'Sytuacja' }),
    ).toBeTruthy();
    expect(bodyOf(fetchMock, 1)).toEqual({ revision: 3 });
    expect(callsOf(fetchMock)[1]).toBe('POST /api/careers/current/continue');
    expect(
      screen.getByRole('heading', { name: 'Tydzień 15 z 52' }),
    ).toBeTruthy();
  });

  it('refreshes on a conflict, and says in words when the call fails', async () => {
    let answer = () => api.error(409, 'conflict');
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('outcome')),
      'POST /api/careers/current/continue': () => answer(),
    });
    render(setup());
    await outcome();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Dalej' }));
    await outcome();
    expect(callsOf(fetchMock)).toHaveLength(3);

    answer = () => api.error(500, 'internal_error');
    await user.click(screen.getByRole('button', { name: 'Dalej' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Błąd: Coś poszło nie tak. Spróbuj ponownie.',
    );
  });

  it('is accessible in every theme', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('outcome')),
    });
    await expectAccessibleInEveryTheme(setup(), outcome);
  });
});
