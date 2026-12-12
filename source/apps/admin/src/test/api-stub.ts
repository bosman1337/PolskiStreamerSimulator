import { vi } from 'vitest';

type Handler = (call: {
  body: unknown;
  signal?: AbortSignal | null;
}) => Response | Promise<Response>;

/**
 * Stubs `fetch` with a table of "METHOD /path" handlers; an unlisted call fails
 * the test. Returns the log of calls so a test can look at what was sent.
 */
export function stubApi(routes: Record<string, Handler>) {
  const calls: { key: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const key = `${init?.method ?? 'GET'} ${String(input)}`;
      const body =
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as unknown)
          : undefined;
      calls.push({ key, body });
      const handler = routes[key];
      if (!handler) return Promise.reject(new Error(`Unexpected call: ${key}`));
      return Promise.resolve(handler({ body, signal: init?.signal }));
    }),
  );
  return calls;
}

export function apiError(
  status: number,
  error: string,
  headers?: Record<string, string>,
): Response {
  return Response.json(
    { statusCode: status, error, message: 'x' },
    { status, ...(headers ? { headers } : {}) },
  );
}

export const ALA = { login: 'ala', role: 'admin', mustChangePassword: false };
export const ROOT = {
  login: 'root',
  role: 'superadmin',
  mustChangePassword: false,
};
