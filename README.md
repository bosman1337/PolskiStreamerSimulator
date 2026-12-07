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

The project uses Git-flow, and CI/CD runs on GitHub Actions.

| Branch | Purpose |
|--------|---------|
| `main` | Production |
| `develop` | Integration; deployed to the dev environment |
| `feature/*` | Branch from `develop`, merge back into `develop` |
| `release/*` | Branch from `develop`, merge into `main` and back into `develop` |
| `hotfix/*` | Branch from `main`, merge into `main` and back into `develop` |

- Every change goes through a pull request. A pull request into `develop` deploys
  the dev environment and a pull request into `main` deploys production, in both
  cases when it is **merged**, not when it is opened.
- **The owner merges pull requests.**
- Every pull request must pass lint, type check, unit tests, API tests, the
  coverage threshold (at least 80% line coverage per app) and the build of all
  three apps, plus the SonarQube quality gate. A failed check blocks the merge.
- Every merge into `main` is tagged with a version number.
- A Husky pre-commit hook runs lint and the fast unit tests on staged files before
  each commit.
- Deployment builds Docker images, pushes them to GitHub Container Registry, then
  restarts the matching Docker Compose stack (`dev` or `prod`) on the VPS over SSH.
  Database migrations run before the new API starts. If the new API does not become
  healthy, the workflow fails and the previous images keep running. Rollback means
  re-running the deployment with the previous version tag.

## Documentation

Start with [docs/README.md](docs/README.md): it maps the ten design documents and
the backlog.

## License

[MIT](LICENSE)
