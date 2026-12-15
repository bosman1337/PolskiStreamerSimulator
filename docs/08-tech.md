# 08 — Tech

Status: **approved**

Every rule in this document was either stated by the owner or proposed during
design and then approved by the owner.

## Basics

| Item | Value | State |
|------|-------|-------|
| Platform | A web page played in the browser, no installation | Decided |
| Devices | Phone and desktop; phone layout first | Decided |
| Server | Required: online ranking and an admin panel with accounts | Decided |
| Player accounts | None; only admin-panel accounts exist | Decided |
| Content storage | Situations, phrases, chat messages, statuses, sponsors, masked words and game settings live in the database and are edited through the admin panel, not in files | Decided |
| Superadmin bootstrap | First password read from an environment variable | Decided |
| Where the game runs | On the server: it holds the career state, draws situations and rolls dice. The browser only displays state and sends the player's choices. Otherwise any score sent to the ranking could be forged. The game therefore needs an internet connection | Decided |

## Architecture

Approaches considered:

| Approach | Trade-off | Outcome |
|----------|-----------|---------|
| A. One full-stack TypeScript app (Next.js + PostgreSQL) | Fewest moving parts, one deployment; game, panel and server coupled in one project | Not chosen |
| B. Separate frontends and a separate API | Cleaner separation, backend framework of the owner's choice; more projects and deployments to configure | **Chosen by the owner** |
| C. Hosted backend (Supabase) with a near-static site | Least server code; server-side dice and the required admin password flow fit it poorly | Not chosen |

Chosen stack (decided):

| Part | Technology |
|------|------------|
| Game | React app. Its components are written for this game and styled with the theme variables shown in the mockups; no MUI. A library of unstyled, accessible primitives is used for the hard parts (modal dialog, switch, radio group): Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-switch`, `@radix-ui/react-radio-group`), chosen because it is small, ships no styles and handles focus and keyboard use itself |
| Admin panel | React app, separate from the game. Built with MUI (Material UI) in its standard look; the panel's appearance does not need its own design |
| API | NestJS |
| Database | PostgreSQL |

Builder's calls (approved by the owner):

- TypeScript in all three apps.
- One repository with workspaces (layout below).
- Vite for both React apps.
- Game rules (dice, result tiers, effects, weekly settlement, situation drawing,
  score) are a pure module inside the API with no framework or database
  dependencies. Randomness is passed in, so tests can fix the rolls.
- ORM and migration tool: the builder's choice.

## Repository layout

The top-level folders were created by the owner (decided):

| Folder | Holds | State |
|--------|-------|-------|
| `source/` | All application code | Decided |
| `scripts/` | Helper scripts | Decided |
| `docker/` | Everything Docker | Decided |
| `.github/workflows/` | GitHub Actions workflows, in the folder GitHub requires | Decided |
| `docs/` | This documentation | Decided |

What goes inside (builder's reading of the owner's layout):

```
source/
  package.json            workspace root; all installs and builds run from here
  pnpm-workspace.yaml     the list of workspaces
  eslint.config.mjs       the one ESLint configuration
  .prettierrc.json        the one Prettier configuration
  .husky/pre-commit       the one pre-commit hook
  tooling/                tests of the repository tooling (the ESLint per-app blocks)
  apps/game/              React game
  apps/admin/             React admin panel
  apps/api/               NestJS API
  packages/shared/        types shared between the API and both frontends
scripts/                  database backup and restore, deployment helpers,
                          local setup
docker/
  game.Dockerfile         one Dockerfile per app; the build context is source/
  admin.Dockerfile
  api.Dockerfile
  compose.local.yml       local development (API + PostgreSQL)
  compose.dev.yml         dev environment on the VPS
  compose.prod.yml        production on the VPS
  proxy/                  reverse proxy configuration
.github/workflows/
  pull-request.yml        checks on every pull request
  deploy-dev.yml          on merge to develop
  deploy-prod.yml         on merge to main
docs/
```

File names inside the folders are the builder's call. Two consequences of keeping
the code in `source/` rather than at the repository root:

- The Git hooks live at the repository root while `package.json` lives in
  `source/`, so Husky is set up from `source/` to install its hooks one level up.
- Workflows and Dockerfiles use `source/` as their working directory and build
  context.

## Career state without accounts (decided)

- Starting a career creates it on the server and returns a long random career
  token. The browser keeps the token in local storage and sends it with every
  request.
- The server stores only a hash of the token.
- The main menu offers "continue" while the server keeps the career of the token the browser
  holds: an unfinished career goes on where it stopped, an ended one opens its summary, which can
  still be submitted to the ranking. One unfinished career per browser; starting a new one
  abandons the old.
- A career that no call changed for the days of the setting `abandonedCareerDays` (30 by default)
  and that has no ranking entry is abandoned, whether it ended or not (the owner's decision of
  2026-12-13: only its player could still use it). A sweep inside the API deletes it (CAR-7): the
  first run a minute after the start, then every hour, in batches of 500, under the advisory lock
  7306 (a second instance only skips). It deletes a career with its statuses, log and journal (the
  foreign keys cascade) and never one that has a ranking entry or one a call holds at that moment.
  Only a call that changes the career counts (`updated_at`); showing it does not. A player whose
  career was deleted gets the 401 of an unknown token; the game forgets the token and offers a new
  career, so a summary that was not submitted in time can no longer be submitted
  ([18-ranking.md](18-ranking.md)).
- A career records the version of the game settings it started with and plays on
  that version until it ends.

## Data model (outline; the builder may refine it)

| Table | Holds |
|-------|-------|
| `admins` | Login, password hash, role (superadmin or admin), must-change-password flag, lock state |
| `admin_sessions` | Active panel sessions |
| `settings_versions` | A full snapshot of gameplay settings per version, with who changed it and when |
| `other_settings` | Settings that are not versioned (see `10-admin-panel.md`) |
| `situations` | Text, enabled, odklejka range, week range, required status, priority, source note |
| `choices` | Belongs to a situation: label, situation type, threshold, cost, requirements, no-roll flag |
| `outcomes` | Belongs to a choice: result tier, text, list of effects |
| `statuses` | Name, description, permanent effects, the login of the admin who made the last change |
| `sponsors` | Name, description, odklejka range, effects |
| `nickname_phrases` | Phrase text, kind (beginning or ending) |
| `chat_messages` | Text, odklejka range, moment (any, success, failure, critical) |
| `masked_words` | Word, stem flag |
| `careers` | Token hash, nickname, gender, starting point, settings version, current week, current stats, active effects, held statuses, pending step, end reason, timestamps |
| `career_log` | One row per resolved step: week, situation, choice, roll, modifier, threshold, result tier. Also the source of "already used" situations |
| `career_events` | One row per sponsor answer and per equipment purchase of a career, for the moderator of the ranking ([20-career-journal.md](20-career-journal.md)) |
| `ranking_entries` | Nick, score and its components, starting point, final stats, end reason, weeks survived, settings version, career reference, timestamp |

## API (outline; the builder may refine it)

Game, public, identified by the career token:

| Call | Purpose |
|------|---------|
| `GET /api/config` | Starting points, career length and other values the UI needs; support link |
| `GET /api/nickname` | A generated nickname |
| `POST /api/careers` | Start a career: nickname, gender, starting point |
| `GET /api/careers/current` | Current state and the pending step (sponsor offer, situation, outcome, between streams, summary) |
| `POST /api/careers/current/sponsor` | Accept or decline the pending sponsor offer; then the rest of the week, or the summary when the accepted terms ended the career |
| `POST /api/careers/current/choice` | Take a choice; the server rolls and returns the outcome |
| `POST /api/careers/current/continue` | Leave the outcome: the week's extra situation, or the weekly settlement and the shop, or the summary when the outcome or the settlement ended the career |
| `POST /api/careers/current/purchase` | Buy the next level of one equipment item; the step stays, so the player may buy again |
| `POST /api/careers/current/next-week` | Close the week and move on |
| `POST /api/careers/current/ranking` | Submit the finished career with a nick (details in [18-ranking.md](18-ranking.md)) |
| `GET /api/ranking` | The ranking table, current or archived (details in [18-ranking.md](18-ranking.md)) |

The situation and the outcome of every call that returns a step also carry the lines of the stream chat (details in [19-chat.md](19-chat.md)).

The server accepts a call only if it matches the career's pending step, so steps
cannot be skipped, repeated or re-rolled.

- Every call that moves a career on carries the revision of the career state it was
  made from. A call made from an older state is rejected with 409 (`conflict`), and
  the game shows the current step again. A repeat of the last accepted call (a lost
  answer, a double click) is not run twice: it gets the current state.
- Every such call answers with the whole career state and its pending step.
- `POST /api/careers` answers with the career token only. The game keeps it and loads
  the career with `GET /api/careers/current`, the call it also uses to continue a
  career. The career is created together with its first step, so an unfinished career
  always has a pending step.
- The career token travels as `Authorization: Bearer <token>`, streamer-friendly mode
  as the header `x-streamer-mode: 1`.
- The request and response shapes, error codes included, are the types in
  `packages/shared` (`game-api.ts`, `api-error.ts`).

Admin, behind login: authentication (login, logout, change password; the calls and errors are in [14-admin-auth.md](14-admin-auth.md)), create, read,
update and delete for situations, statuses, sponsors, phrases, chat messages and
masked words (for all of them but the situations, the calls and the rules are in
[16-admin-content.md](16-admin-content.md)), ranking moderation, and for the superadmin
only: admin accounts and game settings (the calls and the rules of the settings are in
[17-admin-settings.md](17-admin-settings.md)).

## Failure and edge cases (decided)

| Case | Behaviour |
|------|-----------|
| Connection lost after a choice was sent | The outcome is stored on the server before it is returned. Asking again returns the same stored outcome; nothing is re-rolled and nothing is lost |
| The same request sent twice | Handled once; the second call returns the result of the first |
| Two tabs with the same career | Both show the same server state. A call from a tab that is behind is rejected and the tab is refreshed to the current step |
| API unreachable | The game shows a retry screen. No progress is lost, because the state lives on the server |
| A situation is edited or disabled while a player is looking at it | The situation shown to the player is stored with the career's pending step, so the outcome matches exactly what the player saw |
| A situation is disabled | It is no longer drawn; careers that already used it are unaffected |
| A situation, status or sponsor is deleted | It is hidden, never physically removed, even when nothing refers to it yet. Logs behind ranking entries stay readable, and a career's pending step that holds it still works: the next call writes the situation to the career log and grants the statuses its effects name (decided 2026-12-12, CAR-3) |

## Operations (decided)

| Item | Rule |
|------|------|
| Health check | `GET /api/health`, used by Docker Compose and by the deployment workflow |
| Failed deployment | If the new API does not become healthy, the workflow fails and the previous images keep running |
| Rollback | Re-running the deployment with the previous version tag |
| Logs | Written to standard output and collected by Docker; no personal data in logs beyond IP addresses |
| Backup restore | The restore procedure is written down and tested once before launch: [docker/backup/README.md](../docker/backup/README.md) |
| Error tracking and uptime monitoring | Not part of the first version; the owner may add an external uptime check |

## Browser support and link preview (decided)

- Supported: the last two versions of Chrome, Firefox, Safari and Edge, including
  Safari on iOS and Chrome on Android.
- The game page has a title, a description, a favicon and a social preview image, so
  a pasted link shows a proper card. The preview is the same for everyone.

## Security (decided)

| Item | Rule |
|------|------|
| Admin passwords | Stored only as Argon2id hashes |
| Admin sessions | Server-side sessions in an http-only, secure, same-site cookie |
| Login throttling | Five failed logins lock the account for 15 minutes |
| Admin panel address | Separate subdomain; not linked from the game |
| Game API abuse | Rate limiting per IP address on all public calls |
| Player-typed text (nicknames) | Length and character limits; always escaped on display |
| Dice | Rolled on the server with a cryptographically secure random source |
| Transport | HTTPS only |

## Streamer-friendly mode in the API (decided)

The browser sends the mode with every request. When it is on, the API masks every
listed word in all text it returns, so unmasked text never reaches a streamer's
browser. Details of masking are in `10-admin-panel.md`.

## Privacy (decided)

- The game collects no personal data: no accounts, no e-mail addresses, no
  analytics, no advertising.
- The browser's local storage holds only the career token and the player's
  preferences (18+ warning seen, streamer-friendly mode, chosen theme). These are
  needed for the game to work, so no cookie consent banner is required.
- The ranking stores the nick the player chose to type.
- The server keeps ordinary technical logs.
- A short privacy note page states the above. This is not legal advice.

## Testing (decided)

| Level | Covers |
|-------|--------|
| Unit tests | The game rules module: check procedure including natural 1 and 20, effects and their limits, weekly settlement order, situation drawing, score formula |
| API tests | Career flow against a test database, step-order enforcement, admin authentication including forced password change and lockout |
| End-to-end smoke test | One short career played through the browser from entry modal to ranking |
| Accessibility lint | The ESLint accessibility plugin for JSX runs on both React apps, in the pre-commit hook and in CI |
| Automated accessibility checks | Component tests run an automated WCAG 2.0 AA check (axe) on every screen, in each of the three themes; a violation fails the build. jsdom does not measure colour contrast, so the CI job `browser-a11y` opens the built game (menu, new career, settings, ranking, every career step, in each of the three themes) and the built panel in a real Chromium and runs axe for WCAG 2.1 A and AA, contrast included. The API is answered by fixtures there, so the job needs no database or secret (`source/e2e/README.md`) |
| Contrast of theme colours | The colour pairs of each theme are checked against the required contrast by a test; the browser job above checks the real rendering as well |
| Manual check before launch | One pass through a whole career with the keyboard only and one with a screen reader; automated tools find only part of the problems |

## Hosting and deployment

| Item | Value | State |
|------|-------|-------|
| Hosting | The owner's own VPS | Decided |
| Deployment | Docker Compose, the same setup as local development | Decided |
| Services | `game` (static files), `admin` (static files), `api`, `postgres`, and a reverse proxy in front | Decided |
| HTTPS | Terminated by the reverse proxy with automatically renewed certificates | Decided |
| Addresses | Game on the main domain, admin panel on a separate subdomain, API under `/api` | Decided |
| Secrets | Database password, superadmin first password and session secret come from an `.env` file on the server that is never committed | Decided |
| Backups | Daily database dump kept outside the database container; updates and backups are the owner's responsibility | Decided |
| Domain name | `polskistreamersimulator.pl`, registered by the owner; DNS is served by OVH. The name stays a configuration value | Decided |

Environment variables (the builder may adjust the names): `DATABASE_URL`, `SESSION_SECRET`,
`SUPERADMIN_LOGIN`, `SUPERADMIN_INITIAL_PASSWORD`, `SUPERADMIN_RESET`,
`GAME_ORIGIN`, `ADMIN_ORIGIN`. The support link address is a panel setting, not an
environment variable.

## Search and social tags

The game is one public page, so its tags are static, in `apps/game/index.html`, and `apps/game/public`
holds `robots.txt`, `sitemap.xml` and the preview image `og-image.png` (1200 × 630).

- Title, description, canonical address, Open Graph (`og:title`, `og:description`, `og:image`,
  `og:url`, `og:type`) and a Twitter card (`summary_large_image`). The texts are the ones the game
  already shows: the line of the main menu and the warning at entry.
- The addresses are absolute and on the production domain, `https://polskistreamersimulator.pl/`.
  The dev build carries the same tags, so its canonical address points to production. The dev
  host is kept out of search results by the reverse proxy (`X-Robots-Tag: noindex`), not by
  `robots.txt`: a crawler told not to fetch a page never sees that header. If the domain
  changes, change it in `index.html`, `robots.txt` and `sitemap.xml`; `src/seo.test.ts` checks
  that they agree.
- The preview image is a screenshot of the main menu of the game (Win98, the default theme).
  Replace the file when there is a better one; keep the size or change `og:image:width` and
  `og:image:height` with it.
- The admin panel is not in the sitemap and has no tags of its own: the proxy sends `noindex` for it.
- The "coming soon" page on `www` is on the OVH hosting and not part of this repository.

## Database migrations

How a deploy applies them is in [docker/README.md](../docker/README.md#deploy-and-migrations-scriptsdeploy-stacksh).
This section is the rule for writing them.

During a deploy the migration runs **first**, while the previous API version is still
running, and the new API starts only after it succeeded. So for a short time the old code
runs against the new schema, and when the new version has to be rolled back the old code
runs against it for good. Every migration must therefore be **backward compatible**: the
version before it must keep working. Large changes are split over several deploys
(expand, then contract):

| Change | How |
|--------|-----|
| Add a table or an index | One migration. Create an index on a large table with `CREATE INDEX CONCURRENTLY` in a migration file of its own (it cannot run inside a transaction). |
| Add a column | Nullable or with a default, never `NOT NULL` without a default. The old code does not write it. |
| Make a column required | Three steps: add it nullable (deploy 1), the new code writes it and a migration fills the old rows (deploy 2), then `SET NOT NULL` (deploy 3). |
| Rename a column or table | Never `RENAME`. Add the new one, write to both, copy the data, read from the new one, and drop the old one in a later deploy (contract). |
| Drop a column, table or constraint | Only when no running version reads or writes it: first deploy the code that stops using it, drop it in the next release. |
| Change a column type | Add a new column of the new type and move to it as for a rename. |
| Big data change | Batches in a script or a job, not one `UPDATE` that locks the table during the deploy. |

More rules:

- A migration that was **applied anywhere is never edited**; a fix is a new migration. A migration that **failed** was not applied: after `prisma migrate resolve --rolled-back` (see [docker/README.md](../docker/README.md#migration-failed-exit-code-3)) it may be corrected in place, and the corrected file is deployed under the same name.
- Migrations are SQL files made by `prisma migrate dev` and reviewed like code. A destructive statement (`DROP`, `TRUNCATE`, `DELETE` without a `WHERE`) needs a note in the pull request on why it is safe.
- **Every migration file is one transaction**: it starts with `BEGIN;` and ends with `COMMIT;`. Prisma does not add a transaction, so without these lines a failure in the middle leaves the earlier statements applied and the database half migrated (checked on PostgreSQL 17 with Prisma 7.10). There are two exceptions, both named in the guard test `source/tooling/migration-guard.test.ts`, which fails the build for any other file: the baseline migration (`SELECT 1;`, applied before the rule existed and never edited), and a file for `CREATE INDEX CONCURRENTLY`, which cannot run in a transaction. That file has no `BEGIN`, contains the line `-- pss:no-transaction` and nothing but the concurrent statements.
- A migration must finish quickly (seconds). It holds the deploy, and long locks make the running API wait.
- Rolling back means deploying the previous image tag again; the schema is not rolled back. That is why a migration must not break the previous version.
- A failed migration stops the deploy with the old version still running; the steps to continue are in [docker/README.md](../docker/README.md#migration-failed-exit-code-3).

## CI/CD

| Item | Value | State |
|------|-------|-------|
| Tool | GitHub Actions | Decided |
| Dev environment | A pull request into `develop` deploys the dev apps | Decided |
| Production | A pull request into `main` deploys production | Decided |
| When exactly the deployment runs | When the pull request is merged (a push to `develop` or `main`), not when it is opened | Decided |
| Branching model | Git-flow | Decided |
| Git-flow branches | `main` (production), `develop` (integration, dev environment), `feature/*` from `develop` and back into it, `release/*` from `develop` into `main` and back into `develop`, `hotfix/*` from `main` into `main` and back into `develop` | Decided |
| Versions | Every merge into `main` is tagged with a version number | Decided |
| Who merges | Decided by the owner on 2026-12-07: an agent may merge a pull request into `develop`, but only one that an independent reviewer has approved and, once the pull-request checks exist (OPS-7), only with green checks. The owner merges everything into `main` and every `release/*` branch | Decided |
| Checks on every pull request | Lint, type check, unit tests, API tests, coverage threshold, build of all three apps; a failed check blocks the merge | Decided |
| Pre-commit hook | Husky runs `lint --fix` and the tests before every commit; a failure stops the commit | Decided |
| Pre-commit scope | Lint and auto-fix run on the staged files only (lint-staged); the tests run are the fast unit tests. API and end-to-end tests run in CI, so a commit stays quick | Decided |
| Package manager | pnpm for every project, as one pnpm workspace rooted in `source/`. The version is pinned in `packageManager` | Decided |
| Number of hooks | One Husky for the whole repository. Git has a single hooks folder per repository, so separate hooks per project are not possible; the one hook covers all projects | Builder's call |
| ESLint and Prettier | One configuration of each, in `source/`, shared by all projects. Rules that apply to one app only (React for the game and the panel, Node for the API) go into a block of the same ESLint file limited to that app's folder. Formatting is identical everywhere | Builder's call |
| What the hook does, in order | `eslint --fix` then `prettier --write` on staged code files, `prettier --write` on staged JSON, CSS, HTML and YAML files, then the unit tests | Builder's call |
| Files outside `source/` | Not touched by the hook; documentation in `docs/` is not reformatted | Builder's call |
| Test runner | Vitest, run from the workspace root | Builder's call |
| TypeScript version | The 6.0 line, because the TypeScript plugin for ESLint does not support TypeScript 7 yet | Builder's call |
| Hooks in CI and Docker builds | Installing dependencies there sets `HUSKY=0`, so no Git hooks are installed | Builder's call |
| Test coverage | At least 80% of the code is covered by tests | Decided |
| How coverage is enforced | Measured as line coverage separately for the game, the admin panel, the API and `packages/shared`. The test run fails below 80%, in CI and in the SonarQube quality gate | Decided |
| Static analysis | SonarQube quality gate on pull requests | Decided |
| Where SonarQube runs | SonarQube Cloud, which is free for public repositories; no SonarQube server on the VPS | Decided |
| Repository | Public on GitHub, MIT licence | Decided |
| Consequence of a public repository | The game rules and score formula are readable by anyone. Fair ranking therefore rests on the server holding the state and rolling the dice, not on secrecy. No secret, password or content dump is ever committed | Decided |
| Delivery | The workflow builds Docker images, pushes them to GitHub Container Registry, then connects to the VPS over SSH and restarts the matching Compose stack | Decided |
| Environments on the VPS | Two separate Compose stacks, `dev` and `prod`, each with its own database and its own `.env`; dev lives on `dev.` subdomains | Decided |
| Database migrations | Applied automatically during deployment, before the new API starts | Decided |
| Deployment secrets | Stored as GitHub Environment secrets (`dev`, `production`) | Decided |
