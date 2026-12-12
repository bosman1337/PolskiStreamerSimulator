import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../errors/api-error.js';

// The errors of docs/14-admin-auth.md. The messages are for a log or a developer: the panel
// shows its own texts, chosen by the code.

export function unauthorized(
  headers: Record<string, string> = {},
): ApiException {
  return new ApiException(
    HttpStatus.UNAUTHORIZED,
    'unauthorized',
    'Sign in to do this.',
    headers,
  );
}

export function invalidCredentials(): ApiException {
  return new ApiException(
    HttpStatus.UNAUTHORIZED,
    'invalid_credentials',
    'The login or the password is not right.',
  );
}

/** `retryAfterSeconds` goes out as `Retry-After`. */
export function accountLocked(retryAfterSeconds: number): ApiException {
  return new ApiException(
    HttpStatus.TOO_MANY_REQUESTS,
    'account_locked',
    'The account is locked. Try again later.',
    { 'Retry-After': String(retryAfterSeconds) },
  );
}

export function passwordChangeRequired(): ApiException {
  return new ApiException(
    HttpStatus.FORBIDDEN,
    'password_change_required',
    'Change the first password before doing anything else.',
  );
}

export function forbidden(): ApiException {
  return new ApiException(
    HttpStatus.FORBIDDEN,
    'forbidden',
    'You are not allowed to do this.',
  );
}

export function wrongCurrentPassword(): ApiException {
  return new ApiException(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'wrong_current_password',
    'The current password is not right.',
  );
}

export function badNewPassword(
  code: 'password_too_short' | 'password_not_new',
): ApiException {
  return new ApiException(
    HttpStatus.UNPROCESSABLE_ENTITY,
    code,
    code === 'password_too_short'
      ? 'The new password is too short.'
      : 'The new password must differ from the current one.',
  );
}
