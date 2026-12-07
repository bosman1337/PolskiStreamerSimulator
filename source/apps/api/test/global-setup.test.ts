import { execFileSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import setup from './global-setup.js';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const migrator = vi.mocked(execFileSync);
const savedEnv = { ...process.env };

beforeEach(() => {
  migrator.mockReset();
});

afterEach(() => {
  process.env = { ...savedEnv };
});

describe('global setup of the DB tests', () => {
  it.each(['pss_latest', 'pss', 'pss_test_prod'])(
    'does not call the migrator for database %s',
    (name) => {
      process.env.TEST_DATABASE_URL = `postgresql://pss:pss@localhost:5432/${name}`;

      expect(() => setup()).toThrow('Refusing to run API tests');
      expect(migrator).not.toHaveBeenCalled();
    },
  );

  it('migrates the test database, not the DATABASE_URL of the shell', () => {
    process.env.TEST_DATABASE_URL =
      'postgresql://pss:pss@localhost:5432/ci_test';
    process.env.DATABASE_URL = 'postgresql://pss:pss@localhost:5432/pss_latest';

    setup();

    expect(migrator).toHaveBeenCalledOnce();
    const [, args, options] = migrator.mock.calls[0] ?? [];
    expect(args).toEqual([
      expect.stringContaining('prisma'),
      'migrate',
      'deploy',
    ]);
    expect(options?.env?.DATABASE_URL).toBe(
      'postgresql://pss:pss@localhost:5432/ci_test',
    );
  });

  it('explains how to start a database when the migration fails', () => {
    delete process.env.TEST_DATABASE_URL;
    migrator.mockImplementation(() => {
      throw Object.assign(new Error('failed'), {
        stderr: 'connection refused',
      });
    });

    expect(() => setup()).toThrow(/docker run .*postgres:17-alpine/s);
    expect(() => setup()).toThrow(/connection refused/);
  });
});
