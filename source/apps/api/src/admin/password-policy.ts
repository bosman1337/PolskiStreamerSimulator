import { ADMIN_PASSWORD_MIN_LENGTH } from '@pss/shared';

/** The length the rule counts: characters, not UTF-16 units (an emoji is one). */
export function passwordLength(password: string): number {
  return [...password].length;
}

/**
 * The rules of docs/10-admin-panel.md for a new password: at least 12 characters, and not
 * the old one (when the old one is the first password, that is "must differ from the first
 * password"). The code is the `error` the API answers with.
 */
export function newPasswordProblem(
  newPassword: string,
  currentPassword: string,
): 'password_too_short' | 'password_not_new' | null {
  if (passwordLength(newPassword) < ADMIN_PASSWORD_MIN_LENGTH) {
    return 'password_too_short';
  }
  if (newPassword === currentPassword) return 'password_not_new';
  return null;
}
