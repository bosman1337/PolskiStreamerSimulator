# @pss/api

NestJS API. Needs PostgreSQL and the `DATABASE_URL` environment variable; it
refuses to start without it.

## Configuration

The environment is read and checked once, at the start (`src/config/app-config.ts`). A
wrong or missing value stops the start with a list of **all** the problems, one per line,
and exit code 1. The messages name the variable and the rule, never the value (a connection
string holds a password).

| Variable                                          | Default                          | Meaning                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                    | none, **required**               | PostgreSQL connection URL.                                                                                                                                                                                                                                                                                                                                                 |
| `PORT`                                            | `3000`                           | Port to listen on (0 to 65535).                                                                                                                                                                                                                                                                                                                                            |
| `TRUST_PROXY`                                     | none (no proxy is trusted)       | Which connections may set the visitor's address in `X-Forwarded-For`; see docker/README.md. The rate limit counts that address.                                                                                                                                                                                                                                            |
| `GAME_ORIGIN`, `ADMIN_ORIGIN`                     | none                             | Origins (`https://host[:port]`, no path, no trailing slash) of pages that may call the API from a browser (CORS, with credentials). The game and the panel are served from the API's own host, where CORS is not needed, so in production leave them unset. Outside production, when neither is set, the Vite dev servers `http://localhost:5173` and `:5174` are allowed. |
| `RATE_LIMIT_MAX`                                  | `300`                            | Calls per visitor per window (1 to 100000).                                                                                                                                                                                                                                                                                                                                |
| `RATE_LIMIT_WINDOW_SECONDS`                       | `60`                             | Length of the window (1 to 3600).                                                                                                                                                                                                                                                                                                                                          |
| `SESSION_SECRET`                                  | none; **required in production** | Keys the hash of the admin session tokens; at least 32 characters. Outside production a missing one is replaced by a random one (sessions then end at a restart).                                                                                                                                                                                                          |
| `SUPERADMIN_LOGIN`, `SUPERADMIN_INITIAL_PASSWORD` | none                             | The superadmin of the panel, made at the first start; both or neither. The login is 3 to 32 of `a-z 0-9 . _ -`, not `system`; the password has at least 12 characters. In production the API does not start when there is no superadmin and these are missing.                                                                                                             |
| `SUPERADMIN_RESET`                                | `false`                          | `true` for one start: restores the password of the existing superadmin from the variables above and forces a change.                                                                                                                                                                                                                                                       |
| `NODE_ENV`                                        | none                             | `production` in the Docker images.                                                                                                                                                                                                                                                                                                                                         |

Docker Compose passes `DATABASE_URL`, `PORT`, `TRUST_PROXY`, `SESSION_SECRET` and the
`SUPERADMIN_*` variables; the other variables use their defaults there until the stack passes
them.

## Admin authentication (`src/admin/`)

The calls, the errors and the rules are in [docs/14-admin-auth.md](../../../docs/14-admin-auth.md),
the types in `@pss/shared` (`admin-auth.ts`). A module that has admin routes imports
`AdminModule` and puts `@AdminRoute()` on the controller or the route; `@Roles('superadmin')` limits
a route to the superadmin and `@CurrentAdmin()` gives the signed-in admin. The guard answers 401
without a valid session, 403 `password_change_required` while the first password is in place (unless
the route has `@AllowPasswordChangePending()`) and 403 `forbidden` for another role or another
origin on a call that changes something. The password hash is Argon2id; the session cookie is
http-only and `SameSite=Strict`, and the database holds only an HMAC of its token.

## Admin content (`src/admin-content/`)

The calls, the checks and the errors are in
[docs/16-admin-content.md](../../../docs/16-admin-content.md), the types and limits in `@pss/shared`
(`admin-content.ts`). `AdminContentModule` has the routes of the content that is not situations or
settings, all behind `@AdminRoute()` and with `Cache-Control: no-store` (a middleware, so the
refusals of the guard have it too): `/api/admin/nickname-phrases`, `/chat-messages`,
`/masked-words`, `/statuses` and `/sponsors`. What the module keeps:

- A text is trimmed and turned into NFC by the schema (`content-text.ts`), counted in code points,
  and its placeholders are checked with the rule the game fills them with (`castNamesUsed`): a text
  that is saved can always be filled. An error names the field, never the text.
- Writes of nickname phrases take one advisory lock (`pg_advisory_xact_lock`), because the checks read
  the whole list first: a duplicate that differs by case (the database knows only the exact text) and
  the rule that one beginning and one ending must stay. Without the lock two removals at once could
  take the last two.
- A masked word is turned into lower case (the CHECK of the table asks for it) and the unique index
  settles a duplicate; a phrase answers with the `maskedWords` it holds, computed with each read.
- Statuses and sponsors are hidden, never removed: `DELETE` sets `deleted_at` (a second one is 204),
  `POST …/restore` clears it. A name is unique among the items that are not hidden, whatever the
  case, checked under an advisory lock on `POST`, on `PUT` of an item that is not hidden and on
  `restore`. Their effects are checked by `effects.schemas.ts` (strict, whole numbers, none that
  moves nothing, a status takes the weekly kinds only); the schemas are meant to be shared with the
  situations (SIT-1).
- `grantStatus` of a sponsor is checked on a set (`effect-references.ts`): every `statusId` the stored
  sponsor did not name yet must be of a status that exists and is not hidden; an id it had already
  stays good, so saving unchanged or moving an effect creates no reference.
- Every list is sorted in the Polish alphabet (`Intl.Collator('pl')`), then by id.

## Admin settings (`src/admin-settings/`)

The calls, the checks and the errors are in
[docs/17-admin-settings.md](../../../docs/17-admin-settings.md), the types and limits in `@pss/shared`
(`admin-settings.ts`, and `SUBSCRIPTIONS_MAX`, `MONEY_MIN`, `MONEY_MAX` in `rules.ts`).
`AdminSettingsModule` has `/api/admin/settings/gameplay` (the current version, `POST` saves a new
one), `/gameplay/versions` and `/other`, for the superadmin only (`@Roles('superadmin')` on the
controller) and with `Cache-Control: no-store`, as the content API. What the module keeps:

- A version is never edited. A save runs in one transaction under its own advisory lock (7304): it
  reads the newest version, answers 200 with it when the settings are the same, 409 when
  `basedOnVersion` is behind, and otherwise inserts the next row with the superadmin's id and login.
  The game reads the newest row, so a career started before keeps the version it points to.
- `gameplay-settings.schemas.ts` checks the whole settings: strict at every level, whole numbers,
  the bounds of the docs, and the rules that join fields (the prices and modifiers of each level, the
  levels of the starting points, unique ids and names, the bankruptcy limit of RUL-2 rule 3 and the
  highest possible score of RUL-6, computed in `highest-score.ts`, against `int4`).
- `PUT other` takes the lock of the nickname phrase writes (7301) before it reads the stored values,
  so two saves run one after the other and the limits are checked as they end up. When a nickname
  limit changes, `nickname-limits.ts` checks it against the phrases (409). A phrase write checks the
  same from its side after the same lock (`nickname-phrases.service.ts`, 400 on `text`): at most the
  longest nickname minus two, and with `_` and the shortest phrase of the other kind at least the
  shortest one. Only a value that changes is written, with the login.

## Game API: the start of a career (`src/game/`)

The calls are in [docs/08-tech.md](../../../docs/08-tech.md), the types in `@pss/shared`
(`game-api.ts`). `GameModule` has the three calls that need no career token:

- `GET /api/config`: the newest version of the gameplay settings (career length, starting odklejka,
  the starting points) and the nickname limits and support link of the settings that are not
  versioned. `settingsVersion` is the id of the row in `settings_versions`.
- `GET /api/nickname`: a nickname from the phrase list within the limits, made with the rules module.
  With the header `x-streamer-mode: 1` it is never one that the mode would mask. A list that cannot
  make a nickname is 503 `service_unavailable`: the player can type one. Only a `ContentError` of the
  rules (an unknown placeholder, a name the cast lacks, a phrase list too small) is that 503, and the
  log gets a `warn` naming the content (`situation <id>: ...`, never the nickname of the player);
  any other error is a 500.
- `POST /api/careers`: checks the nickname (3-20 code points by default, no control or invisible
  characters), the gender and the starting point against the newest settings, stores the career with
  the starting point's money, equipment, subscriptions and the starting odklejka, tied to that settings
  version, and answers 201 with the career token only. The token is 256 random bits; the database holds
  its SHA-256 and nothing else. Limited to 20 a minute per address. The first step of week 1 is made
  with the career, in the same INSERT (see below), so an unfinished career always has a pending step.

Chance comes through the `RANDOM` token (`SecureRandom`, `crypto.randomInt(min, max + 1)`), so a test
gives it scripted draws (`test/game-app.ts` starts the whole app on a database with one).

### The pending step (`step-record.ts`, `week-steps.ts`, `step-view.ts`)

`careers.pending_step` holds the step the player has to take next, and after the end of the career its
summary. It is an envelope `{ step, madeBy }` that the API reads through a schema (a value that does not
fit is an error, never a guess).

- **What is stored.** The step as the player saw it, with the TEMPLATES of its texts and the names drawn for
  the placeholders (the cast), not the final texts: streamer-friendly mode is decided per request. A situation
  is stored whole (its choices and the outcomes of every tier), a sponsor offer with its terms, so editing
  or disabling content changes nothing about a step that is on screen. Locks, chances and the shop are worked
  out when the step is read, from the career's state. The type is internal to the API and only changes by
  gaining a field that has a default, because a stored step has to outlive deploys.
- **Making a step.** `openWeek` does the sponsor check (every week, the settings say which are sponsor
  weeks) and then `openSituation`; when no situation is eligible `settle` makes the weekly settlement, which
  can end the career (the summary). They only decide: `POST /api/careers` stores the new state and step in
  one INSERT, and CAR-4 will use the same functions to open the next week in one UPDATE.
- **Reading a step.** `renderCareer` turns the career and its step into the `CareerView`. With
  `x-streamer-mode: 1` every text of the view passes through the one masking context: step texts and
  descriptions with the rules of `fillText`, the nickname as a whole, names of statuses, sponsors and the
  starting point word by word. The score of a summary and its ranking state are worked out here, not stored.
- **Content** is read by `ContentService` in a fixed order (creation time, then id; phrases by text), so a
  drawn number always means the same situation, sponsor or phrase. Hidden and disabled content is never
  drawn.

### Showing the career and moving it on (`career-access.ts`, `career-viewer.ts`, `step-protocol.ts`, `career-moves.ts`, `career-call.ts`)

- `GET /api/careers/current`: the career of the token `Authorization: Bearer <token>` (the scheme name
  is not case sensitive, the token is) and the step it has to take next, as a `CareerView`. A header
  that is missing, malformed or names no career is 401 `unauthorized` with `WWW-Authenticate: Bearer`,
  one answer for all three. It uses the settings version the career started on, shows an ended career
  too (its pending step is the summary), is never cached (`Cache-Control: no-store`) and writes
  nothing. With `x-streamer-mode: 1` every text is masked. A career with no readable step is a 500: it
  can only be a career made before CAR-2 (CAR-7 deletes those). A text the view cannot fill (a held
  status whose stored names do not fill its description) is a
  `ContentError`: 503 `service_unavailable` and a `warn`, like the start of a career.
- `judgeCall(career, call, fits)` is the rule of every call that moves a career on (CAR-3, CAR-4): a call
  made from the current revision on a step it fits runs; a repeat of the call that made the current step
  (the same endpoint, the revision it was made from and the same values) gets the current state; anything
  else is 409 `conflict`. The call is kept with the step (`madeBy`), so no column is needed. Two purchases
  of one item are two calls: the second is made from the next revision.
- `moveCareer(tx, move)` stores the result: the new state, the step with the call that made it and
  `revision + 1`, in one update that applies only while the career is still at the revision the call was
  judged at; otherwise it throws `CareerMovedOn` (a 409) and stores nothing. It must be the FIRST write of
  the transaction that also writes the log and the statuses of the call: a racing call waits on the
  update and loses there, before it can reach the unique key of the log, and what was written is taken
  back with it.
- `runCareerCall({ call, fits, read, run })` is how an endpoint takes a call: read the career, judge it,
  run the work (rules in memory, then one transaction with `moveCareer` first), and when the work loses
  a race read the career once more and judge again. A double click is two requests at once; the one that
  lost is a repeat of the call that won, so it gets the current state (`ran: false`), not a 409. A
  different call that lost is 409. The endpoint builds its answer from the result.

### Taking a choice (`take-choice.service.ts`, `choice-turn.ts`, `choice-policy.ts`)

- `POST /api/careers/current/choice` with `{ revision, choiceId }` (strict: no other field) takes a
  choice of the pending situation and answers 200 with the `CareerView` after it, whose step is the
  `outcome`. `Cache-Control: no-store`, `x-streamer-mode` as for GET. Errors: 401 (the token, as for
  GET), 400 `validation_failed` (a body of the wrong shape, or a `choiceId` that is not a choice of the
  pending situation, with `details[0].path = "choiceId"`), 409 `conflict` (a revision or a step the call
  does not fit, or a different call that lost a race), 422 `unprocessable` (the choice is locked now:
  odklejka outside its range, a status the career lacks, a cost above the money; the `locks` of the
  situation step say which, and a free choice is never locked by money), 503 `service_unavailable` (a
  status the choice grants has a description that cannot be given its names; nothing is stored).
- `blockersOf` is the one rule for what stops a choice; the locks of the view and this call both use it.
- `takeChoice` is pure: pay the cost (whatever the result), roll the d20 for a choice with a roll
  (`rollCheck`, one draw, the first of the call), apply the effects of the outcome that came up
  (`applyOutcome`: bankruptcy or `endCareer` end the career), and for every status the outcome granted,
  in the order granted, draw the names its description needs that the step's cast lacks
  (`drawCast` with the cast of the step as `start`). The result is the new state, the stored outcome
  (`StoredOutcome`, texts as templates, status names raw) and the granted statuses with their casts.
- The write is one transaction: `moveCareer` first (new state, the outcome as the pending step, the
  call), then the `career_log` row (`step_number` = rows of the career + 1; `roll`,
  `threshold`, `result_tier` are NULL and `modifier` is 0 for a choice without a roll; `outcome` is the stored outcome;
  `choice_id` is NULL when an edit in the panel has deleted the choice since the situation was drawn),
  then the `career_statuses` rows (`acquired_week` = the week of the choice, `cast_names` = the cast).
- The outcome is stored before it is answered, so GET shows the same outcome and a repeat of the call
  (a double click included) gets it again without rolling or paying again.

### After the choice: the sponsor, `continue`, the shop and the next week (`career-turns.service.ts`)

Four calls, each with the body `{ revision, … }` (strict: no other field), each answering 200 with the
`CareerView` after it, `Cache-Control: no-store`, `x-streamer-mode` as for GET. They take their call
through `CareerCalls` (read, `runCareerCall`, `moveCareer` first), so a repeat gets the current state and
a different call that lost a race is 409. Errors common to all: 401 (the token), 400 `validation_failed`
(a body of the wrong shape), 409 `conflict` (a stale revision, or a step the call does not fit),
503 `service_unavailable` (a text of the content cannot be filled; nothing is stored).

| Call                                  | Acts on          | Body                   | What it does                                                                                                                                                                                                                                                                                       |
| ------------------------------------- | ---------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/careers/current/sponsor`   | `sponsorOffer`   | `{ revision, accept }` | `false` leaves nothing behind. `true` applies the terms (`acceptSponsor`): money may go below 0 and bankruptcy is checked right away; the statuses it grants keep their names. Next: the week's situation, or the summary when the terms ended the career (no outcome text, no settlement)         |
| `POST /api/careers/current/continue`  | `outcome`        | `{ revision }`         | After the outcome of the first situation of the week: the draw of the extra situation (`extraSituationChancePercent`), then that situation or the settlement. After the extra situation: the settlement. After an outcome that ended the career: the summary with the outcome text as `endingText` |
| `POST /api/careers/current/purchase`  | `betweenStreams` | `{ revision, item }`   | Buys the next level of one item at its price. The step stays (the shop is shown again), so the player may buy again; 422 `unprocessable` for an item at the maximum level or money that does not cover the price. Money never goes below 0 here                                                    |
| `POST /api/careers/current/next-week` | `betweenStreams` | `{ revision }`         | `week + 1`, then the week opens like the first one (`openWeek`: the sponsor check, then the situation)                                                                                                                                                                                             |

- The settlement (`settle` in `week-steps.ts`, RUL-3) ends the career as `bankruptcy` or, in the last week,
  `completed`; the step is then the summary with `lastSettlement`. The three endings are therefore: the
  outcome (or the terms of a sponsor) `endedByOutcome`, `bankruptcy` after an outcome, a sponsor or the
  settlement, and `completed`.
- `careers.ended_at` is written once, by the call that ends the career: `moveCareer` is given the value
  the row holds and keeps it on every later write (`continue` of an outcome that ended the career).
- The draws, in order: `continue`: the extra situation d100, then the situation and its names;
  `sponsor`: the names of the statuses its terms grant, then the situation; `next-week`: the sponsor
  check, the situation, its names.
- The rules are pure: `sponsor-turn.ts`, `leave-outcome.ts`, `shop.ts`, `next-week.ts`; the service
  only reads what they need (content, settings, the career log as the draw history) and stores what
  they return. The purchase and the sponsor answer are not logged in `career_log` (it holds situations).

### The ranking (`ranking.service.ts`, `ranking-submission.service.ts`, `ranking.controller.ts`)

Contract and decisions: `docs/18-ranking.md`. No migration.

| Call | Acts on | Body | What it does |
|------|---------|------|--------------|
| `POST /api/careers/current/ranking` | `summary` | `{ revision, nick }` | Puts the ended career into the table of its settings version, once |
| `GET /api/ranking?settingsVersion=n` | public | none | The table of a version (the newest without `n`), `no-store`; the career token is optional |

- The submission runs like the calls of CAR-3/4 (`CareerCalls.answer`, `moveCareer` first, then the `ranking_entries` row, revision + 1; a repeat gets the current view). The nick is NFC and checked as a career nickname (`nicknameProblem`): 400 at `nick`; a listed word is not refused, streamer mode masks it. A career already in is 409.
- The score is worked out from the career's state with its own settings version (`calculateScore`), the same as the summary shows; nothing of it comes from the request. `ended_at` is not touched.
- The place (`RankingService.position`) is counted when read: 1 + the entries not removed with a higher score, or the same score and an earlier `created_at`, or both the same and a smaller id. It may be past `rankingSize`; the entry is kept.
- `CareerViewer` reads the entry only for a `summary` step. The table reads the best `rankingSize` entries of one version that are not removed; a version has a table when it is the newest or has a live entry (else 404). A bad token is ignored, `ownEntryId` is the career's entry of this version when not removed.
- Tests: `ranking.db.test.ts` (through the whole app: submission, protocol and races, nick checks, streamer mode, places and ties, the table, archives, removed entries). A test that deletes `careers` first deletes `ranking_entries` (the key is `RESTRICT`).

### The chat (`rules/chat.ts`, `step-record.ts`, `step-view.ts`)

Contract and decisions: `docs/19-chat.md`. No route, no migration.

- A situation and an outcome carry up to `CHAT_LINES_PER_STEP` (3) lines. `drawChat` takes the messages of the pool (creation order, then id) that fit the odklejka (after the effects for an outcome) and the moment (situation: `any`; outcome: `any` plus the moment of its tier, a critical result also that of its kind), draws each once, and gives each a viewer name that is not on the step (the player, the cast, a granted status, an earlier viewer).
- The draws of the chat are the last of the call that makes the step (`openSituation` after the cast, `takeChoice` after the d20 and the names of the granted statuses), so the earlier draw sequences did not change.
- A step keeps its lines as text, `{ author, text }` (the message as a template), never an id: messages are removed for good. The field has a default (`[]`), so a step stored before it reads as having no chat. `step-view.ts` fills the nickname of the player into the text and masks both parts when the request asks for streamer mode.
- The chat is decoration, so a fault of its content (a drawn message with a placeholder other than the player's, a generator that finds no name) ends the chat of that step and is logged with `warn` (`onChatFault`), never a 503: the step is stored with the lines drawn before.
- Tests: `rules/chat.test.ts` (the rule, scripted draws), `week-steps.test.ts` and `choice-turn.test.ts` (where the draws stand), `step-view.test.ts`, `step-record.test.ts`, and `chat.db.test.ts` through the whole app.

## Foundations of every route

- **Error format.** Every error, from a controller, a guard, the body parser or an unexpected
  failure, is `{ statusCode, error, message, details?, requestId? }`. `error` is a machine-readable
  code (`not_found`, `validation_failed`, `too_many_requests`, `internal_error`, or one of its own
  from `ApiException`; the codes and the body type are in `@pss/shared`, `api-error.ts`, and a new code is listed there first). `message` is fixed text that never contains a value from the request;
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

### Data model

`prisma/schema.prisma` holds every table of the data model in `docs/08-tech.md`. The
migration `20261212010000_data_model` creates them and the rules Prisma cannot express
(CHECK constraints, two partial unique indexes: at most one superadmin, at most one outcome without
a tier per choice; the rest of the rules between choices, outcomes and the log are kept by the API); `20261212020000_seed_settings` adds settings version 1 and the settings that
are not versioned. `src/database/data-model.db.test.ts` proves each rule.

| Decision                                                                                                                                                                                                                                                                  | Why                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Settings, effects, the pending step and the logged outcome are JSONB (`settings_versions.settings`, `*.effects`, `careers.active_effects`, `careers.pending_step`, `career_log.outcome`, `career_statuses.cast_names`). Their shape is a type in `@pss/shared`; the database checks only object or list | The rules read each of them as a whole and never filter on a field. A new effect or setting needs no migration |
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

## Game rules (`src/rules/`)

The rules of docs/03-stats-and-dice.md, 04-events.md and 05-career.md as pure code: no framework, no database, no clock. Chance is always passed in as a `Random` (`{ int(min, max) }`), so a test fixes every roll with `scriptedRandom(...)` (`test/scripted-random.ts`); the server passes a cryptographically secure source. Numbers come from the gameplay settings of `@pss/shared`, never from constants, and a percentage of a whole number is always `percentOfRoundedDown` (+14% of 320 is +44, -5% of 330 is -17).

| Part                                                                     | Where                      |
| ------------------------------------------------------------------------ | -------------------------- |
| RUL-1 the check: tiers, success chance, check facts, a roll              | `check.ts`                 |
| RUL-2 effects: outcomes, sponsors, statuses, limits, bankruptcy          | `effects.ts`, `percent.ts` |
| RUL-3 the weekly settlement and the end checks                           | `settlement.ts`            |
| RUL-4 drawing a situation, the extra situation                           | `situation-draw.ts`        |
| RUL-5 the sponsor check                                                  | `sponsor-offer.ts`         |
| RUL-6 the score and the weeks survived                                   | `score.ts`                 |
| RUL-7 texts: placeholders, nickname generator, streamer-friendly masking | `texts/`                   |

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
anything is migrated. A test that commits rows the other DB tests must not see (the admin
authentication: the one-superadmin index would collide with the data-model tests, which insert a
superadmin in a transaction) creates a database of its own with `test/isolated-database.ts`, named
`pss_<random>_test`, and drops it afterwards; the user of `TEST_DATABASE_URL` needs the right to
create databases. One way to get a database:

```
docker run -d --name pss-test-db -e POSTGRES_USER=pss -e POSTGRES_PASSWORD=pss \
  -e POSTGRES_DB=pss_test -p 5432:5432 postgres:17-alpine
```
