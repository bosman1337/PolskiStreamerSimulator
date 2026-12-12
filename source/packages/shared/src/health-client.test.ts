import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchHealth } from './health-client.js';

function stubFetch(impl: () => Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(() => impl());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchHealth', () => {
  it('asks the health route and returns the version of a healthy API', async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(
        Response.json({ status: 'ok', version: '1.2.3', database: 'up' }),
      ),
    );
    const signal = new AbortController().signal;

    expect(await fetchHealth(signal)).toEqual({ kind: 'ok', version: '1.2.3' });
    expect(fetchMock).toHaveBeenCalledWith('/api/health', { signal });
  });

  it.each([
    [
      'an error status',
      () =>
        Promise.resolve(Response.json({ message: 'boom' }, { status: 500 })),
    ],
    [
      'an answer of the wrong shape',
      () => Promise.resolve(Response.json({ status: 'ok' })),
    ],
    [
      'an answer that is not JSON',
      () => Promise.resolve(new Response('<html>', { status: 200 })),
    ],
    [
      'an unreachable API',
      () => Promise.reject(new TypeError('Failed to fetch')),
    ],
  ])('returns an error for %s', async (_name, impl) => {
    stubFetch(impl);

    expect(await fetchHealth(new AbortController().signal)).toEqual({
      kind: 'error',
    });
  });
});

describe('fetchHealth when the request is aborted', () => {
  it('returns an error instead of rejecting', async () => {
    const controller = new AbortController();
    stubFetch(() => {
      controller.abort();
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    });

    expect(await fetchHealth(controller.signal)).toEqual({ kind: 'error' });
  });
});
