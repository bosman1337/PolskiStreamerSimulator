import type { INestApplication } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createProbeApp } from '../../test/probe-app.js';
import { send } from '../../test/send.js';
import { ValidationException } from '../errors/api-error.js';
import { validate, ZodValidationPipe } from './zod-validation.pipe.js';

let app: INestApplication | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function post(payload: unknown) {
  app ??= await createProbeApp();
  return send(app, {
    method: 'POST',
    url: '/api/probe/echo',
    headers: { 'content-type': 'application/json' },
    payload: payload as object,
  });
}

describe('request validation', () => {
  it('passes a valid body to the handler', async () => {
    const response = await post({ nickname: 'Streamer', gender: 'male' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ nickname: 'Streamer', gender: 'male' });
  });

  it('refuses a body with 400 validation_failed and says which fields', async () => {
    const response = await post({ nickname: 'x', gender: 'robot' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'validation_failed',
      message: 'The request is not valid.',
      details: [
        { path: 'nickname', message: expect.any(String) },
        { path: 'gender', message: expect.any(String) },
      ],
      requestId: expect.any(String),
    });
  });

  it('refuses a key the schema does not know, so a request cannot carry extra fields', async () => {
    const response = await post({
      nickname: 'Streamer',
      gender: 'male',
      admin: true,
    });

    expect(response.status).toBe(400);
    expect((response.body as { details: unknown[] }).details).toHaveLength(1);
  });

  it('refuses a JSON body that is not an object or an array: the parser is strict', async () => {
    const response = await post('"just text"');

    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe('bad_request');
  });

  it('refuses a missing body', async () => {
    app ??= await createProbeApp();
    const response = await send(app, {
      method: 'POST',
      url: '/api/probe/echo',
    });

    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toBe(
      'validation_failed',
    );
  });

  it('does not repeat the rejected value in the answer', async () => {
    const response = await post({
      nickname: 'SECRETNICKNAMEWAYTOOLONGFORTHELIMIT',
      gender: 'male',
    });

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toContain('SECRETNICKNAME');
  });

  it('validates the query too, with the parsed value (defaults and conversion applied)', async () => {
    app ??= await createProbeApp();

    expect((await send(app, { url: '/api/probe/page' })).body).toEqual({
      page: 1,
    });
    expect((await send(app, { url: '/api/probe/page?page=3' })).body).toEqual({
      page: 3,
    });
    const bad = await send(app, { url: '/api/probe/page?page=0' });
    expect(bad.status).toBe(400);
    expect((bad.body as { details: { path: string }[] }).details[0]?.path).toBe(
      'page',
    );
  });
});

describe('validate and ZodValidationPipe', () => {
  const schema = z.object({ items: z.array(z.object({ id: z.number() })) });

  it('returns the parsed value', () => {
    expect(validate(schema, { items: [{ id: 1 }] })).toEqual({
      items: [{ id: 1 }],
    });
    expect(new ZodValidationPipe(schema).transform({ items: [] })).toEqual({
      items: [],
    });
  });

  it('names a nested field with a dotted path', () => {
    try {
      validate(schema, { items: [{ id: 'x' }] });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationException);
      expect((error as ValidationException).details).toEqual([
        { path: 'items.0.id', message: expect.any(String) },
      ]);
    }
  });

  it('cuts a long message of a schema', () => {
    const long = z.string().refine(() => false, { message: 'x'.repeat(500) });

    try {
      validate(long, 'a');
      expect.unreachable();
    } catch (error) {
      expect((error as ValidationException).details[0]?.message).toHaveLength(
        200,
      );
      expect((error as ValidationException).details[0]?.path).toBe('');
    }
  });
});
