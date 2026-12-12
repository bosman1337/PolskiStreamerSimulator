import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config/app-config.js';
import type { DatabaseService } from '../database/database.service.js';
import type { PasswordService } from './password.service.js';
import {
  SuperadminBootstrap,
  SuperadminSetupError,
} from './superadmin-bootstrap.service.js';

// The cases that need a database that fails or an environment that cannot work; what the
// bootstrap does to the rows is in admin-auth.db.test.ts.

const findFirst = vi.fn();
const createMany = vi.fn();
const database = {
  client: { admin: { findFirst, createMany } },
} as unknown as DatabaseService;
const passwords = {
  hash: vi.fn(() => Promise.resolve('$argon2id$a-hash')),
} as unknown as PasswordService;

function bootstrapFor(config: Partial<AppConfig>): SuperadminBootstrap {
  return new SuperadminBootstrap(
    database,
    { production: false, superadmin: null, ...config } as AppConfig,
    passwords,
  );
}

const superadmin = {
  login: 'owner',
  initialPassword: 'the first password of the owner',
  reset: false,
};

beforeEach(() => {
  findFirst.mockReset();
  createMany.mockReset();
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SuperadminBootstrap', () => {
  it('does not stop the API when the database does not answer at start, and tries again later', async () => {
    findFirst.mockRejectedValueOnce(new Error('connection refused'));
    createMany.mockResolvedValue({ count: 1 });
    findFirst.mockResolvedValueOnce(null);
    const bootstrap = bootstrapFor({ superadmin });

    await expect(bootstrap.onApplicationBootstrap()).resolves.toBeUndefined();
    expect(createMany).not.toHaveBeenCalled();
    await bootstrap.ensure();

    expect(createMany).toHaveBeenCalledOnce();
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.stringContaining('could not be checked at start'),
    );
  });

  it('does not put the text of the failure in the log', async () => {
    findFirst.mockRejectedValueOnce(
      new Error(
        'password authentication failed for user "pss" with SECRETPASSWORD',
      ),
    );

    await bootstrapFor({ superadmin }).onApplicationBootstrap();

    const logged = vi.mocked(Logger.prototype.warn).mock.calls.join(' ');
    expect(logged).not.toContain('SECRETPASSWORD');
  });

  it('does the work once', async () => {
    findFirst.mockResolvedValue({ id: 'an-id' });
    const bootstrap = bootstrapFor({ superadmin });

    await bootstrap.ensure();
    await bootstrap.ensure();

    expect(findFirst).toHaveBeenCalledOnce();
  });

  it('stops the start in production when there is no superadmin and nothing to make one from', async () => {
    findFirst.mockResolvedValue(null);

    await expect(
      bootstrapFor({ production: true }).onApplicationBootstrap(),
    ).rejects.toBeInstanceOf(SuperadminSetupError);
  });

  it('only warns outside production', async () => {
    findFirst.mockResolvedValue(null);

    await expect(
      bootstrapFor({ production: false }).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.stringContaining('There is no superadmin'),
    );
    expect(createMany).not.toHaveBeenCalled();
  });

  it('does not make a superadmin when one exists, whatever the environment holds', async () => {
    findFirst.mockResolvedValue({ id: 'an-id' });

    await bootstrapFor({ superadmin }).ensure();

    expect(createMany).not.toHaveBeenCalled();
    expect(passwords.hash).not.toHaveBeenCalled();
  });
});
