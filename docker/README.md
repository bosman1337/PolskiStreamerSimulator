# Docker: images and Compose stacks

| File | Purpose |
|------|---------|
| `api.Dockerfile`, `game.Dockerfile`, `admin.Dockerfile` | Images (build context `source/`). `api.Dockerfile --target migrate` builds the migration image. |
| `compose.local.yml` | Local development stack (builds the images, ports on 127.0.0.1). See the root README. |
| `compose.dev.yml`, `compose.prod.yml` | The two stacks on the VPS: images from the registry by tag, no published ports. |
| `backup/` | Daily database backup and restore: schedule files and the guide (`backup/README.md`). The scripts are `scripts/backup-db.sh` and `scripts/restore-db.sh`. |
| `dev.env.example`, `prod.env.example` | The variables of a stack, with placeholders only (no secrets). |

## The `dev` and `prod` stacks

Two independent Compose projects (`pss-dev`, `pss-prod`), each with its own PostgreSQL
volume and its own `.env`. They live in `/srv/pss/dev` and `/srv/pss/prod`
(`compose.yml` and `.env` in each). Services: `postgres`, `api`, `game`, `admin`, plus the
one-shot `migrate`.

### Variables (`.env`, one per stack; the real file is never in Git)

| Variable | Meaning |
|----------|---------|
| `PSS_IMAGE_PREFIX` | Registry prefix. Images are `<prefix>-api`, `<prefix>-api-migrate`, `<prefix>-game`, `<prefix>-admin`. Example: `ghcr.io/bosman1337/pss`. |
| `PSS_TAG` | Image tag to run (the commit SHA published by CI). Set by the deploy. |
| `POSTGRES_USER`, `POSTGRES_DB` | Database user and name (default `pss`). |
| `POSTGRES_PASSWORD` | **Secret.** Embedded in `DATABASE_URL`, so use URL-safe characters only, for example `openssl rand -hex 24`. Compose refuses to start without it. |

`DATABASE_URL` is built by Compose from these variables; the API needs it and does not
start without it.

### Network and ports

- No service publishes a port. Nothing is reachable from outside except through the proxy.
- `backend` (internal) holds PostgreSQL and the API/migrate containers that talk to it.
  PostgreSQL has no other network.
- `proxy` is an **external** network named `pss-proxy`, shared by both stacks and by the one
  reverse proxy (Caddy, OPS-13). Create it once on the server: `docker network create pss-proxy`.
- Because both stacks use the same service names, each service has a per-stack alias on
  `pss-proxy`; the proxy must use these names:

| Stack | Names on `pss-proxy` (port) |
|-------|------------------------------|
| dev | `pss-dev-game` (8080), `pss-dev-admin` (8080), `pss-dev-api` (3000) |
| prod | `pss-prod-game` (8080), `pss-prod-admin` (8080), `pss-prod-api` (3000) |

The proxy sends `/api` to the API and everything else to `game` or `admin` by host name
(OPS-13).

### Deploy order and the migration hook (for OPS-18)

`migrate` is in the Compose profile `migrate`, so `up` never starts it. The deploy runs, in
the stack directory:

```bash
docker compose pull
docker compose up -d postgres
docker compose run --rm migrate     # must exit 0; a non-zero exit stops the deploy
docker compose up -d
```

`migrate` runs `prisma migrate deploy` from the `api-migrate` image against the stack's
database. The API is only restarted after it succeeded.

### Hardening and health checks

`api`, `game` and `admin` drop all Linux capabilities and cannot gain new privileges; they
run as non-root users (the images define them). `restart: unless-stopped` everywhere.
Health checks: PostgreSQL `pg_isready`, API `GET /api/health` (defined in the image),
`game` and `admin` `wget` on port 8080.
