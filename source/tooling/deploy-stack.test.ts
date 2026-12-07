import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  *" run "*) exit "\${FAKE_MIGRATE_EXIT:-0}" ;;
  *"--wait-timeout"*) exit "\${FAKE_UP_EXIT:-0}" ;;
esac
exit 0
`;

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
    writeFileSync(join(stack, 'compose.yml'), 'name: test\n');
    writeFileSync(join(stack, '.env'), 'POSTGRES_PASSWORD=not-a-real-secret\n');
    writeFileSync(join(bin, 'docker'), FAKE_DOCKER);
    chmodSync(join(bin, 'docker'), 0o755);
    writeFileSync(log, '');
  });

  afterEach(() => {
    rmSync(work, { recursive: true, force: true });
  });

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
      .filter((line) => line && !line.startsWith('compose version'));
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
      'pull',
      'up --detach --wait postgres',
      'run --rm --no-TTY migrate',
      'up --detach --wait --wait-timeout 180',
      'ps --quiet api',
      'ps',
    ]);
  });

  it('skips the pull with --no-pull', () => {
    const { status, calls } = deploy(['--no-pull']);

    expect(status).toBe(0);
    expect(calls.some((call) => call.endsWith(' pull'))).toBe(false);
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
    expect(calls.filter((call) => !call.startsWith('compose version'))).toEqual(
      [],
    );
  });

  it('rejects an unknown option and a bad tag with exit code 2', () => {
    expect(deploy(['--bogus']).status).toBe(2);
    expect(deploy(['--tag', 'a b; rm -rf /']).status).toBe(2);
  });

  it('fails with exit code 1 when the env file is missing', () => {
    rmSync(join(stack, '.env'));

    expect(deploy([]).status).toBe(1);
  });

  it('never prints the env file', () => {
    const { stdout, stderr } = deploy([], { FAKE_MIGRATE_EXIT: '1' });

    expect(stdout + stderr).not.toContain('not-a-real-secret');
  });
});
