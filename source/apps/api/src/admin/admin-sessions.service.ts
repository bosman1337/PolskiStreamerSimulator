import { Inject, Injectable } from '@nestjs/common';
import type { AdminRole } from '@pss/shared';
import type { AppConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import { DatabaseService } from '../database/database.service.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import {
  LAST_SEEN_STEP_MS,
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
} from './admin-policy.js';
import { Clock } from './clock.js';
import { hashSessionToken, newSessionToken } from './session-cookie.js';

/** Who a valid session belongs to. What a guard puts on the request. */
export interface AuthenticatedAdmin {
  sessionId: string;
  id: string;
  login: string;
  role: AdminRole;
  mustChangePassword: boolean;
}

/** A session just made: the token is shown once, to the browser. */
export interface IssuedSession {
  token: string;
  maxAgeSeconds: number;
}

/** The part of the Prisma client the sessions need, so a transaction can be passed too. */
type SessionDb = Pick<PrismaClient, 'adminSession'>;

@Injectable()
export class AdminSessionsService {
  constructor(
    private readonly database: DatabaseService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly clock: Clock,
  ) {}

  private hash(token: string): string {
    return hashSessionToken(this.config.session.secret, token);
  }

  /** Opens a session for an admin. Pass a transaction to make it part of one. */
  async create(
    adminId: string,
    db: SessionDb = this.database.client,
  ): Promise<IssuedSession> {
    const now = this.clock.now();
    const token = newSessionToken();
    await db.adminSession.create({
      data: {
        adminId,
        tokenHash: this.hash(token),
        createdAt: now,
        lastSeenAt: now,
        expiresAt: new Date(now.getTime() + SESSION_ABSOLUTE_MS),
      },
    });
    return { token, maxAgeSeconds: SESSION_ABSOLUTE_MS / 1000 };
  }

  /**
   * The admin of a session token, or null when the token is unknown or the session has run
   * out (its row is then removed). Marks the session as used, at most once a minute.
   */
  async authenticate(token: string): Promise<AuthenticatedAdmin | null> {
    const client = this.database.client;
    const row = await client.adminSession.findUnique({
      where: { tokenHash: this.hash(token) },
      include: { admin: true },
    });
    if (row === null) return null;

    const now = this.clock.now().getTime();
    const idleSince = row.lastSeenAt.getTime();
    if (row.expiresAt.getTime() <= now || idleSince + SESSION_IDLE_MS <= now) {
      await client.adminSession.deleteMany({ where: { id: row.id } });
      return null;
    }
    if (now - idleSince >= LAST_SEEN_STEP_MS) {
      await client.adminSession.updateMany({
        where: { id: row.id },
        data: { lastSeenAt: new Date(now) },
      });
    }
    return {
      sessionId: row.id,
      id: row.admin.id,
      login: row.admin.login,
      role: row.admin.role,
      mustChangePassword: row.admin.mustChangePassword,
    };
  }

  /** Ends the session of a token (logout). A token that is not a session is ignored. */
  async end(token: string): Promise<void> {
    await this.database.client.adminSession.deleteMany({
      where: { tokenHash: this.hash(token) },
    });
  }

  /** Removes the sessions that have run out, whoever they belong to. */
  async deleteExpired(): Promise<void> {
    const now = this.clock.now();
    await this.database.client.adminSession.deleteMany({
      where: {
        OR: [
          { expiresAt: { lte: now } },
          { lastSeenAt: { lte: new Date(now.getTime() - SESSION_IDLE_MS) } },
        ],
      },
    });
  }
}
