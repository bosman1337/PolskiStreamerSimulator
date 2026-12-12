# Docker: images and Compose stacks

| File | Purpose |
|------|---------|
| `api.Dockerfile`, `game.Dockerfile`, `admin.Dockerfile` | Images (build context `source/`). `api.Dockerfile --target migrate` builds the migration image. |
| `compose.local.yml` | Local development stack (builds the images, ports on 127.0.0.1). See the root README. |
| `compose.dev.yml`, `compose.prod.yml` | The two stacks on the VPS: images from the registry by tag, no published ports. Deployed with `scripts/deploy-stack.sh`. |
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
| `TRUST_PROXY` | Optional. Which connections may set the address of the visitor in `X-Forwarded-For` (default `uniquelocal`, see below). |
| `SESSION_SECRET` | **Secret.** Keys the hash of the admin session tokens, at least 32 characters (`openssl rand -hex 32`). Compose refuses to start without it; the API refuses a shorter one. A new value ends every admin session. |
| `SUPERADMIN_LOGIN`, `SUPERADMIN_INITIAL_PASSWORD` | The superadmin of the admin panel, made at the first start when there is none ([14-admin-auth.md](../docs/14-admin-auth.md)). The password is **secret**, at least 12 characters, and the owner must replace it at the first login. Without both the API still starts when a superadmin exists; in production it does not start when there is none. May be removed from `.env` once the owner has set a password of their own. |
| `SUPERADMIN_RESET` | Optional. `true` for one start restores the superadmin password from `SUPERADMIN_INITIAL_PASSWORD` and forces a change ([12-operations.md](../docs/12-operations.md)). Remove it afterwards. |
| `POSTGRES_PASSWORD` | **Secret.** Embedded in `DATABASE_URL`, so use URL-safe characters only, for example `openssl rand -hex 24`. Compose refuses to start without it. |

`DATABASE_URL` is built by Compose from these variables; the API needs it and does not
start without it.

### The address of the visitor (`TRUST_PROXY`)

Behind Caddy every connection to the API comes from the proxy, so the API would see one
address for everybody (logs, the per-IP rate limiting of docs/08). Caddy puts the real address
in `X-Forwarded-For` (it replaces whatever the visitor sent), and the API believes that header
**only when the connection comes from a trusted address**; from any other address the header
is ignored. The variable `TRUST_PROXY` lists the trusted addresses:

| Value | Meaning |
|-------|---------|
| not set (the API itself) | Trust nobody. This is what the local stack (`compose.local.yml`, ports on 127.0.0.1) uses. |
| `uniquelocal` (default in `compose.dev.yml` and `compose.prod.yml`) | The private ranges `10/8`, `172.16/12`, `192.168/16` and `fc00::/7`: the addresses of Docker networks. |
| `loopback`, `linklocal` | The other names Express knows. |
| An address or a range, comma separated, for example `172.18.0.0/16` | Exactly those. |

`true`, a number of hops and `/0` are refused at start (the API stops with a message): they
would make the header trusted from anybody.

The trade-off: the API has no published port and is reachable only over the `pss-proxy` and
`backend` networks, so "private address" means "a container of this server", and Caddy is
the only one that sends `X-Forwarded-For` there. But the `pss-proxy` network is shared by
both stacks, so a compromised `game` or `admin` container could also claim another address
(only for the API logs and the rate limit, not for authentication). To trust Caddy alone, create
the network with a fixed subnet (`docker network create --subnet 172.30.0.0/24 pss-proxy`),
give Caddy a fixed address in it and set `TRUST_PROXY` to that address. That needs a change on
the server, so it is the owner's and DevOps' decision.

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
(Caddy, see [proxy/README.md](proxy/README.md)).

### Deploy and migrations (`scripts/deploy-stack.sh`)

`migrate` is in the Compose profile `migrate`, so `up` never starts it. The deploy runs
`scripts/deploy-stack.sh`, which does, in the stack directory:

```bash
scripts/deploy-stack.sh --dir /srv/pss/dev --tag <commit-sha>
# which is, in order:
docker compose pull
docker compose up -d --wait postgres
docker compose run --rm migrate      # prisma migrate deploy; must exit 0
docker compose up -d --wait          # only after the migration succeeded
```

`--dir` holds `compose.yml` and `.env` (default: the current directory); `--tag` sets
`PSS_TAG` for this run only (write it to `.env` too, so a later `docker compose up` runs the
same version); `--no-pull` is for images that are already on the host: nothing is pulled, and the `migrate` image is not pulled either (`run --pull never`; a missing image then fails the migration step with exit code 3). Without it `docker compose --profile migrate pull` fetches all images, the `migrate` image included.

| Exit code | Meaning |
|-----------|---------|
| 0 | Deployed. |
| 1 | Another failure: **preflight** (see below), pull failed, PostgreSQL not healthy. Nothing was restarted. |
| 2 | Wrong usage. |
| 3 | **The migration failed.** The deploy stopped before step 4: the running `api`, `game` and `admin` containers were not touched, so the previous version keeps answering. |
| 4 | The migration succeeded but the stack did not become healthy. The script prints the previous API image; roll back by deploying that tag again (see the rules below). |
| 75 | Another deploy of the same stack is running (`flock` on `.deploy.lock` in the stack directory). Run it again when the first one is done. |

**Preflight.** Before it touches anything the script checks that the compose and env files exist,
Docker answers, `PSS_IMAGE_PREFIX`, `PSS_TAG` (or `--tag`) and `POSTGRES_PASSWORD` are set and are not the
`replace-with-...` placeholders of the example file, that `POSTGRES_PASSWORD`, `POSTGRES_USER` and
`POSTGRES_DB` use only letters, digits and `. _ ~ -` (they are part of `DATABASE_URL`, so a `@`, `/`, `:` or
`#` would break it; the script prints the name of the variable, never the value), and that the
external network `pss-proxy` exists (`docker network create pss-proxy`, once). A problem is exit code 1 with a message,
not a confusing exit code 4 after the migration.

Two migrations never run at the same time: the script takes one lock per stack, and
`prisma migrate deploy` takes its own advisory lock in the database (a second run waits
and fails after a timeout instead of applying anything twice). The script never prints
the env file, `DATABASE_URL` or the password, and does not use `set -x`.

#### Migration failed (exit code 3)

The old version is still running, so there is no hurry. Read the error above the last
lines of the output. Prisma records the failed migration and refuses every later
`migrate deploy` (error P3009) until it is marked as rolled back. Prisma does **not** wrap
a migration file in a transaction: statements before the failing one stay applied, unless
the file itself is one transaction (`BEGIN; ... COMMIT;`, required by the
[migration rules](../docs/08-tech.md#database-migrations)).

1. Fix the problem in a **new** commit and publish the new images. The failed migration was
   never applied, so its file may be corrected in place (the corrected file keeps its name),
   or a corrective migration may be added; a migration that **was** applied is never edited.
2. In the stack directory, undo by hand what the failed file left behind. Nothing to do
   when the file was one transaction. Look at the statements before the failing one.
3. Mark the failed attempt as rolled back, once (the name is in the error message):
   `docker compose run --rm migrate pnpm exec prisma migrate resolve --rolled-back <migration_name>`
4. Deploy again with the new tag.

Without step 3 every deploy stops again at the migration with P3009.

### Hardening and health checks

`api`, `game` and `admin` drop all Linux capabilities and cannot gain new privileges; they
run as non-root users (the images define them). `restart: unless-stopped` everywhere.
Health checks: PostgreSQL `pg_isready`, API `GET /api/health` (defined in the image),
`game` and `admin` `wget` on port 8080.
