/**
 * Errors of the API. Every error response has the same body, ApiErrorBody,
 * and each code comes with one HTTP status (API_ERROR_STATUS):
 *
 * - `validationFailed` (400): the body, the query or a header is not valid;
 *   `details` lists what is wrong.
 * - `notFound` (404): nothing there for the caller. In the game API: no
 *   career for the token, or no token. A career untouched for the configured
 *   number of days is deleted.
 * - `stepConflict` (409): the call does not fit the career's pending step or
 *   its revision. The game fetches the current career and shows that step.
 * - `notAllowed` (422): the step allows the call but the rules do not: a
 *   locked choice, not enough money, the maximum level, a second ranking
 *   entry.
 * - `rateLimited` (429): too many calls from one IP address.
 * - `internalError` (500): anything else.
 *
 * The admin API adds its own codes (sign-in, roles) when it is built.
 */
export const API_ERROR_CODES = [
  'validationFailed',
  'notFound',
  'stepConflict',
  'notAllowed',
  'rateLimited',
  'internalError',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** The HTTP status that comes with each error code. */
export const API_ERROR_STATUS = {
  validationFailed: 400,
  notFound: 404,
  stepConflict: 409,
  notAllowed: 422,
  rateLimited: 429,
  internalError: 500,
} as const satisfies Record<ApiErrorCode, number>;

/** One invalid value of a request. */
export interface ApiErrorDetail {
  /** Where the value is, e.g. `nickname` or `effects.2.percent`. */
  path: string;
  message: string;
}

/** Body of every error response of the API. */
export interface ApiErrorBody {
  /** The HTTP status of the response, repeated for logs. */
  statusCode: number;
  code: ApiErrorCode;
  /**
   * For developers and logs: never personal data or internals. The game and
   * the panel show their own texts, chosen by `code`.
   */
  message: string;
  /** The invalid values of a `validationFailed` response; empty otherwise. */
  details: ApiErrorDetail[];
  /** Ties the response to the API's log lines; null when there is none. */
  requestId: string | null;
}
