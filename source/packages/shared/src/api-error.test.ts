import { assertType, describe, expect, expectTypeOf, it } from 'vitest';
import { API_ERROR_CODES } from './index.js';
import type { ApiErrorBody, ApiErrorCode } from './index.js';

describe('API errors', () => {
  it('lists every error code once', () => {
    expect(new Set(API_ERROR_CODES).size).toBe(API_ERROR_CODES.length);
    expectTypeOf<ApiErrorBody['error']>().toEqualTypeOf<ApiErrorCode>();
  });

  it('writes codes the way the API sends them', () => {
    assertType<ApiErrorCode>('not_found');
    // @ts-expect-error -- the API sends snake_case codes
    assertType<ApiErrorCode>('notFound');
  });

  it('adds details only to validation errors', () => {
    assertType<ApiErrorBody>({
      statusCode: 400,
      error: 'validation_failed',
      message: 'The request is not valid.',
      details: [{ path: 'nickname', message: 'Too short' }],
      requestId: 'b1946ac9',
    });
    assertType<ApiErrorBody>({
      statusCode: 409,
      error: 'conflict',
      message: 'The career has moved on.',
    });
  });
});
