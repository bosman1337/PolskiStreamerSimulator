import { vi } from 'vitest';

/** Replaces `fetch`; the handler gets the path and the request init. */
export function stubFetch(
  handler: (path: string, init: RequestInit) => Promise<Response>,
) {
  const fetchMock = vi.fn<typeof fetch>((input, init) =>
    handler(String(input), init ?? {}),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The headers of the nth call, by name. */
export function headersOf(
  fetchMock: ReturnType<typeof stubFetch>,
  call = 0,
): Record<string, string> {
  const init = fetchMock.mock.calls[call]?.[1];
  return { ...(init?.headers as Record<string, string> | undefined) };
}

type Route = (init: RequestInit) => Response | Promise<Response>;

/**
 * Replaces `fetch` with routes keyed by "METHOD /path", e.g. "GET /api/config". A call
 * with no route fails like an unreachable server, so a test notices what it forgot.
 */
export function routeFetch(routes: Record<string, Route>) {
  return stubFetch(async (path, init) => {
    const route = routes[`${init.method ?? 'GET'} ${path}`];
    if (!route)
      throw new TypeError(`No route for ${init.method ?? 'GET'} ${path}`);
    return route(init);
  });
}

/** The JSON body a call sent. */
export function bodyOf(
  fetchMock: ReturnType<typeof stubFetch>,
  call: number,
): unknown {
  const body = fetchMock.mock.calls[call]?.[1]?.body;
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}

/** The paths of the calls so far, as "METHOD /path". */
export function callsOf(fetchMock: ReturnType<typeof stubFetch>): string[] {
  return fetchMock.mock.calls.map(
    ([input, init]) => `${init?.method ?? 'GET'} ${String(input)}`,
  );
}
