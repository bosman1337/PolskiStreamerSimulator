/**
 * The numbers of docs/14-admin-auth.md. One place, so the code and its tests read the same.
 */

/** Five failed logins in a row lock the account (docs/10-admin-panel.md). */
export const MAX_FAILED_LOGINS = 5;
/** ... for 15 minutes. */
export const LOCK_DURATION_MS = 15 * 60 * 1000;

/** A session ends this long after the login ... */
export const SESSION_ABSOLUTE_MS = 12 * 60 * 60 * 1000;
/** ... or this long after its last call, whichever is first. */
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000;
/** `last_seen_at` is written at most this often, so a busy panel does not write on every call. */
export const LAST_SEEN_STEP_MS = 60 * 1000;

/** The login route is limited per address, apart from the general limit. */
export const LOGIN_RATE_LIMIT = { max: 10, windowSeconds: 60 };
/** Guessing the current password through a stolen session is limited the same way. */
export const CHANGE_PASSWORD_RATE_LIMIT = { max: 10, windowSeconds: 60 };
