import type { INestApplication } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProbeApp } from '../../test/probe-app.js';
import { send } from '../../test/send.js';
import { JSON_BODY_LIMIT } from '../configure-app.js';
import { toApiError } from './api-exception.filter.js';

let app: INestApplication | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await app?.close();
  app = undefined;
});

async function start(): Promise<INestApplication> {
  app = await createProbeApp();
  return app;
}

const REQUEST_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('the error format', () => {
  it('answers an unknown route with 404 in the one format', async () => {
    const response = await send(await start(), { url: '/api/nothing-here' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      statusCode: 404,
      error: 'not_found',
      message: 'Not found.',
      requestId: expect.stringMatching(REQUEST_ID),
    });
  });

  it('repeats the request id of the X-Request-Id header in the body', async () => {
    const response = await send(await start(), { url: '/api/probe/not-found' });

    expect((response.body as { requestId: string }).requestId).toBe(
      response.headers['x-request-id'],
    );
  });

  it('makes a new request id for every request, and ignores one that the caller sends', async () => {
    const running = await start();

    const first = await send(running, {
      url: '/api/probe/ok',
      headers: { 'x-request-id': 'chosen-by-caller' },
    });
    const second = await send(running, { url: '/api/probe/ok' });

    expect(first.headers['x-request-id']).toMatch(REQUEST_ID);
    expect(second.headers['x-request-id']).toMatch(REQUEST_ID);
    expect(first.headers['x-request-id']).not.toBe(
      second.headers['x-request-id'],
    );
  });

  it('does not repeat the text of the exception: a message may hold personal data', async () => {
    const response = await send(await start(), { url: '/api/probe/not-found' });

    expect(JSON.stringify(response.body)).not.toContain('Secret Nick');
    expect((response.body as { message: string }).message).toBe('Not found.');
  });

  it('answers an error with a code of its own, the message of the exception, and no details', async () => {
    const response = await send(await start(), { url: '/api/probe/conflict' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      statusCode: 409,
      error: 'conflict',
      message: 'That step is not the current one.',
      requestId: expect.stringMatching(REQUEST_ID),
    });
  });

  it('answers an unexpected failure with 500, a fixed message, and nothing from the failure', async () => {
    const running = await start();
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const errors = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await send(running, { url: '/api/probe/boom' });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      statusCode: 500,
      error: 'internal_error',
      message: 'Something went wrong on the server.',
      requestId: expect.stringMatching(REQUEST_ID),
    });
    const everything =
      JSON.stringify(response.body) +
      JSON.stringify(output.mock.calls) +
      JSON.stringify(errors.mock.calls);
    expect(everything).not.toContain('SECRETPASSWORD');
    expect(everything).not.toContain('Private Person');
  });

  it('answers a method that the route does not have with 404 in the format', async () => {
    const response = await send(await start(), {
      method: 'POST',
      url: '/api/probe/ok',
      payload: {},
    });

    expect(response.status).toBe(404);
    expect((response.body as { error: string }).error).toBe('not_found');
  });
});

describe('the body parser', () => {
  it('answers malformed JSON with 400 and does not echo it', async () => {
    const response = await send(await start(), {
      method: 'POST',
      url: '/api/probe/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{"nickname": "SECRETNICK",',
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'bad_request',
      message: 'The request is not valid.',
      requestId: expect.stringMatching(REQUEST_ID),
    });
    expect(JSON.stringify(response.body)).not.toContain('SECRETNICK');
  });

  it(`answers a body over ${JSON_BODY_LIMIT} with 413`, async () => {
    const response = await send(await start(), {
      method: 'POST',
      url: '/api/probe/echo',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ nickname: 'x'.repeat(20 * 1024) }),
    });

    expect(response.status).toBe(413);
    expect((response.body as { error: string }).error).toBe(
      'payload_too_large',
    );
  });
});

describe('the body parser on the admin API', () => {
  // The parser answers before the routes and their modules do, so the header is set before it.
  const NO_STORE = 'no-store';

  it('keeps the 400 for malformed JSON out of the caches', async () => {
    const response = await send(await start(), {
      method: 'POST',
      url: '/api/admin/sponsors',
      headers: { 'content-type': 'application/json' },
      payload: '{"name": ',
    });

    expect(response.status).toBe(400);
    expect(response.headers['cache-control']).toBe(NO_STORE);
  });

  it('keeps the 413 for a body that is too big out of the caches', async () => {
    const response = await send(await start(), {
      method: 'POST',
      url: '/api/admin/sponsors',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ name: 'x'.repeat(20 * 1024) }),
    });

    expect(response.status).toBe(413);
    expect(response.headers['cache-control']).toBe(NO_STORE);
  });

  it('does it for the paths of the admin API only, and for a path that merely starts with the same letters not at all', async () => {
    const game = await send(await start(), {
      method: 'POST',
      url: '/api/probe/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{"nickname": ',
    });
    const lookalike = await send(await start(), {
      method: 'POST',
      url: '/api/administrators',
      headers: { 'content-type': 'application/json' },
      payload: '{"nickname": ',
    });

    expect(game.status).toBe(400);
    expect(game.headers['cache-control']).toBeUndefined();
    expect(lookalike.status).toBe(400);
    expect(lookalike.headers['cache-control']).toBeUndefined();
  });
});

describe('toApiError', () => {
  it('has a generic code for a status without one of its own', () => {
    expect(toApiError({ status: 418 })).toMatchObject({
      statusCode: 418,
      error: 'request_error',
    });
    expect(toApiError({ statusCode: 400 })).toMatchObject({
      statusCode: 400,
      error: 'bad_request',
    });
  });

  it('treats a value that is not an error, or a status that is not 4xx, as a server error', () => {
    expect(toApiError('text')).toMatchObject({
      statusCode: 500,
      error: 'internal_error',
    });
    expect(toApiError(null)).toMatchObject({ statusCode: 500 });
    expect(toApiError({ status: 200 })).toMatchObject({ statusCode: 500 });
  });
});
