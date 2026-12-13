# Polski Streamer Simulator

A free, satirical browser game about one year in the life of a Polish streamer.
Every week brings at least one stream situation based on something that really
happened on the Polish streaming scene. The player decides what to do, and the
outcome is settled as in tabletop RPGs: the choice, a d20 roll and the streamer's
equipment. The game is 18+ and has a streamer-friendly mode for playing it live.

The game, the admin panel and the API are being built; see the
[backlog](docs/11-backlog.md) for the plan.

## Architecture

One repository, one pnpm workspace rooted in `source/`, TypeScript everywhere:

| Part | Technology |
|------|------------|
| Game | React app (Vite) |
| Admin panel | React app (Vite) with MUI, separate from the game |
| API | NestJS |
| Database | PostgreSQL |

The game runs on the server (career state, situation drawing and dice rolls), so
the ranking cannot be forged from the browser. Full details are in
[docs/08-tech.md](docs/08-tech.md).

## Repository layout

| Folder | Holds |
|--------|-------|
| `source/` | All application code (pnpm workspace root) |
| `scripts/` | Helper scripts |
| `docker/` | Everything Docker |
| `.github/workflows/` | GitHub Actions workflows |
| `docs/` | Project documentation |

## Running locally

You need Docker with the Compose plugin and `git`. For work on the code (tests,
linting) you also need Node.js 22 and pnpm; see [`source/`](source/).

```bash
git clone https://github.com/bosman1337/PolskiStreamerSimulator.git
cd PolskiStreamerSimulator
./scripts/setup-local.sh
```

The script copies `.env.example` to `.env` (example values, ignored by Git),
then builds and starts PostgreSQL, applies the database migrations and starts
the API. It finishes by calling the health endpoint:

```bash
curl http://127.0.0.1:3000/api/health   # expect HTTP 200 with "database":"up"
```

| Service | Address | Notes |
|---------|---------|-------|
| API | `127.0.0.1:3000` | `GET /api/health` |
| PostgreSQL | `127.0.0.1:5432` | databases `pss` (development) and `pss_test` (tests) |

Ports are published on `127.0.0.1` only. Change them with `API_PORT` and
`POSTGRES_PORT` in `.env`.

- Stop the stack: `docker compose --env-file .env -f docker/compose.local.yml down`
- Start from an empty database: `./scripts/setup-local.sh --reset`. It deletes
  the database volume (all data in `pss` and `pss_test`) and asks you to type
  `yes` first; add `--yes` (or `-y`) to skip the question in scripts.
- Run the tests on your machine (stack must be running): `cd source && pnpm install && pnpm test`.
  The accessibility checks in a real browser are separate (no stack needed): see
  [`source/e2e/README.md`](source/e2e/README.md).
  The tests do not read `.env`. They use the `TEST_DATABASE_URL` environment
  variable if it is set and otherwise the default
  `postgresql://pss:pss@localhost:5432/pss_test`, which matches the local
  stack. It is a separate database whose name must end with `_test`, never the
  development one.
- If you change `POSTGRES_USER`, `POSTGRES_PASSWORD` or `POSTGRES_DB` in `.env`
  after the first start, run `./scripts/setup-local.sh --reset`: the databases
  are created only when the volume is empty, so `pss_test` would otherwise keep
  the old names and the default test URL would stop working.
- Check the API images the way CI does (after `docker build`, see the `docker (api)` job):
  `./scripts/smoke-api.sh <api-image> <migrate-image>` starts PostgreSQL, applies the
  migrations and expects `/api/health` to return `"status":"ok"` and `"database":"up"`.
- The game and admin images are built by CI but are not part of the local stack yet.

## How changes reach the environments

The branching model and the merge rule below are in use now. The automated
pipeline described below is the **target process** and is **planned, not yet
built**: `.github/workflows/` and `docker/` are still empty.
Checks and the SonarQube quality gate arrive in sprint 1 (OPS-7 to OPS-9) and
deployment in sprint 2 (OPS-15 to OPS-18); see the [backlog](docs/11-backlog.md).
Until then, no pull request is checked or deployed automatically.

The project uses Git-flow, and CI/CD will run on GitHub Actions.

| Branch | Purpose |
|--------|---------|
| `main` | Production |
| `develop` | Integration; deployed to the dev environment |
| `feature/*` | Branch from `develop`, merge back into `develop` |
| `release/*` | Branch from `develop`, merge into `main` and back into `develop` |
| `hotfix/*` | Branch from `main`, merge into `main` and back into `develop` |

In use now:

- Every change goes through a pull request.
- Merge rule (owner's decision, 2026-12-07): an agent may merge a pull request into
  `develop`, but only one that an independent reviewer has approved. **The owner
  merges everything into `main` and every `release/*` branch.**
- A Husky pre-commit hook runs `eslint --fix` and `prettier --write` on the staged
  files (lint-staged) and then the fast unit tests, which run as a whole suite
  rather than on the staged files only. A failure stops the commit.

Planned (target process):

- A pull request into `develop` will deploy the dev environment and a pull request
  into `main` will deploy production, in both cases when it is **merged**, not when
  it is opened.
- Every pull request will have to pass lint, type check, unit tests, API tests, the
  coverage threshold (at least 80% line coverage per app) and the build of all
  three apps, plus the SonarQube quality gate. A failed check will block the merge.
- Merging into `develop` will also require green checks, once they exist (OPS-7).
- Every merge into `main` will be tagged with a version number.
- Deployment will build Docker images, push them to GitHub Container Registry, then
  restart the matching Docker Compose stack (`dev` or `prod`) on the VPS over SSH.
  Database migrations will run before the new API starts. If the new API does not
  become healthy, the workflow will fail and the previous images will keep running.
  Rollback will mean re-running the deployment with the previous version tag.

## Documentation

Start with [docs/README.md](docs/README.md): it maps the ten design documents and
the backlog.

## License

[MIT](LICENSE)
