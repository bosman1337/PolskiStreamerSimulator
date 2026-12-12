import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function stubFetch(impl: () => Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(() => impl());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function json(body: unknown, init?: ResponseInit) {
  return Promise.resolve(Response.json(body, init));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('shows the heading and a waiting message while the API answers', () => {
    stubFetch(() => new Promise(() => {}));
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Polski Streamer Simulator' }),
    ).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Sprawdzam');
  });

  it('lets the player pick the theme', () => {
    stubFetch(() => new Promise(() => {}));
    render(<App />);

    expect(screen.getByRole('group', { name: 'Motyw' })).toBeTruthy();
  });

  it('shows that the server works and its version', async () => {
    const fetchMock = stubFetch(() =>
      json({ status: 'ok', version: '1.2.3', database: 'up' }),
    );
    render(<App />);

    const status = await screen.findByText('1.2.3');
    expect(status.closest('p')?.textContent).toContain('Serwer działa');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/health');
  });

  it('shows an error when the API answers with an error status', async () => {
    stubFetch(() => json({ message: 'boom' }, { status: 500 }));
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Nie udało się',
    );
  });

  it('shows an error when the answer has an unexpected shape', async () => {
    stubFetch(() => json({ status: 'ok' }));
    render(<App />);

    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('shows an error when the API is unreachable', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    render(<App />);

    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
