/**
 * Errors of the API, in the shape its error filter answers with
 * (apps/api/src/errors/api-error.ts, API-2).
 *
 * Most codes follow from the HTTP status: `not_found` (404), `conflict` (409:
 * in the game API, a call that does not fit the career's pending step or its
 * revision; the game fetches the current career and shows that step. In the
 * content API of the admin panel, a value that already exists, such as a
 * nickname phrase, a masked word or a status name, and a change that would leave the
 * game without something it needs, such as the last nickname beginning. In the
 * settings API, a save based on a version that is no longer the current one,
 * and nickname limits that the nickname phrases do not fit. In the accounts
 * API, a login that is taken, and a reset or a removal of the superadmin's
 * account),
 * `unprocessable` (422: the step allows the call but the rules do not),
 * `too_many_requests` (429) and so on. `request_error` and `server_error`
 * cover statuses without a code of their own.
 *
 * A code that a client has to tell apart from the status alone is thrown in
 * the API as an ApiException, and the task that adds it lists it here, so
 * the game and the panel can switch on it.
 */
export const API_ERROR_CODES = [
  'bad_request',
  'validation_failed',
  'unauthorized',
  'forbidden',
  'not_found',
  'method_not_allowed',
  'conflict',
  'gone',
  'payload_too_large',
  'unsupported_media_type',
  'unprocessable',
  'too_many_requests',
  'request_error',
  'internal_error',
  'bad_gateway',
  'service_unavailable',
  'gateway_timeout',
  'server_error',
  // Admin authentication (ADM-1, docs/14-admin-auth.md).
  'invalid_credentials',
  'account_locked',
  'password_change_required',
  'wrong_current_password',
  'password_too_short',
  'password_not_new',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** One invalid value of a request. */
export interface ApiErrorDetail {
  /** Dotted path in the request, e.g. `choice.id`; empty for the whole value. */
  path: string;
  message: string;
}

/** Body of every error response of the API (the health check excepted). */
export interface ApiErrorBody {
  /** The HTTP status of the response, repeated. */
  statusCode: number;
  /** A code that does not change with the wording. */
  error: ApiErrorCode;
  /**
   * Safe to show, never a value from the request, a stack trace or a secret.
   * The game and the panel show their own texts, chosen by `error`.
   */
  message: string;
  /** Only for `validation_failed`: what is wrong and where. */
  details?: ApiErrorDetail[];
  /** The `X-Request-Id` of the call, to find it in the API's log. */
  requestId?: string;
}
