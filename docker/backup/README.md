# Database backup and restore

| File | Purpose |
|------|---------|
| `../../scripts/backup-db.sh` | Dumps the database of one stack to a file outside the container; deletes dumps older than 14 days. |
| `../../scripts/restore-db.sh` | Replaces the database of one stack with a dump; also "copy production to dev". |
| `../../scripts/backup-offsite.sh`, `../../scripts/backup-nightly.sh` | The encrypted copy off the server (B2) and the nightly job with a healthchecks.io ping. See "Copy off the server". |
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

Copy `scripts/backup-db.sh`, `scripts/restore-db.sh`, `scripts/backup-offsite.sh` and
`scripts/backup-nightly.sh` to `/srv/pss/scripts/` on the server (owner `pss-deploy`,
mode 755; the nightly script calls the other three from its own directory, so all four must
sit together). Then, as `pss-deploy`:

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
table or a bad migration, not against losing the machine. For that there is the encrypted
copy off the server (next section).

## Copy off the server

| File | Purpose |
|------|---------|
| `../../scripts/backup-offsite.sh` | Encrypts one dump with `age` and writes it to a private Backblaze B2 bucket with `rclone`. |
| `../../scripts/backup-nightly.sh` | The nightly job: ping, `backup-db.sh`, `backup-offsite.sh --latest`, ping (healthchecks.io). |

- The dump is encrypted for the **public** keys in `age-recipients.txt`; the private key
  is kept by the owner, never on the server. The script refuses a file that contains
  `AGE-SECRET-KEY`. Without the private key a stolen bucket (or server) gives no data.
- The server can only **add** files: the B2 application key has no right to read, list or
  delete. The script uses only `rclone copyto` (never `sync`, `move`, `delete`, `purge`),
  so a compromised server cannot erase the copies. Expiry is the lifecycle rule and the
  Object Lock of the bucket (30 days), not a script.
- Layout in the bucket: `<stack>/daily/<dump name>.age` for every run and
  `<stack>/monthly/<dump name>.age` for the first successful upload of each month (the
  marker `.offsite-monthly-YYYY-MM` in the backup directory; written only after the upload
  worked, so a failed monthly upload is retried by the next run).
- The encrypted file exists only as a temporary file (mode 600) next to the dump and is
  removed on every exit. The local dump is never changed.

**Configuration** (made by DevOps, mode 600, owner `pss-deploy`), default directory
`/srv/pss/offsite` (`PSS_OFFSITE_DIR`, or `--config`):

| File | Content |
|------|---------|
| `<stack>.env` | `PSS_OFFSITE_TARGET=<rclone remote>:<bucket>/<stack>` (required; the remote name may have letters, digits and `_ . + -`; the last part must be the stack, so dev cannot write into the prod folder) and optional `PSS_HC_PING_URL=https://hc-ping.com/<uuid>`. Read as `KEY=VALUE` lines, never run as a script. |
| `rclone.conf` | The rclone remote with the write-only B2 key. |
| `age-recipients.txt` | The public `age1...` keys, one per line. |

The values are never printed or logged (the ping address contains a secret and is passed
to `curl` on its standard input, not in the argument list).

```bash
scripts/backup-nightly.sh --stack prod              # what the schedule runs
scripts/backup-offsite.sh --stack prod --latest     # only the copy (newest regular dump)
scripts/backup-offsite.sh --stack prod --file /srv/pss/backups/prod/pss-prod-predeploy-<time>.dump
```

`--latest` takes the newest `pss-<stack>-<time>.dump` and skips the safety dumps and the
labelled ones, as `restore-db.sh --copy-prod-to-dev` does; send a labelled dump with `--file`.

**Exit codes** of `backup-offsite.sh`: `0` sent, `1` configuration problem or no dump,
`2` wrong usage, `3` encryption failed, `4` upload failed, `75` another upload of the stack
runs. On `3` and `4` the local dump exists and only the copy is missing. `backup-nightly.sh`
exits with the code of the failed step (`backup-db.sh`: `1`, `2`, `75`) and pings
healthchecks.io `/<code>`, which raises the alert; a ping that does not go through is only a
line in the log and never fails the backup. Without `PSS_HC_PING_URL` nothing is pinged.

**Restoring from the bucket.** Reading needs a key with read rights (the key on the
server cannot read) and the private `age` key; both stay with the owner. A production dump
holds real player data, so it is **never written to the disk of the owner's machine**: it is
decrypted in a pipe, streamed straight to the server and restored there.

```bash
# On the owner's machine. <read-remote> uses the read key, key.txt is the private age key.
rclone cat <read-remote>:<bucket>/prod/daily/pss-prod-<time>.dump.age \
  | age --decrypt -i key.txt \
  | ssh pss-deploy@<vps> 'umask 077; cat > /srv/pss/backups/prod/offsite-check.dump'

# On the server (it asks you to type yes). The name does not start with pss-prod-, so the
# daily cleanup never touches it: delete it yourself.
/srv/pss/scripts/restore-db.sh --stack prod --allow-prod --file /srv/pss/backups/prod/offsite-check.dump
rm /srv/pss/backups/prod/offsite-check.dump
```

For dev the same works on the dev server; on any other machine use `umask 077` and delete
the dump afterwards.

Check the copy once after the first install: stream a dump to the server as above and run
`pg_restore --list` on it (or restore it into dev). The rclone flag set (`--no-check-dest`
for a key that cannot list) was tested against a local remote; check it against the real
write-only B2 key on dev before production.

## Setup steps for the owner

1. **Backblaze B2:** Create an account and a private bucket with Object Lock (compliance mode,
   30 days default retention). The region is fixed per account and cannot be changed later.
   The current bucket `PolskiStreamerSimulator` is in **us-east-005 (USA)**: a deliberate owner
   decision that differs from the ADR (EU Central). rclone's `b2` backend needs no region or
   endpoint setting. Set these lifecycle rules (prefix → hide after → delete after hiding):
   - `dev/` → 35 days → 1 day.
   - `prod/daily/` → 35 days → 1 day.
   - `prod/monthly/` → 400 days → 1 day.
   - **Unfinished uploads:** cancel after 7 days (`daysFromStartingToCancelingUnfinishedLargeFiles`).

   The web console is unreliable here: the default retention may silently not be saved (check
   with `b2_list_buckets`: `fileLockConfiguration.value.defaultRetention` must show
   `compliance`, 30 days; it only applies to files uploaded afterwards), and the unfinished
   uploads rule cannot be set there. Use the B2 API (`b2_update_bucket`) for both.

2. **B2 Application Keys:** Create two keys **through the API** (`b2_create_key`, API v2, with
   `bucketId` set). The console's "Write Only" preset also grants `deleteFiles` and
   `bypassGovernance`, which defeats Object Lock.
   - **Write key (for the server)**: capabilities `writeFiles`, `listBuckets`. Restrict to your bucket.
   - **Read key (for you)**: capabilities `readFiles`, `listFiles`, `listBuckets`.

   Never paste the master key or a key secret into chat, mail or tickets; a secret is shown only once.

3. **age key pair:** On your own computer (never on the server):
   ```bash
   age-keygen -o key.txt          # generates key.txt with both private and public
   grep '^AGE-SECRET-KEY' key.txt  # private key: **save to password manager + offline backup**; clear from terminal history
   age-keygen -y key.txt           # print the public key (the line starting with age1...)
   # Pass the public key to DevOps. Store key.txt safely (password manager, encrypted backup) and delete the file.
   rm key.txt
   ```

4. **healthchecks.io:** Create two checks:
   - `pss-prod-backup`: cron, `30 3 * * *` (3:30 AM UTC; healthchecks.io interprets cron in the timezone set on the check, UTC by default), 1-hour grace period, **enabled**.
   - `pss-dev-backup`: manual or paused (no schedule; you will trigger it in the restore drill).

5. **What you keep (never share); what DevOps gets:**
   - **Keep:** private `age` key (password manager + offline backup), read-only B2 key (for restores), write-only B2 key and app ID, ping URLs from healthchecks.io
   - **DevOps gets:** public age key (the line starting with `age1`), B2 bucket name

6. **On the server:** DevOps runs `server-setup.sh` (adds `age`, `rclone`, `/srv/pss/offsite` with owner `pss-deploy`, mode 700).
   Then you fill in the configuration files in `/srv/pss/offsite/` (DevOps provides templates):
   - `dev.env` (mode 600): `PSS_OFFSITE_TARGET=b2:bucket/dev`, optional `PSS_HC_PING_URL`.
   - `prod.env` (mode 600): same for prod; enable after first production deployment.
   - `rclone.conf` (mode 600, owner `pss-deploy`): `[b2]` remote with the **write-only** key (no `bucket=` or `no_check_dest=` here).
   - `age-recipients.txt` (mode 644): public key (the line starting with `age1`).

7. **Configure rclone read key (for restores):** On your machine, set up a read-only remote to B2:
   ```bash
   mkdir -p ~/.config/rclone
   cat >> ~/.config/rclone/rclone.conf <<'EOF'
   [b2-read]
   type = b2
   account = <read-only-key-id>
   key = <read-only-key>
   EOF
   chmod 600 ~/.config/rclone/rclone.conf
   ```
   (note: no `bucket =` line; the script provides the bucket in the rclone commands)

8. **Acceptance criteria: restore drill on dev.** After the dev stack is deployed, test the full flow:
   ```bash
   # On the server: trigger a manual backup and confirm it reaches B2.
   ssh pss-deploy@<vps> /srv/pss/scripts/backup-nightly.sh --stack dev    # exit 0
   # Confirm: list the bucket from your machine with the read-only key to see dev/daily/pss-dev-<timestamp>.dump.age
   rclone ls b2-read:bucket/dev/daily/
   
   # Retrieve the private key from your password manager to a temporary file.
   # On your machine: retrieve, decrypt, and stream the dump to the server.
   rclone cat b2-read:bucket/dev/daily/pss-dev-<timestamp>.dump.age \
     | age -d -i /tmp/key.txt \
     | ssh pss-deploy@<vps> 'umask 077; cat > /srv/pss/backups/dev/offsite-check.dump'
   
   # Securely delete the temporary key file.
   shred -vfz -n 3 /tmp/key.txt
   
   # On the server: restore and verify.
   ssh pss-deploy@<vps> /srv/pss/scripts/restore-db.sh --stack dev --file /srv/pss/backups/dev/offsite-check.dump --yes
   
   # Clean up the test dump.
   ssh pss-deploy@<vps> rm /srv/pss/backups/dev/offsite-check.dump
   ```
   The backup succeeds (exit 0), the object appears in B2, retrieval and restore succeed, and your records match.

9. **Enable the cron schedule (production only):** As `pss-deploy` on the server, `crontab -e` and add the line from
   `crontab.example` for `pss-prod-backup`. **Dev backups are manual only** (the drill in step 8 is the test).
   First runs: watch the logs in `/srv/pss/backups/prod.log`. With systemd timers, follow the instructions in `pss-backup@.timer`.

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
