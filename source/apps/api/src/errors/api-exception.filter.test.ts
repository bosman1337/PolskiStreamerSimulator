import { Logger } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiExceptionFilter } from './api-exception.filter.js';

describe('ApiExceptionFilter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles a value that is not an Error without putting it in the answer', () => {
    const json = vi.fn();
    const response = {
      getHeader: vi.fn(() => undefined),
      headersSent: false,
      setHeader: vi.fn(),
      status: vi.fn(() => ({ json })),
    };

    new ApiExceptionFilter().catch('boom', {
      switchToHttp: () => ({ getResponse: () => response }),
    } as unknown as ArgumentsHost);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      error: 'internal_error',
      message: 'Something went wrong on the server.',
    });
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      expect.stringContaining('a value that is not an Error'),
      undefined,
    );
  });
});
