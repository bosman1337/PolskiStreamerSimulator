import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { careerAt, sponsorOfferStep } from '../test/career';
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

async function offer() {
  return screen.findByRole('region', { name: 'Oferta sponsora' });
}

describe('SponsorOfferScreen', () => {
  it('shows the sponsor, the full terms and the way to answer', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('sponsorOffer', 12)),
    });
    render(setup());
    const region = await offer();

    expect(
      within(region).getByRole('heading', { name: 'Tydzień 12 z 52' }),
    ).toBeTruthy();
    expect(within(region).getByText('PRZED STREAMEM')).toBeTruthy();
    expect(within(region).getByText(/pił ich napój/)).toBeTruthy();
    expect(
      within(region).getByRole('heading', { name: 'Oferta: Energetyk Byk' }),
    ).toBeTruthy();
    expect(within(region).getByText('Kasa co tydzień')).toBeTruthy();
    expect(within(region).getByText('4 tygodnie')).toBeTruthy();
    expect(within(region).getByText(/^\+1\s200 zł$/)).toBeTruthy();
    expect(within(region).queryByText('Uwaga.')).toBeNull();
    expect(
      within(region).getByRole('button', { name: 'Przyjmuję ofertę' }),
    ).toBeTruthy();
    expect(
      within(region).getByRole('button', { name: 'Odrzucam' }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Tydzień 12 z 52');
    });
  });

  it('warns that costs of the deal work like penalties', async () => {
    const career = careerAt('sponsorOffer');
    career.step = {
      ...sponsorOfferStep(),
      effects: [{ kind: 'money', amount: -800 }],
    };
    routeFetch({ 'GET /api/careers/current': () => api.ok(career) });
    render(setup());
    await offer();

    expect(screen.getByText(/Koszty z umowy działają jak kary/)).toBeTruthy();
  });

  it.each([
    ['Przyjmuję ofertę', true],
    ['Odrzucam', false],
  ])(
    'sends %s with the revision and follows the step the API answers with',
    async (name, accept) => {
      const fetchMock = routeFetch({
        'GET /api/careers/current': () => api.ok(careerAt('sponsorOffer')),
        'POST /api/careers/current/sponsor': () =>
          api.ok(careerAt('situation')),
      });
      render(setup());
      await offer();

      await userEvent
        .setup({ delay: null })
        .click(screen.getByRole('button', { name }));

      expect(
        await screen.findByRole('region', { name: 'Sytuacja' }),
      ).toBeTruthy();
      expect(bodyOf(fetchMock, 1)).toEqual({ revision: 3, accept });
    },
  );

  it('does not send a second answer while the first one runs', async () => {
    let answer: (response: Response) => void = () => undefined;
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('sponsorOffer')),
      'POST /api/careers/current/sponsor': () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    render(setup());
    await offer();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Przyjmuję ofertę' }));
    await user.click(screen.getByRole('button', { name: 'Odrzucam' }));

    expect(callsOf(fetchMock)).toHaveLength(2);
    answer(api.ok(careerAt('situation')));
    await screen.findByRole('region', { name: 'Sytuacja' });
  });

  it('loads the current career again on a conflict, and tells other failures in words', async () => {
    let current = careerAt('sponsorOffer');
    let failure = () => {
      current = careerAt('situation');
      return api.error(409, 'conflict');
    };
    const fetchMock = routeFetch({
      'GET /api/careers/current': () => api.ok(current),
      'POST /api/careers/current/sponsor': () => failure(),
    });
    render(setup());
    await offer();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Odrzucam' }));
    expect(
      await screen.findByRole('region', { name: 'Sytuacja' }),
    ).toBeTruthy();
    expect(callsOf(fetchMock)).toHaveLength(3);

    current = careerAt('sponsorOffer');
    failure = () => api.error(500, 'internal_error');
    // The screen is drawn from the career, so go back to the offer by loading it.
    cleanup();
    render(setup());
    await offer();
    await user.click(screen.getByRole('button', { name: 'Odrzucam' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Błąd: Coś poszło nie tak. Spróbuj ponownie.',
    );
  });

  it('is accessible in every theme', async () => {
    routeFetch({
      'GET /api/careers/current': () => api.ok(careerAt('sponsorOffer')),
    });
    await expectAccessibleInEveryTheme(setup(), offer);
  });
});
