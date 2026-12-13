/**
 * Authentication of the admin panel (ADM-1, docs/14-admin-auth.md).
 *
 * The panel signs in with `POST /api/admin/auth/login`; the API answers with a
 * server-side session carried by an http-only cookie the panel never reads. Every
 * admin call after that is made with the cookie: a browser sends it by itself on the
 * same origin, and with `credentials: 'include'` across origins.
 *
 * Errors use the body of api-error.ts. The codes the panel has to tell apart are
 * listed in API_ERROR_CODES and in the table of docs/14-admin-auth.md.
 */

/** Superadmin does everything an admin does, and manages admins and the game settings. */
export const ADMIN_ROLES = ['superadmin', 'admin'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

/** The password rule of docs/10-admin-panel.md. Counted in characters (code points). */
export const ADMIN_PASSWORD_MIN_LENGTH = 12;
/**
 * A longer value is refused (`validation_failed`) before it reaches the hash. Counted in UTF-16
 * code units (`String.length`, as the `maxlength` of a field counts), unlike the minimum.
 */
export const ADMIN_PASSWORD_MAX_LENGTH = 128;

/** A login is 3 to 32 of a-z, 0-9, `.`, `_` and `-`; the API keeps it in lower case. */
export const ADMIN_LOGIN_MIN_LENGTH = 3;
export const ADMIN_LOGIN_MAX_LENGTH = 32;
/**
 * Not available as a login. The seed of the gameplay settings records its first version
 * under `system` (API-1), so no account may be called that.
 */
export const ADMIN_RESERVED_LOGINS = ['system'] as const;

/** Who is signed in. The answer of login, change-password and `GET /api/admin/auth/me`. */
export interface AdminSession {
  /** In lower case. */
  login: string;
  role: AdminRole;
  /**
   * True until the admin has replaced the first password. While it is true the API
   * answers every admin call except me, logout and change-password with 403
   * `password_change_required`, so the panel shows the change screen and nothing else.
   */
  mustChangePassword: boolean;
}

/** `POST /api/admin/auth/login`. The login is not case sensitive. */
export interface AdminLoginRequest {
  login: string;
  password: string;
}

/** `POST /api/admin/auth/change-password`. */
export interface AdminChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
