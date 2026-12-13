import type { ApiResult, CareerView } from '@pss/shared';
import { createContext } from 'react';
import type { GameCallOptions } from './game-api';

export type CareerState =
  /** Waiting for the server. */
  | { kind: 'loading' }
  /** No career: nothing was started, or the stored token is not known any more. */
  | { kind: 'none' }
  /** The server could not be reached, or answered with an error. */
  | { kind: 'error' }
  | { kind: 'ready'; career: CareerView };

export type GameContextValue = {
  state: CareerState;
  streamerMode: boolean;
  /**
   * What the mode is at this moment, not at the render: an answer that comes back after the
   * mode was switched was made for the other one, and its texts are not masked as asked.
   */
  streamerModeNow: () => boolean;
  setStreamerMode: (on: boolean) => void;
  /** Keeps the token of a career just created and loads that career. */
  startCareer: (token: string) => void;
  /** Takes the career an API call answered with: the screen follows its step. */
  setCareer: (career: CareerView) => void;
  /** Loads the career again, e.g. after a connection error. */
  reload: () => void;
  /**
   * Asks the server for the career again without a loading state: the screen keeps what it
   * shows until the answer comes, and keeps it when the answer is an error. For coming back
   * to a screen the career may have changed under (a moderator removed the ranking entry).
   */
  refresh: () => void;
  /**
   * A call to the game API with the token and the streamer-friendly flag. An
   * answer 401 means the token is not known: the career is forgotten.
   */
  call: <T>(path: string, options?: GameCallOptions) => Promise<ApiResult<T>>;
};

export const GameContext = createContext<GameContextValue | null>(null);
