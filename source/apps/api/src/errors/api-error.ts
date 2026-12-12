import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * The one shape of every error the API answers with (except the health check, which is a
 * status report with its own shape).
 */
export interface ApiErrorBody {
  statusCode: number;
  /** A machine-readable code that does not change with the wording, for example `not_found`. */
  error: string;
  /** Safe to show: never a value from the request, a stack trace or a secret. */
  message: string;
  /** Only for `validation_failed`: what is wrong and where. */
  details?: ApiErrorDetail[];
  /** The `X-Request-Id` of the call, to find it in the log. */
  requestId?: string;
}

export interface ApiErrorDetail {
  /** Dotted path in the request, for example `choice.id`; empty for the whole value. */
  path: string;
  message: string;
}

/** The code that goes with a status when the code is not given. */
const CODES: Record<number, string> = {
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

export function codeForStatus(status: number): string {
  return CODES[status] ?? (status >= 500 ? 'server_error' : 'request_error');
}

/**
 * An error with a code of its own, for the cases a client has to tell apart (for example
 * `step_out_of_order`). Throw it from a controller or a service.
 */
export class ApiException extends HttpException {
  constructor(
    status: number,
    readonly code: string,
    message: string,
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
