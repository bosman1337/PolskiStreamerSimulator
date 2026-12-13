import type { CareerView, OutcomeStep, SituationStep } from '@pss/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { careerAt } from '../test/career';
import { api } from '../test/config';
import { routeFetch } from '../test/fetch';
import { GameProvider } from './GameProvider';
import { CAREER_TOKEN_KEY } from './storage';
import { useGame } from './useGame';
import { useStepAction } from './useStepAction';

/** The career with a text in its step: what the server says, masked or not. */
function careerSaying(text: string, kind: 'situation' | 'outcome'): CareerView {
  const career = careerAt(kind);
  career.step = { ...career.step, text } as SituationStep | OutcomeStep;
  return career;
}

function Screen({ career }: { career: CareerView }) {
  const { run } = useStepAction(career);
  const { setStreamerMode } = useGame();
  return (
    <>
      <p>{'text' in career.step ? career.step.text : ''}</p>
      <button onClick={() => void run('/api/careers/current/choice')}>
        Wybieram
      </button>
      <button onClick={() => setStreamerMode(true)}>Tryb streamera</button>
    </>
  );
}

function Game() {
  const { state } = useGame();
  return state.kind === 'ready' ? <Screen career={state.career} /> : null;
}

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useStepAction: streamer-friendly mode', () => {
  it('drops an answer that comes after the mode was switched on, so only masked text shows', async () => {
    let answer!: () => void;
    const late = new Promise<Response>((resolve) => {
      answer = () =>
        resolve(api.ok(careerSaying('Kabanos kończy scenę.', 'outcome')));
    });
    routeFetch({
      'GET /api/careers/current': (init) =>
        api.ok(
          (init.headers as Record<string, string>)['x-streamer-mode'] === '1'
            ? careerSaying('K****** zaczyna.', 'situation')
            : careerSaying('Kabanos zaczyna.', 'situation'),
        ),
      'POST /api/careers/current/choice': () => late,
    });
    render(
      <GameProvider>
        <Game />
      </GameProvider>,
    );
    const user = userEvent.setup({ delay: null });
    await screen.findByText('Kabanos zaczyna.');

    await user.click(screen.getByRole('button', { name: 'Wybieram' }));
    await user.click(screen.getByRole('button', { name: 'Tryb streamera' }));
    await screen.findByText('K****** zaczyna.');
    answer();
    // Let the answer arrive and be handled.
    await waitFor(() =>
      expect(screen.queryByText('Kabanos kończy scenę.')).toBeNull(),
    );
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.queryByText('Kabanos kończy scenę.')).toBeNull();
    expect(screen.getByText('K****** zaczyna.')).toBeTruthy();
  });

  it('takes an answer that comes when the mode was not switched', async () => {
    routeFetch({
      'GET /api/careers/current': () =>
        api.ok(careerSaying('Kabanos zaczyna.', 'situation')),
      'POST /api/careers/current/choice': () =>
        api.ok(careerSaying('Kabanos kończy scenę.', 'outcome')),
    });
    render(
      <GameProvider>
        <Game />
      </GameProvider>,
    );
    await screen.findByText('Kabanos zaczyna.');

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Wybieram' }));

    expect(await screen.findByText('Kabanos kończy scenę.')).toBeTruthy();
  });
});
