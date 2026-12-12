import { assertType, describe, expect, expectTypeOf, it } from 'vitest';
import { API_ERROR_CODES, API_ERROR_STATUS } from './index.js';
import type { ApiErrorBody, ApiErrorCode } from './index.js';

describe('API errors', () => {
  it('gives every error code an HTTP status', () => {
    expect(Object.keys(API_ERROR_STATUS)).toEqual([...API_ERROR_CODES]);
    expectTypeOf<keyof typeof API_ERROR_STATUS>().toEqualTypeOf<ApiErrorCode>();
  });

  it('uses each HTTP status for one error code only', () => {
    const statuses = Object.values(API_ERROR_STATUS);
    expect(new Set(statuses).size).toBe(statuses.length);
  });

  it('lists the invalid values of a validation error', () => {
    assertType<ApiErrorBody>({
      statusCode: 400,
      code: 'validationFailed',
      message: 'Invalid request body',
      details: [{ path: 'nickname', message: 'Too short' }],
      requestId: 'b1946ac9',
    });
    assertType<ApiErrorBody>({
      statusCode: 409,
      code: 'stepConflict',
      message: 'The career has moved on',
      details: [],
      requestId: null,
    });
  });
});
