# Reverse proxy (Caddy)

One Caddy in front of both stacks (`docker/compose.dev.yml`, `docker/compose.prod.yml`). It is the
only thing that publishes ports (80, 443 and 443/udp for HTTP/3). Automatic HTTPS: certificates
are issued and renewed by Caddy (Let's Encrypt) and kept in the `caddy_data` volume.

| Host | Goes to |
|------|---------|
| `<domain>` | prod game `pss-prod-game:8080`; `/api/*` to `pss-prod-api:3000` |
| `admin.<domain>` | prod admin `pss-prod-admin:8080`; `/api/*` to `pss-prod-api:3000` |
| `dev.<domain>` | dev game `pss-dev-game:8080`; `/api/*` to `pss-dev-api:3000` |
| `admin.dev.<domain>` | dev admin `pss-dev-admin:8080`; `/api/*` to `pss-dev-api:3000` |
| `www.<domain>` | `301` to `https://<domain>` (same path and query) |

`/api` is passed unchanged: the API serves everything under that prefix. Upstreams are reached
only over the external network `pss-proxy`, by the aliases defined in the stack files. HTTP is
redirected to HTTPS (308) by Caddy's automatic HTTPS.

## Headers

Every site: HSTS (`max-age=31536000`, no `includeSubDomains`/`preload` on purpose, see below),
`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`X-Frame-Options: DENY`, `Permissions-Policy` (camera, microphone, geolocation, payment off),
a Content-Security-Policy, compression (zstd, gzip), no `Server` header. Admin and both dev
hosts also send `X-Robots-Tag: noindex, nofollow, noarchive`.

CSP is enforced: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self';
form-action 'self'; frame-ancestors 'none'`. It fits the current game and admin (same-origin
Vite builds, no inline scripts). Anything that loads from another origin (analytics, fonts, a CDN)
needs an explicit entry in `docker/proxy/Caddyfile` in the same change.

## Variables

| Variable | Meaning |
|----------|---------|
| `PSS_ACME_EMAIL` | Required. Contact for the certificate authority. |
| `PSS_DOMAIN` | Base domain, default `polskistreamersimulator.pl`. |
| `PSS_CADDY_GLOBAL` | Empty in production. `local_certs` for local tests (internal CA). |
| `PSS_HTTP_PORT`, `PSS_HTTPS_PORT` | Published ports, default 80 and 443. |

Template: `docker/proxy/proxy.env.example`.

## Use

```bash
docker network create pss-proxy                       # once, shared with both stacks
cd /srv/pss/proxy                                     # compose.yml, Caddyfile, .env
docker compose up -d
docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile   # after a Caddyfile change
```

Validate a change without starting anything:
`docker run --rm -e PSS_ACME_EMAIL=a@b.c -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2.11.9-alpine caddy validate --config /etc/caddy/Caddyfile`

## Before the first start on the VPS (owner decisions)

- DNS: `@`, `admin`, `dev`, `admin.dev` already point to the VPS. `www` still points to OVH
  hosting (213.186.33.5), so the `www` block gets no traffic and no certificate until that record
  is moved to the VPS. Moving it also moves the old site's `www` address: needs the owner's yes.
- Caddy asks for certificates for the five names on first start; ports 80 and 443 must be
  reachable (ufw already allows them). While `www` points elsewhere that one certificate fails
  and is retried in the background; the other four are not affected.
- HSTS has no `includeSubDomains` and no `preload` because `www` and the mail records are still
  on OVH. Revisit when everything is on the VPS.
- The stacks must be up for the proxy to route; with a stack down its hosts answer 502.

## Rollback

`docker compose down` in `/srv/pss/proxy` frees 80/443; the data volume stays (certificates are
kept). `docker compose down -v` also deletes certificates (they are re-issued on the next start,
mind Let's Encrypt rate limits). Nothing else changes: the stacks have no published ports.

## Local proof (what was run)

Both stacks from `compose.dev.yml` and `compose.prod.yml` (images from GHCR, migrations run)
plus this proxy with `PSS_DOMAIN=pss.test PSS_CADDY_GLOBAL=local_certs`, requests with
`curl --resolve`. Checked: routing of all four hosts (HTML title, SPA fallback, `/api/health`),
header set per host, noindex only on admin and dev, 308 http to https with path and query, `301`
for www, gzip, a stopped dev API gives 502 on `dev.` while prod stays 200, no stack publishes a
port, `caddy reload` works.

## First start: ACME staging, then production

Let's Encrypt production has strict rate limits. Start the first time against the staging
CA, check that all names get a (test) certificate, then switch. In `/srv/pss/proxy/.env`:

```
PSS_CADDY_GLOBAL=acme_ca https://acme-staging-v02.api.letsencrypt.org/directory
```

`docker compose up -d`, then `docker compose logs caddy | grep -i "certificate obtained"`
(browsers will not trust staging certificates; use `curl -k`). To switch: set
`PSS_CADDY_GLOBAL=` (empty), then `docker compose down && docker volume rm pss-proxy_caddy_data
&& docker compose up -d` so the staging certificates are not reused.
