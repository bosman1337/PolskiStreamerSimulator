import type {
  AdminChangePasswordRequest,
  AdminLoginRequest,
} from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { passwordText } from './password-policy.js';

/** A login is not worth more than this; the real limit is checked when an account is made. */
const LOGIN_FIELD_MAX = 64;

const loginBody = z
  .object({
    login: z.string().min(1).max(LOGIN_FIELD_MAX),
    password: passwordText(1),
  })
  .strict() satisfies z.ZodType<AdminLoginRequest>;

// The length of the new password is a rule with a code of its own (password_too_short), so it
// is not a minimum here.
const passwordBody = z
  .object({
    currentPassword: passwordText(1),
    newPassword: passwordText(1),
  })
  .strict() satisfies z.ZodType<AdminChangePasswordRequest>;

/** For `@Body(...)` of `POST /api/admin/auth/login`. */
export const loginPipe = new ZodValidationPipe(loginBody);
/** For `@Body(...)` of `POST /api/admin/auth/change-password`. */
export const passwordPipe = new ZodValidationPipe(passwordBody);
