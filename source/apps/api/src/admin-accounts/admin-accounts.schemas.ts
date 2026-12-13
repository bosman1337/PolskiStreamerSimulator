import {
  ADMIN_PASSWORD_MAX_LENGTH,
  type CreateAdminAccountRequest,
  type ResetAdminPasswordRequest,
} from '@pss/shared';
import { z } from 'zod';
import { loginProblem, normalizeLogin } from '../admin/admin-login.js';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';

// The bodies of docs/22-admin-accounts.md. The length of a password below the minimum is a rule
// with a code of its own (422 password_too_short), checked by the service after the body, so
// the maximum is the only bound here.

/** A login is not worth more than this; the real limit is the rule of `loginProblem`. */
const LOGIN_FIELD_MAX = 64;

const password = z.string().max(ADMIN_PASSWORD_MAX_LENGTH);

const createBody = z
  .object({
    login: z
      .string()
      .max(LOGIN_FIELD_MAX)
      .transform(normalizeLogin)
      .superRefine((login, context) => {
        // The message never repeats the login: it is what the superadmin typed, and is
        // returned to them only, but the rule is that no message repeats a request value.
        const problem = loginProblem(login);
        if (problem !== null)
          context.addIssue({ code: 'custom', message: problem });
      }),
    password,
  })
  .strict() satisfies z.ZodType<unknown, CreateAdminAccountRequest>;

const resetBody = z.object({ password }).strict() satisfies z.ZodType<
  unknown,
  ResetAdminPasswordRequest
>;

/** For `@Body(...)` of `POST /api/admin/accounts`: the login is normalized. */
export const createAccountPipe = new ZodValidationPipe(createBody);
/** For `@Body(...)` of `POST /api/admin/accounts/:id/reset-password`. */
export const resetPasswordPipe = new ZodValidationPipe(resetBody);
