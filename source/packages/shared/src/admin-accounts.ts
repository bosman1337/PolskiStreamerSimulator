import type { AdminRole } from './admin-auth.js';
import type { AdminAccountId, IsoDateTime } from './common.js';

/**
 * The accounts API of the admin panel (ADM-2, docs/22-admin-accounts.md): list the
 * accounts, create an admin with a first password, set a new first password, remove an
 * admin.
 *
 * Only the superadmin may call it (docs/10-admin-panel.md); another admin gets 403
 * `forbidden`. Every call needs the admin session of docs/14-admin-auth.md. Bodies are JSON.
 * No answer ever holds a password or a hash of one.
 *
 * There is exactly one superadmin, made from the environment (docs/14-admin-auth.md). Every
 * account made here is an `admin`, no call changes a role, and a reset or a removal of the
 * superadmin's account is refused with 409 `conflict`.
 */

/**
 * The collection of accounts. An account is at `<path>/<id>` (DELETE), its new first
 * password at `<path>/<id>/reset-password` (POST).
 */
export const ADMIN_ACCOUNTS_PATH = '/api/admin/accounts';

/** An account as the superadmin sees it. */
export interface AdminAccount {
  id: AdminAccountId;
  /** In lower case. */
  login: string;
  /** `superadmin` for the one account made from the environment, `admin` for the others. */
  role: AdminRole;
  /**
   * True until the holder has replaced the first password (docs/14-admin-auth.md). A new
   * account and a reset set it.
   */
  mustChangePassword: boolean;
  /**
   * When the lock after five failed logins ends; null when the account is not locked at the
   * time of the answer. A reset lifts the lock.
   */
  lockedUntil: IsoDateTime | null;
  createdAt: IsoDateTime;
}

/** Answer of `GET`: every account, the superadmin first, then the admins by login. */
export interface AdminAccountList {
  items: AdminAccount[];
}

/**
 * Body of `POST`: a new admin. The login follows the rule of the superadmin's login:
 * 3 to 32 of a-z, 0-9, `.`, `_`, `-` after trimming (upper case is lowered), not one of
 * `ADMIN_RESERVED_LOGINS`. A broken rule is 400 `validation_failed` at `login`; a login an
 * account has already is 409 `conflict`.
 */
export interface CreateAdminAccountRequest {
  login: string;
  /**
   * The first password, typed by the superadmin: `ADMIN_PASSWORD_MIN_LENGTH` to
   * `ADMIN_PASSWORD_MAX_LENGTH` characters. Shorter is 422 `password_too_short`, longer is
   * 400 `validation_failed`. The holder must replace it at the first login.
   */
  password: string;
}

/**
 * Body of `POST <id>/reset-password`: a new first password for an admin who forgot theirs,
 * with the rules of `CreateAdminAccountRequest.password`. It also lifts a lock and ends
 * every session of the account.
 */
export interface ResetAdminPasswordRequest {
  password: string;
}
