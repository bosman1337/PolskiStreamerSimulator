import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  ADMIN_ACCOUNTS_PATH,
  ADMIN_CONTENT_PATHS,
  ADMIN_SETTINGS_PATHS,
  ADMIN_SITUATIONS_PATH,
} from './index.js';
import type {
  AdminAccount,
  AdminAccountId,
  AdminAccountList,
  AdminRole,
  CreateAdminAccountRequest,
  IsoDateTime,
  ResetAdminPasswordRequest,
} from './index.js';

describe('admin accounts contract', () => {
  it('has a collection of its own behind the admin routes, apart from the sign-in', () => {
    expect(ADMIN_ACCOUNTS_PATH).toBe('/api/admin/accounts');
    const others: string[] = [
      ...Object.values(ADMIN_CONTENT_PATHS),
      ...Object.values(ADMIN_SETTINGS_PATHS),
      ADMIN_SITUATIONS_PATH,
    ];
    expect(others).not.toContain(ADMIN_ACCOUNTS_PATH);
    expect(ADMIN_ACCOUNTS_PATH.startsWith('/api/admin/auth')).toBe(false);
  });

  it('shows an account without its password, its hash or its count of failed logins', () => {
    expectTypeOf<keyof AdminAccount>().toEqualTypeOf<
      | 'id'
      | 'login'
      | 'role'
      | 'mustChangePassword'
      | 'lockedUntil'
      | 'createdAt'
    >();
    expectTypeOf<AdminAccount['id']>().toEqualTypeOf<AdminAccountId>();
    expectTypeOf<AdminAccount['role']>().toEqualTypeOf<AdminRole>();
    expectTypeOf<AdminAccount['mustChangePassword']>().toEqualTypeOf<boolean>();
    expectTypeOf<
      AdminAccount['lockedUntil']
    >().toEqualTypeOf<IsoDateTime | null>();
    expectTypeOf<AdminAccountList['items']>().toEqualTypeOf<AdminAccount[]>();
  });

  it('creates an admin from a login and a first password, and resets with a password only', () => {
    expectTypeOf<keyof CreateAdminAccountRequest>().toEqualTypeOf<
      'login' | 'password'
    >();
    expectTypeOf<CreateAdminAccountRequest['login']>().toEqualTypeOf<string>();
    expectTypeOf<
      CreateAdminAccountRequest['password']
    >().toEqualTypeOf<string>();
    expectTypeOf<keyof ResetAdminPasswordRequest>().toEqualTypeOf<'password'>();
    expectTypeOf<
      ResetAdminPasswordRequest['password']
    >().toEqualTypeOf<string>();
  });
});
