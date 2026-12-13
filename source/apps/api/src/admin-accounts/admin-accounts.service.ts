import { Injectable, Logger } from '@nestjs/common';
import type { AdminAccount, AdminAccountList } from '@pss/shared';
import {
  conflict,
  isUniqueViolation,
  notFound,
} from '../admin-content/content-http.js';
import { badNewPassword } from '../admin/admin-errors.js';
import { Clock } from '../admin/clock.js';
import { passwordLength } from '../admin/password-policy.js';
import { PasswordService } from '../admin/password.service.js';
import { DatabaseService } from '../database/database.service.js';
import type { Admin } from '../generated/prisma/client.js';
import { ADMIN_PASSWORD_MIN_LENGTH } from '@pss/shared';

/**
 * The accounts of the admin panel (ADM-2, docs/22-admin-accounts.md): the superadmin lists
 * them, makes an admin with a first password, sets a new first password and removes an admin.
 * No call touches the account of the superadmin, and nothing here holds a lock: every rule is
 * kept by the unique indexes or by the statement that writes (`WHERE id AND role = 'admin'`).
 */
@Injectable()
export class AdminAccountsService {
  private readonly logger = new Logger(AdminAccountsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly clock: Clock,
    private readonly passwords: PasswordService,
  ) {}

  /** Every account, the superadmin first, then the admins by login. */
  async list(): Promise<AdminAccountList> {
    const rows = await this.database.client.admin.findMany();
    const now = this.clock.now();
    const rank = (row: Admin): number => (row.role === 'superadmin' ? 0 : 1);
    rows.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.login < b.login ? -1 : a.login > b.login ? 1 : 0),
    );
    return { items: rows.map((row) => accountOf(row, now)) };
  }

  /** A new admin. The login is normalized and checked by the schema; a taken one is a 409. */
  async create(login: string, password: string): Promise<AdminAccount> {
    checkLength(password);
    const passwordHash = await this.passwords.hash(password);
    try {
      const created = await this.database.client.admin.create({
        data: {
          login,
          passwordHash,
          role: 'admin',
          mustChangePassword: true,
        },
      });
      this.logger.log(`Admin account ${created.id} created`);
      return accountOf(created, this.clock.now());
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('An account has this login already.');
      }
      throw error;
    }
  }

  /**
   * A new first password: the hash, the forced change, no failed logins, no lock, and every
   * session of the account deleted, in one transaction. The superadmin's account is never
   * matched (`role = 'admin'`); when no row matches, a read tells 404 from 409.
   */
  async resetPassword(id: string, password: string): Promise<AdminAccount> {
    checkLength(password);
    const passwordHash = await this.passwords.hash(password);
    const account = await this.database.client.$transaction(async (tx) => {
      const { count } = await tx.admin.updateMany({
        where: { id, role: 'admin' },
        data: {
          passwordHash,
          mustChangePassword: true,
          failedLogins: 0,
          lockedUntil: null,
        },
      });
      if (count === 0) return null;
      await tx.adminSession.deleteMany({ where: { adminId: id } });
      return tx.admin.findUnique({ where: { id } });
    });
    if (account === null) throw await this.whyNotChanged(id);
    this.logger.log(`Admin account ${id} password reset`);
    return accountOf(account, this.clock.now());
  }

  /** Removes an admin; the sessions go with the row (the foreign key cascades). */
  async remove(id: string): Promise<void> {
    const { count } = await this.database.client.admin.deleteMany({
      where: { id, role: 'admin' },
    });
    if (count === 0) throw await this.whyNotChanged(id);
    this.logger.log(`Admin account ${id} removed`);
  }

  /** The write matched no admin: the account is the superadmin's (409) or there is none (404). */
  private async whyNotChanged(id: string): Promise<Error> {
    const row = await this.database.client.admin.findUnique({
      where: { id },
      select: { id: true },
    });
    return row === null
      ? notFound()
      : conflict('The account of the superadmin cannot be changed here.');
  }
}

/** A password shorter than the minimum is a 422, whoever the account is. */
function checkLength(password: string): void {
  if (passwordLength(password) < ADMIN_PASSWORD_MIN_LENGTH) {
    throw badNewPassword('password_too_short');
  }
}

export function accountOf(row: Admin, now: Date): AdminAccount {
  return {
    id: row.id,
    login: row.login,
    role: row.role,
    mustChangePassword: row.mustChangePassword,
    lockedUntil:
      row.lockedUntil !== null && row.lockedUntil > now
        ? row.lockedUntil.toISOString()
        : null,
    createdAt: row.createdAt.toISOString(),
  };
}
