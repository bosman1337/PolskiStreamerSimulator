import {
  callApi,
  GAME_API_PATHS,
  STREAMER_MODE_HEADER,
  type ApiCallOptions,
  type ApiResult,
  type CareerView,
} from '@pss/shared';

export type GameCallOptions = Omit<ApiCallOptions, 'headers'>;

export type GameApiContext = {
  /** The career token, or null before a career is started. */
  token: string | null;
  streamerMode: boolean;
};

/**
 * The headers every game call carries: the career token as a bearer token and,
 * when the player asked for it, the streamer-friendly flag that masks listed
 * words in the texts the API returns (docs/08-tech.md, "API").
 */
export function gameHeaders({
  token,
  streamerMode,
}: GameApiContext): Record<string, string> {
  return {
    ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    ...(streamerMode ? { [STREAMER_MODE_HEADER]: '1' } : {}),
  };
}

/** Calls the game API with the token and the streamer-friendly flag. */
export function callGameApi<T>(
  context: GameApiContext,
  path: string,
  options: GameCallOptions = {},
): Promise<ApiResult<T>> {
  return callApi<T>(path, { ...options, headers: gameHeaders(context) });
}

/** GET /api/careers/current: the career and its pending step. */
export function fetchCurrentCareer(
  context: GameApiContext,
  signal?: AbortSignal,
): Promise<ApiResult<CareerView>> {
  return callGameApi<CareerView>(context, GAME_API_PATHS.currentCareer, {
    ...(signal ? { signal } : {}),
  });
}
