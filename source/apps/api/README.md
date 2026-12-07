# @pss/api

NestJS API. Needs PostgreSQL and the `DATABASE_URL` environment variable; it
refuses to start without it.

## Database (Prisma)

| Command            | What it does                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| `pnpm migrate`     | Applies the committed migrations (`prisma migrate deploy`). What deployments run.                             |
| `pnpm migrate:dev` | Creates and applies a new migration after you changed `prisma/schema.prisma`.                                 |
| `pnpm generate`    | Generates the typed client into `src/generated/` (git-ignored). `build`, `typecheck` and `test` run it first. |

`GET /api/health` answers 200 `{ status: "ok", version, database: "up" }`, or
503 `{ status: "error", version, database: "down" }` when `SELECT 1` does not
succeed within 2 seconds.

## Tests

| Command          | Needs PostgreSQL             | Used by             |
| ---------------- | ---------------------------- | ------------------- |
| `pnpm test:unit` | no                           | the pre-commit hook |
| `pnpm test`      | yes, plus coverage threshold | CI                  |

Tests that need the database are the files named `*.db.test.ts`. They use
`TEST_DATABASE_URL` (default `postgresql://pss:pss@localhost:5432/pss_test`)
and **never your ordinary `DATABASE_URL`**: every test worker gets the test
database as its `DATABASE_URL`, whatever your shell has. The tests apply the
migrations to it first, and they refuse any database whose name does not end
with `_test` (so `pss_test` passes; `pss` and `pss_latest` do not), before
anything is migrated. One way to get a database:

```
docker run -d --name pss-test-db -e POSTGRES_USER=pss -e POSTGRES_PASSWORD=pss \
  -e POSTGRES_DB=pss_test -p 5432:5432 postgres:17-alpine
```
