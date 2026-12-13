import { act, cleanup, render, waitFor } from '@testing-library/react';
import type { CareerView } from '@pss/shared';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { careerAt } from '../test/career';
import { headersOf, stubFetch } from '../test/fetch';
import { GameProvider } from './GameProvider';
import { CAREER_TOKEN_KEY, STREAMER_MODE_KEY } from './storage';
import { useGame } from './useGame';
import type { GameContextValue } from './game-context';

let game: GameContextValue;

function Probe() {
  const value = useGame();
  // Kept for the test after each render, outside of it.
  useEffect(() => {
    game = value;
  });
  return <p>{value.state.kind}</p>;
}

function mount() {
  return render(
    <GameProvider>
      <Probe />
    </GameProvider>,
  );
}

beforeEach(() => window.localStorage.clear());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('GameProvider', () => {
  it('starts a career: keeps the token and loads the career with it', async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(Response.json(careerAt('sponsorOffer'))),
    );
    mount();
    expect(game.state.kind).toBe('none');

    act(() => game.startCareer('fresh-token'));

    expect(game.state.kind).toBe('loading');
    await waitFor(() => expect(game.state.kind).toBe('ready'));
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('fresh-token');
    expect(headersOf(fetchMock)).toEqual({
      Authorization: 'Bearer fresh-token',
    });
  });

  it('takes the career an API call answered with', async () => {
    mount();
    const next: CareerView = careerAt('outcome', 15);

    act(() => game.setCareer(next));

    expect(game.state).toEqual({ kind: 'ready', career: next });
  });

  it('asks again with the flag when streamer-friendly mode is switched', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok');
    const fetchMock = stubFetch(() =>
      Promise.resolve(Response.json(careerAt('situation'))),
    );
    mount();
    await waitFor(() => expect(game.state.kind).toBe('ready'));

    act(() => game.setStreamerMode(true));

    expect(game.state.kind).toBe('loading');
    await waitFor(() => expect(game.state.kind).toBe('ready'));
    expect(window.localStorage.getItem(STREAMER_MODE_KEY)).toBe('1');
    expect(game.streamerMode).toBe(true);
    expect(headersOf(fetchMock, fetchMock.mock.calls.length - 1)).toEqual({
      Authorization: 'Bearer tok',
      'x-streamer-mode': '1',
    });
  });

  it('loads nothing again when streamer-friendly mode is set to what it is', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok');
    const fetchMock = stubFetch(() =>
      Promise.resolve(Response.json(careerAt('situation'))),
    );
    mount();
    await waitFor(() => expect(game.state.kind).toBe('ready'));

    act(() => game.setStreamerMode(false));

    expect(game.state.kind).toBe('ready');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the screen when streamer-friendly mode changes with no career', () => {
    mount();

    act(() => game.setStreamerMode(true));

    expect(game.state.kind).toBe('none');
    expect(game.streamerMode).toBe(true);
  });

  it.each([
    [401, 'unauthorized'],
    [404, 'not_found'],
  ])(
    'calls the API with the token and forgets the career on a %i',
    async (status, code) => {
      window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok');
      let career = true;
      const fetchMock = stubFetch(() =>
        career
          ? Promise.resolve(Response.json(careerAt('situation')))
          : Promise.resolve(
              Response.json(
                { statusCode: status, error: code, message: 'x' },
                { status },
              ),
            ),
      );
      mount();
      await waitFor(() => expect(game.state.kind).toBe('ready'));

      career = false;
      let result: Awaited<ReturnType<typeof game.call>> | undefined;
      await act(async () => {
        result = await game.call('/api/careers/current/continue', {
          method: 'POST',
          body: { revision: 3 },
        });
      });

      expect(result).toMatchObject({ ok: false, code });
      expect(headersOf(fetchMock, 1).Authorization).toBe('Bearer tok');
      expect(game.state.kind).toBe('none');
      expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBeNull();
    },
  );

  it('leaves the career alone when a call fails for another reason', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok');
    let first = true;
    stubFetch(() => {
      if (first) {
        first = false;
        return Promise.resolve(Response.json(careerAt('situation')));
      }
      return Promise.resolve(
        Response.json(
          { statusCode: 409, error: 'conflict', message: 'x' },
          { status: 409 },
        ),
      );
    });
    mount();
    await waitFor(() => expect(game.state.kind).toBe('ready'));

    let result: Awaited<ReturnType<typeof game.call>> | undefined;
    await act(async () => {
      result = await game.call('/api/careers/current/choice', {
        method: 'POST',
        body: {},
      });
    });

    expect(result).toMatchObject({ ok: false, code: 'conflict' });
    expect(game.state.kind).toBe('ready');
  });

  describe('refresh', () => {
    /** A provider with a career on the situation step; `answer.next` is what the server says next. */
    async function loaded() {
      window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok');
      const answer: { next: () => Promise<Response> } = {
        next: () => Promise.resolve(Response.json(careerAt('situation'))),
      };
      const fetchMock = stubFetch(() => answer.next());
      mount();
      await waitFor(() => expect(game.state.kind).toBe('ready'));
      return { answer, fetchMock };
    }

    const json = (body: unknown, status = 200) =>
      Promise.resolve(Response.json(body, { status }));

    it('takes the new career without going through loading', async () => {
      const { answer } = await loaded();
      answer.next = () => json(careerAt('summary', 52));

      act(() => game.refresh());

      // The screen is not emptied while the answer is on its way.
      expect(game.state.kind).toBe('ready');
      await waitFor(() =>
        expect(game.state).toMatchObject({
          career: { week: 52, step: { kind: 'summary' } },
        }),
      );
    });

    it('keeps what the screen shows when the server fails', async () => {
      const { answer, fetchMock } = await loaded();
      answer.next = () => json({}, 500);
      const before = game.state;

      act(() => game.refresh());
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      await act(async () => {});

      expect(game.state).toBe(before);
    });

    it('does not put an older career over a step taken meanwhile', async () => {
      const { answer } = await loaded();
      let respond: (response: Response) => void = () => {};
      answer.next = () =>
        new Promise<Response>((resolve) => (respond = resolve));
      act(() => game.refresh());

      const newer = { ...careerAt('outcome', 15), revision: 9 };
      act(() => game.setCareer(newer));
      await act(async () =>
        respond(Response.json({ ...careerAt('situation'), revision: 3 })),
      );

      expect(game.state).toEqual({ kind: 'ready', career: newer });
    });

    it('forgets the career when the server does not know the token any more', async () => {
      const { answer } = await loaded();
      answer.next = () =>
        json({ statusCode: 404, error: 'not_found', message: 'x' }, 404);

      act(() => game.refresh());

      await waitFor(() => expect(game.state.kind).toBe('none'));
      expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBeNull();
    });

    it('drops an answer made for the other streamer-friendly mode', async () => {
      const { answer } = await loaded();
      let respond: (response: Response) => void = () => {};
      answer.next = () =>
        new Promise<Response>((resolve) => (respond = resolve));
      act(() => game.refresh());
      answer.next = () => json({ ...careerAt('betweenStreams'), week: 20 });

      act(() => game.setStreamerMode(true));
      await act(async () =>
        respond(Response.json({ ...careerAt('summary'), week: 99 })),
      );

      await waitFor(() => expect(game.state.kind).toBe('ready'));
      expect(game.state).toMatchObject({ career: { week: 20 } });
    });

    it('does not bring back a career that was dropped while the answer was on its way', async () => {
      const { answer } = await loaded();
      let respond: (response: Response) => void = () => {};
      answer.next = () =>
        new Promise<Response>((resolve) => (respond = resolve));
      act(() => game.refresh());

      // Another call learns the career is gone.
      answer.next = () =>
        json({ statusCode: 401, error: 'unauthorized', message: 'x' }, 401);
      await act(async () => {
        await game.call('/api/careers/current/choice', {
          method: 'POST',
          body: {},
        });
      });
      expect(game.state.kind).toBe('none');
      await act(async () => respond(Response.json(careerAt('situation'))));

      expect(game.state.kind).toBe('none');
      expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBeNull();
    });

    it('does not put the career of the old token over a new one just started, nor forget it', async () => {
      const { answer } = await loaded();
      let respond: (response: Response) => void = () => {};
      answer.next = () =>
        new Promise<Response>((resolve) => (respond = resolve));
      act(() => game.refresh());

      answer.next = () => json({ ...careerAt('sponsorOffer'), week: 3 });
      act(() => game.startCareer('fresh-token'));
      await act(async () =>
        respond(
          Response.json(
            { statusCode: 404, error: 'not_found', message: 'x' },
            { status: 404 },
          ),
        ),
      );

      await waitFor(() => expect(game.state.kind).toBe('ready'));
      expect(game.state).toMatchObject({ career: { week: 3 } });
      expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('fresh-token');
    });

    it('asks nothing when there is no career', () => {
      const fetchMock = stubFetch(() => json({}));
      mount();

      act(() => game.refresh());

      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it('is needed by useGame', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Probe />)).toThrow('useGame needs a GameProvider');

    error.mockRestore();
  });
});
