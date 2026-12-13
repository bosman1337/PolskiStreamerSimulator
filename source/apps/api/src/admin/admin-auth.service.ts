import { Inject, Injectable } from '@nestjs/common';
import type { AdminSession } from '@pss/shared';
import { Logger } from '@nestjs/common';
import type { AppConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import { DatabaseService } from '../database/database.service.js';
import type { Admin } from '../generated/prisma/client.js';
import { normalizeLogin } from './admin-login.js';
import {
  accountLocked,
  badNewPassword,
  invalidCredentials,
  unauthorized,
  wrongCurrentPassword,
} from './admin-errors.js';
import { LOCK_DURATION_MS, MAX_FAILED_LOGINS } from './admin-policy.js';
import {
  AdminSessionsService,
  type AuthenticatedAdmin,
  type IssuedSession,
} from './admin-sessions.service.js';
import { Clock } from './clock.js';
import { newPasswordProblem } from './password-policy.js';
import { PasswordService } from './password.service.js';
import { SuperadminBootstrap } from './superadmin-bootstrap.service.js';

/** The answer to a login or a password change: who, and the session to give the browser. */
export interface SignedIn {
  session: AdminSession;
  issued: IssuedSession;
}

export function toAdminSession(admin: {
  login: string;
  role: AdminSession['role'];
  mustChangePassword: boolean;
}): AdminSession {
  return {
    login: admin.login,
    role: admin.role,
    mustChangePassword: admin.mustChangePassword,
  };
}

@Injectable()
export class AdminAuthService {
  private readonly logger = new Logger(AdminAuthService.name);

  constructor(
    private readonly database: DatabaseService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly passwords: PasswordService,
    private readonly sessions: AdminSessionsService,
    private readonly superadmin: SuperadminBootstrap,
  ) {}

  /**
   * Signs an admin in. An unknown login and a wrong password answer the same (and take about
   * the same time). A locked account is refused before its password is looked at.
   */
  async login(rawLogin: string, password: string): Promise<SignedIn> {
    // The superadmin may not exist yet when the database was not reachable at start.
    await this.superadmin.ensure();
    const client = this.database.client;
    const now = this.clock.now();

    const admin = await client.admin.findUnique({
      where: { login: normalizeLogin(rawLogin) },
    });
    if (admin === null) {
      await this.passwords.spendTime(password);
      throw invalidCredentials();
    }
    if (admin.lockedUntil !== null && admin.lockedUntil > now) {
      throw accountLocked(secondsUntil(admin.lockedUntil, now));
    }

    if (!(await this.passwords.verify(admin.passwordHash, password))) {
      throw await this.failedLogin(admin);
    }

    await this.sessions.deleteExpired();
    // The rest holds the row on the hash that was verified (docs/22-admin-accounts.md, "Races
    // with the account's own calls"): a reset or a removal that came after the password was read
    // leaves no row, so no session is made out of the old password, and the foreign key of the
    // session is never met by a removed account.
    const issued = await client.$transaction(async (tx) => {
      const held = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "admins"
        WHERE "id" = ${admin.id}::uuid AND "password_hash" = ${admin.passwordHash}
        FOR UPDATE`;
      if (held.length === 0) return null;
      if (admin.failedLogins > 0 || admin.lockedUntil !== null) {
        await tx.admin.update({
          where: { id: admin.id },
          data: { failedLogins: 0, lockedUntil: null },
        });
      }
      return this.sessions.create(admin.id, tx);
    });
    // Not a failed login: the password was right when it was read.
    if (issued === null) throw invalidCredentials();
    return { session: toAdminSession(admin), issued };
  }

  /**
   * Counts a failed login in one statement, so two wrong passwords at the same time cannot
   * both read "4" and write "5". The fifth sets the lock. A count that is left over from a
   * lock that has run out starts again from one. A row that is locked already is not touched
   * (the lock is not extended by calls that were under way when it was set).
   */
  private async failedLogin(admin: Admin): Promise<Error> {
    const now = this.clock.now();
    const lockedUntil = new Date(now.getTime() + LOCK_DURATION_MS);
    const rows = await this.database.client.$queryRaw<
      { locked_until: Date | null }[]
    >`UPDATE "admins" SET
        "failed_logins" = CASE
          WHEN "locked_until" IS NOT NULL AND "locked_until" <= ${now}::timestamptz THEN 1
          ELSE "failed_logins" + 1 END,
        "locked_until" = CASE
          WHEN (CASE
                  WHEN "locked_until" IS NOT NULL AND "locked_until" <= ${now}::timestamptz THEN 1
                  ELSE "failed_logins" + 1 END) >= ${MAX_FAILED_LOGINS}::int
          THEN ${lockedUntil}::timestamptz
          ELSE NULL END,
        "updated_at" = ${now}::timestamptz
      WHERE "id" = ${admin.id}::uuid
        AND ("locked_until" IS NULL OR "locked_until" <= ${now}::timestamptz)
      RETURNING "locked_until"`;

    const row = rows[0];
    if (row === undefined) {
      // Locked by a call that was faster; read when the lock ends.
      const current = await this.database.client.admin.findUnique({
        where: { id: admin.id },
        select: { lockedUntil: true },
      });
      return accountLocked(
        secondsUntil(current?.lockedUntil ?? lockedUntil, now),
      );
    }
    if (row.locked_until !== null) {
      this.logger.warn(
        `Admin account ${admin.id} is locked after failed logins`,
      );
      return accountLocked(secondsUntil(row.locked_until, now));
    }
    return invalidCredentials();
  }

  /**
   * Replaces the password of the caller. The other sessions of the admin end and the caller
   * gets a new one, so a session that was stolen earlier is no use after the change.
   */
  async changePassword(
    caller: AuthenticatedAdmin,
    currentPassword: string,
    newPassword: string,
  ): Promise<SignedIn> {
    const admin = await this.database.client.admin.findUnique({
      where: { id: caller.id },
    });
    if (admin === null) throw unauthorized();

    if (!(await this.passwords.verify(admin.passwordHash, currentPassword))) {
      throw wrongCurrentPassword();
    }
    const problem = newPasswordProblem(newPassword, currentPassword);
    if (problem !== null) throw badNewPassword(problem);

    const passwordHash = await this.passwords.hash(newPassword);
    // Only on the hash that was verified: a reset or a removal that came meanwhile ended the
    // session of the caller, and must not be undone by this write (docs/22-admin-accounts.md).
    const issued = await this.database.client.$transaction(async (tx) => {
      const { count } = await tx.admin.updateMany({
        where: { id: admin.id, passwordHash: admin.passwordHash },
        data: {
          passwordHash,
          mustChangePassword: false,
          failedLogins: 0,
          lockedUntil: null,
        },
      });
      if (count === 0) return null;
      await tx.adminSession.deleteMany({ where: { adminId: admin.id } });
      return this.sessions.create(admin.id, tx);
    });
    if (issued === null) throw unauthorized();
    return {
      session: toAdminSession({ ...admin, mustChangePassword: false }),
      issued,
    };
  }

  /** Whether a session cookie should be marked Secure (production runs on HTTPS only). */
  get secureCookie(): boolean {
    return this.config.production;
  }
}

/** Whole seconds until a moment, at least one, for `Retry-After`. */
export function secondsUntil(moment: Date, now: Date): number {
  return Math.max(1, Math.ceil((moment.getTime() - now.getTime()) / 1000));
}
