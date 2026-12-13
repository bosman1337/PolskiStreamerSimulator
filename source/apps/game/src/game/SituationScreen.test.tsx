import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { careerAt, situationStep } from '../test/career';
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

async function situation() {
  return screen.findByRole('region', { name: 'Sytuacja' });
}

describe('SituationScreen', () => {
  it('shows the week, the numbers, the text and the chat', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
    });
    render(setup());
    const region = await situation();

    expect(
      within(region).getByRole('heading', { name: 'Tydzień 14 z 52' }),
    ).toBeTruthy();
    expect(within(region).getByText('NA ŻYWO')).toBeTruthy();
    expect(within(region).getByText(/^1\s850 zł$/)).toBeTruthy();
    expect(within(region).getByText('Odklejka: 35 na 100')).toBeTruthy();
    expect(within(region).getByLabelText('Sprzęt')).toBeTruthy();
    expect(within(region).getByText(/wyzywa cię na pojedynek/)).toBeTruthy();
    expect(within(region).getByText(/bierz to/)).toBeTruthy();
    // The title takes the focus, so the keyboard starts at the screen.
    // The focus moves in an effect after the screen is drawn.
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Tydzień 14 z 52');
    });
  });

  it('shows every choice: a rolled one, a locked one, and one without a roll', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
    });
    render(setup());
    await situation();

    expect(screen.getByRole('button', { name: 'Rzucam kością' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Wybieram bez rzutu' }),
    ).toBeTruthy();
    expect(screen.getByText('Szansa 40%')).toBeTruthy();
    expect(
      screen.getByText(/Ten wybór wymaga odklejki 70 lub więcej, a masz 35\./),
    ).toBeTruthy();
    // A locked choice has no button.
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('names the additional situation of the week', async () => {
    const career = careerAt('situation');
    career.step = { ...situationStep(), extra: true };
    routeFetch({ 'GET /api/careers/current': () => api.ok(career) });
    render(setup());

    expect(
      await screen.findByRole('region', { name: 'Dodatkowa sytuacja' }),
    ).toBeTruthy();
    expect(screen.getByText('Dodatkowa sytuacja tego tygodnia.')).toBeTruthy();
  });

  it('lists the sponsor, the running effects and the statuses', async () => {
    const career = careerAt('situation');
    career.activeSponsor = {
      sponsorId: 'byk',
      name: 'Energetyk Byk',
      weeksLeft: 2,
    };
    career.activeEffects = [
      {
        effect: { kind: 'weeklyPayment', amount: 300 },
        weeksLeft: 2,
        source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
      },
    ];
    career.statuses = [
      { id: 'celeb', name: 'Celebryta', description: '', effects: [] },
    ];
    routeFetch({ 'GET /api/careers/current': () => api.ok(career) });
    render(setup());
    await situation();
    const list = screen.getByRole('list', { name: 'Co trwa' });

    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Sponsor: Energetyk Byk, jeszcze 2 tygodnie',
      '+300 zł co tydzień, jeszcze 2 tygodnie',
      'Status: Celebryta',
    ]);
  });

  it('sends the choice with the revision and shows the outcome the API answers with', async () => {
    const outcome = careerAt('outcome');
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
      'POST /api/careers/current/choice': () => api.ok(outcome),
    });
    render(setup());
    await situation();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Rzucam kością' }));

    expect(
      await screen.findByRole('region', { name: 'Wynik rzutu' }),
    ).toBeTruthy();
    expect(bodyOf(fetchMock, 1)).toEqual({ revision: 3, choiceId: 'duel' });
    expect(callsOf(fetchMock)).toEqual([
      'GET /api/careers/current',
      'POST /api/careers/current/choice',
    ]);
  });

  it('sends a choice without a roll the same way', async () => {
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
      'POST /api/careers/current/choice': () => api.ok(careerAt('outcome')),
    });
    render(setup());
    await situation();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Wybieram bez rzutu' }));

    await screen.findByRole('region', { name: 'Wynik rzutu' });
    expect(bodyOf(fetchMock, 1)).toEqual({ revision: 3, choiceId: 'ignore' });
  });

  it('does not send a second call while the first one runs', async () => {
    let answer: (response: Response) => void = () => undefined;
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
      'POST /api/careers/current/choice': () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    render(setup());
    await situation();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Rzucam kością' }));
    await user.click(
      screen.getByRole('button', { name: 'Wybieram bez rzutu' }),
    );

    expect(callsOf(fetchMock)).toHaveLength(2);
    answer(api.ok(careerAt('outcome')));
    await screen.findByRole('region', { name: 'Wynik rzutu' });
  });

  it('loads the current career again when the API says the step is not the current one (409)', async () => {
    let current = careerAt('situation');
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(current),
      'POST /api/careers/current/choice': () => {
        current = careerAt('outcome');
        return api.error(409, 'conflict');
      },
    });
    render(setup());
    await situation();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Rzucam kością' }));

    expect(
      await screen.findByRole('region', { name: 'Wynik rzutu' }),
    ).toBeTruthy();
    expect(callsOf(fetchMock)).toEqual([
      'GET /api/careers/current',
      'POST /api/careers/current/choice',
      'GET /api/careers/current',
    ]);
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
      () => api.error(422, 'unprocessable'),
      'Tego nie da się teraz zrobić. Wybierz coś innego.',
    ],
    [
      () => api.error(500, 'internal_error'),
      'Coś poszło nie tak. Spróbuj ponownie.',
    ],
  ])(
    'tells in words when the choice did not go through (%#)',
    async (answer, text) => {
      routeFetch({
        'GET /api/careers/current': () => api.ok(careerAt('situation')),
        'POST /api/careers/current/choice': answer,
      });
      render(setup());
      await situation();
      const user = userEvent.setup({ delay: null });

      await user.click(screen.getByRole('button', { name: 'Rzucam kością' }));

      expect((await screen.findByRole('alert')).textContent).toBe(
        `Błąd: ${text}`,
      );
      // The player may try again.
      await user.click(screen.getByRole('button', { name: 'Rzucam kością' }));
      expect((await screen.findByRole('alert')).textContent).toBe(
        `Błąd: ${text}`,
      );
    },
  );

  it('is accessible in every theme', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('situation')),
    });
    await expectAccessibleInEveryTheme(setup(), situation);
  });
});
