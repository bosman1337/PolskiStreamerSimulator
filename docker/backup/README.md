# Database backup and restore

| File | Purpose |
|------|---------|
| `../../scripts/backup-db.sh` | Dumps the database of one stack to a file outside the container; deletes dumps older than 14 days. |
| `../../scripts/restore-db.sh` | Replaces the database of one stack with a dump; also "copy production to dev". |
| `crontab.example` | The daily schedule as a user crontab. **Recommended**: needs no `sudo`. |
| `pss-backup@.service`, `pss-backup@.timer` | The same schedule as systemd user units. Needs one `sudo` step (see below). |

Nothing here is installed by the repository. Putting the scripts and the schedule on the
server is a step for DevOps, done only with the owner's consent.

## How the scripts work

- They find the PostgreSQL container of a stack by its Compose labels (`pss-dev`,
  `pss-prod`) and run `pg_dump` / `pg_restore` **inside** it, over the local socket, as the
  container's own database user. No password is used, read from `.env` or passed as an
  argument, so none can show up in the process list or in a log.
- A dump is written to `<backup-dir>/pss-<stack>-<UTC time>.dump` (PostgreSQL custom
  format, compressed). The directory has mode 700 and the files 600. The default directory
  is `/srv/pss/backups/<stack>` (`--backup-dir` or `PSS_BACKUP_DIR` change it).
- The file gets its name only after `pg_restore --list` accepted it. Dumps older than
  14 days (`--keep-days`) are deleted **after** a new one is complete, so a failing backup
  never removes the good ones. The safety dumps taken before a restore
  (`pss-<stack>-prerestore-*`) are kept **60 days** (`--keep-prerestore-days`), because such a
  dump can be the only copy of the data from before a failed restore.
- A backup warns (but still saves) when the dump has no `_prisma_migrations` table, i.e. the
  database was not migrated yet.
- The directory is created when it is missing (mode 700, also the parents the script
  creates). A killed run (`kill -9`, power loss) can leave a `.pss-<stack>-*.partial` file;
  the next run removes it.
- **One lock for backup and restore** (`.backup.lock` in the backup directory). A backup
  cannot start while a restore of the same stack runs (it would dump a half-loaded
  database), a restore cannot start while a backup runs, and neither can start twice.
- More than one container that matches the stack (for example a stale stopped `api`
  container next to the new one) is an error, not a guess: remove the stale one.
- Exit codes: `0` done, `1` failure (no new file is left), `2` wrong usage, `75` a backup
  or a restore of this stack is in progress. A scheduler that shows the exit code shows a
  failed backup.

## Daily backup

Copy `scripts/backup-db.sh` and `scripts/restore-db.sh` to `/srv/pss/scripts/` on the server
(owner `pss-deploy`, mode 755). Then, as `pss-deploy`:

```bash
mkdir -p -m 700 /srv/pss/backups     # the cron log goes here; the stack directories are made by the script
```

**Cron (no sudo):** `crontab -e` and add the line from `crontab.example` (it runs the same
`mkdir` itself, so the first run works even if you forget the step above).

**systemd timer:** a user timer runs while nobody is logged in only when *lingering* is on
for the user, which needs one command as root, once: `sudo loginctl enable-linger pss-deploy`.
Then, as `pss-deploy`:

```bash
mkdir -p ~/.config/systemd/user
cp pss-backup@.service pss-backup@.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now pss-backup@prod.timer
systemctl --user list-timers          # shows the next run
```

Which stacks: production daily. Dev needs no schedule, because its data is a copy of
production (below). Also take a dump of production **before each production deployment**:
`scripts/backup-db.sh --stack prod` (the migration is the one step that cannot be undone
by redeploying the previous tag).

**The dumps live on the same server as the database.** They protect against a deleted
table or a bad migration, not against losing the machine. Copying them off the server
(another host, object storage) is the owner's decision and is not part of these scripts.

## Restore

```bash
scripts/restore-db.sh --stack prod --allow-prod --file /srv/pss/backups/prod/pss-prod-<time>.dump
```

It asks you to type `yes` (or pass `--yes`; without a terminal and without `--yes` it
stops with exit code 1 and deletes nothing). Order: the dump is validated (a valid archive
that contains the `_prisma_migrations` table, so it is a dump of this application's
database), the lock shared with the backup is taken, a **safety dump of the current data**
is taken (`pss-<stack>-prerestore-<time>.dump`), the API of the stack is stopped, the
database is dropped and created again, the dump is loaded, the API is started and
`/api/health` must answer 200. If the API reports `unhealthy` the script stops waiting at
once (it waits up to 90 s only while the state is `starting`). An API that was **stopped
before** the restore stays stopped. If a step after the safety dump fails, the API stays
stopped and the message names the safety dump and the command that loads it back.

Restoring into production needs `--allow-prod` on top of the confirmation.

## Copy production data to dev

The content of the game is written in the production admin panel, so the dev database
gets its data from production:

```bash
scripts/backup-db.sh --stack prod          # or use the newest dump of the daily backup
scripts/restore-db.sh --copy-prod-to-dev   # confirm, or add --yes
```

Production is only read. Dev must be on the same schema version as production or newer
(a deploy to dev applies the missing migrations); an older dev API does not work on a newer
schema. The dumps contain real player and content data: keep them out of the repository, out
of tickets and out of logs.

## Checking a backup

A backup that was never restored is a guess. After the first deploy to dev, restore a
production dump into dev as above, open the dev game and compare the numbers (the number of
situations, of players if any). Repeat after a change of the schema.
