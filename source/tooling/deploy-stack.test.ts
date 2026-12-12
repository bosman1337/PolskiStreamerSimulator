import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Guards scripts/deploy-stack.sh: the order of the steps and, above all, that a
// failed migration stops the deploy before the stack is started. A fake `docker`
// in PATH records the calls and fails on request; `flock` is the real one.
const script = fileURLToPath(
  new URL('../../scripts/deploy-stack.sh', import.meta.url),
);
const hasTools = ['bash', 'flock'].every(
  (tool) => spawnSync('sh', ['-c', `command -v ${tool}`]).status === 0,
);

const FAKE_DOCKER = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_DOCKER_LOG"
case "$*" in
  "network inspect"*) exit "\${FAKE_NETWORK_EXIT:-0}" ;;
  *"ps --quiet api"*) [ -z "\${FAKE_PREV_IMAGE:-}" ] || echo apictr; exit 0 ;;
  "inspect"*"Config.Image"*) echo "\${FAKE_PREV_IMAGE:-}"; exit 0 ;;
  *" run "*) exit "\${FAKE_MIGRATE_EXIT:-0}" ;;
  *"--wait-timeout"*) exit "\${FAKE_UP_EXIT:-0}" ;;
esac
exit 0
`;

// What the preflight asks Docker; the tests look at the calls that come after it.
const PROBES = /^(compose version|info$|network inspect)/;

describe.skipIf(!hasTools)('scripts/deploy-stack.sh', () => {
  let work: string;
  let stack: string;
  let log: string;

  beforeEach(() => {
    work = mkdtempSync(join(tmpdir(), 'pss-deploy-'));
    stack = join(work, 'stack');
    log = join(work, 'docker.log');
    const bin = join(work, 'bin');
    spawnSync('mkdir', ['-p', stack, bin]);
    writeFileSync(
      join(stack, 'compose.yml'),
      'name: test\n# networks: pss-proxy (external)\n',
    );
    writeEnv({});
    writeFileSync(join(bin, 'docker'), FAKE_DOCKER);
    chmodSync(join(bin, 'docker'), 0o755);
    writeFileSync(log, '');
  });

  afterEach(() => {
    rmSync(work, { recursive: true, force: true });
  });

  function writeEnv(overrides: Record<string, string | null>): void {
    const values: Record<string, string | null> = {
      PSS_IMAGE_PREFIX: 'ghcr.io/example/pss',
      PSS_TAG: 'filetag',
      POSTGRES_USER: 'pss',
      POSTGRES_PASSWORD: 'not-a-real-secret',
      POSTGRES_DB: 'pss',
      ...overrides,
    };
    writeFileSync(
      join(stack, '.env'),
      Object.entries(values)
        .filter(([, value]) => value !== null)
        .map(([name, value]) => `${name}=${value}`)
        .join('\n') + '\n',
    );
  }

  function deploy(args: string[], env: Record<string, string> = {}) {
    const result = spawnSync('bash', [script, '--dir', stack, ...args], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${join(work, 'bin')}:${process.env.PATH}`,
        FAKE_DOCKER_LOG: log,
        ...env,
      },
    });
    const calls = readFileSync(log, 'utf8')
      .split('\n')
      .filter((line) => line && !PROBES.test(line));
    return { ...result, calls };
  }

  it('pulls, starts PostgreSQL, migrates and only then starts the stack', () => {
    const { status, calls } = deploy(['--tag', 'abc123']);

    expect(status).toBe(0);
    expect(
      calls.map((call) =>
        call.replace(/^compose --env-file \.env -f compose\.yml /, ''),
      ),
    ).toEqual([
      'ps --quiet api',
      '--profile migrate pull',
      'up --detach --wait postgres',
      'run --rm --no-TTY migrate',
      'up --detach --wait --wait-timeout 180',
      'ps --quiet api',
      'ps',
    ]);
  });

  it('skips the pull with --no-pull and forbids a pull of the migrate image too', () => {
    const { status, calls } = deploy(['--no-pull']);

    expect(status).toBe(0);
    expect(calls.some((call) => call.endsWith(' pull'))).toBe(false);
    expect(
      calls.some((call) =>
        call.endsWith(' run --rm --no-TTY --pull never migrate'),
      ),
    ).toBe(true);
  });

  it('pulls the migrate image too, because pull skips services of a profile', () => {
    const { calls } = deploy([]);

    expect(calls.some((call) => call.endsWith(' --profile migrate pull'))).toBe(
      true,
    );
  });

  it('stops with exit code 3 before the stack is started when the migration fails', () => {
    const { status, calls, stderr } = deploy([], { FAKE_MIGRATE_EXIT: '1' });

    expect(status).toBe(3);
    expect(calls.some((call) => call.includes('--wait-timeout'))).toBe(false);
    expect(
      calls.some((call) => call.endsWith(' run --rm --no-TTY migrate')),
    ).toBe(true);
    expect(stderr).toContain('the migration failed; nothing was restarted');
  });

  it('exits with code 4 when the stack does not become healthy', () => {
    const { status, stderr } = deploy([], { FAKE_UP_EXIT: '1' });

    expect(status).toBe(4);
    expect(stderr).toContain('did not become healthy');
  });

  it('prints a rollback command with the previous tag, an absolute script path and an absolute stack directory', () => {
    // Started with relative paths from another directory, as a person would.
    const root = join(script, '..', '..');
    const result = spawnSync(
      'bash',
      [
        'scripts/deploy-stack.sh',
        '--dir',
        relative(root, stack),
        '--tag',
        'newtag',
      ],
      {
        cwd: root,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${join(work, 'bin')}:${process.env.PATH}`,
          FAKE_DOCKER_LOG: log,
          FAKE_UP_EXIT: '1',
          FAKE_PREV_IMAGE: 'ghcr.io/example/pss-api:oldtag',
        },
      },
    );

    expect(result.status).toBe(4);
    expect(result.stderr).toContain(
      'API image before this deploy: ghcr.io/example/pss-api:oldtag',
    );
    const line = result.stderr
      .split('\n')
      .find((text) => text.includes('roll back with:'));
    expect(line).toBeDefined();
    const command = line!.split('roll back with: ')[1];
    expect(command).toMatch(/^\/.*deploy-stack\.sh --dir \/.* --tag oldtag$/);
    // The directory and the script exist, so the printed command works as it is.
    const [scriptPath, , dirPath] = command.split(' ');
    expect(readFileSync(scriptPath, 'utf8')).toContain('deploy-stack');
    expect(readFileSync(join(dirPath, 'compose.yml'), 'utf8')).toContain(
      'name: test',
    );
  });

  it('prints no rollback command on the first deploy, when no API ran before', () => {
    const { status, stderr } = deploy([], { FAKE_UP_EXIT: '1' });

    expect(status).toBe(4);
    expect(stderr).not.toContain('roll back with');
  });

  it('exits with code 75 and starts nothing while another deploy of the stack runs', () => {
    // The outer shell holds the lock; the script opens the lock file on its own.
    const { status, stderr } = spawnSync(
      'bash',
      [
        '-c',
        `exec 9>"${stack}/.deploy.lock"; flock 9; bash "${script}" --dir "${stack}"; exit $?`,
      ],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${join(work, 'bin')}:${process.env.PATH}`,
          FAKE_DOCKER_LOG: log,
        },
      },
    );

    expect(status).toBe(75);
    expect(stderr).toContain('another deploy of this stack is running');
    const calls = readFileSync(log, 'utf8').split('\n').filter(Boolean);
    expect(calls.filter((call) => !PROBES.test(call))).toEqual([]);
  });

  it('rejects an unknown option and a bad tag with exit code 2', () => {
    expect(deploy(['--bogus']).status).toBe(2);
    expect(deploy(['--tag', 'a b; rm -rf /']).status).toBe(2);
  });

  it('fails with exit code 1 when the env file is missing', () => {
    rmSync(join(stack, '.env'));

    expect(deploy([]).status).toBe(1);
  });

  describe('preflight: exit code 1 with a clear message, before anything is touched', () => {
    const touchesNothing = (calls: string[]) => expect(calls).toEqual([]);

    it('reports a missing network pss-proxy instead of failing later with code 4', () => {
      const { status, stderr, calls } = deploy([], { FAKE_NETWORK_EXIT: '1' });

      expect(status).toBe(1);
      expect(stderr).toContain('pss-proxy does not exist');
      expect(stderr).toContain('docker network create pss-proxy');
      touchesNothing(calls);
    });

    it('does not ask for the network when the compose file does not use it', () => {
      writeFileSync(join(stack, 'compose.yml'), 'name: test\n');

      expect(deploy([], { FAKE_NETWORK_EXIT: '1' }).status).toBe(0);
    });

    it.each(['PSS_IMAGE_PREFIX', 'PSS_TAG', 'POSTGRES_PASSWORD'])(
      'reports %s when it is not set',
      (name) => {
        writeEnv({ [name]: null });

        const { status, stderr, calls } = deploy([]);

        expect(status).toBe(1);
        expect(stderr).toContain(`${name} is not set`);
        touchesNothing(calls);
      },
    );

    it('does not need PSS_TAG in the env file when --tag is given', () => {
      writeEnv({ PSS_TAG: null });

      expect(deploy(['--tag', 'abc']).status).toBe(0);
    });

    it('takes a variable of the environment before the env file, like Compose', () => {
      writeEnv({ PSS_TAG: null });

      expect(deploy([], { PSS_TAG: 'fromenv' }).status).toBe(0);
    });

    it('refuses a placeholder from the example file', () => {
      writeEnv({ POSTGRES_PASSWORD: 'replace-with-a-generated-password' });

      const { status, stderr } = deploy([]);

      expect(status).toBe(1);
      expect(stderr).toContain('POSTGRES_PASSWORD still has the placeholder');
    });

    it.each(['pa@ss', 'a/b', 'x:y', 'p ss', 'p%40', 'a#b', 'q?r'])(
      'refuses the password %j because it would break DATABASE_URL, without printing it',
      (password) => {
        writeEnv({ POSTGRES_PASSWORD: `"${password}"` });

        const { status, stdout, stderr, calls } = deploy([]);

        expect(status).toBe(1);
        expect(stderr).toContain(
          'POSTGRES_PASSWORD must use only letters, digits',
        );
        expect(stdout + stderr).not.toContain(password);
        touchesNothing(calls);
      },
    );

    it('accepts the password that openssl rand -hex 24 makes, also in quotes', () => {
      writeEnv({ POSTGRES_PASSWORD: `'${'ab12'.repeat(12)}'` });

      expect(deploy([]).status).toBe(0);
    });

    it('also checks the database user and name', () => {
      writeEnv({ POSTGRES_DB: 'p@ss' });

      const { status, stderr } = deploy([]);

      expect(status).toBe(1);
      expect(stderr).toContain('POSTGRES_DB must use only');
    });

    it('reports a Docker that does not answer', () => {
      writeFileSync(
        join(work, 'bin', 'docker'),
        `#!/usr/bin/env bash
[ "$1" = compose ] && exit 0
exit 1
`,
      );

      const { status, stderr } = deploy([]);

      expect(status).toBe(1);
      expect(stderr).toContain('cannot talk to Docker');
    });
  });

  it('never prints the env file', () => {
    const { stdout, stderr } = deploy([], { FAKE_MIGRATE_EXIT: '1' });

    expect(stdout + stderr).not.toContain('not-a-real-secret');
  });
});
