import {
  ADMIN_LOGIN_MAX_LENGTH,
  ADMIN_LOGIN_MIN_LENGTH,
  ADMIN_RESERVED_LOGINS,
} from '@pss/shared';

/** The form a login is kept in: no surrounding spaces, lower case (the database checks it). */
export function normalizeLogin(raw: string): string {
  return raw.trim().toLowerCase();
}

const LOGIN_CHARACTERS = /^[a-z0-9._-]+$/;

/**
 * What is wrong with a login about to be given to an account (the superadmin from the
 * environment, an admin created by the superadmin), or null. Expects a normalized login.
 * A login that is already in use is the database's to refuse (unique index).
 */
export function loginProblem(login: string): string | null {
  if (
    login.length < ADMIN_LOGIN_MIN_LENGTH ||
    login.length > ADMIN_LOGIN_MAX_LENGTH
  ) {
    return `must have ${ADMIN_LOGIN_MIN_LENGTH} to ${ADMIN_LOGIN_MAX_LENGTH} characters`;
  }
  if (!LOGIN_CHARACTERS.test(login)) {
    return 'may only hold the letters a-z, digits, dots, underscores and hyphens';
  }
  if ((ADMIN_RESERVED_LOGINS as readonly string[]).includes(login)) {
    return 'is reserved';
  }
  return null;
}
