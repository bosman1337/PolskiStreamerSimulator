# @pss/api

NestJS API. Needs PostgreSQL and the `DATABASE_URL` environment variable; it
refuses to start without it.

## Database (Prisma)

| Command            | What it does                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| `pnpm migrate`     | Applies the committed migrations (`prisma migrate deploy`). What deployments run.                             |
| `pnpm migrate:dev` | Creates and applies a new migration after you changed `prisma/schema.prisma`.                                 |
| `pnpm generate`    | Generates the typed client into `src/generated/` (git-ignored). `build`, `typecheck` and `test` run it first. |

### Data model

`prisma/schema.prisma` holds every table of the data model in `docs/08-tech.md`. The
migration `20261212010000_data_model` creates them and the rules Prisma cannot express
(CHECK constraints, two partial unique indexes: at most one superadmin, at most one outcome without
a tier per choice; the rest of the rules between choices, outcomes and the log are kept by the API); `20261212020000_seed_settings` adds settings version 1 and the settings that
are not versioned. `src/database/data-model.db.test.ts` proves each rule.

| Decision                                                                                                                                                                                                                                                                  | Why                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Settings, effects, the pending step and the logged outcome are JSONB (`settings_versions.settings`, `*.effects`, `careers.active_effects`, `careers.pending_step`, `career_log.outcome`). Their shape is a type in `@pss/shared`; the database checks only object or list | The rules read each of them as a whole and never filter on a field. A new effect or setting needs no migration |
| `settings_versions` rows are never edited; the newest id is the current version                                                                                                                                                                                           | A career and a ranking entry point at the version they were played on                                          |
| `career_statuses` is a table (the outline listed "held statuses" as a column of `careers`)                                                                                                                                                                                | A foreign key keeps a held status pointing at a real status                                                    |
| `careers.version` counts every change of the state; the Prisma field is `revision` (the API's name, `version` alone is mistaken for the settings version)                                                                                                                 | A call from a tab that is behind can be rejected                                                               |
| `careers.active_sponsor` (JSONB, `{ sponsorId, name, weeksLeft }` or null) holds the sponsor that pays now                                                                                                                                                                | It blocks new offers and cannot be told from `active_effects`: a sponsor can have one-off effects only         |
| The Prisma enums name four values in camelCase (`chatHandling`, `criticalFailure`, `criticalSuccess`, `endedByOutcome`) and map them with `@map`                                                                                                                          | The database keeps snake_case; the code sees the values of `@pss/shared` and no SQL differs                    |
| Situations, statuses and sponsors have `deleted_at` and are never physically removed while a log or an entry points at them (the foreign keys are `RESTRICT`)                                                                                                             | Docs: a deleted one is hidden so logs behind ranking entries stay readable                                     |
| `career_log.choice_id` is cleared (`SET NULL`) when a choice is deleted; the logged outcome keeps the text                                                                                                                                                                | Editing a situation may replace its choices                                                                    |
| Multipliers are whole percents (`140` is ×1.4)                                                                                                                                                                                                                            | No floating point in settings or in the ranking                                                                |
| Admin logins and masked words are lower case (CHECK)                                                                                                                                                                                                                      | "Admin" and "admin" are one login                                                                              |

Applying the migrations to a database that is at the previous schema (deploys do this) only
adds tables and rows; the previous API version does not read or write any of them.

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
