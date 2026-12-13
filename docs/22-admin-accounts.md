# 22 — Admin accounts API (ADM-2)

Status: **contract for the panel**. The rules of accounts are decided in
[10-admin-panel.md](10-admin-panel.md) ("Accounts", "Functions"), the sign-in in
[14-admin-auth.md](14-admin-auth.md). The details below are the builder's call and are marked
so. The types are in `packages/shared/src/admin-accounts.ts`. **No migration** and no new error
code: the table `admins` of API-1 holds all of it.

The superadmin manages the admin accounts ("Admin accounts: create, remove, set first
password", superadmin only):

- the list of the accounts;
- a new admin account with a first password;
- a new first password for an admin who forgot theirs;
- the removal of an admin account.

Every call sits behind the guard of [14-admin-auth.md](14-admin-auth.md):
- 401 `unauthorized` without a session;
- 403 `password_change_required` while the first password is in place;
- 403 `forbidden` for an admin who is not the superadmin.

A call that changes something is refused with 403 `forbidden` for a foreign `Origin`, as
there. Every answer has `Cache-Control: no-store`, the refusals of the guard included.

## Calls

| Call | Success | Body of the answer |
|------|---------|--------------------|
| `GET /api/admin/accounts` | 200 | `AdminAccountList`: `{ items }`, every account, the superadmin first, then the admins by login |
| `POST /api/admin/accounts` | 201 | `AdminAccount`: the new admin |
| `POST /api/admin/accounts/:id/reset-password` | 200 | `AdminAccount` after the reset |
| `DELETE /api/admin/accounts/:id` | 204 | none |

- Bodies are JSON, at most 16 kB, with exactly the fields of the shared types. A field that is
  missing, of another type or unknown is a 400 `validation_failed`, as everywhere.
- `:id` is the `id` of an `AdminAccount`. An id that is not a UUID, or that no account has, is
  404 `not_found`, as in [16-admin-content.md](16-admin-content.md).
- The list is not paged: there are a few accounts.

`AdminAccount` is `{ id, login, role, mustChangePassword, lockedUntil, createdAt }`:
- `mustChangePassword`: the holder has not replaced the first password yet;
- `lockedUntil`: when the lock after five failed logins ends; `null` when the account is not
  locked at the time of the answer (a lock that has run out is `null` too);
- no answer holds a password, a hash of one or the count of failed logins.

## One superadmin

[10-admin-panel.md](10-admin-panel.md) decides that there is exactly one superadmin, made from
the environment at the first start ([14-admin-auth.md](14-admin-auth.md)). The database
allows at most one (the partial unique index `admins_one_superadmin`). So:

- every account made here is an `admin`, and no call sets or changes a role;
- no call of this API acts on the superadmin's account: a reset or a removal of it is 409
  `conflict`. The superadmin replaces their own password with `change-password`; a password the
  superadmin forgot is restored with `SUPERADMIN_RESET` ([12-operations.md](12-operations.md));
- this API can therefore never remove, demote or lock out the superadmin, which protects the
  last superadmin by construction. A second superadmin would be a change of `10` and a
  migration (the index), and is not part of this task.

## A new admin

`POST /api/admin/accounts` with `CreateAdminAccountRequest` `{ login, password }`.

The superadmin types the first password (`10`: "Who creates admin accounts and sets their
first password: the superadmin") and hands it to the new admin outside the panel. The API
never makes one up and never shows one.

Checks, in this order:

1. The body: a missing or unknown field, a value that is not a string, or a `password` longer
   than 128 UTF-16 code units (`14`, "Rules") is a 400 `validation_failed`.
2. The login, trimmed and in lower case: 3 to 32 of `a-z`, `0-9`, `.`, `_`, `-`, and not
   `system` (`loginProblem`, the rule of the superadmin's login in `14`). A problem is a 400
   `validation_failed` with the path `login`.
3. The password: fewer than 12 characters (code points) is a 422 `password_too_short`, as in
   `change-password`.
4. A login that an account has already, the superadmin's included, is a 409 `conflict`. The
   unique index on `login` decides, so two calls at once give one account and one 409.

What is saved: the login, an Argon2id hash of the password, the role `admin`,
`mustChangePassword` true, no failed logins and no lock. No session is made. The new admin
signs in with the first password, and the panel shows only the change screen until they set
their own password; it must differ from the first one (`14`). The answer is 201 with the
account.

## A new first password

`POST /api/admin/accounts/:id/reset-password` with `ResetAdminPasswordRequest` `{ password }`,
for an admin who forgot the password (`10`: "The superadmin sets a new first password for that
admin, who must change it at next login").

- Checks, in this order: 1 and 3 of a new admin, on `password`; then the account, which is
  404 `not_found` when there is none and 409 `conflict` when it is the superadmin's.
- In one transaction: the new hash, `mustChangePassword` true, no failed logins, no lock, and
  every session of the account deleted. The answer is 200 with the account.
- The reset therefore also lifts a lock before its 15 minutes have run out, and signs the admin
  out everywhere: the next call of an open panel of that admin answers 401.
- The new first password is not compared with the old one. The holder's change is (`14`).

## Removing an admin

`DELETE /api/admin/accounts/:id`. Without such an account: 404 `not_found`; a second DELETE of
the same account gets this too, because the account is gone. The superadmin's account: 409
`conflict`. Otherwise 204.

- The row of the account is deleted, and its sessions with it in the same statement (the
  foreign key of `admin_sessions` cascades). The next call of an open panel of that admin
  answers 401 `unauthorized`. A login with it answers 401 `invalid_credentials`, as any unknown
  login does.
- The history stays readable. Who changed content, removed a ranking entry or saved a settings
  version is kept as a login in text, not as a reference to the account: `updated_by_login`,
  `removed_by_login` and `created_by_login` ([20-career-journal.md](20-career-journal.md)).
- The login is free again. The superadmin may give it to the same person coming back, with a
  new first password, or to someone else. In the second case the history shows one login for
  both people; that is the superadmin's call.

There is no restore: `10` decides removal, and the owner kept it on 2026-12-13 over a
deactivation that could be undone. A removed admin who comes back gets a new account.

## Concurrency (builder's call)

No advisory lock. Every rule of this API is kept by the database or by the statement that
writes, so a lock would add nothing:

- one superadmin: the partial unique index, and no call writes a role;
- the superadmin's account is never touched: the reset and the removal write
  `WHERE id = $1 AND role = 'admin'`. When no row matches, a read after the write tells 404 from
  409;
- a taken login: the unique index (P2002 is the 409);
- each write touches one account, and no rule spans two accounts, so a read before the write
  cannot be overtaken.

The lock numbers stay as they are (7301 to 7306).

Two tabs of the superadmin need nothing more: the last reset wins, and each ends the sessions.

### Races with the account's own calls

A reset or a removal can meet a login or a password change of the same account. ADM-2 changes
two paths of ADM-1, so that neither undoes the reset or the removal:

1. **Login.** After the password is verified, the rest runs in one transaction. The
   transaction first locks the account's row on the hash it verified:
   `SELECT … FROM admins WHERE id = $1 AND password_hash = $2 FOR UPDATE`.
   - No row means the password was reset, or the account removed, after the login read it.
     The answer is 401 `invalid_credentials`, and it is not counted as a failed login.
   - Otherwise the failed count is cleared and the session is made, as today, in that
     transaction.
   - Without this, a login that read the old hash just before a reset would get a session
     after the reset ended the others. A login that meets a removal would fail on the foreign
     key of `admin_sessions` with a 500.
   - A reset or a removal that comes while the login holds the row waits for it, and then
     ends the new session too.
2. **Change of the own password.** The update in its transaction holds only on the hash it
   verified (`WHERE id = $1 AND password_hash = $2`). No row is a 401 `unauthorized`: the reset
   or the removal ended the caller's session. Without this, a change that verified the current
   password just before a reset would write its own password over the reset.
3. **The guard** needs no change. It reads the role and `mustChangePassword` of the account
   behind the session at every call, and a removed account has no session.

### The environment's superadmin and the admins

With admin accounts, `SUPERADMIN_LOGIN` can name a login an admin holds.

- A reset (`SUPERADMIN_RESET=true`) sets the superadmin's login from that variable (`14`).
  Today the update then fails on the unique login, the start only writes a warning, and every
  later login answers 500, because each one tries the reset again.
- From ADM-2 on, the API checks this first. When `SUPERADMIN_LOGIN` is the login of an admin
  account, neither the reset nor the creation of a missing superadmin is done:
  - in production the start stops, with a message that names the variable and never its value;
    the deploy fails its health check and the previous version keeps running;
  - elsewhere the API starts, writes that warning and leaves the superadmin as it is;
  - either way, logins do not fail because of it.
- Without a reset, while the superadmin exists, the start does nothing with `SUPERADMIN_LOGIN`,
  whatever login it names: there is nothing to check and no error.
- [12-operations.md](12-operations.md) says so next to the reset.

## What is written to the log

- Never a password, a hash or a body. The access log has one line per call with the fields
  `json-logger.ts` lists (method, route, status, duration, address, request id), as
  [08-tech.md](08-tech.md) allows ("no personal data in logs beyond IP addresses"). An error
  message never repeats a value from the request (`api-error.ts`).
- One `info` line per change, naming the action and the id of the account (not the login):
  created, password reset, removed. The superadmin is the only one who can make these changes,
  so the line is the trail of them; there is no table of them (see "Not in this task").

## Errors of these calls

| Case | Status | `error` |
|------|--------|---------|
| No session, or it has expired | 401 | `unauthorized` |
| The first password is still in place | 403 | `password_change_required` |
| An admin who is not the superadmin | 403 | `forbidden` |
| A foreign `Origin` on a call that changes something | 403 | `forbidden` |
| A body that is not valid, a password over 128 UTF-16 code units, a login that breaks the rules | 400 | `validation_failed`, with `details` |
| A password shorter than 12 characters | 422 | `password_too_short` |
| No account with that id | 404 | `not_found` |
| A login that is taken | 409 | `conflict` |
| A reset or a removal of the superadmin's account | 409 | `conflict` |

The panel tells the two 409s apart by the call: only `POST /api/admin/accounts` can meet a
taken login, and only the other two can meet the superadmin's account. The messages never
repeat a value from the request.

## For the panel (ADM-7)

- The screen "Administratorzy" (`/administratorzy`, superadmin only, a placeholder today)
  lists the accounts: the login, the role, "czeka na zmianę hasła" while `mustChangePassword`
  is true, "zablokowane do …" while `lockedUntil` is set, and the date of creation. The
  superadmin's own row has no actions.
- The forms of a new admin and of a reset take the password in a password field. The panel
  may offer to generate one in the browser (`crypto.getRandomValues`) and show it once, so
  the superadmin can copy it. It keeps the password nowhere: no storage, and the value is
  cleared when the dialog closes.
- Every password field counts as the API does (`14`, "Rules"): at least 12 code points
  (`[...value].length`), at most 128 UTF-16 code units (`value.length`, the `maxlength` of the
  field). The change form of ADM-1 counts the maximum in code points today, so it lets through
  a long password of emoji that the API refuses with 400; ADM-7 aligns it.
- A removal and a reset ask for confirmation, and say that the admin is signed out at once.
- A 404 on a reset or a removal means the account is gone: the panel reloads the list.

## Not in this task

- Roles: no promotion, no demotion, no second superadmin. `10` says exactly one; more would
  be a migration.
- Deactivation and restore: `10` decides removal, and the owner kept it on 2026-12-13.
  Keeping a removed account so that it can be restored would need a column, which is a
  migration.
- Renaming a login: remove the account and create a new one.
- A history of the account changes: the log line of each change is the trail. A table would
  be a migration.
- A list of an admin's sessions, or signing an admin out without a reset: a reset or a
  removal ends the sessions, and a new `SESSION_SECRET` ends everyone's (`12`).
- The panel screen: ADM-7.
