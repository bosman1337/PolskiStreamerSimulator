import {
  ADMIN_PASSWORD_MAX_LENGTH,
  type AdminChangePasswordRequest,
  type AdminLoginRequest,
} from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';

/** A login is not worth more than this; the real limit is checked when an account is made. */
const LOGIN_FIELD_MAX = 64;

const loginBody = z
  .object({
    login: z.string().min(1).max(LOGIN_FIELD_MAX),
    password: z.string().min(1).max(ADMIN_PASSWORD_MAX_LENGTH),
  })
  .strict() satisfies z.ZodType<AdminLoginRequest>;

// The length of the new password is a rule with a code of its own (password_too_short), so it
// is not a minimum here.
const passwordBody = z
  .object({
    currentPassword: z.string().min(1).max(ADMIN_PASSWORD_MAX_LENGTH),
    newPassword: z.string().min(1).max(ADMIN_PASSWORD_MAX_LENGTH),
  })
  .strict() satisfies z.ZodType<AdminChangePasswordRequest>;

/** For `@Body(...)` of `POST /api/admin/auth/login`. */
export const loginPipe = new ZodValidationPipe(loginBody);
/** For `@Body(...)` of `POST /api/admin/auth/change-password`. */
export const passwordPipe = new ZodValidationPipe(passwordBody);
