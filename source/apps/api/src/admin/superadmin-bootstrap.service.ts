import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { AppConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import { DatabaseService } from '../database/database.service.js';
import { PasswordService } from './password.service.js';

/** The API cannot run as configured; the start stops. The message holds no value. */
export class SuperadminSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SuperadminSetupError';
  }
}

/**
 * Makes the superadmin of docs/14-admin-auth.md: created from the environment when the
 * table has none, and put back to the environment password when SUPERADMIN_RESET is true.
 */
@Injectable()
export class SuperadminBootstrap implements OnApplicationBootstrap {
  private readonly logger = new Logger(SuperadminBootstrap.name);
  private done: Promise<void> | undefined;

  constructor(
    private readonly database: DatabaseService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly passwords: PasswordService,
  ) {}

  /**
   * Runs at start. A database that does not answer does not stop the API (the health check
   * reports it, and the first login tries again); a configuration that cannot work does.
   */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.ensure(true);
    } catch (error) {
      if (error instanceof SuperadminSetupError) throw error;
      this.logger.warn(
        `The superadmin could not be checked at start (${error instanceof Error ? error.name : 'unknown error'}); the next login tries again`,
      );
    }
  }

  /**
   * Does the work once; a failure is not remembered, so the next call tries again. Only the
   * start (`atStart`) may stop the API for a login held by an admin: a login that runs the
   * work later (the database did not answer at start) must not fail because of it
   * (docs/22-admin-accounts.md), so it gets the warning and the superadmin is left as it is.
   */
  ensure(atStart = false): Promise<void> {
    this.done ??= this.run(atStart).catch((error: unknown) => {
      this.done = undefined;
      throw error;
    });
    return this.done;
  }

  private async run(atStart: boolean): Promise<void> {
    const client = this.database.client;
    const wanted = this.config.superadmin;
    const existing = await client.admin.findFirst({
      where: { role: 'superadmin' },
      select: { id: true },
    });

    // The login of the environment may be held by an admin account (docs/22-admin-accounts.md,
    // "The environment's superadmin and the admins"): neither the creation nor the reset can
    // give it to the superadmin then, and trying would fail on the unique login at every login.
    // Only a reset and a missing superadmin need the login, so only they are checked.
    if (wanted !== null && (existing === null || wanted.reset)) {
      if (await this.heldByAnAdmin(wanted.login)) {
        const message =
          'SUPERADMIN_LOGIN is the login of an admin account: the superadmin is left as it is. Use another login, or remove that admin';
        if (this.config.production && atStart) {
          throw new SuperadminSetupError(message);
        }
        this.logger.warn(message);
        return;
      }
    }

    if (existing === null) {
      if (wanted === null) {
        const message =
          'There is no superadmin: set SUPERADMIN_LOGIN and SUPERADMIN_INITIAL_PASSWORD';
        if (this.config.production) throw new SuperadminSetupError(message);
        this.logger.warn(message);
        return;
      }
      const result = await client.admin.createMany({
        data: [
          {
            login: wanted.login,
            passwordHash: await this.passwords.hash(wanted.initialPassword),
            role: 'superadmin',
            mustChangePassword: true,
          },
        ],
        // Two instances starting together: the second one finds the first one's row.
        skipDuplicates: true,
      });
      if (result.count > 0)
        this.logger.log('The superadmin account was created');
      return;
    }

    if (wanted?.reset === true) {
      await client.$transaction([
        client.admin.update({
          where: { id: existing.id },
          data: {
            login: wanted.login,
            passwordHash: await this.passwords.hash(wanted.initialPassword),
            mustChangePassword: true,
            failedLogins: 0,
            lockedUntil: null,
          },
        }),
        client.adminSession.deleteMany({ where: { adminId: existing.id } }),
      ]);
      this.logger.warn(
        'SUPERADMIN_RESET is true: the superadmin password was restored and a change is forced. Remove SUPERADMIN_RESET and deploy again',
      );
    }
  }

  /** An account with this login that is not the superadmin's. */
  private async heldByAnAdmin(login: string): Promise<boolean> {
    const holder = await this.database.client.admin.findUnique({
      where: { login },
      select: { role: true },
    });
    return holder !== null && holder.role !== 'superadmin';
  }
}
