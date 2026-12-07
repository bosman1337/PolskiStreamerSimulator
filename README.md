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

<!-- Instructions are added by OPS-6 (local development with Docker Compose). -->

_To be added._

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
