import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { StepKind } from '@pss/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { CAREER_TOKEN_KEY, STREAMER_MODE_KEY } from './game/storage';
import { expectAccessibleInEveryTheme } from './test/a11y';
import { careerAt } from './test/career';
import { headersOf, stubFetch } from './test/fetch';

const api = {
  ok: (body: unknown) => Promise.resolve(Response.json(body)),
  error: (status: number, error: string) =>
    Promise.resolve(
      Response.json({ statusCode: status, error, message: 'x' }, { status }),
    ),
  unreachable: () => Promise.reject(new TypeError('Failed to fetch')),
};

beforeEach(() => window.localStorage.clear());

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('shows the heading and lets the player pick the theme', () => {
    stubFetch(() => api.unreachable());
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Polski Streamer Simulator' }),
    ).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Motyw' })).toBeTruthy();
  });

  it('asks the API for nothing when the browser holds no career token', () => {
    const fetchMock = stubFetch(() => api.unreachable());
    render(<App />);

    expect(screen.getByText('Nie masz rozpoczętej kariery.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('waits for the career, then follows its pending step', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    const fetchMock = stubFetch(() => api.ok(careerAt('situation')));
    render(<App />);

    expect(screen.getByRole('status').textContent).toContain('Wczytuję');
    expect(
      await screen.findByRole('region', { name: 'Sytuacja' }),
    ).toBeTruthy();
    expect(screen.getByText(/Tydzień 14 z 52/)).toBeTruthy();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/careers/current');
    expect(headersOf(fetchMock)).toEqual({ Authorization: 'Bearer tok-1' });
  });

  it.each<[StepKind, string]>([
    ['sponsorOffer', 'Oferta sponsora'],
    ['situation', 'Sytuacja'],
    ['outcome', 'Wynik rzutu'],
    ['betweenStreams', 'Między streamami'],
    ['summary', 'Koniec kariery'],
  ])('shows the screen of the %s step', async (kind, name) => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    stubFetch(() => api.ok(careerAt(kind)));
    render(<App />);

    expect(await screen.findByRole('region', { name })).toBeTruthy();
    expect(screen.getByRole('heading', { name, level: 2 })).toBeTruthy();
  });

  it('asks the API to mask words when streamer-friendly mode is on', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    window.localStorage.setItem(STREAMER_MODE_KEY, '1');
    const fetchMock = stubFetch(() => api.ok(careerAt('situation')));
    render(<App />);

    await screen.findByRole('region', { name: 'Sytuacja' });

    expect(headersOf(fetchMock)).toEqual({
      Authorization: 'Bearer tok-1',
      'x-streamer-mode': '1',
    });
  });

  it.each([
    [401, 'unauthorized'],
    [404, 'not_found'],
  ])('forgets a token the server does not know (%i)', async (status, code) => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'old');
    stubFetch(() => api.error(status, code));
    render(<App />);

    expect(
      await screen.findByText('Nie masz rozpoczętej kariery.'),
    ).toBeTruthy();
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBeNull();
  });

  it('tells about a connection error and loads again on retry', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    let fail = true;
    const fetchMock = stubFetch(() =>
      fail ? api.unreachable() : api.ok(careerAt('outcome')),
    );
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Nie udało się połączyć z serwerem.',
    );
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('tok-1');

    fail = false;
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(
      await screen.findByRole('region', { name: 'Wynik rzutu' }),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('treats a server error as a connection error and keeps the token', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    stubFetch(() => api.error(500, 'internal_error'));
    render(<App />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('tok-1');
  });

  it('has no accessibility violations in any theme', async () => {
    window.localStorage.setItem(CAREER_TOKEN_KEY, 'tok-1');
    stubFetch(() => api.ok(careerAt('situation')));
    await expectAccessibleInEveryTheme(<App />);
  });
});
