/**
 * Error codes of the API, each with the HTTP status it comes with:
 *
 * - `validationFailed` (400): the body or the query is not valid.
 * - `careerNotFound` (404): no career for the token, or no token. A career
 *   untouched for the configured number of days is deleted.
 * - `stepConflict` (409): the call does not fit the career's pending step or
 *   its revision. The game fetches the current career and shows that step.
 * - `notAllowed` (422): the step allows the call but the rules do not: a
 *   locked choice, not enough money, the maximum level, a second ranking
 *   entry.
 * - `rateLimited` (429): too many calls from one IP address.
 * - `internalError` (500): anything else.
 *
 * The admin API adds its own codes when it is built.
 */
export const API_ERROR_CODES = [
  'validationFailed',
  'careerNotFound',
  'stepConflict',
  'notAllowed',
  'rateLimited',
  'internalError',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** Body of every error response of the API. */
export interface ApiErrorBody {
  code: ApiErrorCode;
  /** For developers and logs; the game and the panel show their own texts. */
  message: string;
}
