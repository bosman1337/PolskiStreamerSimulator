# 14 — Admin authentication (ADM-1)

Status: **contract for the panel** (the rules of accounts are decided in
[10-admin-panel.md](10-admin-panel.md); the details below are the builder's call and
are marked so). The types are in `packages/shared/src/admin-auth.ts`, the error codes in
`api-error.ts`.

The panel calls the API with the session cookie. It never sees a token.

## Calls

All under `/api/admin/auth`. Bodies are JSON, at most 16 kB. A call that changes
something is refused with 403 `forbidden` when its `Origin` header is not an allowed
origin (see "Cookie and CSRF").

| Call | Needs a session | Success | Body of the answer |
|------|-----------------|---------|--------------------|
| `POST /login` | no | 200, sets the cookie | `AdminSession` |
| `POST /logout` | no (idempotent) | 204, clears the cookie | none |
| `GET /me` | yes | 200 | `AdminSession` |
| `POST /change-password` | yes | 200, a new cookie | `AdminSession` |

`AdminSession` is `{ login, role, mustChangePassword }`. Use `GET /me` when the panel
opens, to know whether somebody is signed in and what to show.

### `POST /login`

Request: `AdminLoginRequest` `{ login, password }`. The login is not case sensitive and
surrounding spaces are ignored. A password is 1 to 128 UTF-16 code units long (see "Rules"; the
length rule is checked when a password is set, not when it is used).

| Case | Status | `error` |
|------|--------|---------|
| Signed in | 200 | |
| A field is missing, not a string or too long | 400 | `validation_failed` |
| Unknown login or wrong password (the answer is the same, the time is about the same) | 401 | `invalid_credentials` |
| The account is locked (see below). The password is not looked at | 429 | `account_locked`, with `Retry-After` in seconds |
| Too many login calls from one address (10 a minute) | 429 | `too_many_requests`, with `Retry-After` |

### `POST /change-password`

Request: `AdminChangePasswordRequest` `{ currentPassword, newPassword }`. Allowed also
while `mustChangePassword` is true; it is the only way out of that state.

| Case | Status | `error` |
|------|--------|---------|
| Changed. `mustChangePassword` is false in the answer | 200 | |
| No session, or it has expired | 401 | `unauthorized` |
| A field is missing, not a string or longer than 128 UTF-16 code units | 400 | `validation_failed` |
| `currentPassword` is wrong | 422 | `wrong_current_password` |
| `newPassword` has fewer than 12 characters | 422 | `password_too_short` |
| `newPassword` is the same as `currentPassword` | 422 | `password_not_new` |

A wrong current password does not count as a failed login and never locks the account:
the caller already has a session.

A change ends every other session of that admin and gives the caller a new one.

### The other calls

- `POST /logout` ends the session of the cookie and clears it. Without a session it
  still answers 204.
- `GET /me`: 401 `unauthorized` when there is no session or it has expired.

## What every other admin call answers

Every admin route added later (ADM-2 and up) sits behind the same guard:

| Case | Status | `error` |
|------|--------|---------|
| No cookie, an unknown or an expired session | 401 | `unauthorized` |
| The password is still the first one (`mustChangePassword`) | 403 | `password_change_required` |
| The route is for the superadmin and the caller is an admin | 403 | `forbidden` |

The panel treats 401 as "show the login" (on an open panel that means the session
expired; say so) and `password_change_required` as "show the change screen".

## Rules (decided in 10-admin-panel.md)

- Passwords are stored only as salted Argon2id hashes.
- At least 12 characters, counted in code points (an emoji is one); the new password must
  differ from the old one (the first password, when it is the first change).
- At most 128 UTF-16 code units: what `String.length` and the `maxlength` of a field count (an
  emoji is two). It bounds the input before the hash, and is not a rule a person meets. Every
  password that could be set fits the sign-in. Decided in the review of ADM-2 on 2026-12-13.
- Five failed logins in a row lock the account for 15 minutes. A correct login resets the
  count. When the lock has run out the count starts again from zero. Failed attempts on a
  login that does not exist are not counted (there is nothing to lock); the per-address
  limit above still applies.
- Every account, the superadmin included, must change the first password before
  anything else.

## Cookie and CSRF (builder's call)

- Name `pss_admin_session`, `HttpOnly`, `SameSite=Strict`, `Path=/api/admin`, `Secure`
  in production. No `Domain`, so it belongs to the host of the API.
- The value is a random 256-bit token. The database holds only an HMAC-SHA-256 of it
  (key `SESSION_SECRET`), so a copy of the database cannot be used to sign in, and a new
  `SESSION_SECRET` ends every session.
- A session ends after 12 hours from the login or after 2 hours without a call,
  whichever is first. The panel is not told in advance: the next call answers 401.
- **The panel must be served from the same origin as the API** (in production the proxy sends
  `/api` to the API on the panel's own host; in development the Vite dev server does the same, so the
  browser still sees one origin). The panel's client (`callApi`) therefore sends
  `credentials: 'same-origin'`, and a panel on another origin would not send the cookie. There is no
  `credentials: 'include'` option, on purpose: a cross-origin panel is not a supported setup.
- `ADMIN_ORIGIN` (CORS with credentials, `Retry-After` exposed) is for local development only, when the
  panel is opened from another origin than the API on purpose. Leave it unset in production.
- A call with another method than GET, HEAD or OPTIONS is refused (403 `forbidden`) when it carries an
  `Origin` header that is neither the API's own origin nor `ADMIN_ORIGIN`. **`GAME_ORIGIN` is not
  allowed here**: the game is same-site with the API, so `SameSite=Strict` does not keep a page of
  the game from sending the cookie, and the origin check is what stops it. (`GAME_ORIGIN` still
  counts for CORS in general.) The cookie has no `Domain`, so it goes only to the host the panel
  signed in on. A call without `Origin` (curl, a server) is judged by the cookie alone.

## The superadmin account

Created at the first start of the API when the table has none, from the environment:

| Variable | Meaning |
|----------|---------|
| `SUPERADMIN_LOGIN` | Login: 3 to 32 of `a-z`, `0-9`, `.`, `_`, `-` (upper case is lowered). Not `system`, and not the login of an admin account ([22-admin-accounts.md](22-admin-accounts.md)) |
| `SUPERADMIN_INITIAL_PASSWORD` | First password, at least 12 characters. `mustChangePassword` is true |
| `SUPERADMIN_RESET` | `true`: at this start restore the password of the existing superadmin from `SUPERADMIN_INITIAL_PASSWORD`, force a change, clear the lock, end all sessions and set the login from `SUPERADMIN_LOGIN`. Remove it after the start (see [12-operations.md](12-operations.md)) |
| `SESSION_SECRET` | At least 32 characters. Keys the hash of session tokens |

The initial password is read only to create the account or to reset it. Once the
superadmin has set a password of their own, the value in the environment is not
accepted any more, whatever it holds.

In production the API does not start when there is no superadmin and the first two
variables are missing or not valid; the deploy then fails its health check and the
previous version keeps running. Outside production it starts and writes a warning.

## For the next tasks

`apps/api/src/admin/` exports `AdminModule`, the decorators `@AdminRoute()`,
`@Roles('superadmin')` and `@CurrentAdmin()`, and `PasswordService` (Argon2id), `normalizeLogin` and
`loginProblem` (the login rules, for creating an admin). A module with admin routes imports
`AdminModule`; a controller that is not public takes `@AdminRoute()` and nothing else, and the
rules of the table above then apply to it.

The accounts of ADM-2 ([22-admin-accounts.md](22-admin-accounts.md)) change two paths of this
task: a login and a change of the own password hold only on the password hash they verified, so
that a reset or a removal of the account made meanwhile is not undone; and a `SUPERADMIN_LOGIN`
that an admin account holds is refused at the start.
