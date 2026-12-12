import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { requestJson } from './transport-retry.js';

/** What Node's fetch throws when the connection breaks. */
function transportError(code: string): TypeError {
  return new TypeError('fetch failed', {
    cause: Object.assign(new Error(code), { code }),
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

describe('requestJson', () => {
  it('returns the status and the parsed body', async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(jsonResponse({ a: 1 })));

    expect(await requestJson('http://x/y', { fetchImpl })).toEqual({
      status: 200,
      body: { a: 1 },
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it.each(['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET'])(
    'tries again after %s and returns the answer of the next try',
    async (code) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockRejectedValueOnce(transportError(code))
        .mockResolvedValueOnce(jsonResponse({ ok: true }));

      expect(await requestJson('http://x/y', { fetchImpl })).toEqual({
        status: 200,
        body: { ok: true },
      });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    },
  );

  it('tries again when the connection breaks while the body is read', async () => {
    const broken = {
      status: 200,
      json: () => Promise.reject(transportError('ECONNRESET')),
    } as unknown as Response;
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(broken)
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    expect((await requestJson('http://x/y', { fetchImpl })).body).toEqual({
      ok: true,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('gives up after the last attempt and throws the transport error', async () => {
    const fetchImpl = vi.fn(() => Promise.reject(transportError('ECONNRESET')));

    await expect(
      requestJson('http://x/y', { fetchImpl, attempts: 3 }),
    ).rejects.toThrow('fetch failed');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['a refused connection', transportError('ECONNREFUSED')],
    ['an error without a cause', new TypeError('fetch failed')],
    ['any other error', new Error('boom')],
  ])('does not try again after %s', async (_name, error) => {
    const fetchImpl = vi.fn(() => Promise.reject(error));

    await expect(requestJson('http://x/y', { fetchImpl })).rejects.toBe(error);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('returns an error status as it is, without trying again', async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve(jsonResponse({ status: 'error' }, 503)),
    );

    expect(await requestJson('http://x/y', { fetchImpl })).toEqual({
      status: 503,
      body: { status: 'error' },
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('never repeats an assertion: the caller checks the answer after it', async () => {
    // The helper only knows about the transport. A wrong body comes back at
    // once and the failing check stays failing.
    const fetchImpl = vi.fn(() =>
      Promise.resolve(jsonResponse({ v: '9.9.9' })),
    );

    const { body } = await requestJson('http://x/y', { fetchImpl });

    expect(body).not.toEqual({ v: '0.0.0' });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});

describe('requestJson against a server that resets the connection', () => {
  /** Resets the first `resets` connections, then answers {"ok":true}. */
  async function serverResetting(resets: number) {
    let seen = 0;
    const server = createServer((request, response) => {
      if (seen++ < resets) {
        request.socket.resetAndDestroy();
        return;
      }
      response.setHeader('content-type', 'application/json');
      response.end('{"ok":true}');
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const { port } = server.address() as AddressInfo;
    return {
      url: `http://127.0.0.1:${port}/`,
      requests: () => seen,
      close: () => new Promise((resolve) => server.close(resolve)),
    };
  }

  it('gets the answer although the first connection was reset', async () => {
    const server = await serverResetting(1);
    try {
      expect(await requestJson(server.url)).toEqual({
        status: 200,
        body: { ok: true },
      });
      expect(server.requests()).toBe(2);
    } finally {
      await server.close();
    }
  });

  it('throws when every connection is reset', async () => {
    const server = await serverResetting(Infinity);
    try {
      await expect(requestJson(server.url, { attempts: 3 })).rejects.toThrow();
      expect(server.requests()).toBe(3);
    } finally {
      await server.close();
    }
  });
});
