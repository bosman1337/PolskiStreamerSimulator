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
