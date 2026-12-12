import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { REQUEST_ID_HEADER } from '../logging/request-context.js';
import type { ApiErrorBody } from '@pss/shared';
import {
  ApiException,
  codeForStatus,
  ValidationException,
} from './api-error.js';

/** What a client reads when the cause is not worth telling (and must not be). */
const MESSAGES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'The request is not valid.',
  [HttpStatus.UNAUTHORIZED]: 'Sign in to do this.',
  [HttpStatus.FORBIDDEN]: 'You are not allowed to do this.',
  [HttpStatus.NOT_FOUND]: 'Not found.',
  [HttpStatus.CONFLICT]: 'The request conflicts with the current state.',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'The request body is too large.',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'The content type is not supported.',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Too many requests. Try again later.',
  [HttpStatus.SERVICE_UNAVAILABLE]:
    'The service is not available. Try again later.',
};
const INTERNAL_MESSAGE = 'Something went wrong on the server.';

/** A failure of the body parser (Express): it has a 4xx status but is not an HttpException. */
function statusOfParserError(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const { status, statusCode } = error as {
    status?: unknown;
    statusCode?: unknown;
  };
  const code = typeof status === 'number' ? status : statusCode;
  return typeof code === 'number' && code >= 400 && code < 500
    ? code
    : undefined;
}

/** What goes into the body: never the text of an exception, a path or a value of the request. */
export function toApiError(exception: unknown): ApiErrorBody {
  if (exception instanceof ValidationException) {
    return {
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'validation_failed',
      message: 'The request is not valid.',
      details: exception.details,
    };
  }
  if (exception instanceof ApiException) {
    const status = exception.getStatus();
    return {
      statusCode: status,
      error: exception.code,
      message: exception.message,
    };
  }
  const status =
    exception instanceof HttpException
      ? exception.getStatus()
      : statusOfParserError(exception);
  if (status === undefined) {
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: codeForStatus(HttpStatus.INTERNAL_SERVER_ERROR),
      message: INTERNAL_MESSAGE,
    };
  }
  return {
    statusCode: status,
    error: codeForStatus(status),
    message:
      MESSAGES[status] ??
      (status >= 500 ? INTERNAL_MESSAGE : 'The request is not valid.'),
  };
}

/**
 * The kind of failure, never its text: the message of a database or a library error can
 * hold the values of the request (a nickname in a rejected insert, a query with its
 * arguments), and the log keeps no personal data. The name, the error code and the stack
 * frames are enough to find the cause.
 */
function describeFailure(exception: unknown): string {
  if (!(exception instanceof Error))
    return 'a value that is not an Error was thrown';
  const code = (exception as { code?: unknown }).code;
  return typeof code === 'string' || typeof code === 'number'
    ? `${exception.name} ${code}`
    : exception.name;
}

/** The "at ..." lines of the stack, without the message line that comes first. */
function stackFrames(exception: unknown): string | undefined {
  if (!(exception instanceof Error) || exception.stack === undefined)
    return undefined;
  return exception.stack
    .split('\n')
    .filter((line) => line.trimStart().startsWith('at '))
    .join('\n');
}

/**
 * Turns every exception into the one error shape. A server error is logged with its stack;
 * the client only sees a fixed message and the request id.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = toApiError(exception);
    const requestId = response.getHeader(REQUEST_ID_HEADER);
    if (typeof requestId === 'string') body.requestId = requestId;

    if (body.statusCode >= 500) {
      this.logger.error(
        `${body.error} (request ${body.requestId ?? '-'}): ${describeFailure(exception)}`,
        stackFrames(exception),
      );
    }
    if (response.headersSent) return;
    if (exception instanceof ApiException) {
      for (const [name, value] of Object.entries(exception.headers)) {
        response.setHeader(name, value);
      }
    }
    response.status(body.statusCode).json(body);
  }
}
