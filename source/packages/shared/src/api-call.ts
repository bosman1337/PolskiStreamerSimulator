import {
  API_ERROR_CODES,
  type ApiErrorBody,
  type ApiErrorCode,
  type ApiErrorDetail,
} from './api-error.js';

/**
 * One way for the game and the admin panel to call the API and to read its
 * answer, so both handle success and failure the same way.
 */

/** A call that did not get an answer from the API (offline, refused, aborted). */
export type ApiNetworkCode = 'network';

export interface ApiSuccess<T> {
  ok: true;
  status: number;
  /** `undefined` for an answer without a body (204). */
  data: T;
}

export interface ApiFailure {
  ok: false;
  /** The HTTP status, or 0 when there was no answer. */
  status: number;
  /** The `error` of the API's error body; `network` when nothing answered. */
  code: ApiErrorCode | ApiNetworkCode;
  /** Seconds from `Retry-After` (login lock, rate limit), when the API sent it. */
  retryAfterSeconds?: number;
  /** Only for `validation_failed`. */
  details?: ApiErrorDetail[];
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export interface ApiCallOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  /** Extra request headers, e.g. the career token of the game. */
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) return false;
  const { error } = value as { error?: unknown };
  return (
    typeof error === 'string' &&
    (API_ERROR_CODES as readonly string[]).includes(error)
  );
}

/** A code for a status that came without a readable error body. */
function codeFromStatus(status: number): ApiErrorCode {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 429) return 'too_many_requests';
  return status >= 500 ? 'server_error' : 'request_error';
}

function retryAfter(response: Response): number | undefined {
  const value = Number(response.headers.get('Retry-After'));
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/**
 * Calls the API and never rejects: every outcome is an `ApiResult`. The caller
 * switches on `ok` and then on `code`, which does not change with the wording.
 * Cookies travel with the call on the same origin, which is how the panel and the
 * API are served (the proxy routes `/api` next to the app).
 */
export async function callApi<T>(
  path: string,
  { method = 'GET', body, headers = {}, signal }: ApiCallOptions = {},
): Promise<ApiResult<T>> {
  const allHeaders =
    body === undefined
      ? headers
      : { 'Content-Type': 'application/json', ...headers };
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      ...(Object.keys(allHeaders).length > 0 ? { headers: allHeaders } : {}),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(signal ? { signal } : {}),
    });
  } catch {
    return { ok: false, status: 0, code: 'network' };
  }

  if (response.ok) {
    if (response.status === 204) {
      return { ok: true, status: 204, data: undefined as T };
    }
    const data = await readJson(response);
    return data === undefined
      ? { ok: false, status: response.status, code: 'server_error' }
      : { ok: true, status: response.status, data: data as T };
  }

  const failureBody = await readJson(response);
  const seconds = retryAfter(response);
  return {
    ok: false,
    status: response.status,
    code: isApiErrorBody(failureBody)
      ? failureBody.error
      : codeFromStatus(response.status),
    ...(seconds === undefined ? {} : { retryAfterSeconds: seconds }),
    ...(isApiErrorBody(failureBody) && failureBody.details
      ? { details: failureBody.details }
      : {}),
  };
}
