import {
  ADMIN_PASSWORD_MAX_LENGTH,
  ADMIN_PASSWORD_MIN_LENGTH,
} from '@pss/shared';
import { z } from 'zod';

/** The length the rule counts: characters, not UTF-16 units (an emoji is one). */
export function passwordLength(password: string): number {
  return [...password].length;
}

/**
 * A password as a request body carries it: a string of at most `ADMIN_PASSWORD_MAX_LENGTH`
 * UTF-16 code units (`value.length`, which is what the `maxlength` of a browser field counts;
 * docs/14-admin-auth.md, "Rules"). Zod's own `.max()` counts code points, so a password of 64
 * characters outside the basic plane and a letter (129 units) would pass it: the length is
 * checked here. The message never repeats the value. `minimum` is the shortest the field may
 * be (1 where the length of a new password is a rule of its own, `password_too_short`).
 */
export function passwordText(minimum = 0): z.ZodString {
  return z
    .string()
    .min(minimum)
    .refine((value) => value.length <= ADMIN_PASSWORD_MAX_LENGTH, {
      message: `must have at most ${ADMIN_PASSWORD_MAX_LENGTH} UTF-16 code units`,
    });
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
