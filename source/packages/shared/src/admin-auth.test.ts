import { assertType, describe, expect, expectTypeOf, it } from 'vitest';
import {
  ADMIN_LOGIN_MAX_LENGTH,
  ADMIN_LOGIN_MIN_LENGTH,
  ADMIN_PASSWORD_MAX_LENGTH,
  ADMIN_PASSWORD_MIN_LENGTH,
  ADMIN_RESERVED_LOGINS,
  ADMIN_ROLES,
  API_ERROR_CODES,
} from './index.js';
import type { AdminRole, AdminSession } from './index.js';

describe('admin authentication contract', () => {
  it('has the two roles of docs/10-admin-panel.md', () => {
    expect(ADMIN_ROLES).toEqual(['superadmin', 'admin']);
    expectTypeOf<AdminSession['role']>().toEqualTypeOf<AdminRole>();
  });

  it('keeps the password rule of docs/10-admin-panel.md', () => {
    expect(ADMIN_PASSWORD_MIN_LENGTH).toBe(12);
    expect(ADMIN_PASSWORD_MAX_LENGTH).toBeGreaterThan(
      ADMIN_PASSWORD_MIN_LENGTH,
    );
  });

  it('has room for a login and keeps `system` for the settings seed', () => {
    expect(ADMIN_LOGIN_MIN_LENGTH).toBeLessThan(ADMIN_LOGIN_MAX_LENGTH);
    expect(ADMIN_RESERVED_LOGINS).toContain('system');
  });

  it('lists the error codes the panel has to tell apart', () => {
    for (const code of [
      'invalid_credentials',
      'account_locked',
      'password_change_required',
      'wrong_current_password',
      'password_too_short',
      'password_not_new',
    ] as const) {
      expect(API_ERROR_CODES).toContain(code);
    }
  });

  it('describes who is signed in', () => {
    assertType<AdminSession>({
      login: 'owner',
      role: 'superadmin',
      mustChangePassword: true,
    });
  });
});
