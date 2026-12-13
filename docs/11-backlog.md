# 11 — Backlog: epics, tasks and sprints

Status: **approved**

This document turns the approved documentation (`01`–`10`) into work: epics, the
tasks inside them, and the order in which they are done. It adds no game rules.
When a task and another document disagree, the other document wins.

## How to read it

| Item | Value | State |
|------|-------|-------|
| DevOps comes first | Deployment, GitHub Actions and SonarQube are finished before any game feature | Decided |
| Sprint length | Two weeks | Builder's assumption |
| Task size | S = up to half a day, M = about a day, L = two to three days, for one builder | Builder's estimate |
| Sprint load | 8–11 days of task sizes per sprint, leaving room for review and fixes | Builder's estimate |
| A task is done when | It is on `develop` with a green pipeline, its code has tests at the required coverage, and it works on the dev environment | Builder's call |
| A sprint is done when | Its goal sentence is true on the dev environment | Builder's call |

The sizes are guesses made before any code exists. They are corrected after
sprint 1, when the real pace is known.

Each sprint gets its own detailed implementation plan (files, interfaces, tests)
when it starts. This backlog is the map; those plans are the instructions.

## Epics

| Code | Epic | Result | Sprints |
|------|------|--------|---------|
| OPS | Delivery pipeline and environments | Every change is checked automatically and reaches dev or production by merging | 1, 2, 9 |
| API | API foundations and data | A NestJS API with the whole database schema and the default settings | 3 |
| RUL | Game rules module | Every rule of the game as tested code with no framework around it | 3 |
| ADM | Admin panel | Accounts, settings and the simple content editors | 4, 6 |
| SIT | Situation editor | The owner can write situations | 5 |
| CAR | Career API and ranking | A whole career can be played through the API | 6 |
| GAME | Game | The ten screens in three themes | 7, 8 |
| QA | Quality and accessibility | End-to-end test, accessibility and security checks | 8, 9 |
| CNT | Content and launch | Launch content, tuning, version 1.0.0 on production | 5–9 |

## Order and why

```
Sprint 1  Skeleton and pipeline          OPS
Sprint 2  Environments and deployment    OPS
Sprint 3  Data and rules                 API, RUL
Sprint 4  Admin: accounts and editors    ADM
Sprint 5  Admin: situation editor        SIT        → the owner starts writing content
Sprint 6  Career API and ranking         CAR, ADM
Sprint 7  Game: foundations, core loop   GAME
Sprint 8  Game: the rest of the career   GAME, QA
Sprint 9  Hardening and launch           QA, CNT, OPS
```

- The pipeline is built first, on three almost empty apps. From then on every
  feature arrives already checked and deployed.
- The admin panel is built before the game. Writing 100 situations is the longest
  job of the project and it is the owner's; the sooner the editor exists, the
  sooner it can start and run alongside the remaining sprints.
- The rules module comes before both, because the situation editor needs it (chance
  of success, average effect of a choice) as much as the game does.

Where the content is written (builder's call): in the production admin panel, from
the end of sprint 5. Production exists from sprint 2 and its game page shows a
"coming soon" notice until launch. This avoids moving content between databases;
bulk import is outside the first version. The dev database gets its content by
restoring a production backup (OPS-19).

## What the owner provides

| Needed for | What | When |
|------------|------|------|
| OPS-8 | A SonarQube Cloud organisation connected to the GitHub account | Sprint 1 |
| OPS-9 | A decision on when pull requests become mandatory for `main` and `develop` (today changes are pushed directly) | Sprint 1 |
| OPS-11 | The VPS: address, an account with administrator rights, the system installed on it | Sprint 2 |
| OPS-12 | A domain, or agreement to a temporary one until the final name is chosen | Sprint 2 |
| CNT-1 | The launch content | From sprint 5 |
| CNT-2 | Contact address, support link address, texts of the About and Privacy pages | Sprint 9 |

Also open: Git still points at the repository's old address; GitHub redirects it.
Updating the local address is a one-line change waiting for the owner's yes.

---

## Sprint 1 — Skeleton and pipeline

Goal: every push is checked automatically (lint, types, tests, coverage, SonarQube,
builds), the three apps build into Docker images, and the whole stack starts
locally with one command.

| ID | Task | Size | Needs |
|----|------|------|-------|
| OPS-1 | Workspace skeleton: `packages/shared`; `apps/api` (NestJS, `GET /api/health`); `apps/game` and `apps/admin` (Vite and React, one placeholder page each that shows the API's health and version). Every project has `build`, `typecheck` and `test` scripts; the workspace root runs them all | M | — |
| OPS-2 | Lint per app in the one ESLint file: React and the JSX accessibility plugin for the game and the panel, Node rules for the API; lint-staged covers the new folders | S | OPS-1 |
| OPS-3 | Tests and coverage: one Vitest project per app, line coverage measured per app, the run fails below 80%, coverage reports written in the format SonarQube reads | S | OPS-1 |
| OPS-4 | Database baseline: pick the ORM and migration tool (proposal: Prisma), first migration, a `migrate` command, the health check reports whether the database answers | M | OPS-1 |
| OPS-5 | Dockerfiles in `docker/`: `api` (multi-stage, runs as a non-root user), `game` and `admin` (build, then static files behind a small web server). Build context `source/`, no Git hooks installed during builds | M | OPS-1 |
| OPS-6 | Local Compose: `compose.local.yml` with the API and PostgreSQL, `.env.example`, a setup script in `scripts/`, and "how to run it locally" in the root README | S | OPS-4, OPS-5 |
| OPS-7 | `pull-request.yml`: lint, type check, unit tests, API tests against a PostgreSQL service, coverage threshold, build of the three apps and of their images. Dependency cache; a newer push cancels the older run | M | OPS-2, OPS-3, OPS-5 |
| OPS-8 | SonarQube Cloud: project for the repository, analysis run from the workflow with the coverage reports, quality gate requiring 80% coverage, result shown on the pull request | M | OPS-7 |
| OPS-9 | Repository settings: protection of `main` and `develop` (required checks, no force push), GitHub Environments `dev` and `production`, secret scanning with push protection, automatic dependency update proposals | S | OPS-7 |
| OPS-10 | Root README (what the project is, how to run it, how changes travel) and the MIT `LICENSE` file | S | — |

## Sprint 2 — Environments and deployment

Goal: a merge into `develop` is live on the dev address a few minutes later, a
merge into `main` is live on production, both over HTTPS, with migrations applied,
a rollback path and daily backups.

| ID | Task | Size | Needs |
|----|------|------|-------|
| OPS-11 | VPS preparation, written as `scripts/server-setup.sh`: a deployment user that logs in with a key only, Docker with the Compose plugin, firewall open on 22, 80 and 443, automatic security updates, one folder per environment | M | Owner: VPS |
| OPS-12 | Addresses: game, `admin.`, `dev.` and `admin.dev.` records pointing at the VPS; the names are configuration values | S | Owner: domain |
| OPS-13 | Reverse proxy in `docker/proxy/` (proposal: Caddy, for automatic certificates): game on the main address, panel on its subdomain, `/api` to the API, for both environments; HTTPS only, security headers, compression. One proxy serves both stacks, because only one process can own ports 80 and 443 | M | OPS-11, OPS-12 |
| OPS-14 | `compose.dev.yml` and `compose.prod.yml`: `game`, `admin`, `api`, `postgres`; images taken from the registry by tag, health checks, named volumes, one `.env` per stack, restart policy | M | OPS-5 |
| OPS-15 | Image publishing: the workflow builds the three images and pushes them to GitHub Container Registry, tagged with the commit and, on `main`, with the version | S | OPS-7 |
| OPS-16 | `deploy-dev.yml`, on a push to `develop`: checks, publish, connect over SSH, pull, migrate, restart, wait for `/api/health`. If the API does not become healthy the run fails and the previous version keeps running | M | OPS-13, OPS-14, OPS-15 |
| OPS-17 | `deploy-prod.yml`, on a push to `main`: the same against production, plus the version tag on the merge and a manual run that redeploys an earlier version (rollback) | M | OPS-16 |
| OPS-18 | Migrations during deployment: run once before the new API starts; a failed migration stops the deployment | S | OPS-4, OPS-16 |
| OPS-19 | Backups: `scripts/backup-db.sh` run daily by the system scheduler, dumps kept outside the container for 14 days; `scripts/restore-db.sh`; a restore tested once on dev, including "copy production data to dev" | M | OPS-14 |
| OPS-20 | Operations notes in `docs/12-operations.md`: deploy, roll back, restore, reset the superadmin password, replace a secret | S | OPS-16–19 |
| OPS-21 | Proof of the whole path: one visible change travels feature → `develop` → dev, then release → `main` → production, and both addresses are checked by hand | S | OPS-17 |

## Sprint 3 — Data and rules

Goal: the database holds every table and the default settings, and every rule of
the game exists as tested code that needs no server to run.

| ID | Task | Size | Needs |
|----|------|------|-------|
| API-1 | Schema, first full version: all tables of the data model in `08-tech.md`, with migrations. Seed: gameplay settings version 1 with the defaults from `03-stats-and-dice.md`, the three starting points, the other settings | L | OPS-4 |
| API-2 | API foundations: environment variables validated at start, one error format, request validation, rate limiting per IP address, logs to standard output without personal data, allowed origins for the game and the panel | M | OPS-1 |
| API-3 | Shared types in `packages/shared`: settings, the effects catalog, situation, choice, outcome, career state, pending step, request and response shapes | M | — |
| RUL-1 | The check: natural 1 and 20, roll + modifier against the threshold, four result tiers; the success chance as a percentage (also used by the editor) | S | API-3 |
| RUL-2 | Effects: every entry of the catalog, immediate and temporary, cut at the limits (equipment 1–5, odklejka 0–100, subscriptions 0 or more), percentage changes with a minimum, granting a status, ending the career | M | API-3 |
| RUL-3 | Weekly settlement in the decided order, the growth formula, expiry of temporary effects, bankruptcy check | M | RUL-2 |
| RUL-4 | Drawing a situation: eligibility, priority first, unused first, then the one used longest ago, status offers returning after 8 weeks, nothing eligible | M | API-3 |
| RUL-5 | Sponsor check: the right weeks, the chance, the odklejka range, none while one is active | S | API-3 |
| RUL-6 | Score: four weighted components, the starting point's multiplier, rounding down. The documented example (24 080) is a test | S | API-3 |
| RUL-7 | Texts: filling placeholders (the same nickname across one situation, gender forms), the nickname generator (never the player's own nickname for a side character), masking for streamer-friendly mode (whole words in text, anywhere inside nicknames, stems) | M | API-3 |
| RUL-8 | The balance simulation rebuilt on the real rules module, so the defaults can be re-checked whenever they change | S | RUL-1–6 |

Randomness is always passed into the rules module, so every test fixes its rolls.

## Sprint 4 — Admin: accounts and simple editors

Goal: the superadmin logs in on dev, is forced to set a new password, creates an
admin, changes a game setting and edits every content type except situations.

| ID | Task | Size | Needs |
|----|------|------|-------|
| ADM-1 | Authentication: superadmin created from the environment variables, reset switch, Argon2id hashes, server-side sessions in a secure cookie, lock after five failed logins for 15 minutes, nothing reachable before the forced password change, password rules | L | API-1, API-2 |
| ADM-2 | Admin accounts, superadmin only: create, remove, set a new first password | S | ADM-1 |
| ADM-3 | Content API: statuses, sponsors, nickname phrases, chat messages, masked words. Statuses and sponsors are always hidden instead of removed, because a career's pending step may grant or offer one that nothing else refers to yet (`08-tech.md`); a phrase containing a masked word raises a warning | M | ADM-1 |
| ADM-4 | Settings API: gameplay settings, where each change creates a new version with author and time; other settings; version history. A version is refused when its starting values lie outside the limits of RUL-2 rule 3, when its bankruptcy limit is at or below the lower limit of money or above a starting point's money, or when its highest possible score does not fit the database (RUL-6) | M | ADM-1 |
| ADM-5 | Panel shell with MUI, in Polish: login, forced password change, navigation that depends on the role, handling of an expired session, one pattern for loading and errors | M | ADM-1 |
| ADM-6 | List and form for each of the five content types, including the effects picker shared by sponsors, statuses and later outcomes | L | ADM-3, ADM-5 |
| ADM-7 | Game settings screen with the version history; admins screen | M | ADM-2, ADM-4, ADM-5 |
| ADM-8 | Placeholder reference page | S | ADM-5 |

## Sprint 5 — Admin: situation editor

Goal: the owner writes a complete situation in the production panel, sees what it
is worth to the player, and sees where the content has gaps.

| ID | Task | Size | Needs |
|----|------|------|-------|
| SIT-1 | Situations API: a situation with its choices and outcomes saved as one, the validation rules of `10-admin-panel.md`, duplicate, enable and disable, list filters, hiding instead of removing | L | ADM-3 |
| SIT-2 | Editor numbers from the rules module: chance at each equipment level, average effect on subscriptions and money at levels 1, 3 and 5; counts of eligible content across the odklejka scale | M | RUL-1, RUL-2, SIT-1 |
| SIT-3 | Situations list with filters and the coverage view | M | SIT-1, ADM-5 |
| SIT-4 | The editor page: situation fields, choices, outcomes, effects picker, threshold presets with their chances, the average-effect display, validation messages next to the fields | L | SIT-2, ADM-6 |
| SIT-5 | Placeholder palette and a text field that shows an inserted placeholder as one block: insertion by click and by drag, the two-field dialog for gender forms, full keyboard use. Used by every editor that accepts placeholders | L | ADM-8 |
| SIT-6 | Live preview: the situation with placeholders filled, its choices, facts and outcomes, as the player will read them | M | SIT-4, RUL-7 |
| SIT-7 | Dashboard: counts of each content type and coverage of the odklejka scale | S | SIT-2 |
| CNT-1 | Launch content (owner, continues until launch): at least 100 situations, about 40 beginnings and 40 endings of nicknames, about 100 chat messages, 2 statuses, about 10 sponsors, the masked-word list | — | Sprint 5 on production |

Note on SIT-6: the preview is exact in content from this sprint. It takes on the
game's look in sprint 8 (ADM-10), once the game's components exist.

## Sprint 6 — Career API and ranking

Goal: a whole career, from the start form to a ranking entry, can be played
through the API alone, and no call can be skipped, repeated or re-rolled.

| ID | Task | Size | Needs |
|----|------|------|-------|
| CAR-1 | Starting a career: `GET /api/config`, `GET /api/nickname`, `POST /api/careers`; nickname limits, the career token (only its hash is stored), the settings version the career is tied to | M | API-1, RUL-7 |
| CAR-2 | The pending step: sponsor offer, situation, outcome, optional extra situation, between streams, summary. `GET /api/careers/current`; the situation shown to the player is stored with the step; a call that does not match the step is rejected | L | CAR-1, RUL-4, RUL-5 |
| CAR-3 | Taking a choice: locked choices and affordability, the cost, the roll from a cryptographically secure source, the outcome stored before it is returned, the same answer for a repeated request, the career log | M | CAR-2, RUL-1, RUL-2 |
| CAR-4 | Sponsor answer; leaving the outcome with `continue`: the week's extra situation, or the settlement and the shop, or the summary; equipment purchase; next week; the three ways a career ends | M | CAR-2, RUL-3 |
| CAR-5 | Ranking: one optional entry per career, the top 100, the earlier entry first on equal scores, a table per settings version with the old ones kept as archives, `GET /api/ranking` | M | CAR-4, RUL-6 |
| CAR-6 | Chat and streamer-friendly mode: chat messages chosen by odklejka and moment with generated viewer names; masking applied to every returned text when the request asks for it | M | CAR-2, RUL-7 |
| CAR-7 | Housekeeping: careers without a ranking entry that no call changed for `abandonedCareerDays` (30), ended or not, are deleted by a scheduled job | S | CAR-1 |
| CAR-8 | API tests of the whole flow against a test database: a full career, step order, a request sent twice, two tabs on one career | M | CAR-1–6 |
| ADM-9 | Ranking moderation: entries with their components and career log, removal recorded with the admin's login and time; API and panel screen | M | CAR-5, ADM-5 |

## Sprint 7 — Game: foundations and the core loop

Goal: on a phone, a player passes the 18+ warning, creates a character and plays
situations with dice rolls, in any of the three themes.

| ID | Task | Size | Needs |
|----|------|------|-------|
| GAME-1 | App foundations: the screen follows the career's pending step, an API client that sends the career token and the streamer-friendly flag, loading, connection error with retry, preferences kept in the browser | M | CAR-2 |
| GAME-2 | Theme variables and the three themes taken from the mockups, the theme choice remembered, a test that checks every colour pair against the required contrast | M | — |
| GAME-3 | The component set, own components on unstyled accessible primitives: button, panel, stat, odklejka meter, equipment, choice card with result tiers, stream window, chat, text field, option card, switch, dialog, table. Each has a component test with an automated accessibility check in all three themes | L | GAME-2 |
| GAME-4 | Entry modal, main menu with "continue", settings | M | GAME-1, GAME-3 |
| GAME-5 | Character creation with the nickname generator | S | GAME-4, CAR-1 |
| GAME-6 | Situation screen: stats, temporary effects, choices with every fact and outcome, locked choices with the reason | M | GAME-3, CAR-3 |
| GAME-7 | Outcome screen: the d20 animation (skippable, replaced by a still result when reduced motion is requested), the calculation, stat changes, announcements for screen readers | M | GAME-6 |

## Sprint 8 — Game: the rest of the career

Goal: a whole career can be played in the browser on dev, from the entry modal to
the ranking, and an automated test does exactly that on every pull request.

| ID | Task | Size | Needs |
|----|------|------|-------|
| GAME-8 | Sponsor offer screen | S | GAME-3, CAR-4 |
| GAME-9 | Between streams: the weekly settlement and the equipment shop | M | GAME-3, CAR-4 |
| GAME-10 | Career summary: how it ended, the score line by line, the nick field, play again | M | GAME-3, CAR-5 |
| GAME-11 | Ranking screen: current table and archives, the player's own entry marked, the empty state | S | GAME-3, CAR-5 |
| GAME-12 | About and Privacy pages, the support link, page title, description, favicon and the link preview image | S | GAME-4 |
| GAME-13 | Theme decoration: the Win98 window with title and status bars, the sticker and viewer counters, the sponsor strip | S | GAME-3 |
| GAME-14 | Stale tabs and lost connections: a tab that is behind refreshes to the current step; a lost answer is fetched again without a new roll | S | GAME-1 |
| QA-1 | End-to-end test in a real browser: one short career from the entry modal to the ranking, with the accessibility check on every screen in every theme, run in the pull-request workflow | M | GAME-4–11 |
| ADM-10 | The editor's live preview drawn with the game's own components | M | GAME-6, SIT-6 |

This sprint is lighter on purpose: the first full playthroughs will produce fixes.

## Sprint 9 — Hardening and launch

Goal: version 1.0.0 is on production with the launch content, and every point of
the definition of done in `09-scope.md` is true.

| ID | Task | Size | Needs |
|----|------|------|-------|
| QA-2 | Manual accessibility pass: one career with the keyboard only, one with a screen reader, one at 200% text size; fixes | M | Sprint 8 |
| QA-3 | Browsers: the last two versions of Chrome, Firefox, Safari and Edge, Safari on iOS, Chrome on Android | S | Sprint 8 |
| QA-4 | Security review: rate limits, cookie settings, response headers, escaping of typed nicknames, no secret in the repository or in the images | M | Sprint 8 |
| QA-5 | Load check on the VPS: many careers played at once, to see that the server keeps up | S | Sprint 8 |
| CNT-2 | Owner: contact address, support link address, texts of the About and Privacy pages, the final domain | S | — |
| CNT-3 | Playtests on the real content and tuning of the default settings; the simulation is run again on the tuned values | M | CNT-1 |
| OPS-22 | Launch: restore tested on production data, the "coming soon" page replaced by the game, release branch, version 1.0.0 tagged and deployed, definition of done checked point by point | S | Everything above |

## Risks

| Risk | What limits it |
|------|----------------|
| The launch content is not ready when the code is | The editor ships in sprint 5 of 9, so writing has four sprints; the dashboard shows the gaps |
| The schema changes after content has been written on production | Every change is a migration that keeps the data; a backup is taken before each production deployment |
| The placeholder text field (SIT-5) is harder than estimated | Insertion by click alone already meets the accessibility rule; dragging can follow in a later sprint without blocking the owner |
| The estimates are wrong | They are corrected after sprint 1; the order of the sprints stays, their number may grow |
| The VPS or the domain is not available in sprint 2 | Sprint 3 does not depend on them and can start while sprint 2 waits |
