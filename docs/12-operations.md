# Operations notes

Short runbook for the owner and the team: how the game is deployed, rolled back,
backed up and restored. No secret is written here: names of variables and files only.
Details of the scripts are in [docker/README.md](../docker/README.md) and
[docker/backup/README.md](../docker/backup/README.md).

## The server at a glance

| What | Where |
|------|-------|
| Server | One VPS (UTC). Accounts: an admin account with `sudo`, and `pss-deploy` (owns `/srv/pss`, in the `docker` group, used by CI and cron) |
| Stacks | `/srv/pss/dev`, `/srv/pss/prod` (Compose + `.env`, mode 600), `/srv/pss/proxy` (Caddy, shared by dev and prod) |
| Scripts | `/srv/pss/scripts` (copied from `scripts/` of the repository) |
| Dumps | `/srv/pss/backups/{dev,prod}` (14 days), log `prod.log` there (dev has no cron job yet) |
| Off-site config | `/srv/pss/offsite` (`<stack>.env`, `rclone.conf`: mode 600; `age-recipients.txt` holds public keys only: 644) |
| Addresses | `polskistreamersimulator.pl` and `admin.` (prod), `dev.` and `admin.dev.` (dev). `www` stays on the OVH hosting (owner decision): do not point it at the VPS without the owner |
| Images | `ghcr.io/bosman1337/pss-{api,api-migrate,game,admin}:<full commit SHA>` (on `main` also the version) |

Run commands on the server as `pss-deploy`: `sudo -u pss-deploy -H bash -c 'cd /srv/pss/prod && ...'`.

## Deploy

Everything normal goes through Git. Nobody edits files on the server by hand.

| Merge into | Workflow | Result |
|------------|----------|--------|
| `develop` | `publish-images`, then `deploy-dev` | dev updated, `/api/health` checked from outside |
| `main` | `publish-images`, then `deploy-prod` | database dump, production updated, health checked, tag `v<version>` created |

Each deploy runs `scripts/deploy-stack.sh`: pull, PostgreSQL, **migration first** (when it
fails, exit 3, nothing is restarted and the old version keeps answering), start, wait for
health checks.
The **workflows** also take a database dump before a production deploy and, after a success,
set `PSS_TAG` in the stack's `.env` to the deployed commit. The script itself does neither.

A release is a PR `develop` → `main` (the owner decides). Bump `version` in
`source/package.json` first: the tag `v<version>` is created on the deployed commit and an
existing tag on another commit only gives a warning.

### Releasing to production (checklist, as done for 0.2.0)

Only the owner approves a production deploy; nobody else clicks it.

1. **Before.** Every new variable the release needs is in `/srv/pss/prod/.env` (compare with
   `docker/prod.env.example`; no `replace-with` placeholder may be left). Read the list of
   migrations between the running tag and `develop`
   (`git diff --stat <running sha>..develop -- source/apps/api/prisma/migrations`): each one
   needs the owner's approval. Take a labelled dump:
   `backup-db.sh --stack prod --label prerelease`.
2. **Rehearse the restore** (optional, cheap): load that dump into a temporary database
   in the **dev** PostgreSQL container with `pg_restore --no-owner --exit-on-error`, check the
   `_prisma_migrations` rows, drop the database. The real dev database is not touched.
3. **Version.** A PR bumps `version` in the five `package.json` files (root, `api`, `game`,
   `admin`, `shared`); `/api/health` reports it. Then a PR `develop` → `main` (merge commit);
   merge it with `--match-head-commit <sha>` so nothing slips in between the check and the merge.
4. **Pipeline.** The push to `main` starts `publish-images` and `deploy-prod`. The job
   `deploy (production)` stays `waiting` until the owner approves the environment
   `production` (Actions → the run → *Review deployments*). It then waits for the images of
   the commit, takes the `predeploy` dump, deploys, checks the public health and the `tag`
   job creates `v<version>`.
5. **After.** `/api/health` answers `ok` with the new version, the three application
   containers run the new `PSS_TAG` and are healthy, `_prisma_migrations` lists the new
   migrations without `rolled_back_at`, the next nightly ping arrives. Query the database
   read-only (`BEGIN READ ONLY; ...; ROLLBACK;`).

Manual deploy of one stack (the same script the workflows call):

```bash
sudo -u pss-deploy -H bash -c 'cd /srv/pss/prod && /srv/pss/scripts/backup-db.sh --stack prod --label predeploy'
sudo -u pss-deploy -H bash -c 'cd /srv/pss/prod && ./deploy-stack.sh --dir . --tag <full sha>'
```

By hand, take the dump yourself (first command) and, after a success, write the new commit
into `PSS_TAG=` in `/srv/pss/prod/.env`, so a server restart starts the version that runs.

Exit codes: `0` done, `1` preflight/pull/PostgreSQL, `3` migration failed, `4` stack
unhealthy after the migration, `75` another deploy runs.

## Rollback

Look first: which commit runs now (`grep ^PSS_TAG /srv/pss/prod/.env`, never print the whole file).

1. **Application, automatic.** When the new version is unhealthy (exit 4) the workflow
   deploys the previous 40-character tag by itself and the run is red. The first deploy of
   a stack has no previous version: nothing to go back to.
2. **Application, manual (production).** GitHub → Actions → `deploy-prod` → *Run workflow*
   on branch `main`, field `sha` = the full SHA of an earlier commit of `main`. It takes a
   database dump first, then deploys that version and checks health. The tag is not
   created for a rollback.
3. **Application, by hand on the server**: `./deploy-stack.sh --dir . --tag <previous sha>`.
4. **A rollback never reverts the database.** A migration that already ran stays. If the
   old version cannot work on the new schema, restore the `predeploy` dump
   (see Restore), after stopping to think about the data written since.
5. **Everything off, production only.** Keeps the database volume (never `-v`):
   `docker compose -f /srv/pss/prod/compose.yml --env-file /srv/pss/prod/.env down`.
   Do **not** run `down` on `/srv/pss/proxy`: Caddy also serves dev. To take production
   out of the proxy, remove the production blocks from `/srv/pss/proxy/Caddyfile` and
   reload Caddy.
6. **Schedule.** Remove only the production line from the crontab of `pss-deploy`
   (`crontab -e`). `crontab -r` deletes every line of the crontab. Today there is only the production line.

## Backups

- **Daily, local.** `pss-deploy` crontab, 03:30 UTC (the server is UTC):
  `backup-nightly.sh --stack prod` → `backup-db.sh` (dump, 14 days) → `backup-offsite.sh`
  → ping to healthchecks.io. Before each production deploy another dump is taken
  (`pss-prod-predeploy-<time>.dump`).
- **Off-site, encrypted.** The dump is encrypted with `age` for the public keys in
  `age-recipients.txt` and written to a private Backblaze B2 bucket. The private `age` key
  lives only with the owner, never on the server or in the repository.
- **Where the last copy is.** On the server `/srv/pss/backups/prod/` (files mode 600, owner
  `pss-deploy`: list it with `sudo`). Names: `pss-prod-<UTC time>.dump` (nightly),
  `pss-prod-predeploy-<time>.dump` (before a deploy), `pss-prod-<label>-<time>.dump` (by hand
  with `--label`, e.g. `prerelease`) and `pss-prod-prerestore-<time>.dump` (kept 60 days).
  The night log is `/srv/pss/backups/prod.log`; a good night ends with `[offsite] done` and
  `[nightly] done`. Off-site the same dump is `prod/daily/pss-prod-<time>.dump.age`. A
  nightly dump grows with the data (44 KB before 0.2.0, 50 KB after).
- **Region.** The bucket is in `us-east-005` (US). The ADR said EU Central; the US region is
  a deliberate decision of the owner.
- **Layout and expiry** (lifecycle rules plus Object Lock, compliance mode, 30 days default
  retention): `dev/` 35 days, `prod/daily/` 35 days, `prod/monthly/` 400 days, hidden
  versions deleted after 1 day, unfinished uploads after 7 days.
- **Monitoring.** healthchecks.io checks `pss-prod-backup` (cron `30 3 * * *`, UTC, grace
  1 h) and `pss-dev-backup` (paused; a ping resumes it, so pause it again after a dev test).

### B2 keys

| Key | Rights | Where it lives |
|-----|--------|----------------|
| `pss-offsite-write` | write files, list buckets. No read, no delete | `/srv/pss/offsite/rclone.conf` on the server |
| `pss-offsite-read2` | read files, list files, list buckets | owner only; used for restore drills |

Both are restricted to the one bucket. The server can only **add** copies:
`backup-offsite.sh` uses `rclone copyto` and never `sync`, `move`, `delete`, `purge`. Never
widen the write key; the B2 console "Write Only" preset adds delete rights, so create keys
with the API (`b2_create_key` v2 with `bucketId`) and check the capabilities afterwards.
The console is unreliable for lifecycle and default retention: confirm them with
`b2_list_buckets` (`fileLockConfiguration.value.defaultRetention`), change with
`b2_update_bucket`. Both need a key with bucket-admin rights (the account owner's key);
the write and read keys cannot do it. Use that key only for the call and do not store it.

### Rotations

- **Replace a B2 key:** create the new key with the API, put it in
  `/srv/pss/offsite/rclone.conf` (mode 600), run one backup by hand
  (`backup-nightly.sh --stack dev`), delete the old key in B2.
- **B2 master key:** regenerating it invalidates **every** application key, the one on the
  server included. Plan it: regenerate, create the write and read keys again, update
  `rclone.conf`, test with a backup. Do not do it without the owner.
- **healthchecks.io ping URL:** the URL contains a secret and the UUID of a check cannot be
  changed. Create a **new check** (same schedule: `30 3 * * *` UTC, grace 1 h), then replace `PSS_HC_PING_URL` in `/srv/pss/offsite/prod.env` (and `dev.env`). Never paste
  the URL in a ticket, a chat or a command that gets logged. Test: run
  `backup-nightly.sh --stack prod` and look at the new check turning green, then delete the
  old check. A project ping key is a secret as well.
- **age key:** a new key pair means new backups are encrypted for the new public key (add it
  to `age-recipients.txt`); old backups still need the old private key. Keep both.

## Restore

On the server, as `pss-deploy` (full description: `docker/backup/README.md`):

```bash
scripts/restore-db.sh --stack prod --allow-prod --file /srv/pss/backups/prod/pss-prod-<time>.dump
```

Pick the newest dump that is still before the damage: the `predeploy` dump for a bad
release, the last nightly one otherwise. Data written after the dump is lost, so tell the
owner first. A production restore never runs without the owner's decision.

It validates the dump, asks for `yes`, takes a safety dump (`prerestore`, kept 60 days),
stops the API, recreates the database, loads the dump, starts the API and waits for
`/api/health`. If a step fails after the safety dump the API stays stopped and the message
names the safety dump.

Copy production data into dev: `scripts/restore-db.sh --copy-prod-to-dev` (dev must be on
the same schema or newer).

### Restore drill from the bucket (step by step)

A production dump holds real player data: it is never written to the disk of the owner's
machine. It is read, decrypted and streamed to the server in one pipe.

1. Get the read key (`pss-offsite-read2`) into a temporary rclone config and the private
   `age` identity (`key.txt`). Keep both out of the repository and of chats.
2. List: `rclone lsl <read-remote>:<bucket>/prod/daily/`. Pick a file.
3. Stream to the server:
   ```bash
   rclone cat <read-remote>:<bucket>/prod/daily/pss-prod-<time>.dump.age \
     | age --decrypt -i key.txt \
     | ssh pss-deploy@<vps> 'umask 077; cat > /srv/pss/backups/prod/offsite-check.dump'
   ```
4. Check on the server: `docker exec <pss-prod postgres container> pg_restore --list < offsite-check.dump | head`
   or restore into **dev**: `scripts/restore-db.sh --stack dev --file <that file>`.
   Restore into production only for a real recovery, with `--allow-prod`.
5. Delete `offsite-check.dump` (the name does not start with `pss-prod-`, so the daily
   cleanup will not remove it) and the temporary rclone config.
6. A drill is done when a dump from the bucket loaded without errors and `/api/health` of
   the target answered 200.

## Disk space

dev and prod share one disk (38 GB). Every deploy pulls three or four images (about 90 MB to
300 MB each); before this section existed nothing removed the old ones, 184 images filled
the disk to 99% and `deploy-dev` failed with `no space left on device`.

- `scripts/prune-images.sh` (installed in `/srv/pss/scripts/`) removes old `ghcr.io/bosman1337/pss-*`
  images. It always keeps: images of existing containers, the `PSS_TAG` of both stacks (at
  the start of a deploy this is the version that runs now, i.e. the rollback target) and
  the 3 newest tags of each image. It never touches volumes, backups, the build cache or
  dangling `<none>` images (they cannot be told from other applications on the disk).
  `--dry-run` lists what it would remove.
- It runs daily at 04:15 (cron of `pss-deploy`, log `/srv/pss/backups/prune.log`) and at
  the start of every deploy when less than 5 GB is free (`deploy-stack.sh`).
- `scripts/disk-check.sh` runs hourly at :07 (log `/srv/pss/backups/disk.log`) and pings the
  healthchecks.io check `pss-disk` (period 1 hour, grace 1 hour). At 80% or more it pings
  `/fail`, and healthchecks.io sends the alert mail; a missing ping is also an alert. The ping
  address is in `/srv/pss/offsite/disk.env` (600, secret, same format as `prod.env`).
- Install or update the scripts by hand (they are not uploaded by the deploy):
  `sudo install -o root -g pss-deploy -m 750 scripts/prune-images.sh /srv/pss/scripts/`
  (same for `disk-check.sh`).
- When the disk is full anyway: `sudo -u pss-deploy -H /srv/pss/scripts/prune-images.sh`, then
  `df -h /`, then rerun the failed workflow (a `deploy-dev` of an older commit is skipped
  when `develop` has moved on; push or wait for the newest one).

## Superadmin password and secrets

Secrets live only in `.env` files on the server (mode 600), never in Git, tickets or logs.

- **Reset the superadmin password** (decided in `docs/10-admin-panel.md`): set a new
  `SUPERADMIN_INITIAL_PASSWORD` in the production `.env`, set `SUPERADMIN_RESET=true`, start
  the API once (`./deploy-stack.sh --dir . --tag <current sha>`), log in with the new
  password (a change is forced), then remove `SUPERADMIN_RESET` from `.env` and deploy
  again. The compose files pass the variables to the API ([14-admin-auth.md](14-admin-auth.md)):
  `SUPERADMIN_LOGIN` and `SUPERADMIN_INITIAL_PASSWORD` must both be in `.env` for a reset, and the
  reset also sets the login from `SUPERADMIN_LOGIN`. Left set, it restores the password at every
  start, which the API warns about in the log. `SUPERADMIN_LOGIN` must not be the login of an
  admin account: then no reset is done, and in production the start stops, so the deploy fails
  and the previous version keeps running ([22-admin-accounts.md](22-admin-accounts.md)). Keep it
  the superadmin's current login, or pick one that no admin has.
- **After the first login** the owner has replaced the starting password. Then remove **both**
  `SUPERADMIN_LOGIN` and `SUPERADMIN_INITIAL_PASSWORD` from `/srv/pss/prod/.env` (copy the file
  first, delete the copy after the next green nightly backup). Removing only the password
  stops the API: the two must be set together or not at all. With the superadmin in the
  database and neither variable set, the API starts normally; the running container keeps the
  old environment until the next deploy. A starting password handed to the owner as a file
  is deleted from the owner's computer once it is changed.
- **Change the database password:** the password is embedded in the volume at creation, so
  changing `.env` alone breaks the API. Run `ALTER USER` in the database first, then edit
  `POSTGRES_PASSWORD` (URL-safe: `openssl rand -hex 24`), then deploy. Do it in a quiet
  moment and take a dump first.
- **Change the session secret** (`SESSION_SECRET`): edit `.env` (at least 32 characters,
  `openssl rand -hex 32`), deploy.
  All sessions end, everybody logs in again.
- **Rotate a deploy key:** generate a new ed25519 key on a trusted machine, put the public
  half (with the option `restrict`) in `~pss-deploy/.ssh/authorized_keys`, set the private
  half as the environment secret `SSH_PRIVATE_KEY` (`dev` or `production`; pipe it from the
  file, mind line endings: CRLF breaks the key), run one deploy, remove the old line, then
  overwrite the private file with zeros and delete it.
- A secret that appeared in a log, a chat or a ticket is rotated, not "hidden".

## CI/CD access

- **Environments** `dev` and `production` in GitHub hold the deploy credentials. Secrets:
  `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS` (the pinned host key; a changed host key stops the
  deploy on purpose). Variables: `SSH_HOST`, `SSH_USER`, `DEPLOY_PATH`, `DEV_BASE_URL` /
  `PROD_BASE_URL`. `production` runs only from `main`.
- **Separate keys** for dev and production, both with `restrict`, so a stolen dev key does
  not reach production.
- The workflows use no long-lived registry or repository token: `GITHUB_TOKEN` only, and
  only the `tag` job of `deploy-prod` may write to the repository.
- **Branch protection** (classic, `develop` and `main`, also for administrators): a PR is
  required, and the checks `lint-typecheck`, `test`, `build`, `docker (api)`,
  `docker (game)`, `docker (admin)`, `sonarqube` and `browser-a11y` must pass. A PR opened
  before a check was added has no result for it until a new commit is pushed. Add or remove a
  required check with `gh api -X POST|DELETE repos/<owner>/<repo>/branches/<branch>/protection/required_status_checks/contexts`
  and a JSON array body. `browser-a11y` retries the browser install three times, because the
  package mirror sometimes answers 403.
- Dev deploys itself after every merge into `develop` (`deploy-dev`). If it fails with
  `Permission denied (publickey)`, suspect the key secret (line endings) before the server.

## After the acceptance of production and backups (notes)

- `PSS_TAG` in `/srv/pss/prod/.env` must hold a **commit SHA**, not a name like `latest`:
  a server restart then starts exactly the version that was deployed. Check it after a
  manual change.
- Rolling back only the application is the normal case; the whole of production is
  taken down without touching the proxy or the volume (see Rollback, point 5).
- `www.polskistreamersimulator.pl` is still on the OVH hosting. Caddy keeps retrying a
  certificate for it and fails until DNS points to the VPS; those failures are harmless.
- Watch after a release: the first nightly ping of `pss-prod-backup`, free disk space in
  `/srv/pss/backups`, Caddy certificate renewals (automatic), `/api/health` of both hosts.
