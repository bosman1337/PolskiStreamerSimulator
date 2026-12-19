# Launch plan (OPS-22)

A plan, not a record: nothing in this document has been run. It covers the restore test on
production data and the checklist for version 1.0.0. Commands name variables and files
only; no secret is written here. Background: [12-operations.md](12-operations.md)
(deploy, backups, restore), [09-scope.md](09-scope.md) (definition of done),
[11-backlog.md](11-backlog.md) (sprint 9).

Who does what: the owner approves every production deploy, every merge to `main`, every
migration and every production restore. DevOps prepares and checks. No step below is
run without the owner's go for the launch day.

## 1. Restore test on production data

Goal: prove that a dump of **real** production data (with the launch content) loads into a
clean PostgreSQL, that the application starts on it, and that the owner can find the copy
that would be used. The production database is **not** touched by the test.

### Where the copies are

| Copy | Where | Kept |
|------|-------|------|
| Nightly | `/srv/pss/backups/prod/pss-prod-<UTC time>.dump` (03:30 UTC, mode 600, owner `pss-deploy`; list with `sudo`) | 14 days |
| Before a deploy | `pss-prod-predeploy-<time>.dump` (same directory) | 14 days |
| Labelled by hand | `pss-prod-<label>-<time>.dump`, e.g. `prelaunch` | 14 days |
| Before a restore | `pss-prod-prerestore-<time>.dump` | 60 days |
| Off-site, encrypted | Backblaze B2, `prod/daily/pss-prod-<time>.dump.age` (`age`, private key only with the owner) | 35 days; `prod/monthly/` 400 days |
| Log | `/srv/pss/backups/prod.log`: a good night ends with `[offsite] done` and `[nightly] done` | |

### When

Twice: (a) **T-7 days** to the launch, on the content as it stands then, to find
problems early; (b) **T-1 day**, on a fresh dump taken after the content freeze, as the
go/no-go for the launch. Both are cheap (the 0.2.0 rehearsal took about one second).

### Steps (on the server, as `pss-deploy`; production is only read)

1. Take a labelled dump: `backup-db.sh --stack prod --label prelaunch`. Note its name and size.
2. Check it is a valid dump: `pg_restore --list` on it exits 0.
3. Load it into a **temporary database in the dev PostgreSQL container** (never the
   real dev database): `createdb restore_drill`, then
   `pg_restore --no-owner --exit-on-error -d restore_drill < <dump>`. Exit code 0.
4. Run the checks of the next section against `restore_drill`.
5. Optional, the full application path: `restore-db.sh --stack dev --file <dump>` (replaces
   the dev data with the production data; announce it to the team first, dev content is
   then overwritten; `--copy-prod-to-dev` does the same from the live production).
   Start the dev API on it and check that `/api/health` answers 200 and the admin panel
   signs in.
6. **Off-site leg** (once, at T-1): do the drill from the bucket as described in
   12-operations.md ("Restore drill from the bucket"). The dump is streamed and never
   written to the owner's disk; delete `offsite-check.dump` and the temporary rclone
   config afterwards. This proves the owner's `age` key still opens the copy.
7. Drop the temporary database (`DROP DATABASE restore_drill`), delete temporary files
   and scripts, confirm that `/srv/pss/prod` was not changed.

### What to check after the restore

| Check | Expected |
|-------|----------|
| `pg_restore` exit code | 0, no error |
| `_prisma_migrations` | the same number of rows as production, none with `rolled_back_at` |
| `admins` | exactly one superadmin |
| Content tables (`situations`, `choices`, `outcomes`, `statuses`, `sponsors`, `nickname_phrases`, `chat_messages`, `masked_words`) | row counts equal to the same `SELECT count(*)` on production taken in `BEGIN READ ONLY ... ROLLBACK` |
| `settings_versions`, `other_settings` | same counts and the same active version as production |
| `ranking_entries`, `career_log`, `careers` | counts equal to production (zero before launch is a valid result) |
| Dump size | within the usual growth; a sudden drop is a failure |
| Step 5 only | `/api/health` is `ok` with `database: up`; one situation opens in the admin panel |

### Pass criteria

All of: exit code 0; every count above equal to production at the time of the dump
(allowing for writes made between the dump and the count: take both counts within a
minute, or compare against the dump taken right after); migrations complete; the
off-site leg (step 6, at T-1) decrypted and loaded; the temporary database and files are
gone; the production stack, its `.env` and its data are untouched. One failure stops the
launch until it is understood and the test is repeated.

### Not part of the test

A restore **into production** is a recovery action, not a test: it needs the owner's
decision and the `prerestore` safety dump (see 12-operations.md, "Restore").

## 2. Checklist for version 1.0.0

Roles: **O** owner, **D** DevOps, **B** backend, **F** frontend, **R** reviewer.

### A. Before the freeze (sprint 9)

- [ ] **O** Owner's decisions made: the final domain, contact address, the Buy Me a Coffee
      address, the default settings after playtests (CNT-2, CNT-3).
- [ ] **O** Launch content written in the production admin panel (the list in
      09-scope.md: at least 100 situations, 2 statuses, sponsors, phrases, chat messages,
      masked words); the dashboard shows no gaps.
- [ ] **R/B/F** QA-1 to QA-5 done and their findings fixed or accepted by the owner
      (security review, accessibility pass, browsers, load check).
- [ ] **D** Disk below 80% (`disk.log`), nightly backups green for 7 nights in a row
      (`prod.log`, the healthchecks.io check `pss-prod-backup`).
- [ ] **D** Restore test (1.), run (a) done and passed.
- [ ] **D** Every variable the release needs is in `/srv/pss/prod/.env`
      (compare with `docker/prod.env.example`; no `replace-with` placeholder left; the
      superadmin variables stay removed).
- [ ] **D** The migrations between the running tag and `develop` are listed and each one
      is approved by the owner (`git diff --stat <running sha>..develop -- source/apps/api/prisma/migrations`).
- [ ] **F** The "coming soon" notice: how the production game page switches from the
      notice to the game is confirmed and written down (a code change in the release, or a
      setting). It must not need DNS, the `www` host or the proxy to change. *To confirm
      with Frontend; this plan does not assume the mechanism.*

### B. Freeze and release branch

- [ ] **O** Date and hour of the launch chosen; the owner is available to approve the
      deploy (a quiet hour; players are few, so no maintenance page is planned).
- [ ] **R** Content freeze announced: from now on only fixes for blocking defects reach
      `develop`.
- [ ] **D** `develop` is green: every required check passes (lint-typecheck, test, build,
      docker x3, sonarqube, browser-a11y).
- [ ] **D** Release branch `release/1.0.0` (owner's decision: 1.0.0 is released from its own
      branch, not straight from `develop`) cut from `develop` at the frozen commit and
      pushed. Only fixes for blocking defects enter it; each fix is also on `develop`.
      Mind that `pull-request.yml` runs only for PRs into `develop` and `main`
      (`branches: [develop, main]`), so a PR into `release/1.0.0` gets **no checks** and the
      branch has no protection. Decision needed before the branch is cut: either add
      `release/**` to that trigger and protect the branch (a CI and branch-protection
      change, the owner's), or keep the branch to the version bump and take every fix
      through `develop` first (cherry-pick into the branch); the PR `release/1.0.0` → `main`
      below runs all checks in both cases.
- [ ] **D** T-1 day: restore test (1.), run (b), with the off-site leg. Passed = go.

### C. Version and deploy (launch day, owner present)

- [ ] **D** PR "chore: version 1.0.0" **into `release/1.0.0`** bumps `version` in the five
      `package.json` files (root, `api`, `game`, `admin`, `shared`). Mind LF line endings.
      Merged after review.
- [ ] **D** `backup-db.sh --stack prod --label prelaunch`; note the dump name (the
      rollback point).
- [ ] **D** PR `release/1.0.0` → `main` (merge commit); all checks green; the reviewer
      approved the current head. `main` receives exactly what was tested on the branch.
- [ ] **O** The owner decides to merge to `main`. Merge with
      `--match-head-commit <full sha>`.
- [ ] **D** `publish-images` and `deploy-prod` start; the job `deploy (production)` stays
      `waiting`.
- [ ] **O** The owner approves the environment `production` (Actions → the run →
      *Review deployments*). The pipeline takes the `predeploy` dump, deploys, checks the
      public health, and the `tag` job creates `v1.0.0` (nobody tags by hand).

### D. After the deploy

- [ ] **D** `/api/health` is `ok`, `version` is `1.0.0`, `database` is `up`.
- [ ] **D** `PSS_TAG` in `/srv/pss/prod/.env` equals the deployed commit; api, game and
      admin containers run it and are healthy.
- [ ] **D** `_prisma_migrations` lists the new migrations, none rolled back (read-only query).
- [ ] **D** `polskistreamersimulator.pl` and `admin.` answer 200; the game page shows the
      game, not the notice. `www` is untouched.
- [ ] **O/F** Smoke test on a phone and a desktop: one full career from the entry modal
      to the ranking; the ranking shows the entry; the admin panel signs in.
- [ ] **D** Tag `v1.0.0` exists and points at the deployed commit.
- [ ] **D** Bring the branch back: PR `main` → `develop` (or `release/1.0.0` → `develop`)
      so the version bump and every fix made on the branch are on `develop`. Delete
      `release/1.0.0` after the 24-hour watch.
- [ ] **D** The next nightly backup (03:30 UTC) arrives and ends `[offsite] done`;
      `disk.log` below 80%.
- [ ] **D** Watch for 24 hours: container restarts, API errors in the logs, disk, the
      healthchecks.io checks.

### E. Rollback (if a check in C or D fails)

1. Application only, no schema change involved: redeploy the previous tag with
   `deploy-stack.sh --dir . --tag <previous full sha>` (see 12-operations.md, "Rollback").
2. A migration ran and the data is wrong: stop and tell the owner. A production restore
   from the `predeploy` or `prelaunch` dump needs the owner's decision and loses the data
   written since.
3. The `v1.0.0` tag stays; the fix goes out as `1.0.1` from a new `release/1.0.1` branch.

### F. Definition of done (09-scope.md), point by point

| Point | Evidence at launch | Who signs |
|-------|--------------------|-----------|
| A career can be played from the entry modal to the ranking on a phone and a desktop browser | Smoke test (D) plus QA-3 browser list | O |
| Everything under "In the first version" works on production | One run through the list in 09-scope.md on production, ticked item by item in the launch ticket | O, F |
| The launch content is entered through the admin panel | Dashboard shows no gaps; content counts in the T-1 restore test | O |
| All checks in the pull-request pipeline pass | Green checks on the release PR and on `main` | D, R |
| Version 1.0.0 is tagged and deployed | `/api/health` version, tag `v1.0.0`, deploy run link | D |
| The restore of production data is proven | Restore test (b), with the off-site leg, passed | D |

### Out of scope of this plan

DNS, the `www` hosting, CSP/CORS, new hosts, rotation of keys or secrets, changes of
branch protection or Sonar configuration. If the launch needs any of them it is a
separate decision of the owner.
