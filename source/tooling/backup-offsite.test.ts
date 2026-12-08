import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Guards scripts/backup-offsite.sh and scripts/backup-nightly.sh: the order of the calls,
// what happens when a step fails, that nothing is ever deleted or listed in the bucket and
// that no value from the configuration reaches the output. rclone, age, curl and
// backup-db.sh are fakes that write every call to one log; `flock` and `find` are real.
const scripts = fileURLToPath(new URL('../../scripts/', import.meta.url));

function has(tool: string): boolean {
  return spawnSync('sh', ['-c', `command -v ${tool}`]).status === 0;
}
const hasTools = has('bash') && has('flock') && has('find') && has('stat');

const FAKE_AGE = `#!/usr/bin/env bash
echo "age $*" >> "$FAKE_LOG"
[ -z "\${FAKE_AGE_FAIL:-}" ] || { echo "age: boom" >&2; exit 1; }
out=""; in=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --output) out="$2"; shift 2 ;;
    --recipients-file) shift 2 ;;
    *) in="$1"; shift ;;
  esac
done
{ printf 'AGE-ENCRYPTED:'; cat "$in"; } > "$out"
`;

const FAKE_RCLONE = `#!/usr/bin/env bash
echo "rclone $*" >> "$FAKE_LOG"
echo "rclone-env RCLONE_CONFIG=\${RCLONE_CONFIG:-}" >> "$FAKE_LOG"
[ "$1" = copyto ] || exit 0
src="$2"; dst="$3"
[ -f "$src" ] || { echo "rclone-source-missing" >> "$FAKE_LOG"; exit 3; }
echo "rclone-source $(stat -c %a "$src") $(basename "$src")" >> "$FAKE_LOG"
case "$dst" in
  *"/\${FAKE_RCLONE_FAIL:-NOPE}/"*) echo "rclone: boom" >&2; exit 1 ;;
esac
[ -z "\${FAKE_RCLONE_FAIL_ALL:-}" ] || { echo "rclone: boom" >&2; exit 1; }
target="$FAKE_REMOTE/\${dst/:/__}"
mkdir -p "$(dirname "$target")"
cp "$src" "$target"
`;

const FAKE_CURL = `#!/usr/bin/env bash
config="$(cat)"
echo "curl $*" >> "$FAKE_LOG"
echo "curl-config $config" >> "$FAKE_LOG"
[ -z "\${FAKE_CURL_FAIL:-}" ] || exit 6
`;

const FAKE_BACKUP_DB = `#!/usr/bin/env bash
echo "backup-db $*" >> "$FAKE_LOG"
dir=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --backup-dir) dir="$2"; shift 2 ;;
    *) shift ;;
  esac
done
[ "\${FAKE_DB_EXIT:-0}" = 0 ] || exit "$FAKE_DB_EXIT"
mkdir -p "$dir"
printf 'DUMP' > "$dir/\${FAKE_DUMP_NAME:-pss-dev-20261208T033000Z.dump}"
`;

const TARGET = 'b2crypt:SENTINELBUCKET/dev';
const PING = 'https://hc-ping.com/SENTINELUUID';
const NAME = 'pss-dev-20261208T033000Z.dump';
const month = () => new Date().toISOString().slice(0, 7);

describe.skipIf(!hasTools)(
  'scripts/backup-offsite.sh and scripts/backup-nightly.sh',
  () => {
    let work: string;
    let log: string;
    let remote: string;
    let off: string;
    let dir: string;
    let config: string;

    beforeEach(() => {
      work = mkdtempSync(join(tmpdir(), 'pss-offsite-'));
      log = join(work, 'calls.log');
      remote = join(work, 'remote');
      off = join(work, 'offsite');
      dir = join(work, 'backups', 'dev');
      config = join(off, 'dev.env');
      mkdirSync(join(work, 'bin'));
      mkdirSync(join(work, 'scripts'));
      mkdirSync(off, { mode: 0o700 });
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      writeFileSync(log, '');
      for (const [file, content] of [
        ['bin/age', FAKE_AGE],
        ['bin/rclone', FAKE_RCLONE],
        ['bin/curl', FAKE_CURL],
        ['scripts/backup-db.sh', FAKE_BACKUP_DB],
      ] as const) {
        writeFileSync(join(work, file), content);
        chmodSync(join(work, file), 0o755);
      }
      for (const script of ['backup-offsite.sh', 'backup-nightly.sh']) {
        copyFileSync(join(scripts, script), join(work, 'scripts', script));
        chmodSync(join(work, 'scripts', script), 0o755);
      }
      writeConfig();
    });

    afterEach(() => {
      rmSync(work, { recursive: true, force: true });
    });

    function writeConfig(
      options: {
        target?: string | null;
        ping?: string | null;
        recipients?: string;
        envMode?: number;
        confMode?: number;
        rcloneConf?: boolean;
      } = {},
    ): void {
      const lines: string[] = [];
      if (options.target !== null) {
        lines.push(`PSS_OFFSITE_TARGET=${options.target ?? TARGET}`);
      }
      if (options.ping !== null) {
        lines.push(`PSS_HC_PING_URL=${options.ping ?? PING}`);
      }
      writeFileSync(config, lines.join('\n') + '\n');
      chmodSync(config, options.envMode ?? 0o600);
      if (options.rcloneConf !== false) {
        writeFileSync(join(off, 'rclone.conf'), '[b2crypt]\ntype = b2\n');
        chmodSync(join(off, 'rclone.conf'), options.confMode ?? 0o600);
      } else {
        rmSync(join(off, 'rclone.conf'), { force: true });
      }
      writeFileSync(
        join(off, 'age-recipients.txt'),
        options.recipients ?? 'age1publickeypublickeypublickey\n',
      );
    }

    function env(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
      return {
        ...process.env,
        PATH: `${join(work, 'bin')}:${process.env.PATH}`,
        FAKE_LOG: log,
        FAKE_REMOTE: remote,
        ...extra,
      };
    }

    function run(
      script: string,
      args: string[],
      extra: Record<string, string> = {},
    ) {
      const result = spawnSync(
        'bash',
        [join(work, 'scripts', script), ...args],
        { encoding: 'utf8', env: env(extra), input: '' },
      );
      return {
        ...result,
        output: `${result.stdout}${result.stderr}`,
        calls: readFileSync(log, 'utf8').split('\n').filter(Boolean),
      };
    }

    const offsite = (args: string[], extra: Record<string, string> = {}) =>
      run(
        'backup-offsite.sh',
        ['--stack', 'dev', '--backup-dir', dir, '--config', config, ...args],
        extra,
      );
    const nightly = (args: string[] = [], extra: Record<string, string> = {}) =>
      run(
        'backup-nightly.sh',
        ['--stack', 'dev', '--backup-dir', dir, '--config', config, ...args],
        extra,
      );

    function seed(name = NAME, content = 'DUMPDATA'): string {
      const path = join(dir, name);
      writeFileSync(path, content);
      return path;
    }

    function remoteFiles(): string[] {
      const found: string[] = [];
      const walk = (directory: string, prefix: string) => {
        if (!existsSync(directory)) return;
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
          const path = `${prefix}${entry.name}`;
          if (entry.isDirectory())
            walk(join(directory, entry.name), `${path}/`);
          else found.push(path);
        }
      };
      walk(remote, '');
      return found.sort();
    }

    const tmpFiles = () =>
      readdirSync(dir).filter((name) => name.endsWith('.age.tmp'));
    const markers = () =>
      readdirSync(dir).filter((name) => name.startsWith('.offsite-monthly-'));
    const rcloneCalls = (calls: string[]) =>
      calls.filter((call) => call.startsWith('rclone '));
    const prefixes = (calls: string[]) =>
      calls.map((call) => call.split(' ')[0]);

    describe('backup-offsite.sh', () => {
      it('encrypts the dump and writes it to daily/ and, the first time in a month, to monthly/', () => {
        const dump = seed();

        const { status, calls } = offsite(['--file', dump]);

        expect(status).toBe(0);
        expect(remoteFiles()).toEqual([
          `b2crypt__SENTINELBUCKET/dev/daily/${NAME}.age`,
          `b2crypt__SENTINELBUCKET/dev/monthly/${NAME}.age`,
        ]);
        const uploaded = readFileSync(
          join(remote, `b2crypt__SENTINELBUCKET/dev/daily/${NAME}.age`),
          'utf8',
        );
        expect(uploaded).toBe('AGE-ENCRYPTED:DUMPDATA');
        // Order: encrypt, daily, monthly.
        const at = (pattern: RegExp) =>
          calls.findIndex((call) => pattern.test(call));
        expect([at(/^age /), at(/daily\//), at(/monthly\//)]).toEqual([
          0, 1, 4,
        ]);
        // Only the public keys are given to age; rclone gets its own config file.
        expect(calls[0]).toContain(
          `--recipients-file ${off}/age-recipients.txt`,
        );
        expect(calls).toContain(`rclone-env RCLONE_CONFIG=${off}/rclone.conf`);
        // The encrypted temporary file is private and gone at the end; the dump is intact.
        expect(
          calls.filter((call) => call.startsWith('rclone-source ')),
        ).toEqual([
          `rclone-source 600 .offsite-${NAME}.age.tmp`,
          `rclone-source 600 .offsite-${NAME}.age.tmp`,
        ]);
        expect(tmpFiles()).toEqual([]);
        expect(readFileSync(dump, 'utf8')).toBe('DUMPDATA');
        expect(markers()).toEqual([`.offsite-monthly-${month()}`]);
      });

      it('writes to monthly/ only once a month', () => {
        const dump = seed();
        offsite(['--file', dump]);
        const second = seed('pss-dev-20261209T033000Z.dump', 'MORE');

        const { status } = offsite(['--file', second]);

        expect(status).toBe(0);
        const files = remoteFiles();
        expect(files).toContain(
          'b2crypt__SENTINELBUCKET/dev/daily/pss-dev-20261209T033000Z.dump.age',
        );
        expect(files.filter((file) => file.includes('/monthly/'))).toEqual([
          `b2crypt__SENTINELBUCKET/dev/monthly/${NAME}.age`,
        ]);
      });

      it('writes to monthly/ again when the marker is from an earlier month', () => {
        writeFileSync(join(dir, '.offsite-monthly-2020-01'), '');
        const dump = seed();

        offsite(['--file', dump]);

        expect(remoteFiles().some((file) => file.includes('/monthly/'))).toBe(
          true,
        );
      });

      it('fails with 4 when the upload fails: no marker, no temporary file, the dump is untouched', () => {
        const dump = seed();

        const { status, stderr, calls } = offsite(['--file', dump], {
          FAKE_RCLONE_FAIL: 'daily',
        });

        expect(status).toBe(4);
        expect(stderr).toContain('the upload to daily/ failed');
        expect(remoteFiles()).toEqual([]);
        expect(markers()).toEqual([]);
        expect(tmpFiles()).toEqual([]);
        expect(readFileSync(dump, 'utf8')).toBe('DUMPDATA');
        // It did not go on to monthly/ after daily/ had failed.
        expect(rcloneCalls(calls)).toHaveLength(1);
      });

      it('fails with 4 and no marker when only monthly/ fails, and the next run writes it', () => {
        const dump = seed();

        const first = offsite(['--file', dump], {
          FAKE_RCLONE_FAIL: 'monthly',
        });

        expect(first.status).toBe(4);
        expect(first.stderr).toContain('the upload to monthly/ failed');
        expect(remoteFiles()).toEqual([
          `b2crypt__SENTINELBUCKET/dev/daily/${NAME}.age`,
        ]);
        expect(markers()).toEqual([]);
        expect(tmpFiles()).toEqual([]);

        expect(offsite(['--file', dump]).status).toBe(0);
        expect(markers()).toEqual([`.offsite-monthly-${month()}`]);
        expect(remoteFiles().some((file) => file.includes('/monthly/'))).toBe(
          true,
        );
      });

      it('fails with 3 and sends nothing when the encryption fails', () => {
        const dump = seed();

        const { status, calls } = offsite(['--file', dump], {
          FAKE_AGE_FAIL: '1',
        });

        expect(status).toBe(3);
        expect(rcloneCalls(calls)).toEqual([]);
        expect(tmpFiles()).toEqual([]);
        expect(readFileSync(dump, 'utf8')).toBe('DUMPDATA');
      });

      it('--latest takes the newest dump of the stack and skips the safety and other dumps', () => {
        seed('pss-dev-20261201T033000Z.dump', 'OLD');
        seed('pss-dev-20261207T033000Z.dump', 'NEWEST');
        seed('pss-dev-prerestore-20261208T100000Z.dump', 'SAFETY');
        seed('pss-prod-20261208T033000Z.dump', 'PROD');

        const { status } = offsite(['--latest']);

        expect(status).toBe(0);
        expect(remoteFiles()).toContain(
          'b2crypt__SENTINELBUCKET/dev/daily/pss-dev-20261207T033000Z.dump.age',
        );
        expect(
          readFileSync(
            join(
              remote,
              'b2crypt__SENTINELBUCKET/dev/daily/pss-dev-20261207T033000Z.dump.age',
            ),
            'utf8',
          ),
        ).toBe('AGE-ENCRYPTED:NEWEST');
        expect(
          remoteFiles().every((file) => !file.includes('prerestore')),
        ).toBe(true);
      });

      it('--latest fails with 1 when the only dumps are safety dumps', () => {
        seed('pss-dev-prerestore-20261208T100000Z.dump');

        const { status, calls } = offsite(['--latest']);

        expect(status).toBe(1);
        expect(rcloneCalls(calls)).toEqual([]);
      });

      it('--latest says so, with exit code 1, when the backup directory does not exist', () => {
        const missing = join(work, 'no-such-dir');

        const { status, output, calls } = run('backup-offsite.sh', [
          '--stack',
          'dev',
          '--backup-dir',
          missing,
          '--config',
          config,
          '--latest',
        ]);

        expect(status).toBe(1);
        expect(output).toContain('no-such-dir');
        expect(rcloneCalls(calls)).toEqual([]);
      });

      it('accepts a rclone remote name with a dot or a plus', () => {
        const dump = seed();
        writeConfig({ target: 'b2.prod+eu:SENTINELBUCKET/dev' });

        expect(offsite(['--file', dump]).status).toBe(0);
        expect(remoteFiles()).toContain(
          `b2.prod+eu__SENTINELBUCKET/dev/daily/${NAME}.age`,
        );
      });

      it('--file accepts a labelled dump of the stack (before a deployment)', () => {
        const dump = seed('pss-dev-predeploy-20261208T090000Z.dump');

        expect(offsite(['--file', dump]).status).toBe(0);
      });

      it('rejects wrong usage with exit code 2 and does nothing', () => {
        const dump = seed();
        const prodDump = seed('pss-prod-20261208T033000Z.dump');
        const other = join(dir, 'notes.txt');
        writeFileSync(other, 'x');
        const cases = [
          ['--file', dump, '--latest'],
          [],
          ['--file', other],
          ['--file', prodDump],
          ['--bogus'],
        ];

        for (const args of cases) {
          const { status, calls } = offsite(args);
          expect(status, args.join(' ')).toBe(2);
          expect(rcloneCalls(calls)).toEqual([]);
        }
        expect(
          run('backup-offsite.sh', ['--stack', 'staging', '--latest']).status,
        ).toBe(2);
      });

      it.each([
        ['no configuration file', () => rmSync(config)],
        [
          'a configuration file others can read',
          () => writeConfig({ envMode: 0o644 }),
        ],
        [
          'an rclone.conf others can read',
          () => writeConfig({ confMode: 0o644 }),
        ],
        ['no rclone.conf', () => writeConfig({ rcloneConf: false })],
        ['no target', () => writeConfig({ target: null })],
        [
          'a target of the other stack',
          () => writeConfig({ target: 'b2crypt:bucket/prod' }),
        ],
        [
          'a local path as the target',
          () => writeConfig({ target: '/srv/elsewhere/dev' }),
        ],
        [
          'a bucket without the stack folder',
          () => writeConfig({ target: 'b2crypt:dev' }),
        ],
        [
          'a target with ..',
          () => writeConfig({ target: 'b2crypt:bucket/../dev' }),
        ],
        [
          'a private key in the recipients file',
          () =>
            writeConfig({
              recipients: 'age1publickeypublickey\nAGE-SECRET-KEY-1ABCDEF\n',
            }),
        ],
        [
          'no public key in the recipients file',
          () => writeConfig({ recipients: 'hello\n' }),
        ],
        ['an empty recipients file', () => writeConfig({ recipients: '' })],
      ])('fails with 1 and sends nothing with %s', (_name, spoil) => {
        const dump = seed();
        spoil();

        const { status, output, calls } = offsite(['--file', dump]);

        expect(status).toBe(1);
        expect(output).not.toContain('SENTINEL');
        expect(calls.filter((call) => /^(age|rclone) /.test(call))).toEqual([]);
        expect(readFileSync(dump, 'utf8')).toBe('DUMPDATA');
      });

      it('fails with 1 for an empty or missing dump', () => {
        const empty = seed(NAME, '');

        expect(offsite(['--file', empty]).status).toBe(1);
        expect(
          offsite(['--file', join(dir, 'pss-dev-missing.dump')]).status,
        ).toBe(1);
      });

      it('reads the configuration as data: a command in it is not run', () => {
        const dump = seed();
        const marker = join(work, 'pwned');
        writeFileSync(
          config,
          `PSS_OFFSITE_TARGET=${TARGET}\nPSS_HC_PING_URL=$(touch ${marker})\nTOUCH=\`touch ${marker}\`\n`,
        );
        chmodSync(config, 0o600);

        expect(offsite(['--file', dump]).status).toBe(0);
        expect(nightly().status).toBe(0);
        expect(existsSync(marker)).toBe(false);
      });

      it('exits with code 75 while another upload of the stack runs', () => {
        const dump = seed();
        const { status } = spawnSync(
          'bash',
          [
            '-c',
            `exec 9>"${dir}/.offsite.lock"; flock 9; bash "${join(work, 'scripts', 'backup-offsite.sh')}" --stack dev --backup-dir "${dir}" --config "${config}" --file "${dump}"; exit $?`,
          ],
          { encoding: 'utf8', env: env() },
        );

        expect(status).toBe(75);
        expect(remoteFiles()).toEqual([]);
      });

      it('only ever uses rclone copyto, never lists, reads or deletes, and is not verbose', () => {
        const dump = seed();
        const runs = [
          offsite(['--file', dump]),
          offsite(['--file', dump], { FAKE_RCLONE_FAIL: 'daily' }),
          offsite(['--file', dump], { FAKE_AGE_FAIL: '1' }),
          offsite(['--latest']),
        ];

        const all = runs.flatMap((result) => rcloneCalls(result.calls));
        expect(all.length).toBeGreaterThan(0);
        for (const call of all) {
          const args = call.split(' ').slice(1);
          expect(args[0]).toBe('copyto');
          expect(args).toContain('--no-check-dest');
          const forbidden = new Set([
            'sync',
            'move',
            'moveto',
            'delete',
            'deletefile',
            'purge',
            'cleanup',
            'rmdir',
            'rmdirs',
            'ls',
            'lsf',
            'lsl',
            'lsd',
            'lsjson',
            'cat',
            'copy',
            'check',
            'mount',
            '-v',
            '-vv',
            '--verbose',
            '--dump',
            '--progress',
          ]);
          expect(args.filter((arg) => forbidden.has(arg))).toEqual([]);
        }
      });

      it('never prints a value from the configuration', () => {
        const dump = seed();
        const outputs = [
          offsite(['--file', dump]),
          offsite(['--file', dump], { FAKE_RCLONE_FAIL: 'daily' }),
          offsite(['--file', dump], { FAKE_AGE_FAIL: '1' }),
          offsite(['--file', join(dir, 'pss-dev-missing.dump')]),
        ];

        for (const result of outputs) {
          expect(result.output).not.toMatch(/SENTINEL|hc-ping|b2crypt/);
        }
      });
    });

    describe('backup-nightly.sh', () => {
      const pingConfigs = (calls: string[]) =>
        calls
          .filter((call) => call.startsWith('curl-config '))
          .map((call) =>
            call.replace('curl-config url = ', '').replaceAll('"', ''),
          );

      it('pings /start, makes the local backup, sends the copy, pings /0, in this order', () => {
        const { status, calls, output } = nightly();

        expect(status).toBe(0);
        expect(
          prefixes(calls).filter((word) => !word.startsWith('rclone-')),
        ).toEqual([
          'curl',
          'curl-config',
          'backup-db',
          'age',
          'rclone',
          'rclone',
          'curl',
          'curl-config',
        ]);
        expect(pingConfigs(calls)).toEqual([`${PING}/start`, `${PING}/0`]);
        expect(calls.find((call) => call.startsWith('backup-db '))).toBe(
          `backup-db --stack dev --backup-dir ${dir}`,
        );
        expect(remoteFiles()).toContain(
          `b2crypt__SENTINELBUCKET/dev/daily/${NAME}.age`,
        );
        // The address of the ping is only in the curl config on stdin, not in the arguments
        // or in the output.
        expect(
          calls.filter((call) => call.startsWith('curl ')).join('\n'),
        ).not.toContain('SENTINEL');
        expect(output).not.toMatch(/SENTINEL|hc-ping/);
      });

      it('sends the dump that backup-db.sh has just made', () => {
        seed('pss-dev-20260101T033000Z.dump', 'OLDER');

        nightly([], { FAKE_DUMP_NAME: 'pss-dev-20261209T033000Z.dump' });

        expect(remoteFiles()).toContain(
          'b2crypt__SENTINELBUCKET/dev/daily/pss-dev-20261209T033000Z.dump.age',
        );
      });

      it.each([
        [1, 'a failure'],
        [75, 'a backup or a restore running'],
      ])(
        'stops after backup-db.sh fails with %i (%s): no copy, ping with that code',
        (code) => {
          const { status, calls } = nightly([], { FAKE_DB_EXIT: String(code) });

          expect(status).toBe(code);
          expect(calls.some((call) => /^(age|rclone) /.test(call))).toBe(false);
          expect(pingConfigs(calls)).toEqual([
            `${PING}/start`,
            `${PING}/${code}`,
          ]);
        },
      );

      it('pings the code of the failed copy: 4 for the upload, 3 for the encryption', () => {
        const upload = nightly([], { FAKE_RCLONE_FAIL: 'daily' });
        expect(upload.status).toBe(4);
        expect(pingConfigs(upload.calls).at(-1)).toBe(`${PING}/4`);

        writeFileSync(log, '');
        const encryption = nightly([], { FAKE_AGE_FAIL: '1' });
        expect(encryption.status).toBe(3);
        expect(pingConfigs(encryption.calls).at(-1)).toBe(`${PING}/3`);
        // The local dump exists in both cases.
        expect(existsSync(join(dir, NAME))).toBe(true);
      });

      it('reports a configuration problem of the copy as failure 1, after the local backup', () => {
        writeConfig({ rcloneConf: false });

        const { status, calls } = nightly();

        expect(status).toBe(1);
        expect(calls.some((call) => call.startsWith('backup-db '))).toBe(true);
        expect(pingConfigs(calls).at(-1)).toBe(`${PING}/1`);
      });

      it('works without a ping address: no curl at all', () => {
        writeConfig({ ping: null });

        const { status, calls } = nightly();

        expect(status).toBe(0);
        expect(calls.some((call) => call.startsWith('curl'))).toBe(false);
        expect(remoteFiles().length).toBeGreaterThan(0);
      });

      it('goes on when healthchecks cannot be reached, and says so without the address', () => {
        const { status, output, calls } = nightly([], { FAKE_CURL_FAIL: '1' });

        expect(status).toBe(0);
        expect(output).toContain(
          'the healthchecks ping (start) did not go through',
        );
        expect(output).not.toMatch(/SENTINEL|hc-ping/);
        expect(remoteFiles().length).toBeGreaterThan(0);
        expect(calls.filter((call) => call.startsWith('curl '))).toHaveLength(
          2,
        );
      });

      it('keeps the exit code of the failed step when the failure ping does not go through', () => {
        const { status } = nightly([], {
          FAKE_DB_EXIT: '1',
          FAKE_CURL_FAIL: '1',
        });

        expect(status).toBe(1);
      });

      it('does not ping an address that is not a plain https URL', () => {
        writeConfig({ ping: 'http://hc-ping.com/SENTINELUUID' });

        const { status, output, calls } = nightly();

        expect(status).toBe(0);
        expect(output).toContain('the ping is off');
        expect(output).not.toContain('SENTINEL');
        expect(calls.some((call) => call.startsWith('curl'))).toBe(false);
      });

      it('rejects wrong usage with exit code 2 and no ping', () => {
        for (const args of [['--bogus'], ['--stack', 'staging']]) {
          const result = run('backup-nightly.sh', args);
          expect(result.status).toBe(2);
          expect(result.calls).toEqual([]);
        }
      });
    });
  },
);
