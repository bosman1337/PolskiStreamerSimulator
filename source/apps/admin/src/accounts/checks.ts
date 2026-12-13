import {
  ADMIN_LOGIN_MAX_LENGTH,
  ADMIN_LOGIN_MIN_LENGTH,
  ADMIN_PASSWORD_MAX_LENGTH,
  ADMIN_PASSWORD_MIN_LENGTH,
  ADMIN_RESERVED_LOGINS,
} from '@pss/shared';

/** What the API takes as a login: trimmed and in lower case (docs/22-admin-accounts.md). */
export function normalizedLogin(login: string): string {
  return login.trim().toLowerCase();
}

/** Why a login is wrong, as the API will judge it, or null. */
export function loginProblem(login: string): string | null {
  const value = normalizedLogin(login);
  if (value === '') return 'Wpisz login.';
  const length = [...value].length;
  if (length < ADMIN_LOGIN_MIN_LENGTH || length > ADMIN_LOGIN_MAX_LENGTH) {
    return `Login ma od ${ADMIN_LOGIN_MIN_LENGTH} do ${ADMIN_LOGIN_MAX_LENGTH} znaków.`;
  }
  if (!/^[a-z0-9._-]+$/.test(value)) {
    return 'Tylko litery bez polskich znaków, cyfry oraz . _ -';
  }
  if ((ADMIN_RESERVED_LOGINS as readonly string[]).includes(value)) {
    return 'Ten login jest zarezerwowany.';
  }
  return null;
}

/** Why a password is too long for the API (128 UTF-16 units), or null. */
export function passwordTooLong(password: string): string | null {
  if (password.length > ADMIN_PASSWORD_MAX_LENGTH) {
    return `Hasło może mieć najwyżej ${ADMIN_PASSWORD_MAX_LENGTH} znaków.`;
  }
  return null;
}

/**
 * Counted as the API does (docs/14-admin-auth.md, "Rules"): the minimum in code points (an
 * emoji is one), the maximum in UTF-16 code units (`value.length`, an emoji is two).
 */
export function passwordProblem(password: string): string | null {
  if ([...password].length < ADMIN_PASSWORD_MIN_LENGTH) {
    return `Hasło musi mieć co najmniej ${ADMIN_PASSWORD_MIN_LENGTH} znaków.`;
  }
  return passwordTooLong(password);
}
