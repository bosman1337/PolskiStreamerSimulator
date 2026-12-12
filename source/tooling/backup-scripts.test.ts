import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Guards scripts/backup-db.sh and scripts/restore-db.sh: file modes, retention, the
// order of the restore steps and, above all, that nothing is deleted without a
// confirmation or from a bad dump. A fake `docker` in PATH records the calls and
// answers like the PostgreSQL and API containers; `flock` and `find` are the real ones.
const scripts = fileURLToPath(new URL('../../scripts/', import.meta.url));
const backupScript = join(scripts, 'backup-db.sh');
const restoreScript = join(scripts, 'restore-db.sh');

function has(tool: string): boolean {
  return spawnSync('sh', ['-c', `command -v ${tool}`]).status === 0;
}
const hasTools = has('bash') && has('flock') && has('find');
const hasScript = has('script');

const FAKE_DOCKER = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_DOCKER_LOG"
case "$*" in
  "info") exit 0 ;;
  *"DROP DATABASE"*) eval "\${FAKE_ON_DROP:-true}"; exit 0 ;;
  *"ps --quiet"*"service=postgres"*)
    [ -n "\${FAKE_NO_PG:-}" ] || echo pgctr
    [ -z "\${FAKE_TWO_PG:-}" ] || echo pgctr2
    exit 0 ;;
  *"ps --all --quiet"*"service=api"*)
    [ -n "\${FAKE_NO_API:-}" ] || echo apictr
    [ -z "\${FAKE_TWO_API:-}" ] || echo apictr2
    exit 0 ;;
  *"pg_dump"*)
    [ -z "\${FAKE_DUMP_FAIL:-}" ] || exit 1
    [ -z "\${FAKE_DUMP_EMPTY:-}" ] || exit 0
    printf 'DUMPDATA-%s' "\${FAKE_DUMP_TAG:-current}"; exit 0 ;;
  *"pg_restore --list"*)
    grep -q DUMPDATA || exit 1
    [ -n "\${FAKE_NO_MIGRATIONS:-}" ] || echo "212; 1259 16390 TABLE public _prisma_migrations pss"
    exit 0 ;;
  *"exec pg_restore"*) cat > "\${FAKE_RESTORED:-/dev/null}"; exit "\${FAKE_RESTORE_EXIT:-0}" ;;
  *"printenv POSTGRES_DB"*) echo pss; exit 0 ;;
  *"inspect"*"State.Running"*) echo "\${FAKE_API_RUNNING:-true}"; exit 0 ;;
  *"inspect"*"Health.Status"*) echo "\${FAKE_HEALTH:-healthy}"; exit 0 ;;
  *"node -e"*) echo "200 ok"; exit 0 ;;
esac
exit 0
`;

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;

describe.skipIf(!hasTools)(
  'scripts/backup-db.sh and scripts/restore-db.sh',
  () => {
    let work: string;
    let log: string;
    let dir: string;
    let prodDir: string;

    beforeEach(() => {
      work = mkdtempSync(join(tmpdir(), 'pss-backup-'));
      log = join(work, 'docker.log');
      dir = join(work, 'backups', 'dev');
      prodDir = join(work, 'backups', 'prod');
      mkdirSync(join(work, 'bin'));
      writeFileSync(join(work, 'bin', 'docker'), FAKE_DOCKER);
      chmodSync(join(work, 'bin', 'docker'), 0o755);
      writeFileSync(log, '');
    });

    afterEach(() => {
      rmSync(work, { recursive: true, force: true });
    });

    function env(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
      return {
        ...process.env,
        PATH: `${join(work, 'bin')}:${process.env.PATH}`,
        FAKE_DOCKER_LOG: log,
        ...extra,
      };
    }

    function run(
      script: string,
      args: string[],
      extra: Record<string, string> = {},
      input?: string,
    ) {
      const result = spawnSync('bash', [script, ...args], {
        encoding: 'utf8',
        env: env(extra),
        // Without a terminal: stdin is a closed pipe, as in cron.
        input: input ?? '',
      });
      return {
        ...result,
        calls: readFileSync(log, 'utf8').split('\n').filter(Boolean),
      };
    }

    const backup = (args: string[], extra: Record<string, string> = {}) =>
      run(
        backupScript,
        ['--stack', 'dev', '--backup-dir', dir, ...args],
        extra,
      );

    function dumps(directory = dir, pattern = /\.dump$/): string[] {
      return existsSync(directory)
        ? readdirSync(directory)
            .filter((name) => pattern.test(name))
            .sort()
        : [];
    }

    function age(directory: string, name: string, seconds: number): void {
      const time = new Date(Date.now() - seconds * 1000);
      utimesSync(join(directory, name), time, time);
    }

    function seed(
      directory: string,
      name: string,
      content: string,
      seconds = 60,
    ): void {
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, name), content);
      age(directory, name, seconds);
    }

    describe('backup-db.sh', () => {
      it('writes the dump outside the container, mode 600 in a directory of mode 700', () => {
        const { status, stdout } = backup([]);

        expect(status).toBe(0);
        const [name] = dumps();
        expect(name).toMatch(/^pss-dev-\d{8}T\d{6}Z\.dump$/);
        expect(readFileSync(join(dir, name), 'utf8')).toBe('DUMPDATA-current');
        expect(statSync(join(dir, name)).mode & 0o777).toBe(0o600);
        expect(statSync(dir).mode & 0o777).toBe(0o700);
        expect(stdout).toContain('done');
      });

      it('deletes only the dumps of this stack that are older than 14 days', () => {
        seed(
          dir,
          'pss-dev-20260101T000000Z.dump',
          'DUMPDATA-old',
          14 * DAY + 60 * MINUTE,
        );
        seed(
          dir,
          'pss-dev-20260102T000000Z.dump',
          'DUMPDATA-edge',
          13 * DAY + 23 * 60 * MINUTE,
        );
        seed(dir, 'pss-prod-20260101T000000Z.dump', 'DUMPDATA-prod', 40 * DAY);
        seed(dir, 'notes.txt', 'keep', 40 * DAY);

        const { status } = backup([]);

        expect(status).toBe(0);
        expect(dumps()).toHaveLength(3);
        expect(dumps()).toContain('pss-dev-20260102T000000Z.dump');
        expect(dumps()).toContain('pss-prod-20260101T000000Z.dump');
        expect(dumps()).not.toContain('pss-dev-20260101T000000Z.dump');
        expect(existsSync(join(dir, 'notes.txt'))).toBe(true);
      });

      it('honours --keep-days', () => {
        seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-a', 3 * DAY);

        backup(['--keep-days', '2']);

        expect(dumps()).not.toContain('pss-dev-20260101T000000Z.dump');
      });

      it('leaves the old dumps alone and no partial file when pg_dump fails', () => {
        seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-old', 20 * DAY);

        const { status, stderr } = backup([], { FAKE_DUMP_FAIL: '1' });

        expect(status).toBe(1);
        expect(stderr).toContain('pg_dump failed');
        expect(dumps()).toEqual(['pss-dev-20260101T000000Z.dump']);
        expect(
          readdirSync(dir).filter((name) => name.endsWith('.partial')),
        ).toEqual([]);
      });

      it('rejects an empty dump and keeps the old ones', () => {
        seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-old', 20 * DAY);

        const { status } = backup([], { FAKE_DUMP_EMPTY: '1' });

        expect(status).toBe(1);
        expect(dumps()).toEqual(['pss-dev-20260101T000000Z.dump']);
      });

      it('fails when the stack has no running PostgreSQL container', () => {
        expect(backup([], { FAKE_NO_PG: '1' }).status).toBe(1);
        expect(dumps()).toEqual([]);
      });

      it('rejects a wrong stack, keep-days or label with exit code 2', () => {
        expect(
          run(backupScript, ['--stack', 'staging', '--backup-dir', dir]).status,
        ).toBe(2);
        expect(backup(['--keep-days', '0']).status).toBe(2);
        expect(backup(['--label', 'Bad Label!']).status).toBe(2);
        expect(backup(['--bogus']).status).toBe(2);
      });

      it('exits with code 75 while another backup of the stack runs', () => {
        mkdirSync(dir, { recursive: true });
        const { status } = spawnSync(
          'bash',
          [
            '-c',
            `exec 9>"${dir}/.backup.lock"; flock 9; bash "${backupScript}" --stack dev --backup-dir "${dir}"; exit $?`,
          ],
          { encoding: 'utf8', env: env() },
        );

        expect(status).toBe(75);
        expect(dumps()).toEqual([]);
      });

      it('creates a missing backup directory, with all new levels of mode 700', () => {
        const target = join(work, 'fresh', 'backups', 'dev');

        const { status } = run(backupScript, [
          '--stack',
          'dev',
          '--backup-dir',
          target,
        ]);

        expect(status).toBe(0);
        for (const level of [
          join(work, 'fresh'),
          join(work, 'fresh', 'backups'),
          target,
        ]) {
          expect(statSync(level).mode & 0o777).toBe(0o700);
        }
        expect(dumps(target)).toHaveLength(1);
      });

      it('refuses to guess when more than one PostgreSQL container matches the stack', () => {
        const { status, stderr, calls } = backup([], { FAKE_TWO_PG: '1' });

        expect(status).toBe(1);
        expect(stderr).toContain('more than one PostgreSQL container');
        expect(calls.some((call) => call.includes('pg_dump'))).toBe(false);
        expect(dumps()).toEqual([]);
      });

      it('removes the partial files left by a killed run, of this stack only', () => {
        seed(dir, '.pss-dev-20260101T000000Z.dump.partial', 'half', 60);
        seed(dir, '.pss-dev-prerestore-20260101T000000Z.dump.partial', 'x', 60);
        seed(dir, '.pss-prod-20260101T000000Z.dump.partial', 'other', 60);

        const { status, stdout } = backup([]);

        expect(status).toBe(0);
        const partials = readdirSync(dir).filter((name) =>
          name.endsWith('.partial'),
        );
        expect(partials).toEqual(['.pss-prod-20260101T000000Z.dump.partial']);
        expect(stdout).toContain('removed the leftover');
      });

      it('does not touch the partial files when it cannot get the lock', () => {
        seed(
          dir,
          '.pss-dev-20260101T000000Z.dump.partial',
          'being written',
          60,
        );
        const { status } = spawnSync(
          'bash',
          [
            '-c',
            `exec 9>"${dir}/.backup.lock"; flock 9; bash "${backupScript}" --stack dev --backup-dir "${dir}"; exit $?`,
          ],
          { encoding: 'utf8', env: env() },
        );

        expect(status).toBe(75);
        expect(
          existsSync(join(dir, '.pss-dev-20260101T000000Z.dump.partial')),
        ).toBe(true);
      });

      it('keeps the safety dumps (prerestore) 60 days, the daily ones 14', () => {
        seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-a', 20 * DAY);
        seed(
          dir,
          'pss-dev-prerestore-20260102T000000Z.dump',
          'DUMPDATA-b',
          20 * DAY,
        );
        seed(
          dir,
          'pss-dev-prerestore-20260103T000000Z.dump',
          'DUMPDATA-c',
          61 * DAY,
        );

        const { status } = backup([]);

        expect(status).toBe(0);
        expect(dumps()).not.toContain('pss-dev-20260101T000000Z.dump');
        expect(dumps()).toContain('pss-dev-prerestore-20260102T000000Z.dump');
        expect(dumps()).not.toContain(
          'pss-dev-prerestore-20260103T000000Z.dump',
        );

        backup(['--keep-prerestore-days', '10']);
        expect(dumps()).not.toContain(
          'pss-dev-prerestore-20260102T000000Z.dump',
        );
      });

      it('warns, but still saves the dump, when the database has no migrations table', () => {
        const { status, stderr } = backup([], { FAKE_NO_MIGRATIONS: '1' });

        expect(status).toBe(0);
        expect(stderr).toContain('no _prisma_migrations table');
        expect(dumps()).toHaveLength(1);
      });

      it('never puts anything but its own messages in the output', () => {
        const { stdout, stderr, calls } = backup([]);

        expect(stdout + stderr).not.toMatch(/password|postgresql:\/\//i);
        expect(calls.join('\n')).not.toMatch(/password|postgresql:\/\//i);
      });
    });

    describe('restore-db.sh', () => {
      const restore = (
        args: string[],
        extra: Record<string, string> = {},
        input?: string,
      ) => run(restoreScript, ['--backup-dir', dir, ...args], extra, input);

      const destructive = (calls: string[]) =>
        calls.filter((call) =>
          /^stop |DROP DATABASE|exec pg_restore/.test(call),
        );

      it('asks for --yes and deletes nothing without a terminal', () => {
        seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-saved', 60);

        const { status, stderr, calls } = restore([
          '--stack',
          'dev',
          '--file',
          join(dir, 'pss-dev-20260101T000000Z.dump'),
        ]);

        expect(status).toBe(1);
        expect(stderr).toContain('Not a terminal: pass --yes');
        expect(destructive(calls)).toEqual([]);
        expect(calls.some((call) => call.includes('pg_dump'))).toBe(false);
      });

      it('takes the safety dump first, then stops the API, recreates the database, loads and starts', () => {
        const file = join(dir, 'pss-dev-20260101T000000Z.dump');
        seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-saved', 60);
        const restored = join(work, 'restored');

        const { status, calls, stdout } = restore(
          ['--stack', 'dev', '--file', file, '--yes'],
          { FAKE_RESTORED: restored, FAKE_DUMP_TAG: 'before-restore' },
        );

        expect(status).toBe(0);
        const at = (pattern: RegExp) =>
          calls.findIndex((call) => pattern.test(call));
        const order = [
          at(/pg_dump/),
          at(/^stop apictr/),
          at(/DROP DATABASE/),
          at(/exec pg_restore/),
          at(/^start apictr/),
        ];
        expect(order.every((index) => index >= 0)).toBe(true);
        expect(order).toEqual([...order].sort((a, b) => a - b));
        expect(readFileSync(restored, 'utf8')).toBe('DUMPDATA-saved');
        const [safety] = dumps(dir, /prerestore.*\.dump$/);
        expect(readFileSync(join(dir, safety), 'utf8')).toBe(
          'DUMPDATA-before-restore',
        );
        expect(stdout).toContain('200 ok');
      });

      it('does not touch anything when the file is not a valid dump', () => {
        seed(dir, 'broken.dump', 'garbage', 60);

        const { status, calls } = restore([
          '--stack',
          'dev',
          '--file',
          join(dir, 'broken.dump'),
          '--yes',
        ]);

        expect(status).toBe(1);
        expect(destructive(calls)).toEqual([]);
        expect(calls.some((call) => call.includes('pg_dump'))).toBe(false);
      });

      it('needs --allow-prod to restore into production', () => {
        seed(dir, 'x.dump', 'DUMPDATA-x', 60);
        const args = [
          '--stack',
          'prod',
          '--file',
          join(dir, 'x.dump'),
          '--yes',
        ];

        const refused = restore(args);
        expect(refused.status).toBe(2);
        expect(destructive(refused.calls)).toEqual([]);

        expect(restore([...args, '--allow-prod']).status).toBe(0);
      });

      it('copies the NEWEST production dump into dev and ignores safety dumps', () => {
        seed(
          prodDir,
          'pss-prod-20261201T030000Z.dump',
          'DUMPDATA-old-prod',
          3 * DAY,
        );
        seed(
          prodDir,
          'pss-prod-20261206T030000Z.dump',
          'DUMPDATA-newest-prod',
          1 * DAY,
        );
        seed(
          prodDir,
          'pss-prod-prerestore-20261207T030000Z.dump',
          'DUMPDATA-safety',
          60,
        );
        const restored = join(work, 'restored');

        const { status, calls } = restore(
          ['--copy-prod-to-dev', '--prod-backup-dir', prodDir, '--yes'],
          { FAKE_RESTORED: restored },
        );

        expect(status).toBe(0);
        expect(readFileSync(restored, 'utf8')).toBe('DUMPDATA-newest-prod');
        // Production is only read: every container the script touched is the dev one.
        expect(calls.some((call) => call.includes('project=pss-prod'))).toBe(
          false,
        );
      });

      it('refuses --copy-prod-to-dev together with --file or --stack prod', () => {
        expect(
          restore(['--copy-prod-to-dev', '--file', 'x', '--yes']).status,
        ).toBe(2);
        expect(
          restore(['--copy-prod-to-dev', '--stack', 'prod', '--yes']).status,
        ).toBe(2);
      });

      it('keeps the API stopped and names the safety dump when the load fails', () => {
        seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-saved', 60);

        const { status, stderr, calls } = restore(
          [
            '--stack',
            'dev',
            '--file',
            join(dir, 'pss-dev-20260101T000000Z.dump'),
            '--yes',
          ],
          { FAKE_RESTORE_EXIT: '1' },
        );

        expect(status).toBe(1);
        expect(calls.some((call) => call.startsWith('start apictr'))).toBe(
          false,
        );
        expect(stderr).toContain('The API stays stopped');
        expect(stderr).toContain('prerestore');
      });

      const saved = () => {
        seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-saved', 60);
        return [
          '--stack',
          'dev',
          '--file',
          join(dir, 'pss-dev-20260101T000000Z.dump'),
          '--yes',
        ];
      };

      it('blocks a backup of the same stack for the whole restore', () => {
        const hook = `bash "${backupScript}" --stack dev --backup-dir "${dir}" > "${work}/hook.out" 2>&1; echo $? > "${work}/hook.status"`;

        const { status } = restore(saved(), { FAKE_ON_DROP: hook });

        expect(status).toBe(0);
        // The backup started in the middle of the restore (after the database was dropped).
        expect(readFileSync(join(work, 'hook.status'), 'utf8').trim()).toBe(
          '75',
        );
        expect(readFileSync(join(work, 'hook.out'), 'utf8')).toContain(
          'a backup or a restore of this stack is running',
        );
        expect(dumps(dir, /^pss-dev-\d.*\.dump$/)).toEqual([
          'pss-dev-20260101T000000Z.dump',
        ]);
      });

      it('does not start while a backup of the stack runs and changes nothing', () => {
        mkdirSync(dir, { recursive: true });
        const args = saved();
        const { status, stderr } = spawnSync(
          'bash',
          [
            '-c',
            `exec 9>"${dir}/.backup.lock"; flock 9; bash "${restoreScript}" --backup-dir "${dir}" ${args.map((a) => `"${a}"`).join(' ')}; exit $?`,
          ],
          { encoding: 'utf8', env: env() },
        );

        expect(status).toBe(75);
        expect(stderr).toContain(
          'a backup or a restore of this stack is running',
        );
        const calls = readFileSync(log, 'utf8').split('\n').filter(Boolean);
        expect(destructive(calls)).toEqual([]);
        expect(calls.some((call) => call.includes('pg_dump'))).toBe(false);
      });

      it('leaves an API that was stopped before the restore stopped', () => {
        const { status, calls, stdout } = restore(saved(), {
          FAKE_API_RUNNING: 'false',
        });

        expect(status).toBe(0);
        expect(calls.some((call) => /^(stop|start) apictr/.test(call))).toBe(
          false,
        );
        expect(calls.some((call) => call.includes('exec pg_restore'))).toBe(
          true,
        );
        expect(stdout).toContain('leaving it stopped');
      });

      it('gives up at once when the API reports unhealthy', () => {
        const { status, stderr, calls } = restore(saved(), {
          FAKE_HEALTH: 'unhealthy',
        });

        expect(status).toBe(1);
        expect(stderr).toContain('the API is unhealthy after the restore');
        expect(
          calls.filter((call) => call.includes('Health.Status')),
        ).toHaveLength(1);
      });

      it('refuses to guess when more than one container matches, before changing anything', () => {
        for (const extra of [{ FAKE_TWO_PG: '1' }, { FAKE_TWO_API: '1' }]) {
          const { status, stderr, calls } = restore(saved(), extra);

          expect(status).toBe(1);
          expect(stderr).toContain('more than one');
          expect(destructive(calls)).toEqual([]);
          expect(calls.some((call) => call.includes('pg_dump'))).toBe(false);
        }
      });

      it('refuses a dump that has no _prisma_migrations table before changing anything', () => {
        const { status, stderr, calls } = restore(saved(), {
          FAKE_NO_MIGRATIONS: '1',
        });

        expect(status).toBe(1);
        expect(stderr).toContain('no _prisma_migrations table');
        expect(destructive(calls)).toEqual([]);
        expect(calls.some((call) => call.includes('pg_dump'))).toBe(false);
      });

      describe.skipIf(!hasScript)('with a terminal', () => {
        const withTerminal = (answer: string) => {
          const file = join(dir, 'pss-dev-20260101T000000Z.dump');
          seed(dir, 'pss-dev-20260101T000000Z.dump', 'DUMPDATA-saved', 60);
          const command = `bash "${restoreScript}" --backup-dir "${dir}" --stack dev --file "${file}"`;
          const result = spawnSync('script', ['-qec', command, '/dev/null'], {
            encoding: 'utf8',
            env: env(),
            input: answer,
          });
          return {
            ...result,
            calls: readFileSync(log, 'utf8').split('\n').filter(Boolean),
          };
        };

        it('restores after the answer "yes"', () => {
          const { status, calls } = withTerminal('yes\n');

          expect(status).toBe(0);
          expect(destructive(calls).length).toBeGreaterThan(0);
        });

        it('aborts on any other answer and deletes nothing', () => {
          const { status, calls } = withTerminal('y\n');

          expect(status).not.toBe(0);
          expect(destructive(calls)).toEqual([]);
        });
      });
    });
  },
);
