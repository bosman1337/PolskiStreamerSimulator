import { afterEach, describe, expect, it, vi } from 'vitest';
import { callApi, isApiErrorBody } from './api-call.js';

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve(response),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('callApi', () => {
  it('returns the data of a successful answer', async () => {
    const fetchMock = stubFetch(Response.json({ login: 'ala' }));

    const result = await callApi<{ login: string }>('/api/admin/auth/me');

    expect(result).toEqual({ ok: true, status: 200, data: { login: 'ala' } });
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/auth/me', {
      method: 'GET',
      credentials: 'same-origin',
    });
  });

  it('sends a body as JSON, with the method and the signal', async () => {
    const fetchMock = stubFetch(Response.json({}));
    const { signal } = new AbortController();

    await callApi('/api/x', { method: 'POST', body: { a: 1 }, signal });

    expect(fetchMock).toHaveBeenCalledWith('/api/x', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: '{"a":1}',
      signal,
    });
  });

  it('sends extra headers, next to the JSON content type of a body', async () => {
    const fetchMock = stubFetch(Response.json({}));

    await callApi('/api/careers/current', {
      headers: { Authorization: 'Bearer abc', 'x-streamer-mode': '1' },
    });
    await callApi('/api/x', {
      method: 'POST',
      body: {},
      headers: { Authorization: 'Bearer abc' },
    });

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/careers/current', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Authorization: 'Bearer abc', 'x-streamer-mode': '1' },
    });
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/x', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer abc',
      },
      body: '{}',
    });
  });

  it('treats 204 as success without data', async () => {
    stubFetch(new Response(null, { status: 204 }));

    expect(await callApi('/api/admin/auth/logout', { method: 'POST' })).toEqual(
      { ok: true, status: 204, data: undefined },
    );
  });

  it('reads the code of the error body', async () => {
    stubFetch(
      Response.json(
        { statusCode: 401, error: 'invalid_credentials', message: 'x' },
        { status: 401 },
      ),
    );

    expect(await callApi('/api/admin/auth/login')).toEqual({
      ok: false,
      status: 401,
      code: 'invalid_credentials',
    });
  });

  it('passes Retry-After and the details of a validation error', async () => {
    stubFetch(
      Response.json(
        {
          statusCode: 429,
          error: 'account_locked',
          message: 'x',
          details: [{ path: 'login', message: 'bad' }],
        },
        { status: 429, headers: { 'Retry-After': '900' } },
      ),
    );

    expect(await callApi('/api/admin/auth/login')).toEqual({
      ok: false,
      status: 429,
      code: 'account_locked',
      retryAfterSeconds: 900,
      details: [{ path: 'login', message: 'bad' }],
    });
  });

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [429, 'too_many_requests'],
    [502, 'server_error'],
    [418, 'request_error'],
  ])(
    'derives a code from status %i when the body is not an API error',
    async (status, code) => {
      stubFetch(new Response('<html>oops</html>', { status }));

      expect(await callApi('/api/x')).toEqual({ ok: false, status, code });
    },
  );

  it('ignores a Retry-After that is not a positive whole number', async () => {
    stubFetch(
      new Response('', { status: 429, headers: { 'Retry-After': 'soon' } }),
    );

    expect(await callApi('/api/x')).toEqual({
      ok: false,
      status: 429,
      code: 'too_many_requests',
    });
  });

  it('reports an answer that is not JSON as a server error', async () => {
    stubFetch(new Response('not json', { status: 200 }));

    expect(await callApi('/api/x')).toEqual({
      ok: false,
      status: 200,
      code: 'server_error',
    });
  });

  it('reports no answer at all as a network failure, without rejecting', async () => {
    stubFetch(new TypeError('Failed to fetch'));

    expect(await callApi('/api/x')).toEqual({
      ok: false,
      status: 0,
      code: 'network',
    });
  });
});

describe('isApiErrorBody', () => {
  it('accepts only objects with a known error code', () => {
    expect(isApiErrorBody({ error: 'unauthorized' })).toBe(true);
    expect(isApiErrorBody({ error: 'nope' })).toBe(false);
    expect(isApiErrorBody({})).toBe(false);
    expect(isApiErrorBody(null)).toBe(false);
    expect(isApiErrorBody('unauthorized')).toBe(false);
  });
});
