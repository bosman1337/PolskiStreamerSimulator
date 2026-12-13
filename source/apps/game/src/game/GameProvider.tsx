import { GAME_API_PATHS, type ApiResult, type CareerView } from '@pss/shared';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  callGameApi,
  fetchCurrentCareer,
  type GameCallOptions,
} from './game-api';
import { GameContext, type CareerState } from './game-context';
import {
  readCareerToken,
  readStreamerMode,
  storeCareerToken,
  storeStreamerMode,
} from './storage';

/** The server does not know the token: the career is gone or the token is wrong. */
function isUnknownToken(result: ApiResult<unknown>): boolean {
  return (
    !result.ok &&
    (result.code === 'unauthorized' || result.code === 'not_found')
  );
}

/**
 * Only a call about the career can say the career is gone. A 404 of the ranking means the
 * table of that settings version is not there (docs/18-ranking.md), not that the token is
 * unknown, so it must not throw the career away.
 */
function isAboutCareer(path: string): boolean {
  return path.startsWith(GAME_API_PATHS.careers);
}

/**
 * Holds what every screen needs: the career token, the streamer-friendly mode and
 * the career with its pending step, loaded from the API. The screen is drawn from
 * that state, which the server owns (docs/08-tech.md, "Career state").
 */
export function GameProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState(readCareerToken);
  // The token at this moment, not at the render: an answer for another token is not this career's.
  const tokenNow = useRef(token);
  const setToken = useCallback((next: string | null) => {
    tokenNow.current = next;
    setTokenState(next);
  }, []);
  const [streamerMode, setStreamerModeState] = useState(readStreamerMode);
  // What the mode is right now, for an answer that comes back after it was switched.
  const modeNow = useRef(streamerMode);
  const [state, setState] = useState<CareerState>(() =>
    readCareerToken() === null ? { kind: 'none' } : { kind: 'loading' },
  );
  // Bumped to load the career again, e.g. by the retry button.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (token === null) return;
    const controller = new AbortController();
    void fetchCurrentCareer({ token, streamerMode }, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        if (result.ok) {
          setState({ kind: 'ready', career: result.data });
        } else if (isUnknownToken(result)) {
          // The token is not known any more (the career was deleted after 30 days).
          storeCareerToken(null);
          setToken(null);
          setState({ kind: 'none' });
        } else {
          setState({ kind: 'error' });
        }
      },
    );
    return () => controller.abort();
  }, [token, streamerMode, attempt, setToken]);

  const reload = useCallback(() => {
    setState({ kind: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  // The refresh in flight; a newer one, or leaving the screen, drops it.
  const refreshing = useRef<AbortController | null>(null);
  useEffect(() => () => refreshing.current?.abort(), []);

  const refresh = useCallback(() => {
    if (token === null) return;
    refreshing.current?.abort();
    const controller = new AbortController();
    refreshing.current = controller;
    const asked = streamerMode;
    void fetchCurrentCareer(
      { token, streamerMode: asked },
      controller.signal,
    ).then((result) => {
      // A mode switched meanwhile asks for its own copy; the texts here are not masked as it wants.
      if (
        controller.signal.aborted ||
        modeNow.current !== asked ||
        tokenNow.current !== token
      )
        return;
      if (result.ok) {
        // A step taken meanwhile is newer than this answer, whatever the order they came in.
        // Only a screen that shows a career, or failed to, takes it: the career may have been
        // dropped (401) or replaced (a new one is loading) while the answer was on its way.
        setState((now) => {
          if (now.kind !== 'ready' && now.kind !== 'error') return now;
          if (
            now.kind === 'ready' &&
            now.career.revision > result.data.revision
          )
            return now;
          return { kind: 'ready', career: result.data };
        });
      } else if (isUnknownToken(result)) {
        storeCareerToken(null);
        setToken(null);
        setState({ kind: 'none' });
      }
      // Another failure keeps what is on the screen: the refresh is for the player's comfort, not a reason for an error.
    });
  }, [token, streamerMode, setToken]);

  const startCareer = useCallback((newToken: string) => {
    storeCareerToken(newToken);
    setToken(newToken);
    setState({ kind: 'loading' });
  }, [setToken]);

  const setCareer = useCallback((career: CareerView) => {
    setState({ kind: 'ready', career });
  }, []);

  const setStreamerMode = useCallback(
    (on: boolean) => {
      // Nothing changes, so nothing is loaded again.
      if (on === streamerMode) return;
      storeStreamerMode(on);
      modeNow.current = on;
      setStreamerModeState(on);
      // The texts of the career are masked by the server, so ask for them again.
      if (token !== null) setState({ kind: 'loading' });
    },
    [token, streamerMode],
  );

  const call = useCallback(
    async <T,>(
      path: string,
      options?: GameCallOptions,
    ): Promise<ApiResult<T>> => {
      const result = await callGameApi<T>(
        { token, streamerMode },
        path,
        options,
      );
      if (isAboutCareer(path) && isUnknownToken(result)) {
        storeCareerToken(null);
        setToken(null);
        setState({ kind: 'none' });
      }
      return result;
    },
    [token, streamerMode, setToken],
  );

  const streamerModeNow = useCallback(() => modeNow.current, []);

  const value = useMemo(
    () => ({
      state,
      streamerMode,
      streamerModeNow,
      setStreamerMode,
      startCareer,
      setCareer,
      reload,
      refresh,
      call,
    }),
    [
      state,
      streamerMode,
      streamerModeNow,
      setStreamerMode,
      startCareer,
      setCareer,
      reload,
      refresh,
      call,
    ],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
