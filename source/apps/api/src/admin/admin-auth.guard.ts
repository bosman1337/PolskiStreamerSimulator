import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AdminRole } from '@pss/shared';
import type { Request } from 'express';
import type { AppConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import {
  forbidden,
  passwordChangeRequired,
  unauthorized,
} from './admin-errors.js';
import {
  ADMIN_ROLES_ALLOWED,
  ALLOW_PASSWORD_CHANGE_PENDING,
} from './admin-metadata.js';
import {
  AdminSessionsService,
  type AuthenticatedAdmin,
} from './admin-sessions.service.js';
import { originAllowed } from './origin-check.js';
import {
  clearedSessionCookie,
  readSessionToken,
  SESSION_COOKIE,
} from './session-cookie.js';

/** A request that has passed the guard. */
export type AdminRequest = Request & { admin?: AuthenticatedAdmin };

/**
 * The gate of every admin route that is not public (docs/14-admin-auth.md):
 * a session cookie that is valid, the first password already replaced (unless the route is
 * one that leads out of that), and the role the route asks for. Apply it with `@AdminRoute()`.
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly sessions: AdminSessionsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AdminRequest>();
    if (!originAllowed(request, this.config.allowedOrigins)) throw forbidden();

    const token = readSessionToken(request.headers.cookie);
    const admin =
      token === undefined ? null : await this.sessions.authenticate(token);
    if (admin === null) {
      // A cookie that is no session any more is removed, so the browser stops sending it.
      throw unauthorized(
        request.headers.cookie?.includes(SESSION_COOKIE) === true
          ? { 'Set-Cookie': clearedSessionCookie(this.config.production) }
          : {},
      );
    }

    const targets = [context.getHandler(), context.getClass()];
    const mayChangePassword =
      this.reflector.getAllAndOverride<boolean | undefined>(
        ALLOW_PASSWORD_CHANGE_PENDING,
        targets,
      ) === true;
    if (admin.mustChangePassword && !mayChangePassword) {
      throw passwordChangeRequired();
    }

    const roles = this.reflector.getAllAndOverride<AdminRole[] | undefined>(
      ADMIN_ROLES_ALLOWED,
      targets,
    );
    if (roles !== undefined && !roles.includes(admin.role)) throw forbidden();

    request.admin = admin;
    return true;
  }
}
