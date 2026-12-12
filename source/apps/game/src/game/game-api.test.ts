import { afterEach, describe, expect, it, vi } from 'vitest';
import { careerAt } from '../test/career';
import { headersOf, stubFetch } from '../test/fetch';
import { callGameApi, fetchCurrentCareer, gameHeaders } from './game-api';

afterEach(() => vi.unstubAllGlobals());

describe('gameHeaders', () => {
  it('sends the career token as a bearer token', () => {
    expect(gameHeaders({ token: 'abc', streamerMode: false })).toEqual({
      Authorization: 'Bearer abc',
    });
  });

  it('adds the streamer-friendly flag only when it is on', () => {
    expect(gameHeaders({ token: 'abc', streamerMode: true })).toEqual({
      Authorization: 'Bearer abc',
      'x-streamer-mode': '1',
    });
  });

  it('sends nothing without a token and without the mode', () => {
    expect(gameHeaders({ token: null, streamerMode: false })).toEqual({});
  });
});

describe('fetchCurrentCareer', () => {
  it('asks for the current career with the token and the flag', async () => {
    const career = careerAt('situation');
    const fetchMock = stubFetch(() => Promise.resolve(Response.json(career)));

    const result = await fetchCurrentCareer({
      token: 'abc',
      streamerMode: true,
    });

    expect(result).toEqual({ ok: true, status: 200, data: career });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/careers/current');
    expect(headersOf(fetchMock)).toEqual({
      Authorization: 'Bearer abc',
      'x-streamer-mode': '1',
    });
  });

  it('passes the abort signal on', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(Response.json({})));
    const { signal } = new AbortController();

    await fetchCurrentCareer({ token: 'abc', streamerMode: false }, signal);

    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(signal);
  });
});

describe('callGameApi', () => {
  it('posts a body as JSON with the same headers', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(Response.json({})));

    await callGameApi({ token: 'abc', streamerMode: false }, '/api/x', {
      method: 'POST',
      body: { revision: 3 },
    });

    expect(headersOf(fetchMock)).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer abc',
    });
  });
});
