import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiErrorCode, ApiErrorDetail } from '@pss/shared';

// The shape of an error body, its codes and the detail of a validation error are part of the
// contract with the game and the panel: they live in @pss/shared (api-error.ts). A code that a
// client has to tell apart is added to API_ERROR_CODES there first.

/** The code that goes with a status when the code is not given. */
const CODES: Record<number, ApiErrorCode> = {
  [HttpStatus.BAD_REQUEST]: 'bad_request',
  [HttpStatus.UNAUTHORIZED]: 'unauthorized',
  [HttpStatus.FORBIDDEN]: 'forbidden',
  [HttpStatus.NOT_FOUND]: 'not_found',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'method_not_allowed',
  [HttpStatus.CONFLICT]: 'conflict',
  [HttpStatus.GONE]: 'gone',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'payload_too_large',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'unsupported_media_type',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'unprocessable',
  [HttpStatus.TOO_MANY_REQUESTS]: 'too_many_requests',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'internal_error',
  [HttpStatus.BAD_GATEWAY]: 'bad_gateway',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'service_unavailable',
  [HttpStatus.GATEWAY_TIMEOUT]: 'gateway_timeout',
};

export function codeForStatus(status: number): ApiErrorCode {
  return CODES[status] ?? (status >= 500 ? 'server_error' : 'request_error');
}

/**
 * An error with a code of its own, for the cases a client has to tell apart (for example
 * `step_out_of_order`). Throw it from a controller or a service. `headers` go out with the
 * answer (for example `Retry-After`).
 */
export class ApiException extends HttpException {
  constructor(
    status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly headers: Readonly<Record<string, string>> = {},
  ) {
    super({ code, message }, status);
  }
}

/** The request is well formed but breaks a rule of a field. Answered with 400. */
export class ValidationException extends HttpException {
  constructor(readonly details: ApiErrorDetail[]) {
    super(
      { code: 'validation_failed', message: 'The request is not valid.' },
      HttpStatus.BAD_REQUEST,
    );
  }
}
