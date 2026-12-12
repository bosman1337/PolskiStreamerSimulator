# @pss/api

NestJS API. Needs PostgreSQL and the `DATABASE_URL` environment variable; it
refuses to start without it.

## Configuration

The environment is read and checked once, at the start (`src/config/app-config.ts`). A
wrong or missing value stops the start with a list of **all** the problems, one per line,
and exit code 1. The messages name the variable and the rule, never the value (a connection
string holds a password).

| Variable                      | Default                    | Meaning                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | none, **required**         | PostgreSQL connection URL.                                                                                                                                                                                                                                                                                                                                                 |
| `PORT`                        | `3000`                     | Port to listen on (0 to 65535).                                                                                                                                                                                                                                                                                                                                            |
| `TRUST_PROXY`                 | none (no proxy is trusted) | Which connections may set the visitor's address in `X-Forwarded-For`; see docker/README.md. The rate limit counts that address.                                                                                                                                                                                                                                            |
| `GAME_ORIGIN`, `ADMIN_ORIGIN` | none                       | Origins (`https://host[:port]`, no path, no trailing slash) of pages that may call the API from a browser (CORS, with credentials). The game and the panel are served from the API's own host, where CORS is not needed, so in production leave them unset. Outside production, when neither is set, the Vite dev servers `http://localhost:5173` and `:5174` are allowed. |
| `RATE_LIMIT_MAX`              | `300`                      | Calls per visitor per window (1 to 100000).                                                                                                                                                                                                                                                                                                                                |
| `RATE_LIMIT_WINDOW_SECONDS`   | `60`                       | Length of the window (1 to 3600).                                                                                                                                                                                                                                                                                                                                          |
| `NODE_ENV`                    | none                       | `production` in the Docker images.                                                                                                                                                                                                                                                                                                                                         |

Docker Compose passes `DATABASE_URL`, `PORT` and `TRUST_PROXY` only; the other variables use
their defaults there until the stack passes them.

## Foundations of every route

- **Error format.** Every error, from a controller, a guard, the body parser or an unexpected
  failure, is `{ statusCode, error, message, details?, requestId? }`. `error` is a machine-readable
  code (`not_found`, `validation_failed`, `too_many_requests`, `internal_error`, or one of its own
  from `ApiException`). `message` is fixed text that never contains a value from the request;
  a 500 shows only `Something went wrong on the server.` and its stack goes to the log.
  `requestId` is also the `X-Request-Id` response header; the API makes it, it never takes one
  from the caller. `GET /api/health` keeps its own status body, also for 503.
- **Validation.** `@Body(new ZodValidationPipe(schema))` (also `@Query`, `@Param`) checks a request
  with a zod schema and passes the parsed value on. A failure is 400 `validation_failed` with
  `details: [{ path, message }]` and never repeats the rejected value. Use `.strict()` for a body so
  extra fields are refused. A JSON body is limited to 16 kB; the parser is strict (an object or an array).
- **Rate limit.** Per visitor, on every route except `GET /api/health` (`@SkipRateLimit()`). The
  visitor is `request.ip`, so it is right only when `TRUST_PROXY` lists the proxy; an IPv6 address
  counts as its /64. Over the limit: 429 `too_many_requests` with `Retry-After`; every answer has
  `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset`. `@RateLimit({ max, windowSeconds })`
  gives a route its own rule, counted apart (for the admin login). The counters live in memory
  of the one API process: a restart gives everybody a fresh window, and with several API
  processes every one of them would allow the full limit (move the counters to the database
  or to the proxy before scaling out).
- **Logs.** One JSON object per line on the standard output. One line per request: `method`,
  `route` (the pattern, for example `/api/careers/:id`, never the URL or its query), `status`,
  `durationMs`, `ip`, `requestId`. The API logs no bodies, headers, cookies or tokens, and a URL with
  credentials in any log text is cut to `scheme://***@`. The address of the visitor is the only
  personal datum in the log (docs/08-tech.md).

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
