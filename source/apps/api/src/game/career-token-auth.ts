import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../errors/api-error.js';

// The career token travels as `Authorization: Bearer <token>` (docs/08-tech.md). A token is 43
// base64url characters (career-token.ts), so anything else is refused without a lookup. The
// scheme name is not case sensitive (RFC 9110 section 11.1); the token is.

const BEARER = /^Bearer ([A-Za-z0-9_-]{43})$/i;

/** The token of an `Authorization` header, or null when it is missing or does not look like one. */
export function readCareerToken(header: string | undefined): string | null {
  const match = header === undefined ? null : BEARER.exec(header);
  return match === null ? null : match[1]!;
}

/**
 * 401 for a missing, malformed or unknown token, with the same answer for all three so the
 * response says nothing about which tokens exist. A 401 names the scheme it wants
 * (`WWW-Authenticate`, RFC 9110 section 15.5.2); with `Bearer` a browser shows no sign-in box.
 */
export function noCareer(): ApiException {
  return new ApiException(
    HttpStatus.UNAUTHORIZED,
    'unauthorized',
    'A career token is needed.',
    { 'WWW-Authenticate': 'Bearer' },
  );
}
